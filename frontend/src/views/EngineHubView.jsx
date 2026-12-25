import { motion } from 'framer-motion';
import EngineCard from '../components/EngineCard';
import StudioHeader from '../components/layout/StudioHeader';
import SiteFooter from '../components/layout/SiteFooter';
import { ENGINES } from '../data/engines';
import useAuthStore from '../store/useAuthStore';
import useResearchStore from '../store/useResearchStore';

export default function EngineHubView({ onBack, onSelectEngine, onNavigateLegal, onSignedOut }) {
  const firstName = useAuthStore((s) => s.user?.name?.split(' ')[0]);
  const dossierTopic = useResearchStore((s) => s.dossier?.topic);

  return (
    <div className="min-h-screen flex flex-col">
      <StudioHeader title="Studio" backLabel="Back to home" onBack={onBack} redirectTo="/hub" onSignedOut={onSignedOut} />
      <main id="main" tabIndex={-1} className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <h1 className="font-cricket-title text-[clamp(2.6rem,7vw*var(--ui-scale),5rem)] leading-[0.95]">
          {firstName ? `${firstName}, what are we making?` : 'What are we making?'}
        </h1>
        <p className="mt-3 max-w-2xl text-base sm:text-lg leading-relaxed text-theme-secondary">
          {dossierTopic
            ? `Your dossier on “${dossierTopic}” is ready. Take it into the Script Studio, or start something new.`
            : 'Start with research if you need the facts, or go straight to a script if you already know the story.'}
        </p>
        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {ENGINES.map((engine, i) => (
            <motion.div key={engine.key} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: i * 0.08 }}>
              <EngineCard engine={engine} onSelect={() => onSelectEngine(engine.key)} />
            </motion.div>
          ))}
        </div>
      </main>
      <SiteFooter onNavigateLegal={onNavigateLegal} />
    </div>
  );
}
