import Button from '../ui/Button.jsx';
import { effectiveChartType } from '../../../../server/src/services/presentation/planEditing.js';

const CHART_TYPES = {
  column: 'Column', horizontalBar: 'Bar', line: 'Line', pie: 'Pie',
  doughnut: 'Doughnut', area: 'Area', scatter: 'Scatter',
};

function changeAt(items, index, value) {
  return items.map((item, position) => position === index ? value : item);
}

function GridInput({ label, number = false, value, onChange }) {
  return (
    <input aria-label={label} type={number ? 'number' : 'text'} value={value ?? ''}
      step={number ? 'any' : undefined} maxLength={number ? undefined : 200}
      onChange={(event) => {
        const raw = event.target.value;
        if (!number) onChange(raw);
        else if (!raw) onChange(null);
        else if (Number.isFinite(event.target.valueAsNumber) && Math.abs(event.target.valueAsNumber) <= 1e100) {
          onChange(event.target.valueAsNumber);
        }
      }} />
  );
}

export function ChartEditor({ slide, asset, patch }) {
  const data = slide.chartData ?? asset;
  const type = effectiveChartType(slide);
  const edit = (changes) => patch({ chartData: { ...data, ...changes } }, 'chart');
  return (
    <div className="deck-fields">
      <label>Chart type<select value={type} onChange={(event) => patch({
        chartRecommendation: { chartType: event.target.value, description: slide.chartRecommendation?.description || 'Chart from source data' },
      })}>
        {Object.entries(CHART_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
      {!data ? <p className="deck-muted">There is no usable numeric source for this chart type. Choose another type or use a slide with numeric source data.</p> : (
        <>
          <label>Chart title<input maxLength={150} value={data.title} onChange={(event) => edit({ title: event.target.value })} /></label>
          <p className="deck-muted">
            Source: {data.source?.fileName} · {data.source?.grid}.
            {slide.chartData ? ' This chart includes manual edits.' : ' Updates to labels or numbers will be marked as manual edits.'}
          </p>
          {['pie', 'doughnut'].includes(type) && <p className="deck-muted">Shows one series with nonnegative values and a positive total.</p>}
          {type === 'scatter' && <p className="deck-muted">Each plotted point requires an X and a Y value.</p>}
          <div className="deck-data-scroll">
            <table className="deck-data-grid">
              <thead><tr>
                <th scope="col">Category</th>
                {type === 'scatter' && <th scope="col">X</th>}
                {data.series.map((series, index) => (
                  <th key={index} scope="col"><input aria-label={`Series ${index + 1} name`} maxLength={100} value={series.name}
                    onChange={(event) => edit({ series: changeAt(data.series, index, { ...series, name: event.target.value }) })} /></th>
                ))}
              </tr></thead>
              <tbody>{data.categories.map((label, row) => (
                <tr key={row}>
                  <td><input aria-label={`Category ${row + 1}`} maxLength={100} value={label}
                    onChange={(event) => edit({ categories: changeAt(data.categories, row, event.target.value) })} /></td>
                  {type === 'scatter' && <td><GridInput label={`X value ${row + 1}`} number value={data.xValues?.[row]}
                    onChange={(value) => edit({ xValues: changeAt(data.xValues ?? data.categories.map(() => null), row, value) })} /></td>}
                  {data.series.map((series, column) => (
                    <td key={column}><GridInput label={`Value ${row + 1}, series ${column + 1}`} number value={series.values[row]}
                      onChange={(value) => edit({ series: changeAt(data.series, column, { ...series, values: changeAt(series.values, row, value) }) })} /></td>
                  ))}
                </tr>
              ))}</tbody>
            </table>
          </div>
          {slide.chartData && <Button size="sm" variant="ghost" onClick={() => patch({ chartData: undefined })}>Restore source values</Button>}
        </>
      )}
    </div>
  );
}

export function TableEditor({ slide, asset, patch, limits }) {
  const data = slide.tableData ?? asset;
  if (!data) return (
    <div className="deck-fields">
      <p className="deck-muted">No source table is available for this slide.</p>
      <Button variant="secondary" size="sm" onClick={() => patch({ tableData: { header: ['Column 1'], rows: [['']] } })}>Start an empty table</Button>
    </div>
  );
  const edit = (changes, grouped = false) => patch({ tableData: { ...data, ...changes } }, grouped ? 'table' : undefined);
  const full = data.rows.length >= limits.tableRows;
  const fullWidth = data.header.length >= limits.tableColumns;
  return (
    <div className="deck-fields">
      {data.source && <p className="deck-muted">Source: {data.source.fileName} · {data.source.grid}{slide.tableData ? ' (manually edited)' : ''}</p>}
      <div className="deck-data-scroll">
        <table className="deck-data-grid">
          <thead><tr>
            {data.header.map((label, column) => (
              <th key={column} scope="col"><GridInput label={`Header ${column + 1}`} value={label}
                onChange={(value) => edit({ header: changeAt(data.header, column, value) }, true)} /></th>
            ))}
            <th scope="col">Row</th>
          </tr></thead>
          <tbody>{data.rows.map((row, rowIndex) => <tr key={rowIndex}>
            {row.map((cell, column) => <td key={column}><GridInput label={`Row ${rowIndex + 1}, column ${column + 1}`} value={cell}
              onChange={(value) => edit({ rows: changeAt(data.rows, rowIndex, changeAt(row, column, value)) }, true)} /></td>)}
            <td><button type="button" aria-label={`Remove row ${rowIndex + 1}`} onClick={() =>
              edit({ rows: data.rows.filter((_, index) => index !== rowIndex) })}>×</button></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="deck-inline">
        <Button variant="secondary" size="sm" disabled={full} onClick={() =>
          edit({ rows: [...data.rows, data.header.map(() => '')] })}>Add row</Button>
        <Button variant="ghost" size="sm" disabled={fullWidth} onClick={() => edit({
          header: [...data.header, `Column ${data.header.length + 1}`], rows: data.rows.map((row) => [...row, '']),
        })}>Add column</Button>
        {slide.tableData && <Button size="sm" variant="ghost" onClick={() => patch({ tableData: undefined })}>Restore source table</Button>}
      </div>
      <p className="deck-muted">{data.rows.length}/{limits.tableRows} rows · {data.header.length}/{limits.tableColumns} columns.{full || fullWidth ? ' Table limit reached.' : ' Wide or long tables may be condensed in PowerPoint.'}</p>
    </div>
  );
}
