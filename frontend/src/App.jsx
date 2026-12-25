import { useEffect, useState } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import LandingView from './views/LandingView';
import EngineHubView from './views/EngineHubView';
import ResearchWorkspaceView from './views/ResearchWorkspaceView';
import ScriptWorkspaceView from './views/ScriptWorkspaceView';
import PrivacyPolicyView from './views/PrivacyPolicyView';
import TermsView from './views/TermsView';
import NotFoundView from './views/NotFoundView';
import SignInGate from './components/auth/SignInGate';
import AuthNotice from './components/auth/AuthNotice';
import useAuthStore from './store/useAuthStore';
import { readAuthError } from './utils/authErrors';
import { getPathFromView, getViewFromPath, resolveAccess } from './utils/routing';

const TITLES = {
  landing: 'CricScript AI — Cinematic Cricket Research & Scriptwriting Studio',
  hub: 'Studio — CricScript AI',
  research: 'Research Desk — CricScript AI',
  script: 'Script Studio — CricScript AI',
  privacy: 'Privacy Policy — CricScript AI',
  terms: 'Terms — CricScript AI',
  404: 'Page not found — CricScript AI',
};

export default function App() {
  const [currentView, setCurrentView] = useState(() => getViewFromPath(window.location.pathname));
  const isCheckingAuth = useAuthStore((s) => s.isCheckingAuth);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const access = resolveAccess(currentView, { isCheckingAuth, isAuthenticated });

  useEffect(() => {
    const { hydrate, setAuthError } = useAuthStore.getState();
    const message = readAuthError(window.location.search);
    if (message) {
      setAuthError(message);
      window.history.replaceState(null, '', window.location.pathname);
    }
    hydrate();
  }, []);

  useEffect(() => {
    const handlePopState = () => setCurrentView(getViewFromPath(window.location.pathname));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    document.title = TITLES[currentView];
  }, [currentView]);

  const navigateTo = (view) => {
    const targetPath = getPathFromView(view);
    if (window.location.pathname !== targetPath) window.history.pushState(null, '', targetPath);
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const goHome = () => navigateTo('landing');
  const goHub = () => navigateTo('hub');

  const renderView = () => {
    if (access !== 'view') return <SignInGate view={currentView} isChecking={access === 'checking'} onBack={goHome} />;
    switch (currentView) {
      case 'landing':
        return <LandingView onNavigate={navigateTo} />;
      case 'hub':
        return <EngineHubView onBack={goHome} onSelectEngine={navigateTo} onNavigateLegal={navigateTo} onSignedOut={goHome} />;
      case 'research':
        return <ResearchWorkspaceView onBack={goHub} onNavigateLegal={navigateTo} onSignedOut={goHome} />;
      case 'script':
        return <ScriptWorkspaceView onBack={goHub} onNavigateLegal={navigateTo} onSignedOut={goHome} />;
      case 'privacy':
        return <PrivacyPolicyView onBack={goHome} />;
      case 'terms':
        return <TermsView onBack={goHome} />;
      default:
        return <NotFoundView onGoHome={goHome} />;
    }
  };

  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <a href="#main" className="skip-link">Skip to main content</a>
        <div className="min-h-screen bg-theme-app text-theme-primary selection:bg-brand selection:text-white transition-colors">
          <motion.div
            key={access === 'view' ? currentView : `gate-${currentView}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.18 }}
          >
            {renderView()}
          </motion.div>
        </div>
        {access !== 'gate' && <AuthNotice />}
      </MotionConfig>
    </ThemeProvider>
  );
}
