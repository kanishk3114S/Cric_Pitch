import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import useResearchStore from '../src/store/useResearchStore.js';
import useScriptStore from '../src/store/useScriptStore.js';

describe('Frontend Zustand State Stores Suite', () => {
  beforeEach(() => {
    useResearchStore.getState().reset();
    useScriptStore.getState().reset();
  });

  describe('useResearchStore', () => {
    it('initializes with empty state', () => {
      const state = useResearchStore.getState();
      assert.strictEqual(state.dossier, null);
      assert.strictEqual(state.isLoading, false);
      assert.strictEqual(state.error, null);
    });

    it('sets loading state correctly', () => {
      useResearchStore.getState().setLoading(true);
      assert.strictEqual(useResearchStore.getState().isLoading, true);
    });

    it('saves dossier and clears loading & error states', () => {
      const dummyDossier = { topic: 'Ind vs Pak 2022', synthesizedReport: {} };
      useResearchStore.getState().setLoading(true);
      useResearchStore.getState().setDossier(dummyDossier);

      const state = useResearchStore.getState();
      assert.deepStrictEqual(state.dossier, dummyDossier);
      assert.strictEqual(state.isLoading, false);
      assert.strictEqual(state.error, null);
    });

    it('records errors and clears loading state', () => {
      useResearchStore.getState().setLoading(true);
      useResearchStore.getState().setError('API quota exceeded');

      const state = useResearchStore.getState();
      assert.strictEqual(state.error, 'API quota exceeded');
      assert.strictEqual(state.isLoading, false);
    });

    it('resets state completely', () => {
      useResearchStore.getState().setDossier({ topic: 'Test' });
      useResearchStore.getState().reset();

      const state = useResearchStore.getState();
      assert.strictEqual(state.dossier, null);
      assert.strictEqual(state.isLoading, false);
      assert.strictEqual(state.error, null);
    });
  });

  describe('useScriptStore', () => {
    it('initializes with empty state', () => {
      const state = useScriptStore.getState();
      assert.strictEqual(state.script, null);
      assert.strictEqual(state.isLoading, false);
      assert.strictEqual(state.error, null);
    });

    it('saves script output and clears loading', () => {
      const dummyScript = {
        title: 'Virat Kohli 82*',
        wordCount: 850,
        sections: { intro: 'Intro text', main: 'Main narrative', outro: 'Outro' },
      };
      useScriptStore.getState().setLoading(true);
      useScriptStore.getState().setScript(dummyScript);

      const state = useScriptStore.getState();
      assert.deepStrictEqual(state.script, dummyScript);
      assert.strictEqual(state.isLoading, false);
    });
  });
});
