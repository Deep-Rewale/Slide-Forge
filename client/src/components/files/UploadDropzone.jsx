import { useId, useRef, useState } from 'react';
import formatBytes from '../../utils/formatBytes.js';

export const DEFAULT_UPLOAD_LIMITS = {
  maxFileSizeBytes: 20 * 1024 * 1024,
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
export default function UploadDropzone({ limits, disabled = false, onFiles, children, renderPrompt, renderInstructions, label }) {
  const inputRef = useRef(null);
  const instructions = useId();
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);

  const effective = limits || DEFAULT_UPLOAD_LIMITS;
  const extensions = (effective.supportedExtensions || DEFAULT_UPLOAD_LIMITS.supportedExtensions)
    .map((extension) => extension.toUpperCase())
    .join(', ');
  const prompt = { dragging: !disabled && dragging, extensions, limits: effective, instructions };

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
      (effective.supportedExtensions || DEFAULT_UPLOAD_LIMITS.supportedExtensions).map((extension) =>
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
        aria-label={label}
        aria-describedby={label || !renderPrompt ? instructions : undefined}
        aria-disabled={disabled}
        data-dragging={!disabled && dragging}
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
          'studio-dropzone',
          disabled ? 'pointer-events-none opacity-60' : '',
        ].join(' ')}
      >
        {renderPrompt ? renderPrompt(prompt) : <>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="motion-drop-icon" aria-hidden="true">
          <path d="M12 16V4m0 0 4 4m-4-4L8 8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
        </svg>
        <p className="font-display text-sm font-semibold text-ink-900">
          {disabled ? 'Uploading source files' : dragging ? 'Drop to upload' : 'Upload files'}
        </p>
        </>}
      </div>
      {renderInstructions ? renderInstructions(prompt) : !renderPrompt && <p id={instructions} className="mt-3 text-xs leading-relaxed text-ink-500">
        Drop files or browse for {extensions}. Up to {formatBytes(effective.maxFileSizeBytes)} each,{' '}
        {effective.maxFilesPerUpload} files per upload.
      </p>}
      {children}

      <input
        ref={inputRef}
        type="file"
        accept={renderPrompt ? effective.supportedExtensions?.map((ext) => `.${ext}`).join(',') : undefined}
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
