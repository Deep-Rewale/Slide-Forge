import { motion, useReducedMotion } from 'framer-motion';

/**
 * Scroll-triggered fade/rise used across the landing page.
 * Disabled entirely when the visitor prefers reduced motion.
 */
export default function Reveal({ children, delay = 0, y = 18, className = '' }) {
  const reduceMotion = useReducedMotion();

  if (reduceMotion) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-70px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
