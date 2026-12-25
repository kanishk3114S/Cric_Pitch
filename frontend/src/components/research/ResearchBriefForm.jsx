import { Search } from 'lucide-react';
import Button from '../ui/Button';
import DocsPromptHints from '../DocsPromptHints';
import useDraftStore from '../../store/useDraftStore';
import { FIELD, LABEL } from '../../utils/formStyles';

// Plain-language Google Docs instructions appended to the angles box by the hint pills.
const DOCS_HINTS = [
  { label: 'Save to a new doc', text: 'Save the final dossier to a new Google Doc' },
  { label: 'Add to a saved doc', text: 'Append the new findings to my existing CricScript Google Doc on this topic' },
  { label: 'Read a saved dossier', text: 'Read my CricScript research from Google Docs first' },
];

const splitLines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export default function ResearchBriefForm({ onSubmit, isLoading, elapsedSeconds }) {
  const { topic, angles, length, includeMedia } = useDraftStore((s) => s.research);
  const setDraft = useDraftStore((s) => s.setResearchDraft);

  const lines = splitLines(angles);
  const toggleHint = ({ text }) =>
    setDraft({ angles: (lines.includes(text) ? lines.filter((l) => l !== text) : [...lines, text]).join('\n') });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      aria-labelledby="research-brief-title"
      className="rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card p-5 sm:p-6 space-y-6"
    >
      <h2 id="research-brief-title" className="font-cricket-title text-3xl leading-none">Your brief</h2>

      <div>
        <label htmlFor="research-topic" className={LABEL}>Match, over or player</label>
        <input id="research-topic" type="text" required value={topic} onChange={(e) => setDraft({ topic: e.target.value })} placeholder="2019 World Cup final, the Stokes overthrow" className={`${FIELD} h-12`} />
      </div>

      <div>
        <label htmlFor="research-angles" className={LABEL}>What should it look into?</label>
        <p id="research-angles-help" className="mb-2 text-sm text-theme-muted">One angle per line, up to five.</p>
        <textarea id="research-angles" aria-describedby="research-angles-help" rows={4} value={angles} onChange={(e) => setDraft({ angles: e.target.value })} placeholder={'Pitch wear and reverse swing\nThe umpiring call in the last over'} className={`${FIELD} py-3 leading-relaxed resize-y`} />
        <DocsPromptHints className="mt-4" hints={DOCS_HINTS} isActive={(t) => lines.includes(t)} onToggle={toggleHint} redirectTo="/research" disabled={isLoading} />
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="research-length" className={LABEL}>Length</label>
          <output htmlFor="research-length" className="text-sm font-bold tabular-nums text-ink-emerald">{length} words</output>
        </div>
        <input id="research-length" type="range" min="100" max="1000" step="50" value={length} onChange={(e) => setDraft({ length: Number(e.target.value) })} className="w-full h-11 accent-emerald-600 cursor-pointer" />
      </div>

      <label className="flex items-center justify-between gap-4 min-h-11 cursor-pointer">
        <span>
          <span className="block text-sm font-semibold text-theme-primary">Photos and links</span>
          <span className="block text-sm text-theme-muted">Turn off for a faster, text-only dossier.</span>
        </span>
        <span className="relative shrink-0">
          <input type="checkbox" role="switch" checked={includeMedia} onChange={(e) => setDraft({ includeMedia: e.target.checked })} className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          <span className="block w-12 h-7 rounded-full bg-theme-strong peer-checked:bg-emerald-600 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink-docs transition-colors" />
          <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow peer-checked:translate-x-5 transition-transform" />
        </span>
      </label>

      <Button type="submit" variant="emerald" size="xl" isLoading={isLoading} icon={Search} className="w-full">
        {isLoading ? `Investigating, ${elapsedSeconds}s` : 'Start research'}
      </Button>
    </form>
  );
}
