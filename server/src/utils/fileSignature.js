/**
 * Magic-byte verification for uploads.
 *
 * The browser-declared MIME type is never trusted: after multer stores a
 * file we read its first bytes and confirm the content actually matches the
 * extension the client claimed. Executables are rejected outright even if
 * they smuggle an allowed extension.
 */
import { EXTENSION_KINDS } from '../config/constants.js';

/** Signatures we recognize, mapped to the kind each one proves. */
const SIGNATURES = [
  { kind: 'pdf', bytes: [0x25, 0x50, 0x44, 0x46, 0x2d], offset: 0 }, // %PDF-
  { kind: 'png', bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], offset: 0 },
  { kind: 'jpeg', bytes: [0xff, 0xd8, 0xff], offset: 0 },
  { kind: 'zip', bytes: [0x50, 0x4b, 0x03, 0x04], offset: 0 }, // OOXML containers
  { kind: 'zip', bytes: [0x50, 0x4b, 0x05, 0x06], offset: 0 }, // empty archive
  { kind: 'webp', bytes: [0x52, 0x49, 0x46, 0x46], offset: 0 }, // RIFF....WEBP checked below
];

/** Magic bytes that identify executables regardless of extension. */
const EXECUTABLE_SIGNATURES = [
  [0x4d, 0x5a], // DOS/PE (exe, dll, scr)
  [0x7f, 0x45, 0x4c, 0x46], // ELF (Linux binaries, .so)
  [0xca, 0xfe, 0xba, 0xbe], // Mach-O fat binary / Java class
  [0xfe, 0xed, 0xfa, 0xce], // Mach-O 32-bit
  [0xfe, 0xed, 0xfa, 0xcf], // Mach-O 64-bit
  [0x50, 0x4b, 0x07, 0x08], // jar/zip variant
];

function matchesAt(buffer, bytes, offset = 0) {
  if (buffer.length < offset + bytes.length) return false;
  for (let i = 0; i < bytes.length; i += 1) {
    if (buffer[offset + i] !== bytes[i]) return false;
  }
  return true;
}

/** True when the buffer starts with a known executable format. */
export function looksExecutable(buffer) {
  return EXECUTABLE_SIGNATURES.some((bytes) => matchesAt(buffer, bytes));
}

/** True when the buffer contains NUL bytes — a strong "this is binary" hint. */
export function looksBinary(buffer) {
  const limit = Math.min(buffer.length, 4096);
  for (let i = 0; i < limit; i += 1) {
    if (buffer[i] === 0x00) return true;
  }
  return false;
}

/**
 * Detect the kind implied by the file's actual bytes.
 * Returns 'zip' for any OOXML container (docx/xlsx/pptx share it), 'webp'
 * for RIFF files whose bytes 8–11 say WEBP, or null when unrecognized.
 */
export function detectKindFromBytes(buffer) {
  if (matchesAt(buffer, [0x52, 0x49, 0x46, 0x46], 0)) {
    return matchesAt(buffer, [0x57, 0x45, 0x42, 0x50], 8) ? 'webp' : null;
  }
  const hit = SIGNATURES.find((sig) => matchesAt(buffer, sig.bytes, sig.offset));
  return hit ? hit.kind : null;
}

/** OOXML kinds all share the zip container. */
const ZIP_KINDS = new Set(['docx', 'xlsx', 'pptx']);
const TEXT_KINDS = new Set(['csv', 'txt']);

/**
 * Verify that stored bytes match the extension the client declared.
 *
 * @param {string} extension  lower-case extension without the dot
 * @param {Buffer} head       first bytes of the stored file (at least 16)
 * @returns {{ ok: true } | { ok: false, reason: string }}
 */
export function verifySignature(extension, head) {
  const expected = EXTENSION_KINDS[extension];
  if (!expected) return { ok: false, reason: `Unsupported file extension ".${extension}"` };

  if (looksExecutable(head)) {
    return { ok: false, reason: 'Executable files are not allowed.' };
  }

  const detected = detectKindFromBytes(head);

  if (ZIP_KINDS.has(expected)) {
    if (detected !== 'zip') return { ok: false, reason: `File content is not a valid ${expected} document.` };
    return { ok: true };
  }

  if (TEXT_KINDS.has(expected)) {
    // Text formats: reject anything carrying NUL bytes in the head.
    if (looksBinary(head)) return { ok: false, reason: 'File content is not plain text.' };
    return { ok: true };
  }

  if (expected === 'webp') {
    if (detected !== 'webp') return { ok: false, reason: 'File content is not a valid WEBP image.' };
    return { ok: true };
  }

  // pdf / png / jpeg must match their exact signature.
  if (detected !== expected) {
    return { ok: false, reason: `File content does not match the .${extension} extension.` };
  }
  return { ok: true };
}
