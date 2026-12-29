import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function createPageScroller() {
  return new Lenis({
    autoRaf: true,
    lerp: .12,
    smoothWheel: true,
    syncTouch: false,
    allowNestedScroll: true,
    prevent: node => node.matches('dialog, textarea, select, input[type="range"]'),
    stopInertiaOnNavigate: true,
    virtualScroll: ({ deltaX, deltaY }) => Math.abs(deltaY) > Math.abs(deltaX),
  });
}
