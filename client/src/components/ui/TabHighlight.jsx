import { motion, useReducedMotion } from 'framer-motion';

/** The active tab owns the indicator, so it follows wrapped and scrollable tab bars. */
export default function TabHighlight({ group }) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.span aria-hidden="true" className="studio-tab-highlight" layoutId={group} initial={false}
      transition={{ duration: reducedMotion ? 0 : .19, ease: [.2, .8, .2, 1] }} />
  );
}
