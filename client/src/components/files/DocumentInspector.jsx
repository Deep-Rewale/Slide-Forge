import { useCallback, useState } from 'react';
import useAsync from '../../hooks/useAsync.js';
import * as fileService from '../../services/file.service.js';
import { getPictureCatalog } from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import TabHighlight from '../ui/TabHighlight.jsx';
import { IconButton } from '../dashboard/Controls.jsx';
import { Skeleton } from '../dashboard/lightswind/Skeleton.jsx';
import SourcePicture, { PicturePreviewContext } from '../presentation/SourcePicture.jsx';
import formatBytes from '../../utils/formatBytes.js';
import { labelFor, kindOf } from '../../utils/fileKind.js';

const TABS = [
  { id: 'text', label: 'Text' },
  { id: 'tables', label: 'Tables' },
  { id: 'sheets', label: 'Sheets' },
  { id: 'images', label: 'Images' },
  { id: 'sources', label: 'Sources' },
  { id: 'details', label: 'Details' },
];

function PreviewNote({ preview }) {
  if (!preview) return null;
  const cuts = Object.entries(preview).filter(([, value]) => value.shown < value.total);
  if (cuts.length === 0) return null;
  const summary = cuts
    .map(([key, value]) => `${value.shown} of ${value.total} ${key}`)
    .join(', ');
  return (
    <Alert tone="info" className="mb-4">
      Showing {summary}. Full totals are listed under Details.
    </Alert>
  );
}

function SourceChip({ source }) {
  if (!source) return null;
  return (
    <span className="motion-source ml-2 inline-flex shrink-0 items-center rounded-full border border-ink-100 bg-ink-50 px-2 py-0.5 font-mono text-[10px] text-ink-500">
      {source.label || source.format}
    </span>
  );
}

function TextBlocks({ document: doc }) {
  if (!doc.textBlocks.length) {
    return <p className="text-sm text-ink-500">No text was extracted from this file.</p>;
  }
  return (
    <div className="space-y-3">
      {doc.textBlocks.map((block, index) => {
        const isHeading = block.type === 'heading';
        const isBullet = block.type === 'bullet';
        return (
          <div key={`${block.source?.label || 'b'}-${index}`} className="flex items-start">
            <p
              className={[
                'min-w-0 flex-1 text-sm leading-relaxed',
                isHeading
                  ? `font-display font-semibold text-ink-950 ${block.level === 1 ? 'text-base' : 'text-sm'}`
                  : isBullet
                    ? 'pl-4 relative text-ink-700 before:absolute before:left-0 before:top-2 before:h-1 before:w-1 before:rounded-full before:bg-ink-300'
                    : 'text-ink-700',
              ].join(' ')}
            >
              {block.text}
              <SourceChip source={block.source} />
            </p>
          </div>
        );
      })}
    </div>
  );
}

function TableGrid({ table, maxRows = 12 }) {
  const rows = table.rows.slice(0, maxRows);
  const width = Math.max(table.header?.length || 0, ...rows.map((row) => row.length), 1);

  return (
    <div className="source-table-scroll" tabIndex={0} role="region" aria-label={table.name || 'Extracted table'}>
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr>
            {(table.header || []).map((cell, index) => (
              <th
                key={index}
                scope="col"
                className="border-b border-ink-200 bg-ink-50 px-3 py-2 font-semibold text-ink-700"
              >
                {cell === '' || cell == null ? <span className="text-ink-300">—</span> : String(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-ink-100">
              {Array.from({ length: width }, (_, colIndex) => (
                <td key={colIndex} className="px-3 py-2 text-ink-600">
                  {row[colIndex] === '' || row[colIndex] == null ? <span className="text-ink-300">—</span> : String(row[colIndex])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablesTab({ doc }) {
  if (!doc.tables.length) {
    return <p className="text-sm text-ink-500">No tables were extracted from this file.</p>;
  }
  return (
    <div className="space-y-6">
      {doc.tables.map((table, index) => (
        <div key={index}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-900">{table.name || `Table ${index + 1}`}</h3>
            <span className="text-xs text-ink-400">
              {table.rowCount} rows × {table.columnCount} columns
            </span>
            <SourceChip source={table.source} />
          </div>
          <TableGrid table={table} />
          {table.rowCount > 12 ? (
            <p className="mt-2 text-xs text-ink-400">First 12 of {table.rowCount} rows shown.</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function SheetsTab({ doc }) {
  if (!doc.sheets.length) {
    return <p className="text-sm text-ink-500">No sheets were extracted from this file.</p>;
  }
  return (
    <div className="space-y-6">
      {doc.sheets.map((sheet) => (
        <div key={sheet.name}>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-900">{sheet.name}</h3>
            <span className="text-xs text-ink-400">
              {sheet.rowCount} rows × {sheet.columnCount} columns
            </span>
            <SourceChip source={sheet.source} />
          </div>
          <TableGrid
            table={{
              header: (sheet.rows[0] || []).map((cell, index) => cell || `Col ${index + 1}`),
              rows: sheet.rows.slice(1),
              rowCount: sheet.rowCount,
              columnCount: sheet.columnCount,
            }}
          />
          {sheet.rowCount > 13 ? (
            <p className="mt-2 text-xs text-ink-400">First {Math.min(sheet.rowCount, 13)} rows shown.</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function ImagesTab({ doc, file, presentationId }) {
  const fetchPictures = useCallback(async () => {
    if (!presentationId) return [];
    const catalog = await getPictureCatalog(presentationId);
    const assets = catalog.assets.filter(asset => asset.ref.fileId === file.id);
    const latest = Math.max(...assets.map(({ ref }) => ref.revision));
    return assets.filter(({ ref }) => ref.revision === latest);
  }, [file.id, presentationId]);
  const pictures = useAsync(fetchPictures);
  return (
    <div className="space-y-4">
      {presentationId && pictures.isLoading && <p role="status" className="text-sm text-ink-500">Loading image previews…</p>}
      {pictures.isError && <Alert tone="error">Could not load image previews.
        <Button size="sm" variant="ghost" onClick={() => pictures.execute()}>Try again</Button>
      </Alert>}
      {!!pictures.data?.length && <PicturePreviewContext.Provider value={{ id: presentationId }}>
        {pictures.data.map((asset, index) => <figure key={asset.ref.id} className="source-picture">
          <SourcePicture asset={asset} />
          <figcaption>{asset.caption || asset.alt || (asset.locator?.page ? `Page ${asset.locator.page}` :
            asset.locator?.slide ? `Slide ${asset.locator.slide}` : `Image ${index + 1}`)} · {asset.width} × {asset.height} px</figcaption>
        </figure>)}
      </PicturePreviewContext.Provider>}
      {!pictures.isLoading && !pictures.isError && !pictures.data?.length && <p className="text-sm text-ink-500">
        {doc.images.length ? 'Only image details are available for this source.' :
          presentationId ? 'No image previews or details are available for this source.' :
            'There are no image details in this extraction. Image previews are available when a presentation uses this source.'}
      </p>}
      {doc.images.map((image, index) => (
        <div key={index} className="rounded-lg border border-ink-100 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-ink-900">{image.name || `Image ${index + 1}`}</h3>
            {image.contentType && <span className="text-xs text-ink-500">{image.contentType}</span>}
            <SourceChip source={image.source} />
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs @md:grid-cols-3">
            {image.width ? (
              <div>
                <dt className="text-ink-400">Dimensions</dt>
                <dd className="font-medium text-ink-700">
                  {image.width} × {image.height} px
                </dd>
              </div>
            ) : null}
            {image.size ? (
              <div>
                <dt className="text-ink-400">Embedded size</dt>
                <dd className="font-medium text-ink-700">{formatBytes(image.size)}</dd>
              </div>
            ) : null}
            {image.ocr ? (
              <>
                <div>
                  <dt className="text-ink-400">OCR</dt>
                  <dd className="font-medium text-ink-700">
                    {image.ocr.performed ? `Read via ${image.ocr.provider}` : 'Not performed'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-400">Confidence</dt>
                  <dd className="font-medium text-ink-700">
                    {typeof image.ocr.confidence === 'number' ? `${Math.round(image.ocr.confidence)}%` : '—'}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </div>
      ))}
    </div>
  );
}

function SourcesTab({ doc }) {
  if (!doc.sourceReferences.length) {
    return <p className="text-sm text-ink-500">No source references were recorded.</p>;
  }
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-500">Each reference identifies where the evidence appeared in the original file.</p>
      <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">
        {doc.sourceReferences.map((reference, index) => (
          <li key={index} className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-ember-50">
            <span className="text-sm text-ink-700">{reference.label || reference.format}</span>
            <span className="font-mono text-[10px] uppercase tracking-wide text-ink-400">
              {reference.format}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function DetailsTab({ doc, file }) {
  const metadataEntries = Object.entries(doc.metadata || {});
  const stats = doc.stats || {};

  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Extraction totals</h3>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs @md:grid-cols-3">
          {[
            ['Text blocks', stats.textBlockCount],
            ['Sections', stats.sectionCount],
            ['Tables', stats.tableCount],
            ['Sheets', stats.sheetCount],
            ['Images', stats.imageCount],
            ['Source references', stats.sourceReferenceCount],
            ['Words', stats.wordCount],
            ['Characters', stats.characterCount],
          ].map(([term, value]) => (
            <div key={term}>
              <dt className="text-ink-400">{term}</dt>
              <dd className="font-medium text-ink-700">{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {stats.truncated ? (
          <p className="mt-3 text-xs text-ember-700">
            Extraction hit a size limit — content was capped, totals above reflect what was kept.
          </p>
        ) : null}
      </section>

      {metadataEntries.length ? (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-900">File metadata</h3>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-xs @2xl:grid-cols-2">
            {metadataEntries.map(([key, value]) => (
              <div key={key} className="flex min-w-0 gap-3">
                <dt className="w-32 max-w-[45%] shrink-0 text-ink-400">{key}</dt>
                <dd className="min-w-0 flex-1 break-words font-medium text-ink-700">
                  {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section>
        <h3 className="mb-2 text-sm font-semibold text-ink-900">File</h3>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 text-xs @2xl:grid-cols-2">
          {[
            ['Name', file.originalName],
            ['Type', `${labelFor(kindOf(file.originalName))} (.${kindOf(file.originalName)})`],
            ['Size', formatBytes(file.size)],
            ['Parser', file.parserType || '—'],
          ].map(([term, value]) => (
            <div key={term} className="flex min-w-0 gap-3">
              <dt className="w-32 max-w-[45%] shrink-0 text-ink-400">{term}</dt>
              <dd className="min-w-0 flex-1 break-words font-medium text-ink-700">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

/**
 * Side panel showing the extracted document: text, tables, sheets, images,
 * source references and metadata — read-only, no presentation editing.
 */
export default function DocumentInspector({ file, onClose, presentationId }) {
  const [tab, setTab] = useState('text');

  // Stable callback: useAsync re-runs when its function identity changes,
  // so an inline arrow here would fetch the content on every render.
  const fetchContent = useCallback(() => fileService.content(file.id), [file.id]);
  const contentQuery = useAsync(fetchContent);

  const doc = contentQuery.data?.document;
  const loadedFile = contentQuery.data?.file;

  return (
    <section className="studio-document motion-document min-w-0" aria-label="Document inspector">
        {/* Header */}
        <header className="source-inspector-header">
          <div className="min-w-0">
            <p className="source-inspector-name">
              {file.originalName}
            </p>
            <p className="mt-1 text-xs text-ink-500">
              {labelFor(kindOf(file.originalName))} • {formatBytes(file.size)}
              {doc?.stats?.wordCount != null ? ` · ${doc.stats.wordCount} words` : ''}
            </p>
          </div>
          <IconButton icon="close" label="Close inspector" onClick={onClose} />
        </header>

        {/* Tabs */}
        <nav className="studio-reader-tabs studio-segmented" aria-label="Document sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
            >
              {tab === item.id && <TabHighlight group="document-sections" />}
              {item.label}
            </button>
          ))}
        </nav>

        {/* Body */}
        <div className="studio-document-page" key={tab} tabIndex={0} role="region" aria-label={`${TABS.find(item => item.id === tab).label} evidence`}>
          {contentQuery.isLoading ? (
            <div className="space-y-3" role="status">
              <span className="sr-only">Loading extracted content</span>
              <Skeleton width="65%" height="1rem" />
              <Skeleton height="1rem" />
              <Skeleton width="80%" height="1rem" />
            </div>
          ) : contentQuery.isError ? (
            <Alert tone="error" title="Could not load content">
              {contentQuery.error.message} <Button onClick={() => contentQuery.execute()} size="sm" variant="ghost">Try again</Button>
            </Alert>
          ) : doc ? (
            <div key={`${file.id}:${tab}`} className="motion-enter">
              <PreviewNote preview={doc.preview} />
              {tab === 'text' ? <TextBlocks document={doc} /> : null}
              {tab === 'tables' ? <TablesTab doc={doc} /> : null}
              {tab === 'sheets' ? <SheetsTab doc={doc} /> : null}
              {tab === 'images' ? <ImagesTab doc={doc} file={file} presentationId={presentationId} /> : null}
              {tab === 'sources' ? <SourcesTab doc={doc} /> : null}
              {tab === 'details' ? <DetailsTab doc={doc} file={loadedFile || file} /> : null}
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <footer className="source-inspector-footer">
          <p className="text-xs text-ink-400">
            {doc?.preview ? `Preview of ${doc.fileName || file.originalName}` : ''}
          </p>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </footer>
    </section>
  );
}
