import { motion } from 'framer-motion';
import MatteImage from '../ui/MatteImage';

const STEPS = [
  { title: 'Research with receipts', text: 'Facts come from live searches, and the dossier lists the articles they came from so you can check them before you record.' },
  { title: 'Write for the ear', text: 'Short lines, Hinglish phrasing and marked pauses. The script is built to be spoken, not read.' },
  { title: 'Approve every save', text: 'Ask for your script in Google Docs and you see exactly what will be written first. Nothing changes until you say yes.' },
];

export default function PhilosophySection() {
  return (
    <section id="method" aria-labelledby="method-title" className="scroll-mt-16 relative overflow-hidden border-t border-theme-subtle bg-theme-card">
      <MatteImage src="/images/cricket/stadium-modi.jpg" position="50% 60%" fade={['left']} className="left-[45%] hidden lg:block" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
        <h2 id="method-title" className="font-cricket-title text-[clamp(2.4rem,6vw,4.5rem)] leading-none max-w-2xl">From archive to microphone</h2>
        <ol className="mt-12 max-w-xl space-y-10">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="grid grid-cols-[3.5rem_1fr] gap-4"
            >
              <span className="font-cricket-title text-5xl leading-none text-ink-red" aria-hidden="true">{i + 1}</span>
              <div>
                <h3 className="text-xl font-bold text-theme-primary">{s.title}</h3>
                <p className="mt-2 text-base leading-relaxed text-theme-secondary">{s.text}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
