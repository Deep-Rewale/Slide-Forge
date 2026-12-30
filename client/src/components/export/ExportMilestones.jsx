import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check, ClipboardList, FileDown, Layers3 } from 'lucide-react';

const milestones = [
  { label: 'Review', Icon: ClipboardList },
  { label: 'Generate', Icon: Layers3 },
  { label: 'PowerPoint ready', Icon: FileDown },
];

// Lightswind Pro Fluid Horizontal Progress (step03): advancing track, a
// larger active node, and the spring-in check. Only confirmed milestones move it.
export default function ExportMilestones({ step }) {
  const reduced = useReducedMotion();
  return <ol className="sf-export-steps" aria-label="PowerPoint export milestones">
    {milestones.map(({ label, Icon }, index) => {
      const done = index < step || step === milestones.length - 1;
      return <li key={label} data-done={done || undefined} aria-current={index === step ? 'step' : undefined}>
        {index > 0 && <span className="sf-export-track" aria-hidden="true">
          <motion.span initial={false} animate={{ scaleX: index <= step ? 1 : 0 }}
            transition={{ duration: reduced ? 0 : .8, ease: 'easeInOut' }} />
        </span>}
        <motion.span className="sf-export-node" aria-hidden="true" initial={false}
          animate={{ scale: !reduced && index === step ? 1.13 : 1 }}
          transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 25 }}>
          <AnimatePresence initial={false}>
            {done ? <motion.span key="check" initial={reduced ? false : { scale: .35, rotate: -35, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 24 }}>
              <Check size={16} />
            </motion.span> : <motion.span key="icon" exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .12 }}>
              <Icon size={16} />
            </motion.span>}
          </AnimatePresence>
        </motion.span>
        <span>{label}{done && <span className="sr-only">, completed</span>}</span>
      </li>;
    })}
  </ol>;
}
