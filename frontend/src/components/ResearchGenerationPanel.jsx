import GenerationStudioPanel from './GenerationStudioPanel';

const STAGES = [
  { from: 0, title: 'Planning the investigation', detail: 'Turning your angles into separate searches.' },
  { from: 2, title: 'Searching the archives', detail: 'Match reports, scorecards, records and press conferences.' },
  { from: 5, title: 'Comparing sources', detail: 'Keeping what the coverage supports and dropping what it does not.' },
  { from: 9, title: 'Writing the dossier', detail: 'Timeline, tactics, quotes and numbers, with sources attached.' },
];

const TIPS = [
  'One sharp angle beats five broad ones. “Why did Lyon miss the run-out?” finds more than “fielding”.',
  'Open the sources before you record. A quote is only as good as the page it came from.',
  'When it is ready, you can load this dossier straight into the Script Studio.',
];

const IMAGE = { src: '/images/cricket/stadium-mcg-4k.jpg', webp: '/images/cricket/stadium-mcg-4k.webp', position: '60% 50%' };

export default function ResearchGenerationPanel({ topic, elapsedSeconds, docsRequested }) {
  return (
    <GenerationStudioPanel
      accent="emerald"
      heading="Investigating"
      topic={topic}
      stages={STAGES}
      tips={TIPS}
      elapsedSeconds={elapsedSeconds}
      docsRequested={docsRequested}
      toolsLabel="Search tools"
      image={IMAGE}
    />
  );
}
