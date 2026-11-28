/**
 * Filename handling for uploads.
 *
 * Two separate concerns:
 *  - `sanitizeOriginalName` makes the human-facing name safe to store in
 *    MongoDB and render in the UI (no path segments, no control chars).
 *  - `generateStoredName` produces the filesystem name: a random UUID plus
 *    a validated extension. The original name NEVER touches the disk path,
 *    which removes path traversal as a category of bug.
 */
import { randomUUID } from 'node:crypto';
import { LIMITS } from '../config/constants.js';

const UNSAFE_CHARS = /[<>:"/\\|?*]/g;
const MULTI_DOT = /\.{2,}/g;

/** Drop C0/C1 control characters without embedding them literally here. */
function stripControlChars(value) {
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code >= 32 && code !== 127 && !(code >= 0x80 && code <= 0x9f)) out += ch;
  }
  return out;
}

/** Strip path segments, control characters and Windows-hostile characters. */
export function sanitizeOriginalName(raw) {
  let name = stripControlChars(String(raw ?? '').trim());
  // Take only the final segment in case a client sends a path.
  name = name.split(/[/\\]/).pop() ?? '';
  name = name.replace(UNSAFE_CHARS, '_').replace(MULTI_DOT, '.');
  name = name.replace(/^[.\s]+/, '').trim();

  if (!name) name = 'file';

  if (name.length > LIMITS.maxFileNameLength) {
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 && name.length - dot <= 12 ? name.slice(dot) : '';
    const base = name.slice(0, LIMITS.maxFileNameLength - ext.length);
    name = base + ext;
  }
  return name;
}

/** Lower-case extension without the dot, or '' when there is none. */
export function extensionOf(name) {
  const value = String(name ?? '');
  const dot = value.lastIndexOf('.');
  if (dot <= 0 || dot === value.length - 1) return '';
  return value.slice(dot + 1).toLowerCase();
}

/** Filesystem name: `<uuid>.<ext>` — unique, opaque, traversal-proof. */
export function generateStoredName(extension) {
  const ext = String(extension ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
  return ext ? `${randomUUID()}.${ext}` : randomUUID();
}
