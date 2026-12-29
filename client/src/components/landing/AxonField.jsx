import { useEffect, useRef } from 'react';

export default function AxonField() {
  const canvas = useRef(null);
  useEffect(() => {
    const field = canvas.current;
    const section = field.parentElement;
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)');
    let active = true;
    let visible = !window.IntersectionObserver;
    let renderer;
    let requested = false;
    let frame;
    let last = 0;

    function draw(now) {
      if (!active || !visible || document.hidden || !preference.matches) {
        frame = undefined;
        return;
      }
      renderer.draw(now, last ? Math.min((now - last) / 1000, .05) : 1 / 60);
      if (!field.dataset.rendered) field.dataset.rendered = 'true';
      last = now;
      frame = requestAnimationFrame(draw);
    }

    async function update() {
      if (!active) return;
      if (!visible || document.hidden || !preference.matches) {
        cancelAnimationFrame(frame);
        frame = undefined;
        last = 0;
        renderer?.leave();
        if (!preference.matches) delete field.dataset.rendered;
        return;
      }
      if (!requested) {
        requested = true;
        try {
          const { createAxonField } = await import('./axonRenderer.js');
          if (!active) return;
          renderer = createAxonField(field);
          resize();
        } catch {
          // The static layer underneath also covers unavailable WebGL.
        }
      }
      if (active && renderer && visible && !document.hidden && preference.matches && frame === undefined) {
        frame = requestAnimationFrame(draw);
      }
    }

    function resize() {
      renderer?.resize(field.clientWidth, field.clientHeight);
    }

    function move(event) {
      if (!renderer || frame === undefined) return;
      const rect = field.getBoundingClientRect();
      renderer.move(event.clientX - rect.left, event.clientY - rect.top, performance.now());
    }

    const leave = () => renderer?.leave();
    function lost() {
      cancelAnimationFrame(frame);
      frame = undefined;
      delete field.dataset.rendered;
      renderer?.dispose();
      renderer = null;
    }

    const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const size = window.ResizeObserver && new ResizeObserver(resize);
    observer?.observe(section);
    size?.observe(section);
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('resize', resize, { passive: true });
    section.addEventListener('pointermove', move, { passive: true });
    section.addEventListener('pointerdown', move, { passive: true });
    section.addEventListener('pointerleave', leave);
    section.addEventListener('pointercancel', leave);
    field.addEventListener('webglcontextlost', lost);
    update();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      size?.disconnect();
      renderer?.dispose();
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('resize', resize);
      section.removeEventListener('pointermove', move);
      section.removeEventListener('pointerdown', move);
      section.removeEventListener('pointerleave', leave);
      section.removeEventListener('pointercancel', leave);
      field.removeEventListener('webglcontextlost', lost);
    };
  }, []);
  return <canvas className="forge-axon-field" ref={canvas} aria-hidden="true" />;
}
