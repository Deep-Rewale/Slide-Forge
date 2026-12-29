import { useState } from 'react';
import { Link } from 'react-router-dom';
import * as presentationService from '../../services/presentation.service.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import Button, { ButtonLink } from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Spinner from '../ui/Spinner.jsx';
import PlanOutline from './PlanOutline.jsx';

const STATUS_META = {
  draft: { label: 'Draft', tone: 'neutral' },
  analyzing: { label: 'Analyzing', tone: 'ember', busy: true },
  planned: { label: 'Planned', tone: 'success' },
  failed: { label: 'Failed', tone: 'error' },
  generating: { label: 'Rendering', tone: 'ember', busy: true },
  generated: { label: 'Generated', tone: 'success' },
};

function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'Unknown', tone: 'neutral' };
}

/** The server stores the theme id (`professional`); show its display name. */
const THEME_LABELS = { professional: 'Professional', minimal: 'Minimal', dark: 'Dark' };
function themeLabel(theme) {
  if (!theme) return '';
  if (typeof theme === 'object') return theme.name || '';
  return THEME_LABELS[theme] || String(theme);
}

/** Human file size for the generation metadata line. */
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Source documents this plan was built from (identity preserved). */
function SourceFiles({ sourceFiles }) {
  if (!sourceFiles?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-medium text-ink-400">Sources:</span>
      {sourceFiles.map((file) => (
        <span
          key={file.id}
          title={file.originalName}
          className="max-w-[14rem] truncate rounded-full border border-ink-100 bg-ink-50 px-2 py-0.5 text-[10px] font-medium text-ink-600"
        >
          {file.originalName}
        </span>
      ))}
    </div>
  );
}

/**
 * Generation metadata + warnings for a rendered deck: slide count, theme,
 * file size, generated date and any non-fatal warnings from the renderer.
 */
function GenerationDetails({ generation }) {
  const [showWarnings, setShowWarnings] = useState(false);
  const warnings = generation.warnings || [];
  const size = formatBytes(generation.fileSize);
  const when = formatDate(generation.generatedAt);

  const facts = [
    size ? `PPTX ${size}` : null,
    when ? `Generated ${when}` : null,
    generation.rendererVersion ? `Renderer v${generation.rendererVersion}` : null,
  ].filter(Boolean);

  if (!facts.length && !warnings.length) return null;

  const visible = showWarnings ? warnings : warnings.slice(0, 3);

  return (
    <div className="mt-3 rounded-lg border border-ink-100 bg-ink-50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {facts.map((fact) => (
          <span key={fact} className="text-xs font-medium text-ink-600">
            {fact}
          </span>
        ))}
      </div>

      {warnings.length ? (
        <div className="mt-2">
          <p className="text-xs font-medium text-ember-700">
            {warnings.length} warning{warnings.length === 1 ? '' : 's'} — the deck was generated anyway.
          </p>
          <ul className="mt-1 space-y-0.5">
            {visible.map((warning, index) => (
              <li key={`${warning.code}-${warning.slideNumber}-${index}`} className="text-[11px] text-ink-500">
                {warning.slideNumber ? `Slide ${warning.slideNumber}: ` : ''}
                {warning.message} <span className="font-mono text-ink-400">({warning.code})</span>
              </li>
            ))}
          </ul>
          {warnings.length > 3 ? (
            <button
              type="button"
              className="mt-1 text-[11px] font-medium text-brand-600 hover:underline"
              onClick={() => setShowWarnings((value) => !value)}
            >
              {showWarnings ? 'Show fewer warnings' : `Show all ${warnings.length} warnings`}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * One presentation on the project page: status and progress while the AI
 * runs, the error + retry path on failure, the full outline once planned,
 * and the Phase 4 PowerPoint flow — Generate → Generating → Download.
 */
export default function PresentationCard({ presentation, onChanged, onDeleted, initiallyExpanded = true }) {
  const [actionError, setActionError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [expanded, setExpanded] = useState(initiallyExpanded);

  const meta = statusMeta(presentation.status);
  const generation = presentation.generation || {};
  const hasFile = Boolean(generation.hasFile);
  const slideCount = generation.meta?.validation?.slideCount ?? presentation.slideCount;
  const generationFailed = presentation.status === 'failed' && Boolean(presentation.plan);
  const canGenerate =
    Boolean(presentation.plan) &&
    (presentation.status === 'planned' ||
      (presentation.status === 'generated' && generation.stale) ||
      (presentation.status === 'failed' && generation.status === 'failed'));

  async function run(action) {
    setActionError(null);
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setActionError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate() {
    await run(async () => {
      const updated = await presentationService.regenerate(presentation.id, {});
      onChanged(updated);
    });
  }

  async function handleGenerate() {
    await run(async () => {
      const updated = await presentationService.generate(presentation.id, presentation.planVersion);
      onChanged(updated);
    });
  }

  async function handleDownload() {
    setActionError(null);
    setDownloading(true);
    try {
      await presentationService.download(presentation.id, presentation.planVersion, generation.artifact?.jobId);
    } catch (error) {
      setActionError(error.message);
      if ([404, 409, 503].includes(error.status)) {
        try { onChanged(await presentationService.get(presentation.id)); } catch { /* Keep the download error. */ }
      }
    } finally {
      setDownloading(false);
    }
  }

  async function handleRemoveGenerated() {
    await run(async () => {
      const updated = await presentationService.removeGeneratedFile(presentation.id);
      onChanged(updated);
    });
  }

  async function handleDelete() {
    setActionError(null);
    setBusy(true);
    try {
      await presentationService.remove(presentation.id);
      onDeleted(presentation.id);
    } catch (error) {
      setActionError(error.message);
      setBusy(false);
    }
  }

  return (
    <Card className="studio-presentation-card p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="break-words font-display text-lg font-semibold text-ink-950" title={presentation.title}>
              {presentation.plan ? (
                <Link className="hover:text-ember-700 hover:underline" to={`/presentations/${presentation.id}`}>
                  {presentation.title}
                </Link>
              ) : presentation.title}
            </h3>
            <span className="inline-flex" aria-live="polite">
              <span key={presentation.status} className="motion-status inline-flex">
                <Badge tone={meta.tone}>
                  {meta.busy ? <Spinner size="sm" /> : null}
                  {meta.label}
                </Badge>
              </span>
            </span>
            {slideCount ? (
              <Badge tone="neutral">{slideCount} slides</Badge>
            ) : null}
            {hasFile && themeLabel(generation.theme) ? (
              <Badge tone="neutral">{themeLabel(generation.theme)} theme</Badge>
            ) : null}
          </div>
          <div className="mt-2">
            <SourceFiles sourceFiles={presentation.sourceFiles} />
          </div>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {presentation.plan || presentation.status === 'failed' && !generationFailed ? (
            <ButtonLink size="sm" variant="secondary" to={`/presentations/${presentation.id}`}>
              {presentation.plan ? 'Preview & Edit' : 'Version history'}
            </ButtonLink>
          ) : null}
          {canGenerate ? (
            <Button
              size="sm"
              variant="primary"
              loading={busy}
              disabled={meta.busy}
              onClick={handleGenerate}
            >
              {generation.stale ? 'Regenerate PowerPoint' : 'Generate PowerPoint'}
            </Button>
          ) : null}
          {hasFile ? (
            <Button size="sm" variant="primary" loading={downloading} onClick={handleDownload}>
              Download PowerPoint
            </Button>
          ) : null}
          {hasFile || generation.stale && presentation.status !== 'generating' ? (
            <Button size="sm" variant="ghost" disabled={busy || downloading} onClick={handleRemoveGenerated}>
              Remove PowerPoint
            </Button>
          ) : null}
          {presentation.plan ? (
            <Button size="sm" variant="ghost" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
              {expanded ? 'Hide outline' : 'Show outline'}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            loading={busy}
            disabled={meta.busy}
            onClick={handleRegenerate}
          >
            Regenerate
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={handleDelete}>
            Delete
          </Button>
        </div>
      </div>

      {actionError ? (
        <Alert tone="error" className="mt-3" title="Action failed">
          {actionError}
        </Alert>
      ) : null}

      {/* Status body */}
      <div className="mt-3">
        {presentation.status === 'analyzing' ? (
          <div className="studio-job-notice motion-status">
            <Spinner size="sm" />
            <div>
              <p className="text-sm font-medium text-ink-800">Analyzing source documents…</p>
              <p className="text-xs text-ink-500">
                Extracting facts, metrics and relationships, then planning the outline.
              </p>
            </div>
          </div>
        ) : null}

        {presentation.status === 'generating' ? (
          <div className="studio-job-notice motion-status">
            <Spinner size="sm" />
            <div>
              <p className="text-sm font-medium text-ink-800">Generating PowerPoint…</p>
              <p className="text-xs text-ink-500">
                Rendering slides, charts and tables into an editable .pptx file.
              </p>
            </div>
          </div>
        ) : null}

        {presentation.status === 'failed' && !presentation.plan ? (
          <Alert tone="error" title="Planning failed">
            {presentation.processingError || 'The presentation could not be planned.'}
          </Alert>
        ) : null}

        {generationFailed ? (
          <Alert tone="error" title="PowerPoint generation failed">
            {generation.error || 'The .pptx file could not be generated. Your plan is intact — try again.'}
          </Alert>
        ) : null}

        {hasFile ? <GenerationDetails generation={generation} /> : null}

        {presentation.plan && expanded ? (
          <div className="mt-1">
            <PlanOutline plan={presentation.plan} />
            {presentation.analysis?.uncertainties?.length ? (
              <p className="mt-2 text-xs text-ink-400">
                {presentation.analysis.uncertainties.length} uncertain claim
                {presentation.analysis.uncertainties.length === 1 ? '' : 's'} recorded during analysis.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
