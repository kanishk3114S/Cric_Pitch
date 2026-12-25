import { useEffect, useRef, useState } from 'react';
import { AArrowDown, AArrowUp, Check, Copy, Download, Pause, Play, RotateCcw } from 'lucide-react';
import Button from '../ui/Button';
import Tabs from '../ui/Tabs';
import useCopy from '../../hooks/useCopy';
import { SCRIPT_PARTS, countSpokenWords, scriptToMarkdown, scrollSpeed, splitScriptText } from '../../utils/scriptParts';

const TABS = [{ key: 'full', label: 'Full script' }, ...SCRIPT_PARTS];
const SPEEDS = [
  { wpm: 110, label: 'Slow' },
  { wpm: 140, label: 'Normal' },
  { wpm: 170, label: 'Fast' },
];
const TEXT_SIZES = ['1.125rem', '1.375rem', '1.75rem', '2.25rem'];

function PauseBeat() {
  return (
    <span className="inline-flex items-center gap-1.5 mx-1.5 px-2.5 py-0.5 rounded-full bg-amber-500 text-black text-[0.6em] font-bold align-middle select-none">
      <Pause className="w-[1em] h-[1em] fill-current" aria-hidden="true" /> pause
    </span>
  );
}

/** Editing note: visible for the editor, clearly not part of the read. */
function Cue({ text }) {
  return <span className="mx-1 px-2 py-0.5 rounded-md bg-theme-sunken text-theme-muted text-[0.62em] leading-normal align-middle box-decoration-clone">{text}</span>;
}

function SpokenText({ text }) {
  return String(text || '').split(/\n{2,}/).map((paragraph, i) => (
    <p key={i} className="mt-[1em] first:mt-0">
      {splitScriptText(paragraph).map((chunk, j) => {
        if (chunk.type === 'pause') return <PauseBeat key={j} />;
        if (chunk.type === 'cue') return <Cue key={j} text={chunk.text} />;
        return <span key={j}>{chunk.text}</span>;
      })}
    </p>
  ));
}

/** Script reader with auto-scroll timed to a speaking pace. Space plays and pauses. */
export default function Teleprompter({ script }) {
  const [part, setPart] = useState('full');
  const [playing, setPlaying] = useState(false);
  const [wpm, setWpm] = useState(140);
  const [sizeIndex, setSizeIndex] = useState(1);
  const scroller = useRef(null);
  const progress = useRef(null);
  const { copy, copiedKey } = useCopy();

  const visible = part === 'full' ? SCRIPT_PARTS : SCRIPT_PARTS.filter((p) => p.key === part);
  const words = visible.reduce((sum, p) => sum + countSpokenWords(script.sections?.[p.key]), 0);

  const updateProgress = () => {
    const el = scroller.current;
    if (!el || !progress.current) return;
    const max = el.scrollHeight - el.clientHeight;
    progress.current.style.transform = `scaleX(${max > 0 ? el.scrollTop / max : 0})`;
  };

  useEffect(() => {
    if (!playing) return undefined;
    const el = scroller.current;
    let frame;
    let last = null;
    let position = el.scrollTop;

    const tick = (now) => {
      const scrollable = el.scrollHeight - el.clientHeight;
      // Follow the reader if they scroll by hand while it is playing.
      if (Math.abs(el.scrollTop - position) > 2) position = el.scrollTop;
      position += (scrollSpeed({ scrollable, words, wordsPerMinute: wpm }) * Math.min(now - (last ?? now), 1000)) / 1000;
      last = now;
      el.scrollTop = position;
      if (position >= scrollable) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, wpm, words, sizeIndex]);

  const toStart = () => {
    if (scroller.current) scroller.current.scrollTop = 0;
  };

  const togglePlay = () => {
    const el = scroller.current;
    if (!playing && el && el.scrollTop >= el.scrollHeight - el.clientHeight - 1) toStart();
    setPlaying((v) => !v);
  };

  const changePart = (key) => {
    setPlaying(false);
    setPart(key);
    toStart();
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([scriptToMarkdown(script)], { type: 'text/markdown;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(script.title || 'cricket-script').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const iconButton = 'w-11 h-11 shrink-0 inline-flex items-center justify-center rounded-xl text-theme-secondary hover:text-theme-primary hover:bg-theme-hover disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer';

  return (
    <section aria-labelledby="script-title" className="overflow-hidden rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card">
      <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="script-title" className="font-cricket-title text-3xl sm:text-4xl leading-none break-words">{script.title}</h2>
          <p className="mt-2 text-sm text-theme-muted">{script.wordCount} words, {script.estimatedDurationMinutes}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button variant="secondary" size="sm" icon={copiedKey === 'all' ? Check : Copy} onClick={() => copy(scriptToMarkdown(script), 'all')}>
            {copiedKey === 'all' ? 'Copied' : 'Copy'}
          </Button>
          <Button variant="secondary" size="sm" icon={Download} onClick={download}>Markdown</Button>
        </div>
      </div>

      <div className="px-3 sm:px-5 py-2 border-y border-theme-subtle bg-theme-elevated">
        <Tabs tabs={TABS} active={part} onChange={changePart} idBase="script" label="Script parts" />
      </div>

      <div className="relative">
        <div
          ref={scroller}
          id="script-panel"
          role="tabpanel"
          aria-labelledby={`script-tab-${part}`}
          tabIndex={0}
          onScroll={updateProgress}
          onKeyDown={(e) => {
            if (e.key !== ' ' || e.target !== e.currentTarget) return;
            e.preventDefault();
            togglePlay();
          }}
          className="prompter-fade h-[min(62vh,40rem)] overflow-y-auto px-5 sm:px-10 pt-10 pb-24 font-medium leading-[1.65] text-theme-primary transition-[font-size] duration-200"
          style={{ fontSize: TEXT_SIZES[sizeIndex] }}
        >
          {visible.map((p) => (
            <div key={p.key} className="mb-[2.5em] last:mb-0">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-base leading-snug">
                  <span className="font-bold text-ink-amber">{p.title}</span>
                  <span className="block sm:inline sm:ml-2 text-sm font-normal text-theme-muted">{p.subtitle}</span>
                </h3>
                <button type="button" className={iconButton} onClick={() => copy(script.sections?.[p.key] || '', p.key)} aria-label={copiedKey === p.key ? `${p.label} copied` : `Copy ${p.label.toLowerCase()}`}>
                  {copiedKey === p.key ? <Check className="w-4 h-4 text-ink-emerald" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
              <SpokenText text={script.sections?.[p.key]} />
            </div>
          ))}
        </div>
      </div>

      <div className="h-1 bg-theme-sunken" aria-hidden="true">
        <div ref={progress} className="h-full bg-amber-500 origin-left" style={{ transform: 'scaleX(0)' }} />
      </div>

      <div role="group" aria-label="Teleprompter controls" className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:px-5 bg-theme-elevated">
        <Button variant="amber" icon={playing ? Pause : Play} onClick={togglePlay} className="min-w-28">
          {playing ? 'Pause' : 'Play'}
        </Button>
        <button type="button" className={iconButton} onClick={() => { setPlaying(false); toStart(); }} aria-label="Back to start" title="Back to start">
          <RotateCcw className="w-4 h-4" />
        </button>

        <fieldset className="flex items-center rounded-xl border border-theme-medium bg-theme-card p-0.5">
          <legend className="sr-only">Reading speed</legend>
          {SPEEDS.map((s) => (
            <label key={s.wpm} title={`${s.wpm} words a minute`} className="relative cursor-pointer">
              <input type="radio" name="prompter-speed" value={s.wpm} checked={wpm === s.wpm} onChange={() => setWpm(s.wpm)} className="peer absolute inset-0 opacity-0 cursor-pointer" />
              <span className="flex items-center h-10 px-3 rounded-[0.625rem] text-sm font-semibold text-theme-muted transition-colors peer-checked:bg-amber-500 peer-checked:text-black peer-focus-visible:outline-3 peer-focus-visible:outline-ink-docs">
                {s.label}
              </span>
            </label>
          ))}
        </fieldset>

        <div role="group" aria-label="Text size" className="flex items-center sm:ml-auto">
          <button type="button" className={iconButton} disabled={sizeIndex === 0} onClick={() => setSizeIndex((i) => i - 1)} aria-label="Smaller text">
            <AArrowDown className="w-5 h-5" />
          </button>
          <button type="button" className={iconButton} disabled={sizeIndex === TEXT_SIZES.length - 1} onClick={() => setSizeIndex((i) => i + 1)} aria-label="Larger text">
            <AArrowUp className="w-5 h-5" />
          </button>
        </div>
      </div>
    </section>
  );
}
