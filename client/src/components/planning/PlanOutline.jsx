import { motion, Reorder, useDragControls, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { FileText, GripVertical, LayoutTemplate, PencilLine, TriangleAlert } from 'lucide-react';
import { slideTypeLabel } from '../../utils/slideType.js';
import './processing.css';

function OutlineSlide({ slide, position, standalone, editable, slideId, disabled, onMove, editor, projectId, reduced }) {
  const drag = useDragControls();
  const uncertain = /\[Uncertain:[^\]]*\]/.test(slide.speakerNotes || '');
  const references = slide.sourceReferences ?? [];
  const SlideHeading = standalone ? 'h3' : 'h4';
  const Row = editable ? Reorder.Item : 'li';
  const title = slide.title || 'Untitled slide';
  const summary = slide.subtitle || slide.bodyContent || slide.keyPoints?.[0];
  const canExpandSummary = summary?.length > 90;
  const showFullBody = slide.bodyContent && (slide.bodyContent !== summary || canExpandSummary);
  const hasDetails = Boolean(canExpandSummary || slide.keyPoints?.length || showFullBody ||
    slide.chartRecommendation || slide.tableRecommendation || slide.visualRecommendation);
  return <Row className="d4-outline-row" {...(editable ? {
    value: slideId, tabIndex: -1, dragListener: false, dragControls: drag, drag: disabled ? false : 'y',
    dragMomentum: false, dragElastic: .08, layout: reduced ? false : 'position',
    transition: { layout: { duration: reduced ? 0 : .2 } },
  } : {})}>
    <div className="d41-slide-index">
      {editable && <button type="button" className="db-icon d41-grip" disabled={disabled}
        aria-label={`Reorder slide ${position}: ${title}`} title="Drag to reorder or use the arrow keys"
        onPointerDown={event => { if (event.button === 0 && !disabled) drag.start(event, { distanceThreshold: 5 }); }}
        onKeyDown={event => {
          if (!['ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          event.stopPropagation();
          onMove(slideId, event.key === 'ArrowUp' ? -1 : 1);
        }}><GripVertical size={18} aria-hidden="true" /></button>}
      <span className="d4-slide-number" aria-label={`Slide ${position}`}>{String(position).padStart(2, '0')}</span>
    </div>
    <div className="d4-slide-copy">
      <div className="d4-slide-layout">
        <LayoutTemplate size={14} aria-hidden="true" />{slideTypeLabel(slide.type)}
        {uncertain && <span><TriangleAlert size={14} aria-hidden="true" />Uncertain claim</span>}
      </div>
      <SlideHeading>{title}</SlideHeading>
      {summary && <p className="d4-slide-subtitle" data-clamped={canExpandSummary || undefined}>{summary}</p>}
      {hasDetails && <details className="d41-slide-details">
        <summary>Slide content</summary>
        {slide.subtitle && canExpandSummary && <p className="d4-slide-description">{slide.subtitle}</p>}
        {slide.keyPoints?.length > 0 && <ul className="d4-key-points">
          {slide.keyPoints.map((point, index) => <li key={index}>{point}</li>)}
        </ul>}
        {showFullBody && <p className="d4-slide-description">{slide.bodyContent}</p>}
        {slide.chartRecommendation && <p className="d4-slide-suggestion">
          <strong>Suggested chart: {slide.chartRecommendation.chartType}</strong> {slide.chartRecommendation.description}
        </p>}
        {slide.tableRecommendation && <p className="d4-slide-suggestion">
          <strong>Suggested table:</strong> {slide.tableRecommendation.description}
        </p>}
        {slide.visualRecommendation && <p className="d4-slide-suggestion">{slide.visualRecommendation}</p>}
      </details>}
      {references.length ? <ul className="d4-references" aria-label="Supporting source references">
        {references.map((reference, index) => <li key={`${reference.fileId}-${reference.refKey}-${index}`}
          title={`${reference.fileName || 'Source'} — ${reference.refKey}`}>
          {projectId && reference.fileId ? <Link to={`/projects/${projectId}?source=${encodeURIComponent(reference.fileId)}`}>
            <FileText size={14} aria-hidden="true" />
            <span>{reference.fileName || 'Source'} <span>{reference.label || reference.refKey}</span></span>
          </Link> : <><FileText size={14} aria-hidden="true" />
            <span>{reference.fileName || 'Source'} <span>{reference.label || reference.refKey}</span></span></>}
        </li>)}
      </ul> : <p className="d4-no-references">No source references on this slide.</p>}
    </div>
    {editor && <Link className="d41-edit-slide" to={`${editor}?slide=${slide.slideNumber}`}
      state={{ projectId }} aria-label={`Edit slide ${position}: ${title}`}><PencilLine size={15} aria-hidden="true" /> Edit</Link>}
  </Row>;
}

export default function PlanOutline({ plan, standalone = false, order, onReorder, onMove, disabled, editor, projectId, status, actions }) {
  const reduced = useReducedMotion();
  if (!plan?.slides?.length) return null;
  const OutlineHeading = standalone ? 'h2' : 'h3';
  const editable = Boolean(onReorder);
  const rows = order ?? plan.slides.map((_, index) => index);
  const List = editable ? Reorder.Group : 'ol';
  return <motion.section className="d4-outline" aria-label="Slide outline"
    initial={reduced ? false : { opacity: .8 }} animate={{ opacity: 1 }}
    transition={{ duration: reduced ? 0 : .24, ease: [.2, .75, .25, 1] }}>
    <header className="d4-outline-header">
      <div className="d41-outline-header-row">
        <OutlineHeading>{standalone ? 'Slide sequence' : plan.title}</OutlineHeading>
        <span className="d41-slide-count">{plan.slides.length} {plan.slides.length === 1 ? 'slide' : 'slides'}</span>
        {actions}
      </div>
      {editable && <p>Drag the grips or use ↑ and ↓ on a focused grip to reorder.</p>}
      {(plan.audience || plan.objective || Boolean(plan.themeHints?.length)) && <details className="d41-slide-details">
        <summary>Presentation brief</summary>
        {plan.audience && <p>For {plan.audience}</p>}
        {plan.objective && <p>{plan.objective}</p>}
        {!!plan.themeHints?.length && <ul className="d4-theme-hints" aria-label="Theme suggestions">
          {plan.themeHints.map((hint, index) => <li key={`${hint}:${index}`}>{hint}</li>)}
        </ul>}
      </details>}
    </header>
    {editable && <span className="sr-only" role="status">{status}</span>}
    <List className="d4-outline-list" {...(editable ? {
      as: 'ol', axis: 'y', values: rows, onReorder: disabled ? () => {} : onReorder,
    } : {})}>
      {rows.map((id, index) => <OutlineSlide key={id} slide={plan.slides[id]} position={index + 1}
        {...{ standalone, editable, disabled, onMove, editor, projectId, reduced }} slideId={id} />)}
    </List>
  </motion.section>;
}
