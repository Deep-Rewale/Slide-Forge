import { useRef, useState } from 'react';
import formatBytes from '../../utils/formatBytes.js';

const FALLBACK_LIMITS = {
  maxFileSizeBytes: 25 * 1024 * 1024,
  maxFilesPerUpload: 10,
  supportedExtensions: ['pdf', 'docx', 'xlsx', 'csv', 'pptx', 'txt', 'png', 'jpg', 'jpeg', 'webp'],
};

/**
 * Drag-and-drop upload area plus file picker.
 *
 * Client-side checks mirror the server rules (format, size, count) so users
 * get instant feedback; the server remains the authority and its error
 * messages are shown as-is when a request is rejected.
 */
export default function UploadDropzone({ limits, disabled = false, onFiles, children }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const effective = limits || FALLBACK_LIMITS;
  const extensions = (effective.supportedExtensions || FALLBACK_LIMITS.supportedExtensions)
    .map((extension) => extension.toUpperCase())
    .join(', ');

  function validate(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return { files: [], error: null };

    if (files.length > effective.maxFilesPerUpload) {
      return {
        files: [],
        error: `Choose at most ${effective.maxFilesPerUpload} files per upload (you picked ${files.length}).`,
      };
    }

    const allowed = new Set(
      (effective.supportedExtensions || FALLBACK_LIMITS.supportedExtensions).map((extension) =>
        extension.toLowerCase(),
      ),
    );
    const unsupported = files.find((file) => {
      const extension = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
      return !allowed.has(extension);
    });
    if (unsupported) {
      return {
        files: [],
        error: `"${unsupported.name}" is not a supported format. Accepted: ${extensions}.`,
      };
    }

    const oversized = files.find((file) => file.size > effective.maxFileSizeBytes);
    if (oversized) {
      return {
        files: [],
        error: `"${oversized.name}" is ${formatBytes(oversized.size)} — the limit is ${formatBytes(
          effective.maxFileSizeBytes,
        )} per file.`,
      };
    }

    const empty = files.find((file) => file.size === 0);
    if (empty) return { files: [], error: `"${empty.name}" is empty — there is nothing to upload.` };

    return { files, error: null };
  }

  function accept(fileList) {
    const { files, error } = validate(fileList);
    if (error) {
      onFiles(null, error);
      return;
    }
    if (files.length) onFiles(files, null);
  }

  function handleDrop(event) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    accept(event.dataTransfer.files);
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="Upload files"
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!disabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(event) => {
          event.preventDefault();
          if (disabled) return;
          dragDepth.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (dragDepth.current === 0) setDragging(false);
        }}
        onDrop={handleDrop}
        className={[
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
          dragging ? 'border-ember-400 bg-ember-50' : 'border-ink-200 bg-white hover:border-ink-300 hover:bg-ink-50/60',
          disabled ? 'pointer-events-none opacity-60' : '',
        ].join(' ')}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-8 w-8 text-ink-300">
          <path d="M12 16V4m0 0 4 4m-4-4L8 8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
        </svg>
        <p className="font-display text-sm font-semibold text-ink-900">
          {dragging ? 'Drop to upload' : 'Drag files here, or click to browse'}
        </p>
        <p className="text-xs leading-relaxed text-ink-500">
          {extensions} — up to {formatBytes(effective.maxFileSizeBytes)} each,{' '}
          {effective.maxFilesPerUpload} files per upload
        </p>
        {children}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple={effective.maxFilesPerUpload > 1}
        className="hidden"
        onChange={(event) => {
          accept(event.target.files);
          event.target.value = ''; // allow re-selecting the same file
        }}
      />
    </div>
  );
}
