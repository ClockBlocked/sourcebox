import { createFilePanel } from './filePanel.js';
import { fileIcon, icon } from './icons.js';
import {
  createFile,
  createFolder,
  defaultFile,
  deleteFile,
  deleteFolder,
  duplicateFile,
  folderExists,
  getFolders,
  getRepo,
  getRepoStats,
  pathsInFolder,
  recordRecent,
  renameFile,
  renameFolder,
  writeFile,
} from './store.js';
import {
  HSDropdown,
  hideOverlay,
  openFormModal,
  reinitPreline,
  setModalError,
  showOverlay,
  toast,
} from './ui.js';
import {
  baseName,
  copyToClipboard,
  downloadTextFile,
  encodePath,
  escapeHtml,
  getFileKind as getKindFromPath,
  highlightMatch,
  joinPath,
  languageColor,
  parentPath,
  splitPath,
  timeAgo,
  validateName,
} from './utils.js';

const numberFormat = new Intl.NumberFormat('en-US');

const MAX_UPLOAD_FILE_BYTES = 256 * 1024;
const MAX_UPLOAD_FILES = 50;
const MAX_UPLOAD_TOTAL_BYTES = 1200 * 1024;

function fileHref(repoId, mode, filePath) {
  const segment = mode === 'edit' ? 'edit' : 'blob';
  return `#/repo/${encodeURIComponent(repoId)}/${segment}/${encodePath(filePath)}`;
}

function repoRootHash(repoId) {
  return `#/repo/${encodeURIComponent(repoId)}`;
}

function errorBlock() {
  return `<p class="field-error" data-modal-error hidden>${icon('circleAlert', 'size-4 shrink-0 mt-px')}<span data-modal-error-text></span></p>`;
}

function folderOptions(folders, selected = '') {
  const options = [
    `<option value=""${selected === '' ? ' selected' : ''}>Root</option>`,
    ...folders.map(
      (folder) =>
        `<option value="${escapeHtml(folder)}"${folder === selected ? ' selected' : ''}>${escapeHtml(folder)}/</option>`,
    ),
  ];
  return options.join('');
}

function tooltipButton(action, label, iconName) {
  return `
    <div class="hs-tooltip [--placement:bottom] inline-flex">
      <button
        type="button"
        class="hs-tooltip-toggle icon-btn icon-btn-sm"
        data-action="${action}"
        aria-label="${escapeHtml(label)}"
      >${icon(iconName, 'size-4')}</button>
      <span
        class="hs-tooltip-content hs-tooltip-shown:visible hs-tooltip-shown:opacity-100 invisible absolute z-[80] rounded-md border border-line bg-inset px-2 py-1 text-[11px] font-medium text-fg-strong opacity-0 shadow-lg transition-opacity"
        role="tooltip"
      >${escapeHtml(label)}</span>
    </div>
  `;
}

function buildTree(repo) {
  const rootNode = { type: 'folder', name: '', path: '', children: new Map() };

  function ensureFolder(parts) {
    let node = rootNode;
    let currentPath = '';
    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}/${part}` : part;
      let child = node.children.get(part);
      if (!child) {
        child = { type: 'folder', name: part, path: currentPath, children: new Map() };
        node.children.set(part, child);
      }
      node = child;
    }
    return node;
  }

  for (const folder of getFolders(repo)) {
    ensureFolder(splitPath(folder));
  }

  for (const filePath of Object.keys(repo.files)) {
    const parts = splitPath(filePath);
    const name = parts.pop();
    const folder = ensureFolder(parts);
    if (folder.children.get(name)?.type === 'folder') continue;
    folder.children.set(name, { type: 'file', name, path: filePath });
  }

  function finalize(node) {
    const children = [...node.children.values()];
    const folders = children
      .filter((child) => child.type === 'folder')
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    const files = children
      .filter((child) => child.type === 'file')
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return {
      ...node,
      children: [...folders, ...files.map((file) => ({ ...file, children: [] }))].map((child) =>
        child.type === 'folder' ? finalize(child) : child,
      ),
    };
  }

  return finalize(rootNode);
}

export function createWorkspace({ container, repoId, mode: initialMode, path: initialPath, lines, navigate }) {
  const repo = getRepo(repoId);
  if (!repo) throw new Error(`Unknown repository: ${repoId}`);

  let filePath = initialPath && repo.files[initialPath] ? initialPath : null;
  let mode = filePath ? (initialMode === 'edit' ? 'edit' : 'view') : null;
  let expanded = new Set(getFolders(repo));
  let treeQuery = '';
  let editor = null;
  let draft = null;
  let dirty = false;
  let autosaveTimer = null;
  let destroyed = false;
  let root = null;

  const drawerTree = document.getElementById('drawer-tree');
  const drawerSearch = document.getElementById('drawer-tree-search');
  const uploadInput = document.getElementById('upload-input');

  /* ---------------- Tree ---------------- */

  function renderFileLink(path, labelHtml = null) {
    const active = path === filePath;
    const kind = getKindFromPath(path);
    const hrefMode = mode === 'edit' ? 'edit' : 'view';
    const label = labelHtml ?? escapeHtml(baseName(path));

    return `
      <a
        href="${fileHref(repo.id, hrefMode, path)}"
        class="tree-row${active ? ' is-active' : ''}"
        data-file-link
        data-path="${escapeHtml(path)}"
        title="${escapeHtml(path)}"
        ${active ? 'aria-current="page"' : ''}
      >
        <span class="tree-chevron" aria-hidden="true"></span>
        <span class="tree-file-icon" style="color:${kind.color}">${fileIcon(path, kind.id, 'size-4')}</span>
        <span class="tree-label">${label}</span>
        ${active && dirty ? '<span class="dirty-dot" title="Unsaved changes"></span>' : ''}
      </a>
    `;
  }

  function renderFolderNode(node) {
    const open = expanded.has(node.path);
    const children = node.children.length
      ? node.children
          .map((child) =>
            child.type === 'folder' ? renderFolderNode(child) : renderFileLink(child.path),
          )
          .join('')
      : '<div class="px-3 py-1.5 text-[11.5px] text-fg-subtle">Empty folder</div>';

    return `
      <div class="tree-folder${open ? ' is-open' : ''}">
        <div class="tree-row">
          <button
            type="button"
            class="tree-main"
            data-action="toggle-folder"
            data-folder="${escapeHtml(node.path)}"
            aria-expanded="${open}"
          >
            <span class="tree-chevron">${icon('chevronRight', 'size-3.5')}</span>
            <span class="tree-file-icon text-fg-muted">${icon(open ? 'folderOpen' : 'folder', 'size-4')}</span>
            <span class="tree-label">${escapeHtml(node.name)}</span>
          </button>
          <span class="tree-actions">
            <button
              type="button"
              class="tree-action-btn"
              data-action="rename-folder"
              data-folder="${escapeHtml(node.path)}"
              aria-label="Rename folder ${escapeHtml(node.name)}"
              title="Rename folder"
            >${icon('pencil', 'size-3')}</button>
            <button
              type="button"
              class="tree-action-btn tree-action-danger"
              data-action="delete-folder"
              data-folder="${escapeHtml(node.path)}"
              aria-label="Delete folder ${escapeHtml(node.name)}"
              title="Delete folder"
            >${icon('trash', 'size-3')}</button>
          </span>
        </div>
        <div class="tree-children">${children}</div>
      </div>
    `;
  }

  function renderTreeHtml() {
    const query = treeQuery.trim();
    if (query) {
      const lower = query.toLowerCase();
      const matches = Object.keys(repo.files)
        .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
        .filter((path) => path.toLowerCase().includes(lower));

      if (!matches.length) {
        return `
          <div class="tree-empty">
            ${icon('search', 'size-5 mx-auto mb-2 opacity-60')}
            <p>No files match “${escapeHtml(query)}”.</p>
          </div>
        `;
      }
      return matches.map((path) => renderFileLink(path, highlightMatch(path, query))).join('');
    }

    const tree = buildTree(repo);
    if (!tree.children.length) {
      return `
        <div class="tree-empty">
          ${icon('folderOpen', 'size-5 mx-auto mb-2 opacity-60')}
          <p>No files yet.<br />Use <span class="text-fg">New file</span> to add one.</p>
        </div>
      `;
    }

    return tree.children
      .map((child) => (child.type === 'folder' ? renderFolderNode(child) : renderFileLink(child.path)))
      .join('');
  }

  function updateTree() {
    if (!root) return;
    const html = renderTreeHtml();
    const count = Object.keys(repo.files).length;

    const sidebarTree = root.querySelector('#file-tree');
    if (sidebarTree) sidebarTree.innerHTML = html;
    if (drawerTree) drawerTree.innerHTML = html;

    const setCount = (el) => {
      if (el) el.textContent = String(count);
    };
    setCount(root.querySelector('#file-count'));
    setCount(root.querySelector('#mobile-file-count'));
    setCount(document.getElementById('files-drawer-count'));
  }

  function syncSearchInputs(except = null) {
    document.querySelectorAll('[data-tree-search]').forEach((input) => {
      if (input !== except) input.value = treeQuery;
    });
  }

  function expandPath(targetPath) {
    const parts = splitPath(targetPath);
    let current = '';
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      expanded.add(current);
    }
  }

  function revealFolder(path) {
    treeQuery = '';
    syncSearchInputs();
    expandPath(path);
    updateTree();
    const mobile = matchMedia('(max-width: 1023px)').matches;
    const tree = mobile ? drawerTree : root.querySelector('#file-tree');
    if (!tree) return;
    if (mobile) showOverlay('files-drawer');
    const target = path
      ? [...tree.querySelectorAll('.tree-main')].find((button) => button.dataset.folder === path)
      : mobile ? drawerSearch : root.querySelector('#sidebar-tree-search');
    if (!target) return;
    target.focus({ preventScroll: true });
    tree.scrollTop = path
      ? tree.scrollTop + target.getBoundingClientRect().top - tree.getBoundingClientRect().top - 5
      : 0;
  }

  function collapseRemovedFolder(folderPath) {
    const prefix = `${folderPath}/`;
    expanded = new Set(
      [...expanded].filter((folder) => folder !== folderPath && !folder.startsWith(prefix)),
    );
  }

  /* ---------------- Header ---------------- */

  function repoHeaderHtml() {
    const description = repo.description || 'No description yet.';
    return `
      <header class="repo-header">
        <div class="repo-header-inner">
          <div class="repo-heading">
            <nav class="repo-breadcrumb" aria-label="Breadcrumb">
              <a href="#/" aria-label="Repositories" title="Repositories">${icon('book', 'size-4')}</a>
              <span class="repo-owner">${escapeHtml(repo.owner || 'local')}</span>
              <span aria-hidden="true">/</span>
              <h1>${escapeHtml(repo.name)}</h1>
              <span class="badge">Local</span>
            </nav>
            <div class="flex shrink-0 items-center gap-2">
              <div id="repo-add-dropdown" class="hs-dropdown relative inline-flex [--placement:bottom-right]">
                <button
                  type="button"
                  id="repo-add-btn"
                  class="hs-dropdown-toggle btn-primary btn-sm"
                  aria-haspopup="menu"
                  aria-expanded="false"
                >
                  ${icon('plus', 'size-4')} Add ${icon('chevronDown', 'size-3.5')}
                </button>
                <div
                  class="hs-dropdown-menu hs-dropdown-open:opacity-100 hidden opacity-0 z-40 mt-1.5 w-52 rounded-lg border border-line bg-subtle p-1 shadow-pop transition-[opacity,margin] duration-100"
                  role="menu"
                  aria-orientation="vertical"
                  aria-labelledby="repo-add-btn"
                >
                  <button type="button" role="menuitem" class="dropdown-item" data-action="new-file">
                    ${icon('filePlus', 'size-4')} New file
                  </button>
                  <button type="button" role="menuitem" class="dropdown-item" data-action="new-folder">
                    ${icon('folderPlus', 'size-4')} New folder
                  </button>
                  <div class="dropdown-divider"></div>
                  <button type="button" role="menuitem" class="dropdown-item" data-action="upload-files">
                    ${icon('upload', 'size-4')} Upload files
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div class="repo-details">
            <p title="${escapeHtml(description)}">${escapeHtml(description)}</p>
            <div class="repo-meta">
              <span><span class="lang-dot" id="repo-meta-dot"></span><span id="repo-meta-lang"></span></span>
              <span>${icon('file', 'size-3.5')} <span id="repo-meta-files"></span></span>
              <span class="hidden sm:inline-flex">${icon('terminal', 'size-3.5')} <span id="repo-meta-lines"></span></span>
              <span>${icon('clock', 'size-3.5')} Updated <span id="repo-meta-updated"></span></span>
            </div>
          </div>
        </div>
      </header>
    `;
  }

  function updateRepoMeta() {
    if (!root) return;
    const stats = getRepoStats(repo);
    const language = stats.language || 'Plain text';

    const dot = root.querySelector('#repo-meta-dot');
    if (dot) dot.style.background = languageColor(stats.language || '');
    const languageEl = root.querySelector('#repo-meta-lang');
    if (languageEl) languageEl.textContent = language;
    const filesEl = root.querySelector('#repo-meta-files');
    if (filesEl) filesEl.textContent = `${stats.files} ${stats.files === 1 ? 'file' : 'files'}`;
    const linesEl = root.querySelector('#repo-meta-lines');
    if (linesEl) {
      linesEl.textContent = `${numberFormat.format(stats.lines)} ${stats.lines === 1 ? 'line' : 'lines'}`;
    }
    const updatedEl = root.querySelector('#repo-meta-updated');
    if (updatedEl) updatedEl.textContent = timeAgo(repo.updatedAt);
  }

  /* ---------------- Code stage ---------------- */

  function emptyStageHtml() {
    if (!Object.keys(repo.files).length) {
      return `
        <div class="code-empty" data-empty="repository">
          <span class="empty-icon">${icon('filePlus', 'size-6')}</span>
          <h2 class="text-[17px] font-semibold text-fg-strong">This repository is empty</h2>
          <p class="mt-2 max-w-sm text-[13px] leading-relaxed text-fg-muted">
            Create a file or upload one from your device. Files open in the viewer, and you can switch to Edit at any time.
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" class="btn-primary" data-action="new-file">
              ${icon('filePlus', 'size-4')} New file
            </button>
            <button type="button" class="btn-secondary" data-action="upload-files">
              ${icon('upload', 'size-4')} Upload files
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="code-empty" data-empty="missing-file">
        <span class="empty-icon">${icon('fileCode', 'size-6')}</span>
        <h2 class="text-[17px] font-semibold text-fg-strong">That file is not here</h2>
        <p class="mt-2 max-w-sm text-[13px] leading-relaxed text-fg-muted">
          It may have been renamed or deleted. Pick another file from the explorer, or open the first file in this repository.
        </p>
        <button type="button" class="btn-primary mt-5" data-action="open-default-file">
          ${icon('book', 'size-4')} Open first file
        </button>
      </div>
    `;
  }

  function renderStage(lineSpec, restore) {
    destroyEditor();
    draft = null;
    dirty = false;

    const host = root?.querySelector('#stage-host');
    if (!host) return;

    if (!filePath || !repo.files[filePath]) {
      filePath = null;
      mode = null;
      root.classList.remove('is-focused', 'hide-tree');
      host.innerHTML = emptyStageHtml();
      updateTree();
      return;
    }

    editor = createFilePanel({
      root, repo, filePath, mode, lines: lineSpec, restore, revealFolder,
      viewHref: fileHref(repo.id, 'view', filePath),
      editHref: fileHref(repo.id, 'edit', filePath),
      onChange: handleEditorChange,
      onSave: () => saveNow({ announce: true }),
    });
    updateTree();
  }

  /* ---------------- Editor state ---------------- */

  function clearAutosaveTimer() {
    if (autosaveTimer) {
      window.clearTimeout(autosaveTimer);
      autosaveTimer = null;
    }
  }

  function scheduleAutosave() {
    clearAutosaveTimer();
    autosaveTimer = window.setTimeout(() => {
      autosaveTimer = null;
      flushDraft();
    }, 800);
  }

  function destroyEditor() {
    if (editor) {
      editor.destroy();
      editor = null;
    }
  }

  function updateSaveUI() {
    if (!root || mode !== 'edit') return;

    const button = root.querySelector('#save-file-btn');
    if (button) {
      button.disabled = !dirty;
      button.innerHTML = dirty
        ? `${icon('save', 'size-4')} <span>Save</span>`
        : `${icon('check', 'size-4')} <span>Saved</span>`;
    }

    const status = root.querySelector('#save-status');
    if (status) {
      status.innerHTML = dirty
        ? '<span class="dirty-dot"></span><span class="text-[#e2b75b]">Unsaved changes</span>'
        : `<span class="text-success">${icon('check', 'size-3.5')}</span><span>Saved locally</span>`;
    }
  }

  function handleEditorChange(content) {
    if (mode !== 'edit' || !filePath) return;
    const file = repo.files[filePath];
    if (!file) return;

    const nextDirty = content !== file.content;
    draft = nextDirty ? content : null;

    if (nextDirty) scheduleAutosave();
    else clearAutosaveTimer();

    if (nextDirty !== dirty) {
      dirty = nextDirty;
      updateSaveUI();
      updateTree();
    }
  }

  function flushDraft() {
    clearAutosaveTimer();
    if (draft === null || !dirty || !filePath) return true;

    const ok = writeFile(repoId, filePath, draft);
    if (!ok) {
      toast('Could not save changes. Browser storage may be full.', 'error');
      return false;
    }

    draft = null;
    dirty = false;
    updateSaveUI();
    updateTree();
    updateRepoMeta();
    return true;
  }

  function saveNow({ announce = true } = {}) {
    if (mode !== 'edit' || !filePath || !repo.files[filePath]) return false;

    const content = editor ? editor.getText() : (draft ?? repo.files[filePath].content);
    if (content === repo.files[filePath].content) {
      draft = null;
      clearAutosaveTimer();
      if (dirty) {
        dirty = false;
        updateSaveUI();
        updateTree();
      }
      if (announce) toast('No changes to save.', 'info');
      return true;
    }

    draft = content;
    dirty = true;
    const ok = flushDraft();
    if (ok && announce) toast(`Saved ${baseName(filePath)}.`, 'success');
    return ok;
  }

  /* ---------------- Spinner overlay ---------------- */

  function showSpinner(title, hint) {
    const overlay = root?.querySelector('#stage-overlay');
    if (!overlay) return;
    const area = overlay.parentElement.getBoundingClientRect();
    const header = document.getElementById('app-header').getBoundingClientRect();
    overlay.style.top = `${Math.max(header.bottom, area.top)}px`;
    overlay.style.left = `${area.left}px`;
    overlay.hidden = false;
    overlay.classList.remove('is-leaving');
    overlay.setAttribute('aria-hidden', 'false');
    const titleEl = overlay.querySelector('#stage-overlay-title');
    const hintEl = overlay.querySelector('#stage-overlay-hint');
    if (titleEl) titleEl.textContent = title;
    if (hintEl) hintEl.textContent = hint;
  }

  function hideSpinner() {
    const overlay = root?.querySelector('#stage-overlay');
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    overlay.classList.remove('is-leaving');
    overlay.setAttribute('aria-hidden', 'true');
  }

  /* ---------------- Modals and file actions ---------------- */

  function openNewFileModal() {
    flushDraft();
    const folders = getFolders(repo);
    const currentDir = filePath ? parentPath(filePath) : '';
    const defaultFolder = folders.includes(currentDir) ? currentDir : '';

    openFormModal({
      title: 'New file',
      submitLabel: 'Create file',
      focusSelector: '#new-file-name',
      body: `
        <form id="modal-form" class="space-y-4" novalidate>
          <div>
            <label class="field-label" for="new-file-name">File name</label>
            <input
              id="new-file-name"
              name="name"
              class="input"
              type="text"
              placeholder="notes.md"
              maxlength="100"
              autocomplete="off"
              spellcheck="false"
              aria-describedby="new-file-help"
            />
            <p id="new-file-help" class="field-help">Include an extension so Sourcebox can highlight the code.</p>
          </div>
          <div>
            <label class="field-label" for="new-file-folder">Folder</label>
            <select id="new-file-folder" name="folder" class="select">
              ${folderOptions(folders, defaultFolder)}
            </select>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: (data) => {
        const name = String(data.name || '').trim();
        const validationError = validateName(name, { kind: 'file' });
        if (validationError) {
          setModalError(validationError, '#new-file-name');
          return false;
        }

        const folder = String(data.folder || '');
        const target = joinPath(folder, name);
        if (repo.files[target]) {
          setModalError(`A file named “${name}” already exists in this folder.`, '#new-file-name');
          return false;
        }
        if (folderExists(repoId, target)) {
          setModalError(`A folder named “${name}” already exists here.`, '#new-file-name');
          return false;
        }

        createFile(repoId, target, '');
        expandPath(parentPath(target));
        toast(`Created ${target}.`, 'success');
        window.setTimeout(() => navigate(fileHref(repo.id, 'edit', target)), 80);
        return true;
      },
    });
  }

  function openNewFolderModal() {
    flushDraft();
    const folders = getFolders(repo);
    const currentDir = filePath ? parentPath(filePath) : '';
    const defaultFolder = folders.includes(currentDir) ? currentDir : '';

    openFormModal({
      title: 'New folder',
      submitLabel: 'Create folder',
      focusSelector: '#new-folder-name',
      body: `
        <form id="modal-form" class="space-y-4" novalidate>
          <div>
            <label class="field-label" for="new-folder-name">Folder name</label>
            <input
              id="new-folder-name"
              name="name"
              class="input"
              type="text"
              placeholder="components"
              maxlength="100"
              autocomplete="off"
              spellcheck="false"
            />
          </div>
          <div>
            <label class="field-label" for="new-folder-parent">Parent folder</label>
            <select id="new-folder-parent" name="parent" class="select">
              ${folderOptions(folders, defaultFolder)}
            </select>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: (data) => {
        const name = String(data.name || '').trim();
        const validationError = validateName(name, { kind: 'folder' });
        if (validationError) {
          setModalError(validationError, '#new-folder-name');
          return false;
        }

        const parent = String(data.parent || '');
        const target = joinPath(parent, name);
        if (folderExists(repoId, target) || repo.files[target]) {
          setModalError(`A file or folder named “${name}” already exists here.`, '#new-folder-name');
          return false;
        }

        createFolder(repoId, target);
        expandPath(target);
        updateTree();
        updateRepoMeta();
        toast(`Created folder ${target}/.`, 'success');
        return true;
      },
    });
  }

  function openRenameFileModal() {
    if (!filePath) return;
    if (!flushDraft()) return;
    const oldPath = filePath;
    const parent = parentPath(oldPath);
    const currentName = baseName(oldPath);

    openFormModal({
      title: 'Rename file',
      submitLabel: 'Rename',
      focusSelector: '#rename-file-name',
      selectOnFocus: true,
      body: `
        <form id="modal-form" class="space-y-4" novalidate>
          <div>
            <label class="field-label" for="rename-file-name">File name</label>
            <input
              id="rename-file-name"
              name="name"
              class="input"
              type="text"
              value="${escapeHtml(currentName)}"
              maxlength="100"
              autocomplete="off"
              spellcheck="false"
            />
            <p class="field-help">The file stays in ${parent ? `<span class="text-fg">${escapeHtml(parent)}/</span>` : 'the repository root'}.</p>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: (data) => {
        const name = String(data.name || '').trim();
        const validationError = validateName(name, { kind: 'file' });
        if (validationError) {
          setModalError(validationError, '#rename-file-name');
          return false;
        }

        const newPath = joinPath(parent, name);
        if (newPath === oldPath) return true;
        if (repo.files[newPath] || folderExists(repoId, newPath)) {
          setModalError(`A file or folder named “${name}” already exists here.`, '#rename-file-name');
          return false;
        }

        renameFile(repoId, oldPath, newPath);
        const targetMode = mode === 'edit' ? 'edit' : 'view';
        toast(`Renamed to ${newPath}.`, 'success');
        window.setTimeout(() => navigate(fileHref(repo.id, targetMode, newPath)), 80);
        return true;
      },
    });
  }

  function openDeleteFileModal() {
    if (!filePath || !flushDraft()) return;
    const targetPath = filePath;
    const targetMode = mode === 'edit' ? 'edit' : 'view';

    openFormModal({
      title: 'Delete file',
      submitLabel: 'Delete file',
      submitClass: 'btn-danger',
      body: `
        <form id="modal-form" class="space-y-4">
          <div class="modal-warning">
            ${icon('alertTriangle', 'size-5 shrink-0 text-danger')}
            <div>
              <p class="font-medium text-fg-strong">Delete “${escapeHtml(baseName(targetPath))}”?</p>
              <p class="mt-1 text-[12.5px] leading-relaxed text-fg-muted">
                This removes <span class="text-fg">${escapeHtml(targetPath)}</span> from this browser.
                This action cannot be undone.
              </p>
            </div>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: () => {
        deleteFile(repoId, targetPath);
        const remaining = Object.keys(repo.files).sort((a, b) =>
          a.localeCompare(b, undefined, { sensitivity: 'base' }),
        );
        const next =
          remaining.find((item) => item.localeCompare(targetPath) > 0) ||
          remaining[remaining.length - 1] ||
          null;
        toast(`Deleted ${targetPath}.`, 'info');
        const nextHash = next
          ? fileHref(repo.id, targetMode, next)
          : repoRootHash(repo.id);
        window.setTimeout(() => navigate(nextHash), 80);
        return true;
      },
    });
  }

  function openRenameFolderModal(folderPath) {
    if (!folderPath || !flushDraft()) return;
    const parent = parentPath(folderPath);
    const currentName = baseName(folderPath);

    openFormModal({
      title: 'Rename folder',
      submitLabel: 'Rename',
      focusSelector: '#rename-folder-name',
      selectOnFocus: true,
      body: `
        <form id="modal-form" class="space-y-4" novalidate>
          <div>
            <label class="field-label" for="rename-folder-name">Folder name</label>
            <input
              id="rename-folder-name"
              name="name"
              class="input"
              type="text"
              value="${escapeHtml(currentName)}"
              maxlength="100"
              autocomplete="off"
              spellcheck="false"
            />
            <p class="field-help">The folder stays in ${parent ? `<span class="text-fg">${escapeHtml(parent)}/</span>` : 'the repository root'}. Files inside move with it.</p>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: (data) => {
        const name = String(data.name || '').trim();
        const validationError = validateName(name, { kind: 'folder' });
        if (validationError) {
          setModalError(validationError, '#rename-folder-name');
          return false;
        }

        const newFolder = joinPath(parent, name);
        if (newFolder === folderPath) return true;
        if (folderExists(repoId, newFolder) || repo.files[newFolder]) {
          setModalError(`A file or folder named “${name}” already exists here.`, '#rename-folder-name');
          return false;
        }

        const oldPrefix = `${folderPath}/`;
        renameFolder(repoId, folderPath, newFolder);

        const nextExpanded = new Set();
        for (const folder of expanded) {
          if (folder === folderPath || folder.startsWith(oldPrefix)) {
            nextExpanded.add(newFolder + folder.slice(folderPath.length));
          } else {
            nextExpanded.add(folder);
          }
        }
        nextExpanded.add(newFolder);
        expanded = nextExpanded;

        const activeInside = Boolean(filePath && filePath.startsWith(oldPrefix));
        toast(`Renamed folder to ${newFolder}/.`, 'success');

        if (activeInside) {
          const newFilePath = newFolder + filePath.slice(folderPath.length);
          const targetMode = mode === 'edit' ? 'edit' : 'view';
          window.setTimeout(() => navigate(fileHref(repo.id, targetMode, newFilePath)), 80);
        } else {
          updateTree();
          updateRepoMeta();
        }
        return true;
      },
    });
  }

  function openDeleteFolderModal(folderPath) {
    if (!folderPath || !flushDraft()) return;
    const count = pathsInFolder(repoId, folderPath).length;

    openFormModal({
      title: 'Delete folder',
      submitLabel: 'Delete folder',
      submitClass: 'btn-danger',
      body: `
        <form id="modal-form" class="space-y-4">
          <div class="modal-warning">
            ${icon('alertTriangle', 'size-5 shrink-0 text-danger')}
            <div>
              <p class="font-medium text-fg-strong">Delete folder “${escapeHtml(baseName(folderPath))}”?</p>
              <p class="mt-1 text-[12.5px] leading-relaxed text-fg-muted">
                ${
                  count
                    ? `This removes <span class="text-fg">${escapeHtml(folderPath)}/</span> and its ${count} ${count === 1 ? 'file' : 'files'} from this browser.`
                    : `This removes the empty folder <span class="text-fg">${escapeHtml(folderPath)}/</span> from this browser.`
                }
                This action cannot be undone.
              </p>
            </div>
          </div>
          ${errorBlock()}
        </form>
      `,
      onSubmit: () => {
        const activeInside = Boolean(filePath && filePath.startsWith(`${folderPath}/`));
        const targetMode = mode === 'edit' ? 'edit' : 'view';
        deleteFolder(repoId, folderPath);
        collapseRemovedFolder(folderPath);
        toast(`Deleted folder ${folderPath}/.`, 'info');

        if (activeInside) {
          const next = defaultFile(repo);
          const nextHash = next ? fileHref(repo.id, targetMode, next) : repoRootHash(repo.id);
          window.setTimeout(() => navigate(nextHash), 80);
        } else {
          updateTree();
          updateRepoMeta();
        }
        return true;
      },
    });
  }

  function duplicateActiveFile() {
    if (!filePath) return;
    if (!flushDraft()) return;
    const newPath = duplicateFile(repoId, filePath);
    if (!newPath) {
      toast('Could not duplicate this file.', 'error');
      return;
    }
    expandPath(parentPath(newPath));
    updateTree();
    updateRepoMeta();
    toast(`Duplicated as ${newPath}.`, 'success');
  }

  async function copyActiveFile() {
    if (!filePath) return;
    const text = editor ? editor.getText() : (draft ?? repo.files[filePath]?.content ?? '');
    const ok = await copyToClipboard(text);
    if (ok) toast(`Copied ${baseName(filePath)} to clipboard.`, 'success');
    else toast('Could not copy automatically. Select the code and copy it.', 'error');
  }

  function downloadActiveFile() {
    if (!filePath) return;
    const text = editor ? editor.getText() : (draft ?? repo.files[filePath]?.content ?? '');
    downloadTextFile(baseName(filePath), text);
    toast(`Download of ${baseName(filePath)} started.`, 'info');
  }

  function triggerUpload() {
    if (!uploadInput) return;
    flushDraft();
    uploadInput.value = '';
    uploadInput.click();
  }

  async function handleUploads(files) {
    if (!files.length) return;
    flushDraft();

    let added = 0;
    let skipped = 0;
    let totalBytes = 0;
    const limited = files.slice(0, MAX_UPLOAD_FILES);
    if (files.length > MAX_UPLOAD_FILES) skipped += files.length - MAX_UPLOAD_FILES;

    for (const file of limited) {
      if (
        file.size > MAX_UPLOAD_FILE_BYTES ||
        totalBytes + file.size > MAX_UPLOAD_TOTAL_BYTES
      ) {
        skipped += 1;
        continue;
      }

      const originalName = String(file.name || '').trim();
      if (validateName(originalName, { kind: 'file' })) {
        skipped += 1;
        continue;
      }

      let content;
      try {
        content = await file.text();
      } catch {
        skipped += 1;
        continue;
      }

      if (content.includes('\u0000')) {
        skipped += 1;
        continue;
      }

      const dot = originalName.lastIndexOf('.');
      const stem = dot > 0 ? originalName.slice(0, dot) : originalName;
      const extension = dot > 0 ? originalName.slice(dot) : '';
      let target = originalName;
      let counter = 1;
      while (repo.files[target] || folderExists(repoId, target)) {
        target = `${stem}-${counter}${extension}`;
        counter += 1;
      }

      createFile(repoId, target, content);
      totalBytes += file.size;
      added += 1;
    }

    if (added) {
      updateTree();
      updateRepoMeta();
      toast(
        `Uploaded ${added} ${added === 1 ? 'file' : 'files'}${skipped ? ` · skipped ${skipped}` : ''}.`,
        'success',
      );
    } else {
      toast('No files were added. Use text files under 256 KB with valid names.', 'error');
    }
  }

  function toggleFolder(folderPath, triggerEl) {
    if (!folderPath) return;
    if (expanded.has(folderPath)) expanded.delete(folderPath);
    else expanded.add(folderPath);

    const treeContainer = triggerEl?.closest('.file-tree');
    updateTree();

    if (treeContainer) {
      const nextTrigger = [...treeContainer.querySelectorAll('[data-action="toggle-folder"]')].find(
        (el) => el.dataset.folder === folderPath,
      );
      nextTrigger?.focus({ preventScroll: true });
    }
  }

  /* ---------------- Event handlers ---------------- */

  function handleAction(action, actionEl) {
    switch (action) {
      case 'new-file':
        openNewFileModal();
        break;
      case 'new-folder':
        openNewFolderModal();
        break;
      case 'upload-files':
        triggerUpload();
        break;
      case 'open-files-drawer':
        updateTree();
        syncSearchInputs();
        showOverlay('files-drawer');
        break;
      case 'save-file':
        saveNow({ announce: true });
        break;
      case 'copy-file':
        copyActiveFile();
        break;
      case 'download-file':
        downloadActiveFile();
        break;
      case 'rename-file':
        openRenameFileModal();
        break;
      case 'duplicate-file':
        duplicateActiveFile();
        break;
      case 'delete-file':
        openDeleteFileModal();
        break;
      case 'toggle-folder':
        toggleFolder(actionEl.dataset.folder, actionEl);
        break;
      case 'rename-folder':
        openRenameFolderModal(actionEl.dataset.folder);
        break;
      case 'delete-folder':
        openDeleteFolderModal(actionEl.dataset.folder);
        break;
      case 'open-default-file': {
        const first = defaultFile(repo);
        if (first) navigate(fileHref(repo.id, 'view', first));
        break;
      }
      default:
        break;
    }
  }

  function onRootClick(event) {
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl || !root?.contains(actionEl)) return;
    const dropdown = actionEl.closest('.hs-dropdown');
    if (dropdown) HSDropdown.close(dropdown);
    handleAction(actionEl.dataset.action, actionEl);
  }

  function onDrawerTreeClick(event) {
    const link = event.target.closest('a[data-file-link]');
    if (link) {
      hideOverlay('files-drawer');
      return;
    }
    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    handleAction(actionEl.dataset.action, actionEl);
  }

  function onSearchInput(event, source) {
    if (treeQuery === source.value) return;
    treeQuery = source.value;
    syncSearchInputs(source);
    updateTree();
  }

  function onRootInput(event) {
    const input = event.target.closest?.('[data-tree-search]');
    if (!input || !root?.contains(input)) return;
    onSearchInput(event, input);
  }

  function onDrawerSearchInput() {
    if (drawerSearch) onSearchInput(null, drawerSearch);
  }

  function onSearchKeydown(event) {
    if (event.key !== 'Escape') return;
    const input = event.target.closest?.('[data-tree-search]');
    if (!input || !input.value) return;
    event.preventDefault();
    event.stopPropagation();
    treeQuery = '';
    input.value = '';
    syncSearchInputs(input);
    updateTree();
  }

  function onUploadChange(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    handleUploads(files);
  }

  function onBeforeUnload(event) {
    if (!flushDraft()) event.preventDefault();
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') flushDraft();
  }

  /* ---------------- Mount ---------------- */

  const initialFileCount = Object.keys(repo.files).length;
  container.innerHTML = `
    <section class="workspace" data-workspace data-repo-id="${escapeHtml(repo.id)}" aria-label="Repository ${escapeHtml(repo.name)}">
      ${repoHeaderHtml()}
      <div class="workspace-body">
        <aside class="file-sidebar" aria-label="File explorer">
          <div class="sidebar-head">
            <span class="sidebar-title">
              ${icon('folderTree', 'size-4 text-fg-muted')} Files
              <span id="file-count" class="badge">${initialFileCount}</span>
            </span>
            <div class="flex items-center gap-0.5">
              ${tooltipButton('new-file', 'New file', 'filePlus')}
              ${tooltipButton('new-folder', 'New folder', 'folderPlus')}
              ${tooltipButton('upload-files', 'Upload files', 'upload')}
            </div>
          </div>
          <div class="tree-search-wrap">
            ${icon('search', 'size-4')}
            <label class="sr-only" for="sidebar-tree-search">Filter files</label>
            <input
              id="sidebar-tree-search"
              data-tree-search
              type="search"
              class="tree-search-input"
              placeholder="Filter files…"
              autocomplete="off"
              spellcheck="false"
            />
          </div>
          <div id="file-tree" class="file-tree" aria-label="Files in this repository"></div>
          <div class="sidebar-foot">Stored in this browser · autosave in Edit mode</div>
        </aside>

        <div class="code-area">
          <div class="mobile-files-bar">
            <button type="button" class="btn-secondary btn-sm" data-action="open-files-drawer">
              ${icon('folderTree', 'size-4')} Files
              <span id="mobile-file-count" class="badge">${initialFileCount}</span>
            </button>
            <span class="truncate text-[11px] text-fg-muted">${escapeHtml(repo.owner || 'local')} / ${escapeHtml(repo.name)}</span>
          </div>
          <div id="stage-host" class="flex min-h-0 flex-1 flex-col"></div>
          <div id="stage-overlay" class="stage-overlay" role="status" aria-live="polite" aria-hidden="true" hidden>
            <div class="spinner-ring" aria-hidden="true"></div>
            <p class="stage-overlay-title" id="stage-overlay-title">Opening viewer…</p>
            <p class="stage-overlay-hint" id="stage-overlay-hint">Switching from the editor</p>
          </div>
        </div>
      </div>
    </section>
  `;

  root = container.querySelector('[data-workspace]');
  root.addEventListener('click', onRootClick);
  root.addEventListener('input', onRootInput);
  root.addEventListener('keydown', onSearchKeydown);

  if (drawerTree) drawerTree.addEventListener('click', onDrawerTreeClick);
  if (drawerSearch) {
    drawerSearch.addEventListener('input', onDrawerSearchInput);
    drawerSearch.addEventListener('keydown', onSearchKeydown);
  }
  uploadInput?.addEventListener('change', onUploadChange);
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (filePath) recordRecent(repoId, filePath);
  syncSearchInputs();
  renderStage(lines);
  updateRepoMeta();
  reinitPreline(['dropdown', 'tooltip']);

  /* ---------------- Public controller ---------------- */

  function setRoute(route) {
    if (destroyed) return;

    const sameFile = editor && route.path && route.path === filePath;
    if (sameFile && route.mode === mode) {
      editor.showLines(route.lines);
      return;
    }

    const restore = sameFile ? editor.snapshot() : null;
    if (!sameFile) window.scrollTo(0, 0);

    if (route.path && repo.files[route.path]) {
      filePath = route.path;
      mode = route.mode === 'edit' ? 'edit' : 'view';
      recordRecent(repoId, filePath);
    } else {
      filePath = null;
      mode = null;
    }

    renderStage(route.lines, restore);
    updateRepoMeta();

    const tree = root.querySelector('#file-tree');
    const row = tree?.querySelector('.tree-row.is-active');
    if (row) {
      const bounds = tree.getBoundingClientRect();
      const item = row.getBoundingClientRect();
      if (item.top < bounds.top) tree.scrollTop += item.top - bounds.top;
      if (item.bottom > bounds.bottom) tree.scrollTop += item.bottom - bounds.bottom;
    }
  }

  function destroy() {
    if (destroyed) return;
    flushDraft();
    destroyed = true;

    clearAutosaveTimer();
    destroyEditor();

    root?.removeEventListener('click', onRootClick);
    root?.removeEventListener('input', onRootInput);
    root?.removeEventListener('keydown', onSearchKeydown);
    drawerTree?.removeEventListener('click', onDrawerTreeClick);
    if (drawerSearch) {
      drawerSearch.removeEventListener('input', onDrawerSearchInput);
      drawerSearch.removeEventListener('keydown', onSearchKeydown);
      drawerSearch.value = '';
    }
    uploadInput?.removeEventListener('change', onUploadChange);
    window.removeEventListener('beforeunload', onBeforeUnload);
    document.removeEventListener('visibilitychange', onVisibilityChange);

    hideOverlay('files-drawer');
    if (drawerTree) drawerTree.innerHTML = '';
    const drawerCount = document.getElementById('files-drawer-count');
    if (drawerCount) drawerCount.textContent = '';
    root = null;
  }

  return {
    repoId,
    setRoute,
    showSpinner,
    hideSpinner,
    flushDraft,
    destroy,
  };
}
