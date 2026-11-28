import { forwardRef, useId } from 'react';

const BASE_INPUT_CLASSES =
  'w-full rounded-lg border bg-white px-3.5 text-[15px] text-ink-900 placeholder:text-ink-400 ' +
  'transition-colors duration-150 focus:outline-none focus:ring-2';

function classesFor(error) {
  return error
    ? `${BASE_INPUT_CLASSES} border-ember-600 focus:border-ember-600 focus:ring-ember-200`
    : `${BASE_INPUT_CLASSES} border-ink-200 hover:border-ink-300 focus:border-ink-900 focus:ring-ink-100`;
}

/** Labeled text field with error/hint support wired for accessibility. */
export const Input = forwardRef(function Input(
  { label, hint, error, className = '', id, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const messageId = `${inputId}-message`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={inputId} className="block text-sm font-medium text-ink-700">
          {label}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={`${classesFor(error)} ${className}`}
        {...props}
      />
      {error || hint ? (
        <p
          id={messageId}
          role={error ? 'alert' : undefined}
          className={`text-sm ${error ? 'text-ember-700' : 'text-ink-400'}`}
        >
          {error || hint}
        </p>
      ) : null}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, hint, error, className = '', id, rows = 3, ...props },
  ref,
) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const messageId = `${inputId}-message`;

  return (
    <div className="space-y-1.5">
      {label ? (
        <label htmlFor={inputId} className="block text-sm font-medium text-ink-700">
          {label}
        </label>
      ) : null}
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={`${classesFor(error)} resize-y ${className}`}
        {...props}
      />
      {error || hint ? (
        <p
          id={messageId}
          role={error ? 'alert' : undefined}
          className={`text-sm ${error ? 'text-ember-700' : 'text-ink-400'}`}
        >
          {error || hint}
        </p>
      ) : null}
    </div>
  );
});

export default Input;
