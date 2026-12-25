import GenerationStudioPanel from './GenerationStudioPanel';

const STAGES = [
  { from: 0, title: 'Reading your brief', detail: 'Setting the tone and the 1,000-word budget.' },
  { from: 2, title: 'Finding your rhythm', detail: 'Pulling passages from past scripts that sound like this story.' },
  { from: 5, title: 'Shaping three acts', detail: 'Hook and stakes, then the battle, then the legacy.' },
  { from: 9, title: 'Writing the voice-over', detail: 'Conversational Hinglish with [pause] beats where the crowd should breathe.' },
  { from: 15, title: 'Checking length and pacing', detail: 'Longer stories can take a minute or two. You can leave this open.' },
];

const TIPS = [
  'Leave room at each pause. Crowd noise under a silence does more than another line.',
  'Say the stakes in the first ten seconds, before the first ball.',
  'Record the intro last. By then you know what the story is really about.',
  'If a line makes you run out of breath, split it. Listeners will feel it too.',
];

const IMAGE = { src: '/images/cricket/stadium-floodlights-4k.jpg', webp: '/images/cricket/stadium-floodlights-4k.webp', position: '60% 40%' };

export default function ScriptGenerationStudioPanel({ topic, elapsedSeconds = 0, docsRequested = false }) {
  return (
    <GenerationStudioPanel
      accent="amber"
      heading="Writing your script"
      topic={topic}
      stages={STAGES}
      tips={TIPS}
      elapsedSeconds={elapsedSeconds}
      docsRequested={docsRequested}
      toolsLabel="Style and research tools"
      image={IMAGE}
    />
  );
}
