import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

const SPRING = { stiffness: 220, damping: 22 };

/** Leans towards a mouse pointer, with a light that follows it. */
export default function TiltCard({ children, max = 6, glow = 'rgb(255 255 255 / 0.12)', className = '' }) {
  const reduceMotion = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const lit = useMotionValue(0);
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), SPRING);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), SPRING);
  const opacity = useSpring(lit, SPRING);
  const gx = useTransform(px, (v) => `${v * 100}%`);
  const gy = useTransform(py, (v) => `${v * 100}%`);
  const background = useMotionTemplate`radial-gradient(26rem circle at ${gx} ${gy}, ${glow}, transparent 70%)`;

  const onMove = (e) => {
    if (reduceMotion || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - box.left) / box.width);
    py.set((e.clientY - box.top) / box.height);
    lit.set(1);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
    lit.set(0);
  };

  return (
    <div onPointerMove={onMove} onPointerLeave={reset} className={`perspective-[1200px] ${className}`}>
      <motion.div style={{ rotateX, rotateY }} className="relative h-full">
        {children}
        <motion.div aria-hidden="true" style={{ opacity, background }} className="absolute inset-0 rounded-3xl pointer-events-none" />
      </motion.div>
    </div>
  );
}
