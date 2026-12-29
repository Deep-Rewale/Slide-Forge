import { useEffect, useId, useRef } from 'react';
import Button from '../ui/Button.jsx';

export const qualityFixElementLabel = {
  title: 'Title', subtitle: 'Subtitle', bodyContent: 'Body text',
};

const properties = [['x', 'Horizontal position'], ['y', 'Vertical position'], ['w', 'Width'], ['h', 'Height'], ['align', 'Alignment']];
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 2 });

function format(value) {
  return typeof value === 'number' ? percent.format(value) : value;
}

export default function QualityFixDialog({ preview, trigger, applying, disabled, onApply, onClose }) {
  const dialog = useRef(null);
  const title = useId();

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      element.close();
      queueMicrotask(() => {
        if (trigger?.isConnected && !trigger.disabled) trigger.focus();
        else document.getElementById('deck-panel-title')?.focus({ preventScroll: true });
      });
    };
  }, [trigger]);

  return (
    <dialog ref={dialog} aria-labelledby={title} className="deck-dialog deck-fix-dialog"
      onCancel={(event) => { event.preventDefault(); if (!applying) onClose(); }}>
      <h2 id={title}>Preview {preview.operations.length === 1 ? 'quality fix' : 'selected quality fixes'}</h2>
      <p className="deck-muted">Saved revision {preview.presentationVersion} · Review the changes before applying them.</p>
      <ol className="deck-fix-operations">
        {preview.operations.map(({ findingId, slideNumber, element, current, proposed, reason, improvement, limitations }) => (
          <li key={findingId}>
            <h3>Slide {slideNumber} · {qualityFixElementLabel[element]}</h3>
            <p>{reason}</p>
            <table className="deck-fix-comparison" aria-label={`Before and after for slide ${slideNumber} ${qualityFixElementLabel[element]}`}>
              <thead><tr><th scope="col">Property</th><th scope="col">Current</th><th scope="col">Proposed</th></tr></thead>
              <tbody>{properties.map(([key, label]) => (
                <tr key={key} data-changed={current[key] !== proposed[key]}>
                  <th scope="row">{label}</th><td>{format(current[key])}</td><td>{format(proposed[key])}</td>
                </tr>
              ))}</tbody>
            </table>
            <p><strong>Expected result:</strong> {improvement}</p>
            <p className="deck-muted">{limitations}</p>
          </li>
        ))}
      </ol>
      <div className="deck-inline deck-fix-dialog-actions">
        <Button variant="secondary" disabled={applying} onClick={onClose} autoFocus>Cancel</Button>
        <Button onClick={onApply} disabled={disabled} loading={applying}>
          {applying ? 'Applying fixes…' : preview.operations.length === 1 ? 'Apply fix' : 'Apply selected fixes'}
        </Button>
      </div>
    </dialog>
  );
}
