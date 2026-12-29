import { useLayoutEffect } from 'react';

export default function useShowcaseScroll(stage) {
  useLayoutEffect(() => {
    const element = stage.current;
    const motion = matchMedia('(min-width: 761px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    let start = 0;
    let travel = 1;
    let visible = true;

    function paint() {
      frame = 0;
      const progress = Math.max(0, Math.min(1, (scrollY - start) / travel));
      element.style.setProperty('--showcase-progress', progress.toFixed(4));
    }

    function measure() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (!motion.matches) {
        element.style.removeProperty('--showcase-progress');
        return;
      }
      // Measure the stationary stage so the same scroll position always yields the same angle.
      start = Math.max(0, scrollY + element.getBoundingClientRect().top - innerHeight * .72);
      travel = Math.max(240, Math.min(450, innerHeight * .42));
      paint();
    }

    function onScroll() {
      if (visible && motion.matches && !frame) frame = requestAnimationFrame(paint);
    }

    const intersection = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      onScroll();
    });
    const resize = window.ResizeObserver && new ResizeObserver(measure);
    intersection?.observe(element);
    resize?.observe(element.closest('.forge-hero'));
    motion.addEventListener('change', measure);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      intersection?.disconnect();
      resize?.disconnect();
      motion.removeEventListener('change', measure);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', onScroll);
      element.style.removeProperty('--showcase-progress');
    };
  }, [stage]);
}
