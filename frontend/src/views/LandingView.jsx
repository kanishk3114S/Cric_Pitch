import Navbar from '../components/Landing/Navbar';
import HeroSection from '../components/Landing/HeroSection';
import AboutSection from '../components/Landing/AboutSection';
import ServicesSection from '../components/Landing/ServicesSection';
import FeaturedMomentsSection from '../components/Landing/FeaturedMomentsSection';
import PhilosophySection from '../components/Landing/PhilosophySection';
import SiteFooter from '../components/layout/SiteFooter';
import useAuthStore from '../store/useAuthStore';
import useDraftStore from '../store/useDraftStore';

export default function LandingView({ onNavigate }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const setResearchDraft = useDraftStore((s) => s.setResearchDraft);

  const launch = () => onNavigate('hub');
  const openMoment = (moment) => {
    setResearchDraft({ topic: moment.topic, angles: moment.points.join('\n') });
    onNavigate('research');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar isAuthenticated={isAuthenticated} onLaunch={launch} />
      <main id="main" tabIndex={-1}>
        <HeroSection isAuthenticated={isAuthenticated} onLaunch={launch} />
        <AboutSection />
        <ServicesSection onSelectEngine={onNavigate} />
        <FeaturedMomentsSection onSelectMoment={openMoment} />
        <PhilosophySection />
      </main>
      <SiteFooter onNavigateLegal={onNavigate} />
    </div>
  );
}
