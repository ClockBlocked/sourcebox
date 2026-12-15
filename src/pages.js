import { fileIcon, icon } from './icons.js';
import {
  createRepo,
  deleteRepo,
  getRepo,
  getRepoStats,
  getRepos,
  getRecents,
  renameRepo,
  repoNameExists,
} from './store.js';
import {
  HSDropdown,
  openFormModal,
  reinitPreline,
  setModalError,
  toast,
} from './ui.js';
import {
  baseName,
  encodePath,
  escapeHtml,
  formatBytes,
  getFileKind,
  languageColor,
  timeAgo,
  validateRepoName,
} from './utils.js';

const numberFormat = new Intl.NumberFormat('en-US');

function announceRendered() {
  document.dispatchEvent(new CustomEvent('sourcebox:rendered'));
}

function repoUrl(repoId, mode = null, filePath = null) {
  const base = `#/repo/${encodeURIComponent(repoId)}`;
  if (!mode || !filePath) return base;
  return `${base}/${mode}/${encodePath(filePath)}`;
}

function errorBlock() {
  return `<p class="field-error" data-modal-error hidden>${icon('circleAlert', 'size-4 shrink-0 mt-px')}<span data-modal-error-text></span></p>`;
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

export function renderDashboard(app, { navigate }) {
  mountDashboard(app, { navigate, query: '', sort: 'updated' });
}

function mountDashboard(app, { navigate, query = '', sort = 'updated' }) {
  const repos = getRepos();
  const demoExists = Boolean(getRepo('sourcebox-demo'));
  const totals = getReposStats();
  const filterQuery = query;
  const selectedSort = sort;

  app.innerHTML = `
    <main class="page page-enter" data-page="dashboard">
      <div class="page-container">
        <section class="hero-panel" aria-labelledby="dashboard-title">
          <div class="hero-kicker"><span class="size-1.5 rounded-full bg-success"></span> Local-first workspace</div>
          <h1 class="hero-title" id="dashboard-title">Your files, <span>without the noise.</span></h1>
          <p class="hero-text">
            Sourcebox is a file explorer and code editor in the spirit of GitHub, with only what you need.
            Open a repository, read code, switch to Edit, and save. No branches, no pull requests, no social feed.
          </p>
          <div class="hero-actions">
            <button type="button" class="btn-primary h-[36px] px-3.5" data-action="new-repo">
              ${icon('plus', 'size-4')} New repository
            </button>
            ${
              demoExists
                ? `<a href="#/repo/sourcebox-demo" class="btn-secondary h-[36px] px-3.5">${icon('book', 'size-4')} Open demo repository</a>`
                : `<a href="#/recent" class="btn-secondary h-[36px] px-3.5">${icon('clock', 'size-4')} Recent files</a>`
            }
          </div>
          <ul class="hero-points">
            <li>${icon('check', 'size-3.5')} View ↔ Edit with a loading spinner</li>
            <li>${icon('check', 'size-3.5')} Saves in this browser</li>
            <li>${icon('check', 'size-3.5')} Installs as an app</li>
          </ul>
        </section>

        <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_304px] lg:items-start">
          <section aria-labelledby="repos-heading">
            <div class="mb-2.5 flex items-center justify-between gap-3 px-1">
              <h2 id="repos-heading" class="flex items-center gap-2 text-[13px] font-semibold text-fg-strong">
                All repositories
                <span id="repo-count" class="badge"></span>
              </h2>
            </div>

            <div class="panel">
              <div class="repo-toolbar">
                <div class="repo-toolbar-search">
                  ${icon('search', 'size-4')}
                  <label class="sr-only" for="repo-filter">Filter repositories</label>
                  <input
                    id="repo-filter"
                    type="search"
                    placeholder="Find a repository…"
                    autocomplete="off"
                    spellcheck="false"
                  />
                </div>
                <label class="sr-only" for="repo-sort">Sort repositories</label>
                <select id="repo-sort" class="select repo-toolbar-sort">
                  <option value="updated">Recently updated</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="files">Most files</option>
                </select>
              </div>
              <div id="repo-list"></div>
            </div>
          </section>

          <aside class="space-y-4" aria-label="Workspace details">
            <section class="panel p-4">
              <div class="flex items-center justify-between gap-2">
                <h2 class="text-[13px] font-semibold text-fg-strong">On this device</h2>
                <span class="badge badge-success">${icon('database', 'size-3')} Local</span>
              </div>
              <p class="mt-1.5 text-xs leading-relaxed text-fg-muted">
                Your workspace lives in this browser. Nothing is uploaded.
              </p>
              <div class="stat-grid mt-3.5">
                <div class="stat-cell">
                  <div class="stat-value">${numberFormat.format(totals.repos)}</div>
                  <div class="stat-label">Repositories</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-value">${numberFormat.format(totals.files)}</div>
                  <div class="stat-label">Files</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-value">${numberFormat.format(totals.lines)}</div>
                  <div class="stat-label">Lines of code</div>
                </div>
                <div class="stat-cell">
                  <div class="stat-value">${formatBytes(totals.bytes)}</div>
                  <div class="stat-label">Stored locally</div>
                </div>
              </div>
            </section>

            <section class="panel p-4">
              <div class="flex items-start gap-3">
                <span class="repo-tile size-9 rounded-lg">
                  ${icon('smartphone', 'size-[18px]')}
                </span>
                <div class="min-w-0">
                  <h2 class="text-[13px] font-semibold text-fg-strong">Install Sourcebox</h2>
                  <p class="mt-1 text-xs leading-relaxed text-fg-muted">
                    Open it like an app and keep working offline.
                  </p>
                </div>
              </div>
              <button type="button" class="btn-secondary btn-sm mt-3.5 w-full" data-install-trigger>
                ${icon('download', 'size-4')} <span data-install-label>Install app</span>
              </button>
            </section>

            <section class="panel p-4">
              <h2 class="text-[13px] font-semibold text-fg-strong">Built for focus</h2>
              <p class="mt-1 text-xs leading-relaxed text-fg-muted">
                The parts of a code host that get in the way are left out.
              </p>
              <ul class="focus-list mt-3">
                <li>${icon('check', 'size-4')} <span>No branches, merges, or pull requests</span></li>
                <li>${icon('check', 'size-4')} <span>No reviews, stars, forks, or feeds</span></li>
                <li>${icon('check', 'size-4')} <span>No accounts or collaboration tools</span></li>
              </ul>
            </section>
          </aside>
        </div>

        <footer class="mt-10 flex flex-col items-center justify-between gap-2 border-t border-line-muted pt-5 text-[11.5px] text-fg-subtle sm:flex-row">
          <span>Sourcebox · local-first by design</span>
          <a
            href="https://github.com/ClockBlocked/sourcebox"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
          >
            Source on GitHub ${icon('externalLink', 'size-3.5')}
          </a>
        </footer>
      </div>
    </main>
  `;

  const root = app.querySelector('[data-page="dashboard"]');
  const filterInput = root.querySelector('#repo-filter');
  const sortSelect = root.querySelector('#repo-sort');
  const listEl = root.querySelector('#repo-list');
  const countEl = root.querySelector('#repo-count');

  const state = { query: filterQuery, sort: selectedSort };
  filterInput.value = state.query;
  sortSelect.value = state.sort;

  function remount() {
    mountDashboard(app, { navigate, query: state.query, sort: state.sort });
  }

  function getVisibleRepos() {
    const needle = state.query.trim().toLowerCase();
    let list = getRepos();
    if (needle) {
      list = list.filter((repo) =>
        `${repo.name} ${repo.owner} ${repo.description}`.toLowerCase().includes(needle),
      );
    }

    if (state.sort === 'name') {
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    } else if (state.sort === 'files') {
      list.sort((a, b) => Object.keys(b.files).length - Object.keys(a.files).length);
    } else {
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    return list;
  }

  function renderList() {
    const allRepos = getRepos();
    const visible = getVisibleRepos();
    countEl.textContent =
      state.query.trim() && allRepos.length
        ? `${visible.length} of ${allRepos.length}`
        : String(allRepos.length);

    if (!allRepos.length) {
      listEl.innerHTML = `
        <div class="p-4">
          <div class="empty-state">
            <span class="empty-icon">${icon('book', 'size-6')}</span>
            <h3 class="text-[15px] font-semibold text-fg-strong">No repositories yet</h3>
            <p class="mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-muted">
              Create a repository to start organizing and editing files. It takes one name and no setup.
            </p>
            <button type="button" class="btn-primary mt-5" data-action="new-repo">
              ${icon('plus', 'size-4')} New repository
            </button>
          </div>
        </div>
      `;
      reinitPreline(['dropdown']);
      return;
    }

    if (!visible.length) {
      listEl.innerHTML = `
        <div class="p-4">
          <div class="empty-state border-solid border-line-muted bg-transparent">
            <span class="empty-icon">${icon('search', 'size-6')}</span>
            <h3 class="text-[14px] font-semibold text-fg-strong">No repositories match</h3>
            <p class="mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-muted">
              Nothing matches “${escapeHtml(state.query.trim())}”. Try another name or clear the filter.
            </p>
            <button type="button" class="btn-secondary btn-sm mt-4" data-action="clear-repo-filter">
              Clear filter
            </button>
          </div>
        </div>
      `;
      reinitPreline(['dropdown']);
      return;
    }

    listEl.innerHTML = visible.map((repo) => {
      const stats = getRepoStats(repo);
      const language = stats.language || 'Plain text';
      const languageDotColor = languageColor(language);
      const description = repo.description || 'No description yet.';
      const repoKey = escapeHtml(repo.id);

      return `
        <article class="repo-row" data-repo-id="${repoKey}">
          <span class="repo-tile">${icon('book', 'size-[18px]')}</span>
          <div class="min-w-0 flex-1">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <a class="repo-name" href="${repoUrl(repo.id)}">${escapeHtml(repo.name)}</a>
                  <span class="badge">Local</span>
                </div>
                <p class="repo-desc">${escapeHtml(description)}</p>
                <div class="repo-meta">
                  <span><span class="lang-dot" style="background:${languageDotColor}"></span>${escapeHtml(language)}</span>
                  <span>${icon('file', 'size-3.5')} ${stats.files} ${stats.files === 1 ? 'file' : 'files'}</span>
                  <span>${icon('clock', 'size-3.5')} Updated ${timeAgo(repo.updatedAt)}</span>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <div class="hs-dropdown relative inline-flex [--placement:bottom-right]">
                  <button
                    type="button"
                    id="repo-menu-${repoKey}"
                    class="hs-dropdown-toggle icon-btn icon-btn-sm"
                    aria-haspopup="menu"
                    aria-expanded="false"
                    aria-label="Actions for ${escapeHtml(repo.name)}"
                  >
                    ${icon('moreHorizontal', 'size-4')}
                  </button>
                  <div
                    class="hs-dropdown-menu hs-dropdown-open:opacity-100 hidden opacity-0 z-30 mt-1 w-48 rounded-lg border border-line bg-subtle p-1 shadow-pop transition-[opacity,margin] duration-100"
                    role="menu"
                    aria-orientation="vertical"
                    aria-labelledby="repo-menu-${repoKey}"
                  >
                    <button type="button" role="menuitem" class="dropdown-item" data-action="rename-repo" data-repo-id="${repoKey}">
                      ${icon('pencil', 'size-4')} Rename repository
                    </button>
                    <div class="dropdown-divider"></div>
                    <button type="button" role="menuitem" class="dropdown-item dropdown-item-danger" data-action="delete-repo" data-repo-id="${repoKey}">
                      ${icon('trash', 'size-4')} Delete repository
                    </button>
                  </div>
                </div>
                <a href="${repoUrl(repo.id)}" class="btn-secondary btn-sm hidden sm:inline-flex">
                  Open ${icon('arrowRight', 'size-3.5')}
                </a>
              </div>
            </div>
          </div>
        </article>
      `;
    }).join('');

    reinitPreline(['dropdown']);
  }

  filterInput.addEventListener('input', () => {
    state.query = filterInput.value;
    renderList();
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    renderList();
  });

  root.addEventListener('click', (event) => {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || !root.contains(actionEl)) return;
    const action = actionEl.dataset.action;

    if (action === 'new-repo') {
      event.preventDefault();
      openNewRepoModal(navigate);
      return;
    }

    if (action === 'clear-repo-filter') {
      state.query = '';
      filterInput.value = '';
      renderList();
      filterInput.focus();
      return;
    }

    const repo = getRepo(actionEl.dataset.repoId);
    if (!repo) return;

    const dropdown = actionEl.closest('.hs-dropdown');
    if (dropdown) HSDropdown.close(dropdown);

    if (action === 'rename-repo') {
      openRenameRepoModal(repo, remount);
    } else if (action === 'delete-repo') {
      openDeleteRepoModal(repo, remount);
    }
  });

  renderList();
  announceRendered();
}

function getReposStats() {
  const repos = getRepos();
  const totals = { repos: repos.length, files: 0, lines: 0, bytes: 0 };
  for (const repo of repos) {
    const stats = getRepoStats(repo);
    totals.files += stats.files;
    totals.lines += stats.lines;
    totals.bytes += stats.bytes;
  }
  return totals;
}

export function openNewRepoModal(navigate) {
  openFormModal({
    title: 'New repository',
    submitLabel: 'Create repository',
    focusSelector: '#repo-name-input',
    body: `
      <form id="modal-form" class="space-y-4" novalidate>
        <div>
          <label class="field-label" for="repo-name-input">Repository name</label>
          <input
            id="repo-name-input"
            name="name"
            class="input"
            type="text"
            placeholder="my-project"
            maxlength="50"
            autocomplete="off"
            spellcheck="false"
            aria-describedby="repo-name-help"
          />
          <p id="repo-name-help" class="field-help">Use letters, numbers, hyphens, underscores, or periods.</p>
        </div>
        <div>
          <label class="field-label" for="repo-desc-input">
            Description <span class="font-normal text-fg-muted">(optional)</span>
          </label>
          <textarea
            id="repo-desc-input"
            name="description"
            class="textarea"
            rows="3"
            maxlength="180"
            placeholder="What is this project about?"
          ></textarea>
        </div>
        <label class="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line-muted bg-canvas/60 p-3">
          <input
            type="checkbox"
            name="readme"
            checked
            class="mt-0.5 size-4 rounded border-line bg-inset text-accent focus:ring-accent/30"
          />
          <span>
            <span class="block text-[13px] font-medium text-fg-strong">Start with a README.md</span>
            <span class="mt-0.5 block text-xs text-fg-muted">A short starting point that opens in the viewer.</span>
          </span>
        </label>
        ${errorBlock()}
      </form>
    `,
    onSubmit: (data) => {
      const name = String(data.name || '').trim();
      const validationError = validateRepoName(name);
      if (validationError) {
        setModalError(validationError, '#repo-name-input');
        return false;
      }
      if (repoNameExists(name)) {
        setModalError('A repository with this name already exists.', '#repo-name-input');
        return false;
      }

      const repo = createRepo({
        name,
        description: String(data.description || ''),
        readme: data.readme === 'on',
      });
      toast(`Created repository “${repo.name}”.`, 'success');
      window.setTimeout(() => navigate(repoUrl(repo.id)), 80);
      return true;
    },
  });
}

function openRenameRepoModal(repo, onDone) {
  openFormModal({
    title: 'Rename repository',
    submitLabel: 'Rename',
    focusSelector: '#rename-repo-input',
    selectOnFocus: true,
    body: `
      <form id="modal-form" class="space-y-4" novalidate>
        <div>
          <label class="field-label" for="rename-repo-input">Repository name</label>
          <input
            id="rename-repo-input"
            name="name"
            class="input"
            type="text"
            value="${escapeHtml(repo.name)}"
            maxlength="50"
            autocomplete="off"
            spellcheck="false"
          />
          <p class="field-help">The repository address stays the same, so links keep working.</p>
        </div>
        ${errorBlock()}
      </form>
    `,
    onSubmit: (data) => {
      const name = String(data.name || '').trim();
      const validationError = validateRepoName(name);
      if (validationError) {
        setModalError(validationError, '#rename-repo-input');
        return false;
      }
      if (repoNameExists(name, repo.id)) {
        setModalError('A repository with this name already exists.', '#rename-repo-input');
        return false;
      }
      renameRepo(repo.id, name);
      toast(`Renamed repository to “${name}”.`, 'success');
      window.setTimeout(onDone, 60);
      return true;
    },
  });
}

function openDeleteRepoModal(repo, onDone) {
  const count = Object.keys(repo.files).length;
  openFormModal({
    title: 'Delete repository',
    submitLabel: 'Delete repository',
    submitClass: 'btn-danger',
    body: `
      <form id="modal-form" class="space-y-4">
        <div class="modal-warning">
          ${icon('alertTriangle', 'size-5 shrink-0 text-danger')}
          <div>
            <p class="font-medium text-fg-strong">Delete “${escapeHtml(repo.name)}”?</p>
            <p class="mt-1 text-[12.5px] leading-relaxed text-fg-muted">
              This removes the repository and its ${count} ${count === 1 ? 'file' : 'files'} from this browser.
              This action cannot be undone.
            </p>
          </div>
        </div>
        ${errorBlock()}
      </form>
    `,
    onSubmit: () => {
      deleteRepo(repo.id);
      toast(`Deleted repository “${repo.name}”.`, 'info');
      window.setTimeout(onDone, 60);
      return true;
    },
  });
}

/* ------------------------------------------------------------------ */
/* Recent files                                                        */
/* ------------------------------------------------------------------ */

export function renderRecent(app) {
  const recents = getRecents();

  const rows = recents.map((entry) => {
    const repo = getRepo(entry.repoId);
    if (!repo) return '';
    const kind = getFileKind(entry.path);
    const viewHref = repoUrl(repo.id, 'blob', entry.path);
    const editHref = repoUrl(repo.id, 'edit', entry.path);
    const name = baseName(entry.path);

    return `
      <div class="recent-row">
        <span class="repo-tile size-9 rounded-lg" style="color:${kind.color}">
          ${fileIcon(entry.path, kind.id, 'size-[18px]')}
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <a class="recent-title" href="${viewHref}">${escapeHtml(name)}</a>
            <span class="badge">${escapeHtml(repo.name)}</span>
          </div>
          <p class="mt-0.5 truncate text-[11.5px] text-fg-muted">
            ${escapeHtml(entry.path)} · ${timeAgo(entry.at)}
          </p>
        </div>
        <div class="hidden shrink-0 items-center gap-1.5 sm:flex">
          <a class="btn-secondary btn-sm" href="${viewHref}">${icon('eye', 'size-4')} View</a>
          <a class="btn-ghost btn-sm" href="${editHref}">${icon('pencil', 'size-4')} Edit</a>
        </div>
        <a class="icon-btn icon-btn-sm shrink-0 sm:hidden" href="${viewHref}" aria-label="Open ${escapeHtml(name)}">
          ${icon('chevronRight', 'size-4')}
        </a>
      </div>
    `;
  }).join('');

  app.innerHTML = `
    <main class="page page-enter" data-page="recent">
      <div class="page-container max-w-[960px]">
        <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p class="hero-kicker">History</p>
            <h1 class="mt-2 text-[26px] font-semibold tracking-tight text-fg-strong sm:text-[28px]">Recent files</h1>
            <p class="mt-1.5 max-w-xl text-sm leading-relaxed text-fg-muted">
              The files you opened most recently, newest first. This list lives only in this browser.
            </p>
          </div>
          <a href="#/" class="btn-secondary self-start sm:self-auto">
            ${icon('arrowLeft', 'size-4')} All repositories
          </a>
        </div>

        ${
          recents.length
            ? `<div class="panel overflow-hidden">${rows}</div>`
            : `
              <div class="empty-state py-14">
                <span class="empty-icon">${icon('clock', 'size-6')}</span>
                <h2 class="text-[15px] font-semibold text-fg-strong">No recent files yet</h2>
                <p class="mt-1.5 max-w-sm text-[13px] leading-relaxed text-fg-muted">
                  Open any file from a repository and it will appear here for a quick return.
                </p>
                <a href="#/" class="btn-primary mt-5">${icon('book', 'size-4')} Browse repositories</a>
              </div>
            `
        }
      </div>
    </main>
  `;

  announceRendered();
}

/* ------------------------------------------------------------------ */
/* Not found                                                           */
/* ------------------------------------------------------------------ */

export function renderNotFound(app) {
  app.innerHTML = `
    <main class="page page-enter" data-page="not-found">
      <div class="page-container flex min-h-[62vh] items-center justify-center">
        <div class="max-w-md text-center">
          <span class="empty-icon mx-auto size-14 rounded-2xl">
            ${icon('fileCode', 'size-7')}
          </span>
          <p class="hero-kicker justify-center">Error 404</p>
          <h1 class="mt-2 text-[26px] font-semibold tracking-tight text-fg-strong sm:text-[30px]">
            This page slipped out of the box.
          </h1>
          <p class="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-fg-muted">
            The address does not match a repository, file, or page in this workspace.
          </p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <a href="#/" class="btn-primary">${icon('arrowLeft', 'size-4')} Back to repositories</a>
            <button type="button" class="btn-secondary" data-open-search>
              ${icon('search', 'size-4')} Search files
            </button>
          </div>
        </div>
      </div>
    </main>
  `;

  announceRendered();
}
