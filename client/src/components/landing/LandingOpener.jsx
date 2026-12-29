import { useLayoutEffect, useRef, useState } from 'react';
import './opener.css';

const openingKey = 'slideforge:opening-seen';
const leadTime = 1670;
const holdTime = 380;
const assemblyTime = 2600;
const revealTime = 1430;
const shineStart = 2340;
const shineEnd = 4540;
const assetTimeout = 6500;
let seen = false;

const clamp = (value) => Math.max(0, Math.min(1, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const ring = Array.from({ length: 96 }, (_, index) => {
  const angle = index / 96 * Math.PI * 2 - Math.PI / 2;
  return [Math.cos(angle), Math.sin(angle)];
});

export function shouldShowOpening() {
  if (seen || document.hidden || window.location.hash || window.scrollY > 0 ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return false;
  try {
    return sessionStorage.getItem(openingKey) !== 'true';
  } catch {
    return true;
  }
}

function rememberOpening() {
  seen = true;
  try {
    sessionStorage.setItem(openingKey, 'true');
  } catch {
    // The in-memory flag also covers navigation inside the SPA.
  }
}

function buildPoints() {
  let seed = 67;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return Array.from({ length: 3072 }, (_, index) => {
    const [x, y] = ring[index % ring.length];
    const rimX = 720 + (random() - random()) * 650;
    const rimY = -254 + 445 * Math.sqrt(Math.max(0, 1 - ((rimX - 720) / 614) ** 2));
    const scatter = random() * random();
    return {
      x, y, rimX, rimY: rimY + (random() - .34) * (26 + 175 * scatter),
      delay: random() * .42, curl: (random() - .5) * 270,
      radius: .62 + random() ** 3 * 1.65, light: random(), dust: scatter > .6,
    };
  });
}

function drawAssembly(context, points, view, time) {
  const { width, height, scale, left, top, ringRadius } = view;
  const cx = width / 2;
  const cy = height / 2;
  const topInView = top - scrollY;
  context.clearRect(0, 0, width, height);
  const sweep = clamp((time - shineStart) / (shineEnd - shineStart));
  const shine = 2.8 - (1 - (1 - sweep) ** 2) * 7.4;
  const flight = time / assemblyTime;
  for (const point of points) {
    const step = clamp((flight - point.delay) / (1 - point.delay));
    const eased = step * step * (3 - 2 * step);
    const arc = Math.sin(eased * Math.PI);
    const endX = left + point.rimX * scale;
    const endY = topInView + point.rimY * scale;
    const x = mix(cx + point.x * ringRadius, endX, eased) + arc * point.curl;
    const y = mix(cy + point.y * ringRadius, endY, eased) - arc * (34 + point.light * 82);
    const band = sweep > 0 && sweep < 1
      ? Math.exp(-((shine - ((1 - x / width) * 3.2 - y / height * 6)) ** 2) * 5)
      : 0;
    const landing = .92 * (1 - clamp((time - revealTime) / 1560));
    const alpha = Math.min(1, (step > 0 ? .16 + point.light * .66 : .09) * landing + band * .57);
    context.globalAlpha = alpha * (point.dust ? .5 : 1);
    context.fillStyle = band > .35 || point.light > .85 ? '#aaa' : point.light > .3 ? '#777' : '#555';
    context.fillRect(x, y, point.radius + band, point.radius + band);
  }
  context.globalAlpha = 1;
}

export default function LandingOpener({ onReveal, onFinish }) {
  const [progress, setProgress] = useState(1);
  const [assetsReady, setAssetsReady] = useState(false);
  const [stage, setStage] = useState('waiting');
  const canvas = useRef(null);
  const dialog = useRef(null);
  const dismiss = useRef(null);

  useLayoutEffect(() => {
    const modal = dialog.current;
    const sheet = canvas.current;
    const target = document.querySelector('.forge-hero .sample-stack');
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let active = true;
    let revealed = false;
    let frame;
    let timeout;
    let readyParts = 1; // The route and critical CSS are mounted.
    let hundredAt;
    let assembling = false;
    let previous = 1;
    let view;
    let context;

    function end(skipped = false, focus = false) {
      if (!active) return;
      active = false;
      rememberOpening();
      modal.close?.();
      if (!revealed) onReveal(skipped, focus);
      onFinish();
    }

    dismiss.current = () => end(true, true);
    try {
      context = sheet.getContext('2d');
    } catch {
      // The hero can show directly without canvas.
    }
    if (!context || !target || !modal.showModal || !document.fonts || preference.matches) {
      end(true);
      return undefined;
    }

    modal.showModal();
    const points = buildPoints();
    const started = performance.now();

    function measure() {
      const width = sheet.clientWidth;
      const height = sheet.clientHeight;
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      sheet.width = Math.round(width * ratio);
      sheet.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const bounds = target.getBoundingClientRect();
      const scale = bounds.width / 1440;
      view = {
        width, height, scale, top: bounds.top + scrollY + bounds.height * .24,
        left: bounds.left,
        ringRadius: Math.min(92, width * .26),
      };
    }

    const typography = getComputedStyle(modal);
    const fonts = [`750 48px ${typography.getPropertyValue('--font-display')}`, `400 34px ${typography.getPropertyValue('--font-mono')}`];
    const assets = [
      target.querySelector('img').decode(),
      ...fonts.map(async (font) => {
        const faces = await document.fonts.load(font);
        if (!faces.length || faces.some((face) => face.status !== 'loaded')) throw new Error('Font unavailable');
      }),
    ];
    const totalParts = readyParts + assets.length;
    for (const asset of assets) {
      asset.then(() => {
        if (active && ++readyParts === totalParts) setAssetsReady(true);
      }, () => end(true));
    }

    function tick(now) {
      if (!active) return;
      if (hundredAt === undefined) {
        const paced = 1 + Math.floor(98 * clamp((now - started) / leadTime));
        const value = readyParts === totalParts && now - started >= leadTime ? 100
          : Math.min(paced, Math.floor(100 * readyParts / totalParts), 99);
        if (value !== previous) {
          previous = value;
          setProgress(value);
        }
        if (value === 100) {
          hundredAt = now;
          clearTimeout(timeout);
        }
      } else {
        const time = now - hundredAt - holdTime;
        if (time >= 0) {
          if (!assembling) {
            assembling = true;
            setStage('assembling');
          }
          drawAssembly(context, points, view, time);
          if (time >= revealTime && !revealed) {
            revealed = true;
            rememberOpening();
            modal.close();
            setStage('revealed');
            onReveal(false);
          }
          if (time > shineEnd) {
            end();
            return;
          }
        }
      }
      frame = requestAnimationFrame(tick);
    }

    const stopOnPreference = () => { if (preference.matches) end(true); };
    const stopOnHidden = () => { if (document.hidden) end(true); };
    const stopOnNavigation = () => end(true);
    measure();
    frame = requestAnimationFrame(tick);
    timeout = window.setTimeout(() => end(true), assetTimeout);
    window.addEventListener('resize', measure, { passive: true });
    window.addEventListener('hashchange', stopOnNavigation);
    document.addEventListener('visibilitychange', stopOnHidden);
    preference.addEventListener('change', stopOnPreference);
    return () => {
      active = false;
      modal.close();
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      window.removeEventListener('resize', measure);
      window.removeEventListener('hashchange', stopOnNavigation);
      document.removeEventListener('visibilitychange', stopOnHidden);
      preference.removeEventListener('change', stopOnPreference);
    };
  }, [onFinish, onReveal]);

  return (
    <>
      <div className="forge-opener-stage" data-stage={stage} aria-hidden="true">
        <div className="forge-opener-curtain" />
        <canvas ref={canvas} />
      </div>
      <dialog className="forge-opener-controls" ref={dialog} data-stage={stage} aria-label="SlideForge opening"
        onCancel={(event) => { event.preventDefault(); dismiss.current?.(); }}>
        <p className="forge-opener-brand">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M3 4h18l-5 5H3zm0 6h12l-5 5H3zm0 6h6l-5 5H3z" /></svg>
          SlideForge
        </p>
        <div className="forge-opener-counter" role="progressbar" aria-label="Opening sequence"
          aria-valuemin={1} aria-valuemax={100} aria-valuenow={progress}>
          <svg viewBox="-110 -110 220 220" aria-hidden="true">
            {ring.map(([x, y], index) => (
              <circle key={index} cx={x * 92} cy={y * 92} r="1.6" data-lit={index / ring.length < progress / 100} />
            ))}
          </svg>
          <span className="forge-opener-number">{String(progress).padStart(3, '0')}<small>%</small></span>
          <span className="forge-opener-label">Opening sequence</span>
        </div>
        <p className="forge-opener-status">{assetsReady ? 'Hero assets ready' : 'Preparing hero assets'}</p>
        <button className="forge-opener-skip" type="button" onClick={() => dismiss.current?.()}>Skip intro <span aria-hidden="true">↗</span></button>
      </dialog>
    </>
  );
}
