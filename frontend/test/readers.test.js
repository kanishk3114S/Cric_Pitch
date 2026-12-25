import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { countSpokenWords, scriptToMarkdown, scrollSpeed, splitScriptText } from '../src/utils/scriptParts.js';
import { dossierToMarkdown, getDossierSections } from '../src/utils/dossierSections.js';

describe('Teleprompter text', () => {
  it('separates speech, pause beats and editing cues', () => {
    const parts = splitScriptText('Saal tha 2022! [PAUSE] [VISUAL: Drone shot] Kohli.');
    assert.deepEqual(parts.map((p) => p.type), ['speech', 'pause', 'speech', 'cue', 'speech']);
    assert.equal(parts[3].text, 'VISUAL: Drone shot');
    assert.deepEqual(splitScriptText(null), []);
  });

  it('counts only words that are read aloud', () => {
    assert.equal(countSpokenWords('Saal tha 2022! [pause] [VISUAL: Drone shot] Kohli.'), 4);
  });

  it('finishes scrolling when the words run out at the chosen pace', () => {
    assert.equal(scrollSpeed({ scrollable: 1200, words: 280, wordsPerMinute: 140 }), 10);
    assert.equal(scrollSpeed({ scrollable: 0, words: 280, wordsPerMinute: 140 }), 0);
    assert.equal(scrollSpeed({ scrollable: 500, words: 0, wordsPerMinute: 140 }), 0);
  });

  it('exports all three parts as Markdown', () => {
    const md = scriptToMarkdown({ title: 'T', wordCount: 3, estimatedDurationMinutes: '1 min', sections: { intro: 'A', main: 'B', outro: 'C' } });
    for (const text of ['# T', '## Part 1: Intro\nA', '## Part 2: Main\nB', '## Part 3: Outro\nC']) assert.ok(md.includes(text), text);
  });
});

describe('Dossier sections', () => {
  const dossier = {
    topic: 'Gabba',
    generatedAt: '2026-01-19T00:00:00Z',
    collectedImages: [],
    synthesizedReport: {
      executiveSummary: 'India won.',
      keyChronology: [{ timestampOrDate: 'Day 5', eventDescription: 'Pant drives', significance: 'Series won' }],
      verifiedQuotes: [],
      sources: [{ title: 'Report', url: 'https://example.com' }],
    },
  };

  it('lists only sections that have content, in reading order', () => {
    assert.deepEqual(getDossierSections(dossier).map((s) => s.id), ['summary', 'chronology', 'sources']);
    assert.deepEqual(getDossierSections(null), []);
  });

  it('builds "copy all" from the same Markdown as each section', () => {
    const all = dossierToMarkdown(dossier);
    getDossierSections(dossier).forEach((s) => assert.ok(all.includes(s.markdown), s.id));
    assert.ok(all.includes('- **Day 5**: Pant drives (Why it mattered: Series won)'));
  });
});
