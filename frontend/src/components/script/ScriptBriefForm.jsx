import { useState } from 'react';
import { FileInput, PenLine, Plus, X } from 'lucide-react';
import Button from '../ui/Button';
import DocsPromptHints from '../DocsPromptHints';
import useDraftStore from '../../store/useDraftStore';
import { FIELD, LABEL } from '../../utils/formStyles';

// Backend accepts at most 10 key points (Google Docs hints count as points).
export const MAX_KEY_POINTS = 10;

// Plain-language Google Docs instructions added as key points by the hint pills.
const DOCS_HINTS = [
  { label: 'Save to a new doc', text: 'Save the final script to a new Google Doc' },
  { label: 'Add to a saved doc', text: 'Append this script to my existing CricScript Google Doc on this topic' },
  { label: 'Use a saved dossier', text: 'Use my CricScript research from Google Docs' },
];

export default function ScriptBriefForm({ onSubmit, isLoading, elapsedSeconds, dossierTopic, onImportDossier }) {
  const { topic, points } = useDraftStore((s) => s.script);
  const setDraft = useDraftStore((s) => s.setScriptDraft);
  const [newPoint, setNewPoint] = useState('');
  const isFull = points.length >= MAX_KEY_POINTS;

  const addPoint = () => {
    const text = newPoint.trim();
    if (!text || isFull) return;
    if (!points.includes(text)) setDraft({ points: [...points, text] });
    setNewPoint('');
  };

  const toggleHint = ({ text }) => {
    if (points.includes(text)) setDraft({ points: points.filter((p) => p !== text) });
    else if (!isFull) setDraft({ points: [...points, text] });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      aria-labelledby="script-brief-title"
      className="rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card p-5 sm:p-6 space-y-6"
    >
      <h2 id="script-brief-title" className="font-cricket-title text-3xl leading-none">Your brief</h2>

      {dossierTopic && (
        <button type="button" onClick={onImportDossier} className="w-full flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-left cursor-pointer hover:bg-emerald-500/15 transition-colors">
          <FileInput className="w-5 h-5 shrink-0 text-ink-emerald" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-theme-primary">Use your research dossier</span>
            <span className="block text-sm text-theme-secondary truncate">{dossierTopic}</span>
          </span>
        </button>
      )}

      <div>
        <label htmlFor="script-topic" className={LABEL}>What is the story?</label>
        <input id="script-topic" type="text" required value={topic} onChange={(e) => setDraft({ topic: e.target.value })} placeholder="Kohli’s 82 not out in Melbourne" className={`${FIELD} h-12`} />
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="script-point" className={LABEL}>Moments to include</label>
          <span className="text-sm tabular-nums text-theme-muted">{points.length} of {MAX_KEY_POINTS}</span>
        </div>
        <div className="flex gap-2">
          <input
            id="script-point"
            type="text"
            value={newPoint}
            onChange={(e) => setNewPoint(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              addPoint();
            }}
            placeholder="That straight six off Rauf"
            className={`${FIELD} h-12 min-w-0`}
          />
          <Button variant="secondary" icon={Plus} onClick={addPoint} disabled={isFull || !newPoint.trim()} className="h-12 shrink-0">Add</Button>
        </div>
        {points.length > 0 && (
          <ol className="mt-3 divide-y divide-theme-subtle rounded-xl border border-theme-medium">
            {points.map((point, i) => (
              <li key={point} className="flex items-start gap-3 pl-3.5">
                <span className="py-2.5 text-sm font-bold tabular-nums text-ink-amber">{i + 1}</span>
                <span className="flex-1 min-w-0 py-2.5 text-sm leading-relaxed text-theme-primary break-words">{point}</span>
                <button type="button" onClick={() => setDraft({ points: points.filter((p) => p !== point) })} aria-label={`Remove: ${point}`} className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-theme-muted hover:text-ink-red cursor-pointer">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
        )}
        <DocsPromptHints className="mt-4" hints={DOCS_HINTS} isActive={(t) => points.includes(t)} onToggle={toggleHint} redirectTo="/script" disabled={isLoading} />
      </div>

      <Button type="submit" variant="amber" size="xl" isLoading={isLoading} icon={PenLine} className="w-full">
        {isLoading ? `Writing, ${elapsedSeconds}s` : 'Write the script'}
      </Button>
    </form>
  );
}
