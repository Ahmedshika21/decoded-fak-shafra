/**
 * Hash-based router supporting:
 * - #/ (Home welcome state)
 * - #/tab/:tabId (Home with active tab)
 * - #/article/:slug (Internal editorial page)
 */

export function parseHash(hash = window.location.hash) {
  const cleaned = (hash || '').replace(/^#\/?/, '').trim();
  if (!cleaned) {
    return { view: 'home', tabId: null, slug: null };
  }

  const parts = cleaned.split('/').map((p) => decodeURIComponent(p));
  if (parts[0] === 'tab' && parts[1]) {
    return { view: 'home', tabId: parts[1], slug: null };
  }
  if (parts[0] === 'article' && parts[1]) {
    return { view: 'article', tabId: null, slug: parts[1] };
  }

  return { view: 'home', tabId: null, slug: null };
}

export function createRouter(onRouteChange) {
  let currentRoute = parseHash();

  function handleHashChange() {
    currentRoute = parseHash();
    onRouteChange(currentRoute);
  }

  function navigateToHome(tabId = null) {
    const targetHash = tabId ? `#/tab/${encodeURIComponent(tabId)}` : '#/';
    if (window.location.hash === targetHash || (!window.location.hash && targetHash === '#/')) {
      handleHashChange();
      return;
    }
    window.location.hash = targetHash;
  }

  function navigateToArticle(slug) {
    const targetHash = `#/article/${encodeURIComponent(slug)}`;
    if (window.location.hash === targetHash) {
      handleHashChange();
      return;
    }
    window.location.hash = targetHash;
  }

  window.addEventListener('hashchange', handleHashChange);

  return {
    getCurrentRoute: () => currentRoute,
    navigateToHome,
    navigateToArticle,
    start: () => handleHashChange(),
    destroy: () => window.removeEventListener('hashchange', handleHashChange)
  };
}
