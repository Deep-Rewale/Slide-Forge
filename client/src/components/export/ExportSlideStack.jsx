import { lazy, Suspense, useEffect, useId, useState } from 'react';
import { AnimatePresence, motion, useIsPresent, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { IconButton } from '../dashboard/Controls.jsx';
import useVisible from '../../hooks/useVisible.js';

const SlideCover = lazy(() => import('../dashboard/SlideCover.jsx'));
const wrap = (index, count) => ((index % count) + count) % count;
const spring = { type: 'spring', stiffness: 260, damping: 28 };

function PreviewPlaceholder({ message }) {
  return <div className="sf-export-placeholder">{message}</div>;
}

// Adapted from Lightswind Pro Card Stack (© Lightswind Labs). Keep
// depth-scaled layers, continuous keys, spring settling and throws.
function SlideLayer({ deck, index, depth, swap, interactive, assembling, reduced, move }) {
  const present = useIsPresent();
  const x = useMotionValue(0);
  const tilt = useTransform(x, [-320, 0, 320], [-8, 0, 8]);
  const isFront = depth === 0;
  const draggable = isFront && present && interactive;
  const lifting = assembling && !isFront;
  const fan = depth % 2 ? -1 : 1;
  const y = depth * -13;
  const scale = 1 - depth * .045;
  const rotateZ = depth * fan * .65;
  const lift = { duration: 1.8, ease: 'easeInOut', delay: (depth - 1) * .18, repeat: Infinity };
  return <motion.div className="sf-export-layer" data-front={isFront && present || undefined} data-depth={depth}
    custom={swap}
    variants={{
      enter: direction => ({ x: direction < 0 && isFront ? -36 : 0, y: y - 8, scale: .94, opacity: 0 }),
      exit: direction => ({ x: isFront ? direction * 124 : 0, opacity: 0,
        transition: { duration: reduced ? 0 : .24, ease: 'easeOut',
          opacity: { duration: reduced ? 0 : .14, delay: reduced || !isFront ? 0 : .08 } } }),
    }}
    initial={reduced ? false : 'enter'}
    animate={lifting
      ? { x: [0, fan * (8 + depth * 6), 0], y: [y, y - 12 - depth * 4, y],
        scale: [scale, scale + .013, scale], rotateZ: [rotateZ, rotateZ + fan * 1.4, rotateZ], opacity: 1 }
      : { x: 0, y, scale, rotateZ, opacity: 1 }}
    exit="exit"
    transition={reduced ? { duration: 0 } : lifting ? { ...lift, opacity: spring } : spring}
    drag={draggable ? 'x' : false} dragSnapToOrigin dragElastic={.52} dragMomentum={false}
    onDragEnd={(_, info) => {
      if (Math.abs(info.offset.x) >= 55 || Math.abs(info.velocity.x) >= 650) {
        move(info.offset.x < 0 ? 1 : -1, info.offset.x < 0 ? -1 : 1);
      }
    }}
    style={{ x, rotate: reduced ? 0 : tilt, zIndex: !present && isFront ? 11 : 10 - depth }}
    aria-hidden={!isFront || !present ? true : undefined}
    inert={!isFront || !present ? true : undefined}>
    {isFront && index != null ? <Suspense fallback={<PreviewPlaceholder message="Loading slide preview…" />}>
      <SlideCover deck={deck} index={index} fallback={<PreviewPlaceholder message="This slide cannot be previewed here." />} />
    </Suspense> : null}
  </motion.div>;
}

export default function ExportSlideStack({ deck, active, rendering, initialSlide = 0, onSlideChange }) {
  const [head, setHead] = useState(initialSlide);
  const [swap, setSwap] = useState(1);
  const [ref, visible] = useVisible();
  const previewId = useId();
  const reduced = Boolean(useReducedMotion());
  const count = deck.plan?.slides?.length ?? 0;
  const current = count ? wrap(head, count) : 0;
  const title = deck.plan?.slides?.[current]?.title;
  const interactive = !active && count > 1;
  const assembling = rendering && visible && !reduced;

  useEffect(() => { onSlideChange(current); }, [current, onSlideChange]);

  function move(delta, exitSide = -delta) {
    if (!interactive) return;
    setSwap(exitSide);
    setHead(previous => previous + delta);
  }

  return <section className="sf-export-preview" aria-labelledby={previewId} ref={ref}>
    <h2 id={previewId} className="sr-only">{count ? 'Saved slide preview' : 'Presentation preview'}</h2>
    <div className="sf-export-deck" data-assembling={assembling}
      data-interactive={interactive || undefined}
      tabIndex={interactive ? 0 : undefined} role="group" aria-label="Slide stack"
      onKeyDown={event => {
        if (!interactive || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const delta = { ArrowLeft: -1, ArrowRight: 1, Home: -current, End: count - 1 - current };
        if (delta[event.key]) move(delta[event.key], delta[event.key] > 0 ? -1 : 1);
      }}>
      <AnimatePresence initial={false} custom={swap}>
        {Array.from({ length: count ? Math.min(3, count) : 3 }, (_, depth) => {
          const index = count ? wrap(head + depth, count) : null;
          return <SlideLayer key={`${deck.id}:${deck.planVersion}:${head + depth}`} {...{
            deck, index, depth, swap, interactive, assembling, reduced, move,
          }} />;
        })}
      </AnimatePresence>
      {!count && <span className="sr-only">There are no saved slide previews.</span>}
    </div>
    <footer className="sf-export-preview-controls">
      <div role={interactive ? 'status' : undefined}>
        {count > 0 && <><span>Slide {current + 1} of {count}</span>{title && <strong>{title}</strong>}</>}
      </div>
      {count > 1 && <div className="sf-export-arrows">
        <IconButton label="Previous slide" icon="chevron" onClick={() => move(-1)} disabled={!interactive} />
        <IconButton label="Next slide" icon="chevron" onClick={() => move(1)} disabled={!interactive} />
      </div>}
    </footer>
  </section>;
}
