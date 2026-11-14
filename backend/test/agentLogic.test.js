import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

describe('Agent Logic & Fallback Resilience Suite', () => {
  describe('JSON Extraction and Repair Algorithms', () => {
    function cleanAndExtractJson(rawText) {
      let cleanJson = (rawText || '')
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();

      const firstBrace = cleanJson.indexOf('{');
      const lastBrace = cleanJson.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
      }
      return cleanJson;
    }

    function progressiveRepairJson(cleanJson) {
      const repairAttempts = [
        () => {
          const lastGoodQuote = cleanJson.lastIndexOf('"');
          if (lastGoodQuote < 0) return null;
          const base = cleanJson.substring(0, lastGoodQuote + 1);
          for (const tail of ['}}', '"}}', '"}', '}']) {
            try { return JSON.parse(base + tail); } catch { /* next */ }
          }
          return null;
        },
        () => {
          const lastB = cleanJson.lastIndexOf('}');
          if (lastB < 0) return null;
          try { return JSON.parse(cleanJson.substring(0, lastB + 1)); } catch { return null; }
        },
      ];

      for (const attempt of repairAttempts) {
        const repaired = attempt();
        if (repaired) return repaired;
      }
      return null;
    }

    it('extracts JSON cleanly from markdown code blocks', () => {
      const markdown = '```json\n{"title": "Epic Match", "sections": {"intro": "Hello world"}}\n```';
      const clean = cleanAndExtractJson(markdown);
      const parsed = JSON.parse(clean);

      assert.strictEqual(parsed.title, 'Epic Match');
      assert.strictEqual(parsed.sections.intro, 'Hello world');
    });

    it('extracts JSON wrapped in conversational LLM commentary', () => {
      const text = 'Here is your generated script:\n\n{"title": "Lord\'s 2019", "wordCount": 450}\n\nHope you enjoyed!';
      const clean = cleanAndExtractJson(text);
      const parsed = JSON.parse(clean);

      assert.strictEqual(parsed.title, 'Lord\'s 2019');
      assert.strictEqual(parsed.wordCount, 450);
    });

    it('repairs truncated JSON where closing braces were cut off', () => {
      const truncated = '{"title": "Unfinished Script", "sections": {"intro": "Stokes is on strike';
      const repaired = progressiveRepairJson(truncated);

      assert.ok(repaired, 'Should repair cut off JSON string and braces');
      assert.strictEqual(repaired.title, 'Unfinished Script');
    });
  });

  describe('Local Exemplar Keyword Scoring Algorithm', () => {
    function scoreChunks(chunks, query, topK = 2) {
      const queryTerms = query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 2);

      if (!queryTerms.length) {
        return chunks.slice(0, topK).map((c) => ({ ...c, score: 0.85 }));
      }

      const scored = chunks.map((chunk) => {
        const lowerText = (chunk.text + ' ' + (chunk.title || '')).toLowerCase();
        let matchCount = 0;
        for (const term of queryTerms) {
          if (lowerText.includes(term)) matchCount++;
        }
        return {
          ...chunk,
          score: matchCount > 0 ? +(matchCount / queryTerms.length).toFixed(3) : 0.1,
        };
      });

      scored.sort((a, b) => b.score - a.score);
      return scored.slice(0, topK);
    }

    it('ranks relevant cricket chunks ahead of irrelevant chunks', () => {
      const sampleChunks = [
        { id: '1', title: 'Spin Bowling Analysis', text: 'Muralitharan spinning the ball sharply on dry Chennai dustbowl.' },
        { id: '2', title: 'Fast Bowling Yorker', text: 'Jasprit Bumrah bowling 145kmph toe-crushing yorker in death overs.' },
        { id: '3', title: 'Batting Technique', text: 'Classic cover drive played with high elbow against outswing.' },
      ];

      const ranked = scoreChunks(sampleChunks, 'Bumrah yorker bowling death', 2);
      assert.strictEqual(ranked[0].id, '2', 'Bumrah fast bowling chunk should rank #1');
      assert.ok(ranked[0].score > ranked[1].score);
    });
  });
});
