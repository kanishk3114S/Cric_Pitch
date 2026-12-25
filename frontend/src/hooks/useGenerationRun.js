import { useCallback, useRef } from 'react';
import useAuthStore from '../store/useAuthStore';
import useDocsActionStore from '../store/useDocsActionStore';
import { needsDocsAccess } from '../services/api';

const toErrorState = (err) => ({
  message: err.message || 'The run could not finish.',
  errorType: err.errorType || 'SERVER_ERROR',
  statusCode: err.statusCode || 500,
  retryable: err.retryable !== false,
  actionHint: err.actionHint || null,
});

/**
 * Runs one engine request at a time and writes the outcome to that engine's store.
 *
 * @param {'research'|'script'} source
 * @param {Function} useStore  the engine's Zustand store
 * @param {(value: object|null) => object} toResult  maps the generated item to store state
 * @returns {[run: (request: () => Promise<{ item, agent, pendingConfirmation }>) => Promise<void>, resultsRef]}
 */
export default function useGenerationRun(source, useStore, toResult) {
  const resultsRef = useRef(null);

  const run = useCallback(async (request) => {
    if (useStore.getState().isLoading) return;
    const docs = useDocsActionStore.getState();
    const owner = useAuthStore.getState().user?.sub;
    const signedOut = () => useAuthStore.getState().user?.sub !== owner;
    docs.reset();
    useStore.setState({ ...toResult(null), agentRun: null, error: null, isLoading: true });
    // On phones the brief fills the screen: bring the progress into view.
    if (window.matchMedia('(max-width: 1023px)').matches) resultsRef.current?.scrollIntoView({ block: 'start' });

    try {
      const { item, agent, pendingConfirmation } = await request();
      if (signedOut()) return; // sign-out cleared the workspace: drop the late result
      if (!item && !agent) throw new Error('The engine returned an empty response.');
      useStore.setState({ ...toResult(item), agentRun: agent, isLoading: false });
      if (pendingConfirmation) docs.openConfirmation(source, pendingConfirmation);
    } catch (err) {
      if (signedOut()) return;
      const error = toErrorState(err);
      if (needsDocsAccess(error)) useAuthStore.getState().markDocsDisconnected();
      useStore.setState({ error, isLoading: false });
    }
  }, [source, useStore, toResult]);

  return [run, resultsRef];
}
