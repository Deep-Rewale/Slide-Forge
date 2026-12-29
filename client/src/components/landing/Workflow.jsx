import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '../dashboard/Controls.jsx';
import { VideoSyncedStepsDemo } from '@/components/ui/demo';
import { workflow } from './landingContent.js';
import './workflow.css';

export default function Workflow() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const section = useRef(null);
  const seek = useRef(null);
  const selected = useRef(null);

  useEffect(() => {
    const root = section.current;
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    if (!window.IntersectionObserver || !motion.matches) return;

    const observer = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (motion.matches && !target.matches(':focus-within')) target.dataset.workflowEnter = '';
      }
    });
    const targets = [...root.querySelectorAll(
      '.forge-workflow-heading, .forge-workflow-caption, [data-slot="video-synced-steps"] li',
    )];
    if (!CSS.supports('(view-timeline-name: --workflow-demo) and (animation-range: cover 0% cover 60%)')) {
      targets.push(root.querySelector('[data-slot="video-step-media"]'));
    }
    targets.forEach(target => observer.observe(target));

    // Interaction and reduced motion should show the final position immediately.
    const finish = () => targets.forEach(target => { delete target.dataset.workflowEnter; });
    root.addEventListener('focusin', finish);
    motion.addEventListener('change', finish);
    return () => {
      observer.disconnect();
      root.removeEventListener('focusin', finish);
      motion.removeEventListener('change', finish);
      finish();
    };
  }, []);

  useEffect(() => {
    // A step button already sought the video. Only replay external navigation.
    if (selected.current !== hash) {
      const id = hash === '#story-edit' ? 'export' : hash.replace('#story-', '');
      const index = workflow.findIndex(step => step.id === id);
      if (index >= 0) seek.current?.(index);
      else if (hash === '#how-it-works' && selected.current?.startsWith('#story-')) seek.current?.(0);
    }
    selected.current = hash;
  }, [hash]);

  function selectStep(index) {
    const next = `#story-${workflow[index].id}`;
    if (hash === next) return;
    selected.current = next;
    navigate({ hash: next }, { preventScrollReset: true });
  }

  return (
    <section ref={section} className="forge-workflow forge-container" id="how-it-works" tabIndex={-1}
      onAnimationEnd={event => {
        if (event.animationName === 'forge-workflow-enter') delete event.target.dataset.workflowEnter;
      }}
      aria-labelledby="forge-workflow-title">
      {[...workflow, { id: 'edit' }].map(({ id }) => <span key={id} className="forge-anchor" id={`story-${id}`} />)}
      <div className="forge-workflow-heading">
        <h2 id="forge-workflow-title">From files to presentations.</h2>
        <p>Four simple steps to turn your content into an editable PowerPoint presentation.</p>
      </div>
      <VideoSyncedStepsDemo seekRef={seek} onStepSelect={selectStep} />
      <div className="forge-workflow-caption">
        <small>This demo uses a prepared outline to illustrate AI planning.</small>
        <a href="#source-verification" className="forge-button">See source verification <Icon name="arrow" size={16} /></a>
      </div>
    </section>
  );
}
