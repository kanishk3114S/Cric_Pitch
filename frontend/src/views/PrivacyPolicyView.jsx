import { motion } from 'framer-motion';
import { ArrowLeft, Shield, Lock, UserRound, Server, HardDrive, Mail } from 'lucide-react';
import { ThemeToggle } from '../context/ThemeContext';
import Button from '../components/ui/Button';

export default function PrivacyPolicyView({ onBack }) {
  return (
    <div className="min-h-screen bg-theme-app text-theme-primary flex flex-col justify-between transition-colors">
      
      {/* ── Top Header ── */}
      <header className="sticky top-0 z-30 bg-theme-header backdrop-blur-md border-b border-theme-subtle px-4 sm:px-6 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <Button
            variant="secondary"
            size="sm"
            icon={ArrowLeft}
            onClick={onBack}
            className="text-xs font-semibold uppercase tracking-wider"
          >
            Back to App
          </Button>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-theme-muted uppercase tracking-wider">
              Legal & Privacy
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* ── Content Body ── */}
      <main id="main" tabIndex={-1} className="max-w-4xl mx-auto w-full px-6 py-12 flex-1">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-8"
        >
          {/* Title Header */}
          <div className="border-b border-theme-subtle pb-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-ink-emerald text-xs font-mono font-bold uppercase tracking-wider mb-3">
              <Shield className="w-3.5 h-3.5" />
              <span>No user database</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-cricket-title tracking-wide text-theme-primary uppercase">
              Privacy Policy
            </h1>
            <p className="text-theme-muted text-xs font-mono mt-2">
              Last Updated: October 31, 2026 • Effective Date: October 31, 2026
            </p>
          </div>

          {/* Quick Summary Callout */}
          <div className="rounded-2xl border border-theme-medium bg-theme-card p-6 shadow-theme-card space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-theme-primary flex items-center gap-2">
              <Lock className="w-4 h-4 text-ink-red" />
              Summary
            </h2>
            <p className="text-sm text-theme-secondary leading-relaxed">
              You sign in with Google so your scripts can reach your own Google Docs. We keep <strong>no user database</strong> and never see your Google password.
              Your sign-in lives in one encrypted cookie in your browser. We do not use tracking cookies or advertising pixels.
            </p>
          </div>

          {/* Section 1: Information We Do NOT Collect */}
          <section className="space-y-3">
            <h2 className="text-lg font-cricket-title uppercase tracking-wide text-theme-primary flex items-center gap-2">
              <UserRound className="w-5 h-5 text-ink-emerald" />
              1. Information From Your Google Account
            </h2>
            <div className="text-sm text-theme-secondary space-y-2 leading-relaxed">
              <p>When you sign in, Google sends our server:</p>
              <ul className="list-disc pl-5 space-y-1">
                <li>Your name, email address, profile photo and Google account ID, used to show who is signed in and to keep your approvals separate from other people’s.</li>
                <li>If you allow it, an access token that reaches only the Google Docs CricScript AI created for you, used only to carry out the document steps you ask for. We cannot see anything else in your Drive. Every change to a document waits for your approval.</li>
              </ul>
              <p>These are encrypted into your session cookie. They are not saved in a database, shown to the AI model, or written to our logs. We never receive your Google password or payment details.</p>
            </div>
          </section>

          {/* Section 2: Data Processed During Generation */}
          <section className="space-y-3">
            <h2 className="text-lg font-cricket-title uppercase tracking-wide text-theme-primary flex items-center gap-2">
              <Server className="w-5 h-5 text-ink-red" />
              2. Data Processed During Generation Requests
            </h2>
            <div className="text-sm text-theme-secondary space-y-2 leading-relaxed">
              <p>
                When you initiate a research investigation or script synthesis, your request payload (cricket match topic, key focus points, and research preferences) is transmitted over encrypted TLS (HTTPS) to our backend:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-theme-muted">
                <li>
                  <strong>Tavily Search API:</strong> Used to search public cricket match scorecards, archives, and press conference quotes.
                </li>
                <li>
                  <strong>Google Gemini API:</strong> Used to analyze retrieved match facts and generate the 3-part Hinglish script.
                </li>
                <li>
                  <strong>Transient In-Memory Processing:</strong> Payloads are processed purely in-memory and streamed back to your browser. Your queries and scripts are not saved to a database. If you ask for a Google Docs step, the relevant document text is also read or written through Google’s APIs.
                </li>
              </ul>
            </div>
          </section>

          {/* Section 3: Browser Storage & Cookies */}
          <section className="space-y-3">
            <h2 className="text-lg font-cricket-title uppercase tracking-wide text-theme-primary flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-ink-amber" />
              3. Browser Storage & Cookies Inventory
            </h2>
            <div className="text-sm text-theme-secondary space-y-2 leading-relaxed">
              <ul className="list-disc pl-5 space-y-1">
                <li><strong>Session cookie:</strong> holds your encrypted sign-in. Scripts on the page cannot read it, and signing out removes it.</li>
                <li><strong>Sign-in cookie:</strong> protects the round trip to Google and is removed when you return.</li>
                <li><strong>Session storage:</strong> keeps your draft and results in this tab while you are at Google, then clears them.</li>
                <li><strong>Local storage:</strong> remembers whether you chose the dark or light theme.</li>
              </ul>
              <p>We do not set analytics or advertising cookies.</p>
            </div>
          </section>

          {/* Section 4: Data Protection Rights */}
          <section className="space-y-3">
            <h2 className="text-lg font-cricket-title uppercase tracking-wide text-theme-primary">
              4. Data Protection & Regulatory Compliance
            </h2>
            <p className="text-sm text-theme-secondary leading-relaxed">
              In accordance with the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act)</strong> of India, the <strong>General Data Protection Regulation (GDPR)</strong>, and international privacy standards:
            </p>
            <p className="text-sm text-theme-secondary leading-relaxed">
              We hold no stored profile to export or erase. Signing out removes the session cookie from your browser, and you can withdraw CricScript AI’s access at any time in your Google Account under third-party connections. Documents you saved stay in your own Google Drive. If you email us, we use your message only to reply.
            </p>
          </section>

          {/* Section 5: Operator Contact Information */}
          <section className="space-y-3 border-t border-theme-subtle pt-6">
            <h2 className="text-lg font-cricket-title uppercase tracking-wide text-theme-primary flex items-center gap-2">
              <Mail className="w-5 h-5 text-ink-red" />
              5. Operator & Contact Inquiries
            </h2>
            <p className="text-sm text-theme-secondary leading-relaxed">
              For any questions regarding this Privacy Policy or how we handle your data, please contact:
            </p>
            <div className="p-4 rounded-xl bg-theme-card border border-theme-subtle text-xs space-y-1 font-mono text-theme-muted">
              <p><span className="text-theme-primary font-semibold">Service Operator:</span> [Project Owner / Operating Entity Name]</p>
              <p><span className="text-theme-primary font-semibold">Support & Privacy Contact:</span> privacy@[your-domain].com</p>
              <p><span className="text-theme-primary font-semibold">Platform:</span> CricScript AI (https://cricscript-ai-backend.onrender.com)</p>
            </div>
          </section>
        </motion.div>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-theme-subtle py-6 px-6 text-center text-xs text-theme-muted">
        <p>CricScript AI. Research and scripts for cricket creators.</p>
      </footer>

    </div>
  );
}
