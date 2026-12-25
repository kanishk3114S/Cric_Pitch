export default function SiteFooter({ onNavigateLegal }) {
  const link = 'inline-flex items-center min-h-11 px-2 hover:text-theme-primary underline-offset-4 hover:underline transition-colors cursor-pointer';
  return (
    <footer className="mt-auto border-t border-theme-subtle">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-theme-muted">
        <p className="text-center sm:text-left">CricScript AI. Research and scripts for cricket creators.</p>
        <nav aria-label="Legal" className="flex items-center gap-2">
          <button type="button" className={link} onClick={() => onNavigateLegal?.('privacy')}>Privacy policy</button>
          <button type="button" className={link} onClick={() => onNavigateLegal?.('terms')}>Terms</button>
        </nav>
      </div>
    </footer>
  );
}
