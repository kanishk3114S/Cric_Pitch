import { motion } from 'framer-motion';
import EngineCard from '../EngineCard';
import TiltCard from '../ui/TiltCard';
import { ENGINES } from '../../data/engines';

export default function ServicesSection({ onSelectEngine }) {
  return (
    <section id="engines" aria-labelledby="engines-title" className="scroll-mt-16 max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
      <h2 id="engines-title" className="font-cricket-title text-[clamp(2.4rem,6vw*var(--ui-scale),4.5rem)] leading-none">Two engines, one story</h2>
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        {ENGINES.map((engine, i) => (
          <motion.div
            key={engine.key}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.4, delay: i * 0.1 }}
          >
            <TiltCard className="h-full">
              <EngineCard engine={engine} onSelect={() => onSelectEngine(engine.key)} />
            </TiltCard>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
