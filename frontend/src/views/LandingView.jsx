import Navbar from '../components/Landing/Navbar';
import HeroSection from '../components/Landing/HeroSection';
import AboutSection from '../components/Landing/AboutSection';
import OverSection from '../components/Landing/OverSection';
import ServicesSection from '../components/Landing/ServicesSection';
import FeaturedMomentsSection from '../components/Landing/FeaturedMomentsSection';
import PhilosophySection from '../components/Landing/PhilosophySection';
import FinaleSection from '../components/Landing/FinaleSection';
import SiteFooter from '../components/layout/SiteFooter';
import useAuthStore from '../store/useAuthStore';
import useDraftStore from '../store/useDraftStore';
import { SCRIPT_PRESETS } from '../data/presets';

const [KOHLI_MCG] = SCRIPT_PRESETS;

export default function LandingView({ onNavigate }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setResearchDraft = useDraftStore((s) => s.setResearchDraft);

  const setScriptDraft = useDraftStore((s) => s.setScriptDraft);

  const launch = () => onNavigate('hub');
  const openMoment = (moment) => {
    setResearchDraft({ topic: moment.topic, angles: moment.points.join('\n') });
    onNavigate('research');
  };

  const writeOver = () => {
    setScriptDraft({ topic: KOHLI_MCG.topic, points: KOHLI_MCG.points });
    onNavigate('script');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar isAuthenticated={isAuthenticated} onLaunch={launch} />
      <main id="main" tabIndex={-1}>
        <HeroSection isAuthenticated={isAuthenticated} onLaunch={launch} />
        <AboutSection />
        <OverSection onWriteScript={writeOver} />
        <ServicesSection onSelectEngine={onNavigate} />
        <FeaturedMomentsSection onSelectMoment={openMoment} />
        <PhilosophySection />
        <FinaleSection isAuthenticated={isAuthenticated} onLaunch={launch} />
      </main>
      <SiteFooter onNavigateLegal={onNavigate} />
    </div>
  );
}
