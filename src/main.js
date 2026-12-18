import './styles.css';
import { fileIcon, icon } from './icons.js';
import { renderDashboard, renderNotFound, renderRecent } from './pages.js';
import {
  defaultFile,
  getRepo,
  getRepoStats,
  getRepos,
  getRecents,
  loadState,
} from './store.js';
import {
  hideOverlay,
  initPreline,
  progress,
  reinitPreline,
  showOverlay,
  toast,
} from './ui.js';
import {
  baseName,
  decodePath,
  encodePath,
  escapeHtml,
  getFileKind,
  highlightMatch,
  languageColor,
  randomDelay,
  wait,
} from './utils.js';
import { createWorkspace } from './workspace.js';

let currentRoute = null;
let workspace = null;
let navSeq = 0;

let deferredInstallPrompt = null;
let searchResults = [];
let searchSelectedIndex = 0;

const APP_TITLE = 'Sourcebox — Files & Code Editor';

/* ------------------------------------------------------------------ */
/* Route helpers                                                       */
/* ------------------------------------------------------------------ */

function hashForRepo(repoId) {
  return `#/repo/${encodeURIComponent(repoId)}`;
}

function hashForFile(repoId, mode, filePath) {
  const segment = mode === 'edit' ? 'edit' : 'blob';
  return `#/repo/${encodeURIComponent(repoId)}/${segment}/${encodePath(filePath)}`;
}

function normalizeHash(hash) {
  const raw = String(hash || '');
  if (!raw || raw === '#') return '#/';
  return raw.startsWith('#') ? raw : `#${raw}`;
}

function parseHash(hash) {
  const raw = normalizeHash(hash).slice(1);
  const [pathPart, params] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);

  if (!segments.length) return { name: 'dashboard' };
  if (segments[0] === 'recent' && segments.length === 1) return { name: 'recent' };

  if (segments[0] === 'repo' && segments.length >= 2) {
    let repoId;
    try {
      repoId = decodeURIComponent(segments[1]);
    } catch {
      repoId = segments[1];
    }

    const repo = getRepo(repoId);
    if (!repo) return { name: 'not-found' };

    if (segments.length === 2) {
      const first = defaultFile(repo);
      return {
        name: 'workspace',
        repoId,
        mode: null,
        path: null,
        redirectHash: first ? hashForFile(repoId, 'view', first) : null,
      };
    }

    if (segments.length >= 3 && (segments[2] === 'blob' || segments[2] === 'edit')) {
      const mode = segments[2] === 'edit' ? 'edit' : 'view';
      const filePath = decodePath(segments.slice(3).join('/'));

      if (filePath && repo.files[filePath]) {
        const lines = new URLSearchParams(params).get('lines');
        return { name: 'workspace', repoId, mode, path: filePath, lines };
      }

      const first = defaultFile(repo);
      return {
        name: 'workspace',
        repoId,
        mode: null,
        path: null,
        redirectHash: first ? hashForFile(repoId, mode, first) : hashForRepo(repoId),
      };
    }

    return { name: 'not-found' };
  }

  return { name: 'not-found' };
}

function resolveHash(hash) {
  let route = parseHash(hash);
  // Canonicalize repository roots and stale file links with replaceState so
  // the Back button does not bounce through redirects.
  let guard = 0;
  while (route.redirectHash && guard < 2) {
    window.history.replaceState(null, '', route.redirectHash);
    route = parseHash(route.redirectHash);
    guard += 1;
  }
  return route;
}

/**
 * Programmatic navigation. Normal hash navigation flows through hashchange.
 */
function navigate(hash, { replace = false, force = false } = {}) {
  const target = normalizeHash(hash);
  const current = normalizeHash(window.location.hash);

  if (replace) {
    window.history.replaceState(null, '', target);
    handleRouteChange();
    return;
  }

  if (target === current) {
    if (force) handleRouteChange();
    return;
  }

  window.location.hash = target;
}

function syncHeaderNav(route) {
  const active =
    route.name === 'recent'
      ? 'recent'
      : route.name === 'dashboard' || route.name === 'workspace'
        ? 'repos'
        : null;

  document.querySelectorAll('[data-nav-link]').forEach((link) => {
    const isActive = link.dataset.navLink === active;
    link.classList.toggle('is-active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}

function updateDocumentTitle(route) {
  let title = APP_TITLE;
  if (route.name === 'dashboard') title = 'Repositories · Sourcebox';
  else if (route.name === 'recent') title = 'Recent files · Sourcebox';
  else if (route.name === 'not-found') title = 'Page not found · Sourcebox';
  else if (route.name === 'workspace') {
    const repo = getRepo(route.repoId);
    if (repo) {
      title = route.path
        ? `${baseName(route.path)} · ${repo.name} · Sourcebox`
        : `${repo.name} · Sourcebox`;
    }
  }
  document.title = title;
}

function applyRouteChrome(route) {
  syncHeaderNav(route);
  updateDocumentTitle(route);
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function renderRoute(route) {
  const app = document.getElementById('app');
  if (!app) return;

  window.scrollTo(0, 0);

  if (route.name === 'workspace') {
    document.body.dataset.view = 'workspace';
    try {
      workspace = createWorkspace({
        container: app,
        repoId: route.repoId,
        mode: route.mode,
        path: route.path,
        lines: route.lines,
        navigate,
      });
      currentRoute = route;
      applyRouteChrome(route);
      syncInstallUI();
      reinitPreline(['dropdown', 'tooltip']);
      return;
    } catch (error) {
      console.error('Sourcebox could not open this repository.', error);
      workspace = null;
    }
  }

  document.body.dataset.view = 'page';
  workspace = null;

  if (route.name === 'dashboard') {
    renderDashboard(app, { navigate });
  } else if (route.name === 'recent') {
    renderRecent(app);
  } else {
    renderNotFound(app);
  }

  const finalRoute = route.name === 'workspace' ? { name: 'not-found' } : route;
  currentRoute = finalRoute;
  applyRouteChrome(finalRoute);
  syncInstallUI();
  reinitPreline(['dropdown', 'tooltip']);
}

/**
 * Every navigation waits a random 600–1200 ms while the thin top progress bar
 * runs. Moving between files, or between View and Edit inside one repository,
 * keeps the explorer and header in place and shows a spinner over the code
 * panel for the same random duration.
 */
async function handleRouteChange() {
  const seq = ++navSeq;
  const route = resolveHash(window.location.hash);
  // 600–1200 ms of simulated loading. The top of the range leaves a tiny
  // margin for render work so the spinner and bar stay inside the window.
  const duration = randomDelay(600, 1180);
  const previousRoute = currentRoute;
  const activeWorkspace = workspace;
  const hasWorkspaceContext =
    Boolean(activeWorkspace) &&
    previousRoute?.name === 'workspace' &&
    route.name === 'workspace' &&
    route.repoId === activeWorkspace.repoId;

  function canLeave() {
    if (!activeWorkspace || activeWorkspace.flushDraft()) return true;
    activeWorkspace.hideSpinner();
    const { repoId, mode, path } = previousRoute;
    window.history.replaceState(null, '', hashForFile(repoId, mode, path));
    return false;
  }

  if (!canLeave()) return;

  if (hasWorkspaceContext) {
    const run = progress.start(duration);
    const previousMode = previousRoute.mode;
    const spinnerCopy =
      route.mode === 'edit'
        ? {
            title: 'Opening editor…',
            hint: previousMode === 'edit' ? 'Loading the file into the editor' : 'Switching from the read-only viewer',
          }
        : route.mode === 'view'
          ? {
              title: 'Opening viewer…',
              hint: previousMode === 'view' ? 'Loading the file in the read-only viewer' : 'Switching from the editor',
            }
          : { title: 'Updating repository…', hint: 'Preparing your files' };

    activeWorkspace.showSpinner(spinnerCopy.title, spinnerCopy.hint);
    await wait(duration);
    if (seq !== navSeq) return;

    if (!canLeave()) {
      progress.finish(run);
      return;
    }
    activeWorkspace.setRoute(route);
    activeWorkspace.hideSpinner();
    progress.finish(run);
    currentRoute = route;
    applyRouteChrome(route);
    return;
  }

  if (activeWorkspace) activeWorkspace.hideSpinner?.();

  // Let the top bar animate the transition while the current page stays put.
  const run = progress.start(duration);

  await wait(duration);
  if (seq !== navSeq) return;

  if (!canLeave()) {
    progress.finish(run);
    return;
  }
  if (workspace) {
    workspace.destroy();
    workspace = null;
  }

  renderRoute(route);
  progress.finish(run);
}

/* ------------------------------------------------------------------ */
/* Service worker & install                                            */
/* ------------------------------------------------------------------ */

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  const register = () => {
    const swUrl = new URL('sw.js', document.baseURI).href;
    navigator.serviceWorker.register(swUrl).catch((error) => {
      console.warn('Sourcebox service worker registration failed.', error);
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function syncInstallUI() {
  const standalone = isStandalone();
  const headerButton = document.querySelector('.header-install-btn');
  if (headerButton) headerButton.hidden = standalone;

  document.querySelectorAll('[data-install-trigger]').forEach((button) => {
    const label = button.querySelector('[data-install-label]');
    if (!label) return;
    button.disabled = standalone;
    label.textContent = standalone
      ? 'Installed on this device'
      : deferredInstallPrompt
        ? 'Install app'
        : 'How to install';
    if (standalone) button.setAttribute('title', 'Sourcebox is installed on this device');
    else button.removeAttribute('title');
  });
}

function openInstallHelp() {
  const nav = document.getElementById('mobile-nav');
  const note = document.getElementById('install-help-note');
  if (note) {
    note.textContent =
      'Sourcebox keeps working offline after the first visit. Your repositories and files stay in this browser.';
  }

  const navOpen = Boolean(nav && (nav.classList.contains('open') || nav.classList.contains('opened')));
  if (navOpen) {
    hideOverlay('mobile-nav');
    window.setTimeout(() => showOverlay('install-modal'), 170);
  } else {
    showOverlay('install-modal');
  }
}

async function handleInstallClick() {
  if (isStandalone()) return;

  if (deferredInstallPrompt) {
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice?.outcome === 'accepted') toast('Installing Sourcebox…', 'success');
      else toast('Install dismissed. You can install any time from this button.', 'info');
    } catch {
      openInstallHelp();
    }
    syncInstallUI();
    return;
  }

  openInstallHelp();
}

/* ------------------------------------------------------------------ */
/* Search palette                                                      */
/* ------------------------------------------------------------------ */

function getSearchInputs() {
  return {
    input: document.getElementById('global-search-input'),
    results: document.getElementById('global-search-results'),
  };
}

function buildSearchResults(query) {
  const q = query.trim().toLowerCase();
  const repos = getRepos();

  if (!q) {
    const repoItems = repos.slice(0, 4).map((repo) => ({
      type: 'repo',
      repo,
      href: hashForRepo(repo.id),
    }));

    const fileItems = getRecents()
      .map((entry) => {
        const repo = getRepo(entry.repoId);
        if (!repo || !repo.files[entry.path]) return null;
        return {
          type: 'file',
          repo,
          path: entry.path,
          href: hashForFile(repo.id, 'view', entry.path),
        };
      })
      .filter(Boolean)
      .slice(0, 6);

    return {
      groups: [
        ...(repoItems.length ? [{ label: 'Repositories', items: repoItems }] : []),
        ...(fileItems.length ? [{ label: 'Recent files', items: fileItems }] : []),
      ],
    };
  }

  const repoItems = repos
    .filter((repo) =>
      `${repo.name} ${repo.owner} ${repo.description}`.toLowerCase().includes(q),
    )
    .slice(0, 5)
    .map((repo) => ({ type: 'repo', repo, href: hashForRepo(repo.id) }));

  const fileMatches = [];
  for (const repo of repos) {
    for (const filePath of Object.keys(repo.files)) {
      if (filePath.toLowerCase().includes(q)) {
        fileMatches.push({
          repo,
          path: filePath,
          nameMatch: baseName(filePath).toLowerCase().includes(q) ? 0 : 1,
        });
      }
    }
  }

  fileMatches.sort(
    (a, b) =>
      a.nameMatch - b.nameMatch ||
      a.path.localeCompare(b.path, undefined, { sensitivity: 'base' }),
  );

  const fileItems = fileMatches.slice(0, 12).map(({ repo, path }) => ({
    type: 'file',
    repo,
    path,
    href: hashForFile(repo.id, 'view', path),
  }));

  return {
    groups: [
      ...(repoItems.length ? [{ label: 'Repositories', items: repoItems }] : []),
      ...(fileItems.length ? [{ label: 'Files', items: fileItems }] : []),
    ],
  };
}

function setSearchSelection(index, { scroll = true } = {}) {
  const { results } = getSearchInputs();
  if (!results) return;

  const links = [...results.querySelectorAll('[data-search-result]')];
  if (!links.length) {
    searchSelectedIndex = -1;
    return;
  }

  const nextIndex = ((index % links.length) + links.length) % links.length;
  searchSelectedIndex = nextIndex;

  links.forEach((link, linkIndex) => {
    const selected = linkIndex === nextIndex;
    link.classList.toggle('is-selected', selected);
    link.setAttribute('aria-selected', String(selected));
    if (selected && scroll) link.scrollIntoView({ block: 'nearest' });
  });
}

function renderSearchResults(query) {
  const { input, results } = getSearchInputs();
  if (!results) return;

  const q = query.trim();
  const { groups } = buildSearchResults(query);
  searchResults = groups.flatMap((group) => group.items);

  if (results.parentElement) {
    input?.setAttribute('aria-controls', 'global-search-results');
  }

  if (!searchResults.length) {
    results.innerHTML = `
      <div class="search-empty">
        ${
          q
            ? `No repositories or files match <span class="text-fg">“${escapeHtml(q)}”</span>.<br />Try a shorter name, another word, or a file extension.`
            : 'Start typing to search repositories and files.'
        }
      </div>
    `;
    searchSelectedIndex = -1;
    return;
  }

  let index = 0;
  const html = groups
    .map((group) => {
      const itemsHtml = group.items
        .map((item) => {
          const currentIndex = index;
          index += 1;

          if (item.type === 'repo') {
            const stats = getRepoStats(item.repo);
            const dotColor = languageColor(stats.language || '');
            return `
              <a
                href="${item.href}"
                class="search-result"
                data-search-result
                data-index="${currentIndex}"
                role="option"
                aria-selected="false"
              >
                <span class="search-result-icon">${icon('book', 'size-4')}</span>
                <span class="min-w-0 flex-1">
                  <span class="search-result-title block">${highlightMatch(item.repo.name, q)}</span>
                  <span class="search-result-meta">
                    <span class="lang-dot" style="background:${dotColor}"></span>
                    <span>${escapeHtml(stats.language || 'Repository')}</span>
                    <span>·</span>
                    <span>${stats.files} ${stats.files === 1 ? 'file' : 'files'}</span>
                    <span>·</span>
                    <span class="truncate">${highlightMatch(item.repo.description || 'No description', q)}</span>
                  </span>
                </span>
                ${icon('cornerDownLeft', 'size-4 shrink-0 text-fg-subtle')}
              </a>
            `;
          }

          const kind = getFileKind(item.path);
          return `
            <a
              href="${item.href}"
              class="search-result"
              data-search-result
              data-index="${currentIndex}"
              role="option"
              aria-selected="false"
            >
              <span class="search-result-icon" style="color:${kind.color}">
                ${fileIcon(item.path, kind.id, 'size-4')}
              </span>
              <span class="min-w-0 flex-1">
                <span class="search-result-title block">${highlightMatch(baseName(item.path), q)}</span>
                <span class="search-result-meta">
                  <span>${escapeHtml(item.repo.name)}</span>
                  <span>·</span>
                  <span class="truncate">${highlightMatch(item.path, q)}</span>
                </span>
              </span>
              ${icon('cornerDownLeft', 'size-4 shrink-0 text-fg-subtle')}
            </a>
          `;
        })
        .join('');

      return `<div class="search-group-label">${escapeHtml(group.label)}</div>${itemsHtml}`;
    })
    .join('');

  results.innerHTML = html;
  setSearchSelection(0, { scroll: false });
}

function openSearchPalette() {
  const { input } = getSearchInputs();
  if (!input) return;

  showOverlay('search-modal');
  input.value = '';
  renderSearchResults('');

  window.setTimeout(() => {
    input.focus();
    input.select();
  }, 210);
}

function closeSearchPalette() {
  hideOverlay('search-modal');
}

function setupSearch() {
  const { input, results } = getSearchInputs();
  if (!input || !results) return;

  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-label', 'Search results');

  input.addEventListener('input', () => {
    renderSearchResults(input.value);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (searchResults.length) setSearchSelection(searchSelectedIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (searchResults.length) setSearchSelection(searchSelectedIndex - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = searchResults[searchSelectedIndex];
      if (item) {
        closeSearchPalette();
        navigate(item.href);
      }
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeSearchPalette();
    }
  });

  results.addEventListener('click', (event) => {
    const link = event.target.closest('[data-search-result]');
    if (!link) return;
    event.preventDefault();
    const item = searchResults[Number(link.dataset.index)];
    closeSearchPalette();
    if (item) navigate(item.href);
  });

  const trigger = document.getElementById('search-trigger');
  trigger?.addEventListener('click', openSearchPalette);

  const mobileSearch = document.getElementById('mobile-search-btn');
  mobileSearch?.addEventListener('click', () => {
    hideOverlay('mobile-nav');
    window.setTimeout(openSearchPalette, 180);
  });

  document.getElementById('search-close-btn')?.addEventListener('click', closeSearchPalette);
}

/* ------------------------------------------------------------------ */
/* Static shell events                                                 */
/* ------------------------------------------------------------------ */

function bindOverlayAria() {
  const nav = document.getElementById('mobile-nav');
  const trigger = document.getElementById('mobile-nav-trigger');
  if (!nav || !trigger) return;

  const sync = () => {
    const open = nav.classList.contains('open') || nav.classList.contains('opened');
    trigger.setAttribute('aria-expanded', String(open));
  };

  new MutationObserver(sync).observe(nav, { attributes: true, attributeFilter: ['class'] });
  sync();
}

function setupShell() {
  document.getElementById('mobile-nav-trigger')?.addEventListener('click', () => {
    showOverlay('mobile-nav');
  });

  document.querySelectorAll('[data-drawer-link]').forEach((link) => {
    link.addEventListener('click', () => hideOverlay('mobile-nav'));
  });

  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-install-trigger]');
    if (trigger && !trigger.disabled) {
      event.preventDefault();
      handleInstallClick();
      return;
    }

    const searchOpener = event.target.closest('[data-open-search]');
    if (searchOpener) {
      event.preventDefault();
      openSearchPalette();
    }
  });

  document.addEventListener('keydown', (event) => {
    const modifier = event.ctrlKey || event.metaKey;
    if (modifier && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearchPalette();
    }
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    syncInstallUI();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    syncInstallUI();
    toast('Sourcebox was installed on this device.', 'success');
  });

  const standaloneQuery = window.matchMedia('(display-mode: standalone)');
  if (typeof standaloneQuery.addEventListener === 'function') {
    standaloneQuery.addEventListener('change', syncInstallUI);
  }

  document.addEventListener('sourcebox:rendered', syncInstallUI);
  window.addEventListener('hashchange', handleRouteChange);
  bindOverlayAria();
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

function boot() {
  loadState();

  if (!window.location.hash || window.location.hash === '#') {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
  }

  initPreline();
  setupShell();
  setupSearch();
  syncInstallUI();
  registerServiceWorker();

  handleRouteChange();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
