import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Download, ExternalLink, Image as ImageIcon } from 'lucide-react';
import Button from '../ui/Button';
import Disclosure from '../ui/Disclosure';
import MatteImage from '../ui/MatteImage';
import useCopy from '../../hooks/useCopy';
import { dossierToMarkdown, getDossierSections } from '../../utils/dossierSections';

const getDomain = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
};

function PhotoCard({ image }) {
  const [failed, setFailed] = useState(false);
  return (
    <a href={image.url} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-xl border border-theme-medium bg-theme-elevated">
      <span className="flex aspect-video items-center justify-center overflow-hidden bg-theme-sunken">
        {failed ? (
          <ImageIcon className="w-6 h-6 text-theme-dim" aria-hidden="true" />
        ) : (
          <img src={image.url} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
        )}
      </span>
      <span className="block p-3">
        <span className="block text-sm font-semibold text-theme-primary line-clamp-2">{image.title || 'Match photograph'}</span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-theme-muted">
          {getDomain(image.sourceUrl || image.url)} <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </span>
      </span>
    </a>
  );
}

const RENDERERS = {
  summary: ([text]) => <p className="text-lg leading-relaxed text-theme-primary">{text}</p>,
  context: (items) => (
    <dl className="grid gap-x-8 gap-y-5 md:grid-cols-2">
      {items.map((c, i) => (
        <div key={i}>
          <dt className="font-bold text-theme-primary">{c.angle}</dt>
          <dd className="mt-1 leading-relaxed text-theme-secondary">{c.detail}</dd>
        </div>
      ))}
    </dl>
  ),
  chronology: (items) => (
    <ol className="relative ml-1.5 border-l-2 border-theme-medium space-y-7">
      {items.map((k, i) => (
        <li key={i} className="relative pl-6">
          <span className="absolute -left-[0.4375rem] top-1.5 w-3 h-3 rounded-full bg-emerald-500 ring-4 ring-theme-card" aria-hidden="true" />
          <p className="text-sm font-bold text-ink-emerald">{k.timestampOrDate}</p>
          <p className="mt-0.5 font-semibold leading-relaxed text-theme-primary">{k.eventDescription}</p>
          {k.significance && <p className="mt-1 leading-relaxed text-theme-secondary">{k.significance}</p>}
        </li>
      ))}
    </ol>
  ),
  tactics: (items) => (
    <div className="space-y-6">
      {items.map((t, i) => (
        <div key={i}>
          <h3 className="text-lg font-bold text-theme-primary">{t.subheading}</h3>
          <p className="mt-1.5 leading-relaxed text-theme-secondary">{t.analysis}</p>
          {t.supportingData && <p className="mt-2 inline-block rounded-lg bg-emerald-500/10 px-3 py-1.5 text-sm font-medium text-ink-emerald">{t.supportingData}</p>}
        </div>
      ))}
    </div>
  ),
  quotes: (items) => (
    <div className="space-y-7">
      {items.map((q, i) => (
        <figure key={i}>
          <blockquote className="text-xl leading-snug font-semibold text-theme-primary">“{q.quote}”</blockquote>
          <figcaption className="mt-2 text-sm text-theme-secondary"><span className="font-bold text-ink-amber">{q.speaker}</span>{q.context && `, ${q.context}`}</figcaption>
        </figure>
      ))}
    </div>
  ),
  stats: (items) => (
    <dl className="grid gap-px overflow-hidden rounded-xl border border-theme-medium bg-theme-medium sm:grid-cols-2">
      {items.map((s, i) => (
        <div key={i} className="flex flex-col bg-theme-card p-4 last:odd:sm:col-span-2">
          <dt className="text-sm text-theme-secondary">{s.metric}</dt>
          <dd className="mt-1 font-cricket-title text-3xl leading-none text-ink-emerald break-words">{s.value}</dd>
          {s.historicalContext && <dd className="mt-2 text-sm leading-relaxed text-theme-muted">{s.historicalContext}</dd>}
        </div>
      ))}
    </dl>
  ),
  photos: (items) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((img, i) => <PhotoCard key={i} image={img} />)}
    </div>
  ),
  sources: (items) => (
    <ul className="divide-y divide-theme-subtle">
      {items.map((s, i) => (
        <li key={i}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" className="group flex items-start justify-between gap-4 py-3.5">
            <span className="min-w-0">
              <span className="block font-semibold text-theme-primary group-hover:underline underline-offset-4 break-words">{s.title || s.url}</span>
              <span className="block mt-0.5 text-sm text-theme-muted">{getDomain(s.url)}</span>
            </span>
            <ExternalLink className="w-4 h-4 mt-1 shrink-0 text-theme-muted group-hover:text-ink-emerald" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  ),
};

const COUNTED = new Set(['photos', 'sources', 'quotes']);

/** Dossier with section navigation, expandable sections and per-section copy. */
export default function DossierReader({ dossier, onDownloadPdf, isExporting }) {
  const sections = useMemo(() => getDossierSections(dossier), [dossier]);
  const [closed, setClosed] = useState(() => new Set());
  const [active, setActive] = useState(sections[0]?.id);
  const navRef = useRef(null);
  const { copy, copiedKey } = useCopy();

  // Highlight the section being read.
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id.replace('dossier-', ''));
      },
      { rootMargin: '-25% 0px -65% 0px' }
    );
    sections.forEach((s) => {
      const el = document.getElementById(`dossier-${s.id}`);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [sections]);

  // Keep the active chip visible without moving the page.
  useEffect(() => {
    const nav = navRef.current;
    const chip = nav?.querySelector('[aria-current]');
    if (chip) nav.scrollTo({ left: chip.offsetLeft - nav.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' });
  }, [active]);

  const toggle = (id) => setClosed((prev) => {
    const next = new Set(prev);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const goTo = (id) => {
    setClosed((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setActive(id);
    document.getElementById(`dossier-${id}`)?.scrollIntoView({ block: 'start' });
  };

  const allClosed = closed.size === sections.length;

  return (
    <article aria-labelledby="dossier-title" className="rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card">
      <header className="relative overflow-hidden rounded-t-3xl p-6 sm:p-9">
        <MatteImage src="/images/cricket/stadium-mcg-4k.jpg" webp="/images/cricket/stadium-mcg-4k.webp" position="60% 50%" fade={['left', 'bottom']} />
        <div className="relative max-w-2xl">
          <h1 id="dossier-title" className="font-cricket-title text-4xl sm:text-6xl leading-[0.95] break-words">{dossier.topic}</h1>
          <p className="mt-3 text-sm text-theme-secondary">
            {new Date(dossier.generatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}, about {dossier.estimatedWordCount || 500} words
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="emerald" icon={Download} onClick={onDownloadPdf} isLoading={isExporting}>Download PDF</Button>
            <Button variant="secondary" icon={copiedKey === 'all' ? Check : Copy} onClick={() => copy(dossierToMarkdown(dossier), 'all')}>
              {copiedKey === 'all' ? 'Copied' : 'Copy all'}
            </Button>
          </div>
        </div>
      </header>

      <div className="sticky top-16 z-20 border-y border-theme-subtle bg-theme-card flex items-center">
        <nav ref={navRef} aria-label="Dossier sections" className="relative flex-1 min-w-0 flex gap-1 overflow-x-auto no-scrollbar px-3 sm:px-6 py-1.5">
          {sections.map((s) => {
            const current = s.id === active;
            return (
              <button key={s.id} type="button" aria-current={current ? 'true' : undefined} onClick={() => goTo(s.id)} className={`relative h-11 px-3.5 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${current ? 'text-ink-emerald' : 'text-theme-muted hover:text-theme-primary'}`}>
                {current && <motion.span layoutId="dossier-nav" className="absolute inset-0 rounded-xl bg-emerald-500/12" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                <span className="relative">{s.title}</span>
              </button>
            );
          })}
        </nav>
        <button type="button" onClick={() => setClosed(allClosed ? new Set() : new Set(sections.map((s) => s.id)))} className="hidden sm:block shrink-0 h-11 px-5 text-sm font-semibold text-theme-secondary hover:text-theme-primary cursor-pointer">
          {allClosed ? 'Expand all' : 'Collapse all'}
        </button>
      </div>

      <div className="divide-y divide-theme-subtle">
        {sections.map((s) => (
          <Disclosure
            key={s.id}
            id={`dossier-${s.id}`}
            title={s.title}
            meta={COUNTED.has(s.id) ? String(s.items.length) : null}
            open={!closed.has(s.id)}
            onToggle={() => toggle(s.id)}
            className="scroll-mt-36 px-4 sm:px-8 py-5 sm:py-7"
            headingClassName="font-cricket-title text-2xl sm:text-3xl leading-none"
            actions={
              <button type="button" onClick={() => copy(s.markdown, s.id)} aria-label={copiedKey === s.id ? `${s.title} copied` : `Copy ${s.title.toLowerCase()}`} className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-theme-muted hover:text-theme-primary hover:bg-theme-hover cursor-pointer">
                {copiedKey === s.id ? <Check className="w-4 h-4 text-ink-emerald" /> : <Copy className="w-4 h-4" />}
              </button>
            }
          >
            <div className="pt-4 sm:pl-8">{RENDERERS[s.id](s.items)}</div>
          </Disclosure>
        ))}
      </div>
    </article>
  );
}
