// Adapted from Lightswind Glass Folder and Interactive Card (MIT; see LICENSE).
import { useRef } from 'react';
import { motion, useMotionValue, useTransform } from 'framer-motion';

const ease = [0.22, 1, 0.36, 1];
const hover = { duration: 0.18, ease };

export function GlassFolder({ children, icon, reduced }) {
  const animate = (open) => reduced ? undefined : { closed: { rotateX: 0, y: 0 }, open };

  return <motion.div className="db-folder" initial={false} animate="closed" whileHover={reduced ? undefined : 'open'}
    aria-hidden="true">
    <span className="db-folder-back" />
    <motion.span className="db-folder-layer" variants={animate({ rotateX: -6 })} transition={hover} />
    <motion.span className="db-folder-layer" variants={animate({ rotateX: -12 })} transition={hover} />
    <motion.span className="db-folder-layer" variants={animate({ rotateX: -17 })} transition={hover} />
    {children && <motion.div className="db-folder-sheet" variants={animate({ rotateX: -2, y: '-17%' })}
      transition={hover}>{children}</motion.div>}
    <motion.span className="db-folder-front" variants={animate({ rotateX: -24, y: 2 })} transition={hover}>
      {icon}
    </motion.span>
  </motion.div>;
}

export function InteractiveCard({ children, reduced }) {
  const card = useRef(null);
  const x = useMotionValue(0.5);
  const y = useMotionValue(0.5);
  const rotateX = useTransform(y, [0, 1], [1.25, -1.25]);
  const rotateY = useTransform(x, [0, 1], [-1.25, 1.25]);

  function move(event) {
    if (reduced || event.pointerType !== 'mouse') return;
    const { left, top, width, height } = card.current.getBoundingClientRect();
    x.set((event.clientX - left) / width);
    y.set((event.clientY - top) / height);
  }

  return <motion.div ref={card} className="db-interactive-card" onPointerMove={move}
    onPointerLeave={() => { x.set(0.5); y.set(0.5); }}>
    <motion.div className="db-interactive-face" style={reduced ? undefined : { rotateX, rotateY }}
      whileHover={reduced ? undefined : { y: -2 }} transition={hover}>
      {children}
    </motion.div>
  </motion.div>;
}
