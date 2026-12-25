// src/utils/routing.js
// Path-based views. The studio views need a signed-in creator; everything else is public.

const VIEW_BY_PATH = {
  '/': 'landing',
  '/home': 'landing',
  '/hub': 'hub',
  '/research': 'research',
  '/script': 'script',
  '/privacy': 'privacy',
  '/terms': 'terms',
};

const PATH_BY_VIEW = {
  landing: '/',
  hub: '/hub',
  research: '/research',
  script: '/script',
  privacy: '/privacy',
  terms: '/terms',
};

const PROTECTED_VIEWS = new Set(['hub', 'research', 'script']);

export function getViewFromPath(pathname) {
  const path = typeof pathname === 'string' ? pathname : '/';
  const clean = path.toLowerCase().replace(/\/$/, '') || '/';
  return Object.hasOwn(VIEW_BY_PATH, clean) ? VIEW_BY_PATH[clean] : '404';
}

export const getPathFromView = (view) => (Object.hasOwn(PATH_BY_VIEW, view) ? PATH_BY_VIEW[view] : '/');

export const isProtectedView = (view) => PROTECTED_VIEWS.has(view);

/**
 * What the app should render for a view.
 * @returns {'view'|'checking'|'gate'}
 */
export function resolveAccess(view, { isCheckingAuth, isAuthenticated }) {
  if (!isProtectedView(view) || isAuthenticated) return 'view';
  return isCheckingAuth ? 'checking' : 'gate';
}
