/**
 * Upload intake: multer staging plus validation.
 *
 * Pipeline, in order:
 *   1. `fileFilter` gates extension and declared MIME type before a single
 *      byte is written to disk.
 *   2. multer stages the raw bytes into `<storage>/tmp` under a generated
 *      `<uuid>.<ext>` name — the original filename never reaches disk.
 *   3. `verifyUploads` re-reads the staged bytes: rejects empty files,
 *      confirms the magic bytes match the declared extension (executables
 *      included), computes a SHA-256 checksum and builds a validated record.
 *
 * Anything that fails is deleted on the spot, so `storage/uploads` — the
 * directory parsers read from — only ever holds verified files. The records
 * are handed to `fileService`, which moves them into permanent storage and
 * creates the database rows.
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import env from '../config/env.js';
import ApiError from '../utils/ApiError.js';
import logger from '../utils/logger.js';
import {
  EXTENSION_KINDS,
  SUPPORTED_EXTENSIONS,
  SUPPORTED_MIME_TYPES,
} from '../config/constants.js';
import { extensionOf, generateStoredName, sanitizeOriginalName } from '../utils/filename.js';
import { verifySignature } from '../utils/fileSignature.js';
import storageService from '../services/storageService.js';

/** MIME values browsers fall back to when they cannot classify a file. */
const GENERIC_MIME_TYPES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

/** How many leading bytes are enough to identify the format. */
const HEAD_BYTES = 64;

function discard(filePath) {
  return fsp.rm(filePath, { force: true }).catch((error) => {
    logger.warn('upload.stage_cleanup_failed', error);
  });
}

/** First `length` bytes of a staged file (for magic-byte checks). */
async function readHead(filePath, length) {
  const handle = await fsp.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** SHA-256 of the staged bytes; supports integrity checks and future dedupe. */
function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

/**
 * Reject a file whose extension or declared MIME type is not supported.
 * The real proof comes later from the magic bytes — this is the fast gate
 * that keeps obviously wrong uploads out of the request entirely.
 */
function fileFilter(req, file, cb) {
  const originalName = sanitizeOriginalName(file.originalname);
  const extension = extensionOf(originalName);

  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return cb(
      ApiError.unsupportedMedia(
        `Unsupported file type${extension ? ` ".${extension}"` : ''}. ` +
          `Supported formats: ${SUPPORTED_EXTENSIONS.join(', ')}.`,
      ),
    );
  }

  const kind = EXTENSION_KINDS[extension];
  const mime = String(file.mimetype || '').trim().toLowerCase();

  if (!GENERIC_MIME_TYPES.has(mime)) {
    const mimeKind = SUPPORTED_MIME_TYPES[mime];
    if (!mimeKind) {
      return cb(ApiError.unsupportedMedia(`Unsupported file type "${mime}".`));
    }
    if (mimeKind !== kind) {
      return cb(
        ApiError.unsupportedMedia(`File type "${mime}" does not match the .${extension} extension.`),
      );
    }
  }

  return cb(null, true);
}

const stage = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      const dir = storageService.stagingDir();
      fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(req, file, cb) {
      // Generated name: unique, opaque, traversal-proof.
      cb(null, generateStoredName(extensionOf(file.originalname)));
    },
  }),
  limits: {
    fileSize: env.upload.maxFileSizeBytes,
    files: env.upload.maxFilesPerUpload,
    fields: 0,
    parts: env.upload.maxFilesPerUpload + 1,
  },
  fileFilter,
}).array('files');

/**
 * Validate the staged bytes once multer has written them, then hand a list of
 * clean records to `fileService`. Rejections here are intentional (4xx) and
 * always leave no staged files behind.
 */
async function verifyUploads(req, res, next) {
  const staged = Array.isArray(req.files) ? req.files : [];

  if (staged.length === 0) {
    return next(ApiError.badRequest('No files were included in the upload.'));
  }

  try {
    const records = [];

    for (const file of staged) {
      const originalName = sanitizeOriginalName(file.originalname);
      const extension = extensionOf(originalName);
      const kind = EXTENSION_KINDS[extension];

      if (file.size === 0) {
        throw ApiError.badRequest(`"${originalName}" is empty — there is nothing to process.`);
      }

      if (!kind) {
        throw ApiError.unsupportedMedia(`Unsupported file type ".${extension}".`);
      }

      const head = await readHead(file.path, HEAD_BYTES);
      const signature = verifySignature(kind, head);
      if (!signature.ok) {
        logger.warn('upload.signature_rejected', { kind });
        throw ApiError.unsupportedMedia(signature.reason);
      }

      records.push({
        originalName,
        storedName: path.basename(file.path),
        mimeType: String(file.mimetype || 'application/octet-stream'),
        extension: kind,
        size: file.size,
        checksum: await sha256File(file.path),
        stagedPath: file.path,
      });
    }

    req.uploadRecords = records;
    logger.info('upload.staged', { files: records.length, requestId: req.id });
    return next();
  } catch (error) {
    // A rejected file leaves the others staged; clean up all of them.
    await Promise.all(staged.map((file) => discard(file.path)));
    return next(error);
  }
}

/** Express middleware: parse the multipart body, then validate what arrived. */
export default function receiveUploads(req, res, next) {
  stage(req, res, (error) => {
    if (error) {
      // multer already removed every file it had written at this point.
      logger.warn('upload.transfer_rejected', { type: error.name, requestId: req.id });
      return next(error);
    }
    return verifyUploads(req, res, next);
  });
}
