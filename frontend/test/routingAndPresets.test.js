import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getPathFromView, getViewFromPath, isProtectedView, resolveAccess } from '../src/utils/routing.js';
import { RESEARCH_PRESETS, SCRIPT_PRESETS } from '../src/data/presets.js';

describe('Frontend SPA Routing & Presets Suite', () => {
  describe('View Mapping from URL Path', () => {
    it('maps root and /home to landing view', () => {
      assert.strictEqual(getViewFromPath('/'), 'landing');
      assert.strictEqual(getViewFromPath('/home'), 'landing');
      assert.strictEqual(getViewFromPath('/home/'), 'landing');
    });

    it('maps /hub to hub view', () => {
      assert.strictEqual(getViewFromPath('/hub'), 'hub');
      assert.strictEqual(getViewFromPath('/hub/'), 'hub');
    });

    it('maps /research and /script to workspace views', () => {
      assert.strictEqual(getViewFromPath('/research'), 'research');
      assert.strictEqual(getViewFromPath('/script'), 'script');
    });

    it('maps /privacy and /terms to legal views', () => {
      assert.strictEqual(getViewFromPath('/privacy'), 'privacy');
      assert.strictEqual(getViewFromPath('/terms'), 'terms');
    });

    it('maps unknown routes to 404 view', () => {
      assert.strictEqual(getViewFromPath('/admin'), '404');
      assert.strictEqual(getViewFromPath('/dashboard/secret'), '404');
    });
  });

  describe('Path Generation from View Key', () => {
    it('returns exact corresponding URL paths for all views', () => {
      assert.strictEqual(getPathFromView('landing'), '/');
      assert.strictEqual(getPathFromView('hub'), '/hub');
      assert.strictEqual(getPathFromView('research'), '/research');
      assert.strictEqual(getPathFromView('script'), '/script');
      assert.strictEqual(getPathFromView('privacy'), '/privacy');
      assert.strictEqual(getPathFromView('terms'), '/terms');
      assert.strictEqual(getPathFromView('unknown'), '/');
    });
  });

  describe('Protected view gating', () => {
    const signedOut = { isCheckingAuth: false, isAuthenticated: false };

    it('protects the studio views and leaves the rest public', () => {
      for (const v of ['hub', 'research', 'script']) assert.equal(isProtectedView(v), true, v);
      for (const v of ['landing', 'privacy', 'terms', '404']) assert.equal(isProtectedView(v), false, v);
    });

    it('shows the gate to signed-out visitors, never the studio', () => {
      for (const v of ['hub', 'research', 'script']) assert.equal(resolveAccess(v, signedOut), 'gate', v);
      assert.equal(resolveAccess('landing', signedOut), 'view');
    });

    it('waits for the session check instead of flashing the gate', () => {
      assert.equal(resolveAccess('hub', { isCheckingAuth: true, isAuthenticated: false }), 'checking');
      assert.equal(resolveAccess('landing', { isCheckingAuth: true, isAuthenticated: false }), 'view');
    });

    it('opens the studio once signed in', () => {
      assert.equal(resolveAccess('script', { isCheckingAuth: false, isAuthenticated: true }), 'view');
    });

    it('does not treat object prototype keys as routes', () => {
      assert.equal(getViewFromPath('/constructor'), '404');
      assert.equal(getPathFromView('constructor'), '/');
    });
  });

  describe('Presets Integrity', () => {
    it('gives both engines 4 complete presets within the backend limits', () => {
      for (const presets of [RESEARCH_PRESETS, SCRIPT_PRESETS]) {
        assert.equal(presets.length, 4);
        presets.forEach((p) => {
          assert.ok(p.topic.length > 5 && p.label && p.hook);
          assert.ok(p.points.length >= 3 && p.points.length <= 10);
          p.points.forEach((pt) => assert.ok(pt.length > 10));
          assert.match(p.image, /^\/images\/cricket\//);
        });
      }
    });
  });
});
