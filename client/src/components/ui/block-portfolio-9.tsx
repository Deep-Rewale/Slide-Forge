// Portfolio Showcase Grid by UIAble (MIT). See uiable-LICENSE.txt.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import Button, { buttonClasses } from '@/components/ui/Button.jsx';
import editor from '@/components/landing/assets/capability-editor.webp';
import sources from '@/components/landing/assets/capability-sources.webp';
import plan from '@/components/landing/assets/capability-plan.webp';
import review from '@/components/landing/assets/capability-review.webp';
import '@/components/landing/featuresMotion.css';

const glareMotion = globalThis.matchMedia?.(
  '(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)',
);

function moveGlare({ currentTarget: card, pointerType, clientX, clientY }: PointerEvent<HTMLElement>) {
  if (pointerType === 'touch' || !glareMotion?.matches) return;

  // Measure the grid cell, which stays still while its surface tilts.
  const { left, top, width, height } = card.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (clientX - left) / width)) - .5;
  const y = Math.min(1, Math.max(0, (clientY - top) / height)) - .5;
  card.style.setProperty('--feature-glare-x', `${x * 100}%`);
  card.style.setProperty('--feature-glare-y', `${y * 100}%`);
  card.style.setProperty('--feature-tilt-x', `${y * -10}deg`);
  card.style.setProperty('--feature-tilt-y', `${x * 10}deg`);
  card.dataset.glare = '';
}

function leaveGlare({ currentTarget }: PointerEvent<HTMLElement>) {
  delete currentTarget.dataset.glare;
}

const projects = [
  {
    title: 'Design every detail.',
    description: 'Switch themes, adjust layouts and edit text, photos and charts in the slide editor.',
    bgColor: 'forge-feature-mist',
    image: editor,
    alt: 'The Alpine summer cover in the editor, with the Cinematic theme and layout controls open.',
    isWide: true,
  },
  {
    title: 'Built from your sources.',
    description: 'Upload multiple files. Inspect extracted text, tables and spreadsheet cells.',
    bgColor: 'forge-feature-sand',
    image: sources,
    alt: 'The source inspector shows monthly guest counts and nights from Bookings.xlsx.',
    isWide: false,
  },
  {
    title: 'Intelligent presentation planning.',
    description: 'AI drafts an outline with key findings and sources for each slide.',
    bgColor: 'forge-feature-ice',
    image: plan,
    alt: 'The five-slide outline for Alpine summer cites pages of the summer brief.',
    isWide: false,
  },
  {
    id: 'source-verification',
    title: 'Present with confidence.',
    description: <><SourceExample />, check slide quality and export a PowerPoint with editable text, charts and tables.</>,
    bgColor: 'forge-feature-stone',
    image: review,
    alt: 'The finished sunset slide beside the Quality report for all five slides and the Export PowerPoint command.',
    isWide: true,
  },
];

// Keep the source-verification example accessible without a second set of tabs.
function SourceExample() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" aria-haspopup="dialog" className="underline underline-offset-4 hover:decoration-2"
        onClick={() => dialog.current?.showModal()}>Verify a claim</button>
      <dialog ref={dialog} aria-labelledby="forge-source-title" data-lenis-prevent
        className="m-auto w-[min(92%,28rem)] rounded-2xl bg-panel p-6 text-ink-950 backdrop:bg-black/40">
        <strong id="forge-source-title" className="font-display text-2xl font-semibold">Alpine summer: source example</strong>
        <dl className="my-5 space-y-4 text-sm">
          <div>
            <dt className="font-semibold">Source fact</dt>
            <dd>In August, 298 guests stayed at the lake.</dd>
            <dd className="font-mono text-xs text-ink-600">Bookings.xlsx · Bookings!B5</dd>
          </div>
          <div>
            <dt className="font-semibold">AI summary</dt>
            <dd>Guest numbers more than doubled from May to August.</dd>
            <dd className="font-mono text-xs text-ink-600">Bookings.xlsx · Bookings!B2:B5</dd>
          </div>
          <div>
            <dt className="font-semibold">AI recommendation</dt>
            <dd>Consider adding more lake crossings in August. The summer brief lists them as the most popular trip.</dd>
            <dd className="font-mono text-xs text-ink-600">Summer brief.pdf · Page 2</dd>
          </div>
        </dl>
        <form method="dialog"><Button type="submit">Close</Button></form>
      </dialog>
    </>
  );
}

export default function Portfolio9() {
  const section = useRef<HTMLElement>(null);
  const [showImages, setShowImages] = useState(false);

  // Native lazy loading can fetch all four screenshots while the hero is still visible.
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setShowImages(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShowImages(true);
        observer.disconnect();
      }
    }, { rootMargin: '480px 0px' });
    if (section.current) observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!window.IntersectionObserver ||
        CSS.supports('(view-timeline-name: --feature-card) and (animation-range: cover 4% cover 48%)')) return;

    const root = section.current;
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    if (!root || !motion.matches) return;

    // Browsers without view timelines still reveal each tile on first entry.
    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches && target instanceof HTMLElement) target.dataset.featureEnter = '';
      }
    });
    root.querySelectorAll('.forge-features-intro, .forge-feature-card').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={section} id="features" tabIndex={-1} aria-labelledby="forge-features-title" className="forge-features bg-paper py-24 sm:py-32">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <div className="forge-features-intro mb-16 flex flex-col items-start justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <h2 id="forge-features-title" className="text-3xl font-[450] text-ink-950 sm:text-4xl lg:text-5xl">
              Control what goes <br className="hidden sm:inline" />
              into every slide.
            </h2>
            <p className="mt-4 text-base text-pretty text-ink-500 sm:text-lg">
              See where the numbers came from and choose how to present them.
            </p>
          </div>
          <a href="#examples" className={buttonClasses({ size: 'lg', className: 'forge-view-examples shrink-0' })}>
            View examples
          </a>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-12 lg:gap-8">
          {projects.map((project) => (
            <article key={project.title} id={project.id} tabIndex={project.id ? -1 : undefined}
              className={`forge-feature-card relative h-[380px] sm:h-[450px] lg:h-[480px] ${project.isWide ? 'md:col-span-7' : 'md:col-span-5'}`}
              onPointerEnter={moveGlare} onPointerMove={moveGlare} onPointerLeave={leaveGlare} onPointerCancel={leaveGlare}>
              {project.id && <span id="story-refine" className="forge-anchor" tabIndex={-1} />}
              <div className={`forge-feature-panel relative flex h-full flex-col justify-between gap-5 overflow-hidden rounded-[2rem] ${project.bgColor}`}>
                <div className="mx-8 mt-8 flex shrink-0 flex-col gap-2 sm:mx-10 sm:mt-10">
                  <h3 className="text-2xl font-bold text-ink-950 sm:text-3xl">{project.title}</h3>
                  <div className="max-w-md text-sm leading-relaxed text-pretty text-ink-700 sm:text-base sm:leading-relaxed">
                    {project.description}
                  </div>
                </div>
                <div className={`mt-auto flex w-full items-start overflow-hidden ${project.isWide ? 'justify-end' : 'justify-center'}`}>
                  {showImages && <img src={project.image} alt={project.alt} loading="lazy" decoding="async"
                    width={project.isWide ? 1472 : 808} height={project.isWide ? 840 : 1132}
                    className={`object-cover object-top ${project.isWide
                      ? 'aspect-[2.15] w-4/5 lg:w-[73%]'
                      : 'aspect-[10/11] w-[54%] max-w-60'}`} />}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
