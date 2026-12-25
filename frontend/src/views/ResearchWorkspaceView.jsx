import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import Button from '../components/ui/Button';
import PresetGrid from '../components/ui/PresetGrid';
import StudioHeader from '../components/layout/StudioHeader';
import SiteFooter from '../components/layout/SiteFooter';
import ResearchBriefForm from '../components/research/ResearchBriefForm';
import DossierReader from '../components/research/DossierReader';
import ResearchGenerationPanel from '../components/ResearchGenerationPanel';
import AgentRunSummaryCard from '../components/AgentRunSummaryCard';
import DocsConfirmationModal from '../components/DocsConfirmationModal';
import ErrorAlertPanel from '../components/ErrorAlertPanel';
import useElapsedSeconds from '../hooks/useElapsedSeconds';
import useGenerationRun from '../hooks/useGenerationRun';
import useDocsActionStore from '../store/useDocsActionStore';
import useDraftStore from '../store/useDraftStore';
import useResearchStore from '../store/useResearchStore';
import { exportToPDF, generateResearch, splitResearchPayload } from '../services/api';
import { buildPreContext, hasDocsIntent } from '../utils/docsIntent';
import { RESEARCH_PRESETS } from '../data/presets';

const REDIRECT = '/research';
const toResult = (dossier) => ({ dossier });

export default function ResearchWorkspaceView({ onBack, onNavigateLegal, onSignedOut }) {
  const { dossier, agentRun, error, isLoading } = useResearchStore();
  const draft = useDraftStore((s) => s.research);
  const setDraft = useDraftStore((s) => s.setResearchDraft);
  const elapsedSeconds = useElapsedSeconds(isLoading);
  const [run, resultsRef] = useGenerationRun('research', useResearchStore, toResult);
  const [pdfError, setPdfError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);

  const preContext = buildPreContext(draft.angles);
  const isEmpty = !dossier && !agentRun && !isLoading;

  const handleSubmit = () => {
    const topic = draft.topic.trim();
    if (!topic) return;
    setPdfError(null);
    run(async () => {
      const { data } = await generateResearch({ topic, preContext, researchLength: draft.length, includeMedia: draft.includeMedia });
      if (!data?.success) throw new Error(data?.message || 'The research could not be compiled.');
      const { dossier: item, agent, pendingConfirmation } = splitResearchPayload(data.data);
      return { item, agent, pendingConfirmation };
    });
  };

  const handleDownloadPdf = async () => {
    setPdfError(null);
    setIsExporting(true);
    try {
      const { data } = await exportToPDF(dossier);
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${(dossier.topic || 'cricket-research').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-dossier.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPdfError(err);
    } finally {
      setIsExporting(false);
    }
  };

  const startOver = () => {
    useResearchStore.getState().reset();
    useDocsActionStore.getState().reset();
    setPdfError(null);
    setDraft({ topic: '', angles: '' });
  };

  const applyPreset = (preset) => {
    setDraft({ topic: preset.topic, angles: preset.points.join('\n') });
    document.getElementById('research-topic')?.focus();
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StudioHeader title="Research Desk" backLabel="Back to studio" onBack={onBack} redirectTo={REDIRECT} onSignedOut={onSignedOut}>
        {(dossier || agentRun) && !isLoading && (
          <Button variant="secondary" size="sm" icon={RotateCcw} onClick={startOver} aria-label="Start a new topic" className="shrink-0 [&>span]:hidden sm:[&>span]:inline">
            New topic
          </Button>
        )}
      </StudioHeader>

      <main id="main" tabIndex={-1} className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 grid gap-6 lg:gap-8 lg:grid-cols-[25rem_minmax(0,1fr)] items-start">
        <aside aria-label="Research brief" className="min-w-0">
          <ResearchBriefForm onSubmit={handleSubmit} isLoading={isLoading} elapsedSeconds={elapsedSeconds} />
        </aside>

        <div ref={resultsRef} className="min-w-0 scroll-mt-20 space-y-6">
          {isLoading && (
            <ResearchGenerationPanel topic={draft.topic} elapsedSeconds={elapsedSeconds} docsRequested={hasDocsIntent([draft.topic, ...preContext])} />
          )}
          {!isLoading && <ErrorAlertPanel error={error} onRetry={handleSubmit} onDismiss={() => useResearchStore.getState().setError(null)} redirectTo={REDIRECT} />}
          {!isLoading && <AgentRunSummaryCard agentRun={agentRun} source="research" />}
          <ErrorAlertPanel error={pdfError} onRetry={handleDownloadPdf} onDismiss={() => setPdfError(null)} redirectTo={REDIRECT} />

          {isEmpty && (
            <section aria-labelledby="research-start">
              <h1 id="research-start" className="font-cricket-title text-[clamp(2.4rem,6vw*var(--ui-scale),4rem)] leading-[0.95]">Pick a match worth retelling</h1>
              <p className="mt-2 mb-6 text-base leading-relaxed text-theme-secondary">Choose one of these to fill in the brief, or type your own topic.</p>
              <PresetGrid presets={RESEARCH_PRESETS} activeTopic={draft.topic} onSelect={applyPreset} accent="emerald" label="Suggested matches" />
            </section>
          )}

          {dossier && !isLoading && (
            <DossierReader key={dossier.generatedAt} dossier={dossier} onDownloadPdf={handleDownloadPdf} isExporting={isExporting} />
          )}
        </div>
      </main>

      <SiteFooter onNavigateLegal={onNavigateLegal} />
      <DocsConfirmationModal redirectTo={REDIRECT} />
    </div>
  );
}
