import { motion } from 'framer-motion';

export default function AboutSection() {
  return (
    <section aria-labelledby="about-title" className="border-y border-theme-subtle bg-theme-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-28 grid gap-10 lg:grid-cols-[2fr_1fr] lg:items-end">
        <motion.h2
          id="about-title"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.45 }}
          className="font-cricket-title text-[clamp(2.4rem,6vw,5rem)] leading-[0.95] text-theme-primary text-balance"
        >
          A scorecard tells you who won. A script makes people feel the over it turned.
        </motion.h2>
        <p className="text-base sm:text-lg leading-relaxed text-theme-secondary">
          Two engines share one job. The first gathers facts and keeps the source beside each one. The second turns them into three acts, under 1,000 words, with every breath marked for the mic.
        </p>
      </div>
    </section>
  );
}
