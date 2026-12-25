import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import Button from '../components/ui/Button';
import Disclosure from '../components/ui/Disclosure';
import PresetGrid from '../components/ui/PresetGrid';
import StudioHeader from '../components/layout/StudioHeader';
import SiteFooter from '../components/layout/SiteFooter';
import ScriptBriefForm, { MAX_KEY_POINTS } from '../components/script/ScriptBriefForm';
import Teleprompter from '../components/script/Teleprompter';
import ScriptGenerationStudioPanel from '../components/ScriptGenerationStudioPanel';
import AgentRunSummaryCard from '../components/AgentRunSummaryCard';
import DocsConfirmationModal from '../components/DocsConfirmationModal';
import ErrorAlertPanel from '../components/ErrorAlertPanel';
import useElapsedSeconds from '../hooks/useElapsedSeconds';
import useGenerationRun from '../hooks/useGenerationRun';
import useDocsActionStore from '../store/useDocsActionStore';
import useDraftStore from '../store/useDraftStore';
import useResearchStore from '../store/useResearchStore';
import useScriptStore from '../store/useScriptStore';
import { generateScript, splitScriptPayload } from '../services/api';
import { hasDocsIntent } from '../utils/docsIntent';
import { SCRIPT_PRESETS } from '../data/presets';

const REDIRECT = '/script';
const toResult = (script) => ({ script });

export default function ScriptWorkspaceView({ onBack, onNavigateLegal, onSignedOut }) {
  const { script, agentRun, error, isLoading } = useScriptStore();
  const dossier = useResearchStore((s) => s.dossier);
  const draft = useDraftStore((s) => s.script);
  const setDraft = useDraftStore((s) => s.setScriptDraft);
  const elapsedSeconds = useElapsedSeconds(isLoading);
  const [run, resultsRef] = useGenerationRun('script', useScriptStore, toResult);
  const [showReferences, setShowReferences] = useState(false);

  const isEmpty = !script && !agentRun && !isLoading;
  const references = script?.matchedStyleChunks || [];

  const handleSubmit = () => {
    const topic = draft.topic.trim();
    if (!topic) return;
    run(async () => {
      const { data } = await generateScript({ topic, keyPoints: draft.points.slice(0, MAX_KEY_POINTS), researchDossier: dossier || null });
      if (!data?.success) throw new Error(data?.message || 'The script could not be written.');
      const { script: item, agent, pendingConfirmation } = splitScriptPayload(data.data);
      return { item, agent, pendingConfirmation };
    });
  };

  const importDossier = () => {
    const moments = (dossier.synthesizedReport?.keyChronology || []).slice(0, 4).map((k) => `${k.timestampOrDate}: ${k.eventDescription}`);
    setDraft({ topic: dossier.topic || '', points: moments.length ? moments : draft.points });
  };

  const startOver = () => {
    useScriptStore.getState().reset();
    useDocsActionStore.getState().reset();
    setDraft({ topic: '', points: [] });
  };

  const applyPreset = (preset) => {
    setDraft({ topic: preset.topic, points: preset.points });
    document.getElementById('script-topic')?.focus();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioHeader title="Script Studio" backLabel="Back to studio" onBack={onBack} redirectTo={REDIRECT} onSignedOut={onSignedOut}>
        {(script || agentRun) && !isLoading && (
          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={startOver} aria-label="Start a new script" className="shrink-0 [&>span]:hidden sm:[&>span]:inline">
            New script
          </Button>
        )}
      </StudioHeader>

      <main id="main" tabIndex={-1} className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 grid gap-6 lg:gap-8 lg:grid-cols-[25rem_minmax(0,1fr)] items-start">
        <aside aria-label="Script brief" className="min-w-0">
          <ScriptBriefForm onSubmit={handleSubmit} isLoading={isLoading} elapsedSeconds={elapsedSeconds} dossierTopic={dossier?.topic} onImportDossier={importDossier} />
        </aside>

        <div ref={resultsRef} className="min-w-0 scroll-mt-20 space-y-6">
          {isLoading && (
            <ScriptGenerationStudioPanel topic={draft.topic} elapsedSeconds={elapsedSeconds} docsRequested={hasDocsIntent([draft.topic, ...draft.points])} />
          )}
          {!isLoading && <ErrorAlertPanel error={error} onRetry={handleSubmit} onDismiss={() => useScriptStore.getState().setError(null)} redirectTo={REDIRECT} />}
          {!isLoading && <AgentRunSummaryCard agentRun={agentRun} source="script" />}

          {isEmpty && (
            <section aria-labelledby="script-start">
              <h1 id="script-start" className="font-cricket-title text-[clamp(2.4rem,6vw*var(--ui-scale),4rem)] leading-[0.95]">Which moment are we telling?</h1>
              <p className="mt-2 mb-6 text-base leading-relaxed text-theme-secondary">Choose one of these to fill in the brief, or tell your own story.</p>
              <PresetGrid presets={SCRIPT_PRESETS} activeTopic={draft.topic} onSelect={applyPreset} accent="amber" label="Suggested stories" />
            </section>
          )}

          {script && !isLoading && <Teleprompter script={script} />}

          {!isLoading && references.length > 0 && (
            <Disclosure
              id="style-references"
              title="Past scripts it learned the rhythm from"
              meta={String(references.length)}
              open={showReferences}
              onToggle={() => setShowReferences((v) => !v)}
              headingClassName="text-base font-semibold"
              className="rounded-2xl border border-theme-medium bg-theme-card px-4 sm:px-6 py-3"
            >
              <ul className="pb-3 space-y-4">
                {references.map((chunk, i) => (
                  <li key={i} className="border-l-2 border-amber-500 pl-4 text-sm leading-relaxed text-theme-secondary line-clamp-4">{chunk.sample}</li>
                ))}
              </ul>
            </Disclosure>
          )}
        </div>
      </main>

      <SiteFooter onNavigateLegal={onNavigateLegal} />
      <DocsConfirmationModal redirectTo={REDIRECT} />
    </div>
  );
}
