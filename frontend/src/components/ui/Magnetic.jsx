import { motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';

const SPRING = { stiffness: 260, damping: 18, mass: 0.6 };

/** Pulls its child slightly towards a mouse pointer. Touch and keyboard are unaffected. */
export default function Magnetic({ children, strength = 0.22, className = '' }) {
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, SPRING);
  const sy = useSpring(y, SPRING);

  const onMove = (e) => {
    if (reduceMotion || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    x.set((e.clientX - box.left - box.width / 2) * strength);
    y.set((e.clientY - box.top - box.height / 2) * strength);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <div onPointerMove={onMove} onPointerLeave={reset} className={className}>
      <motion.div style={{ x: sx, y: sy }} className="flex">{children}</motion.div>
    </div>
  );
}
