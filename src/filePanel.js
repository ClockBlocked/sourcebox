import { deleteTrailingWhitespace, isolateHistory, redo, undo } from '@codemirror/commands';
import { closeSearchPanel, openSearchPanel, searchPanelOpen } from '@codemirror/search';
import { createCodeView } from './editor.js';
import {
  fileStats, formatJson, lineLabel, options, parseLines, preferenceKey,
  preferences, selectedLines, sortLines, symbols,
} from './fileTools.js';
import { icon } from './icons.js';
import { toast } from './ui.js';
import {
  baseName, copyToClipboard, escapeHtml, extensionOf, getFileKind, highlightMatch, parentPath,
} from './utils.js';

function button(tool, label, glyph, caption = '', extra = '') {
  const attribute = tool.startsWith('file:') ? `data-action="${tool.slice(5)}"` : `data-tool="${tool}"`;
  return `<button type="button" class="file-btn" ${attribute} title="${label}" aria-label="${label}" ${extra}>
    ${glyph ? icon(glyph) : ''}${caption}</button>`;
}

function menuButton(tool, label, glyph, shortcut = '') {
  const hint = shortcut ? `<kbd>${shortcut}</kbd>` : '';
  return button(tool, label, glyph, `<span>${label}</span>${hint}`);
}

const labels = {
  indent: 'Indentation', width: 'Tab size', wrap: 'Line wrapping', font: 'Font size',
  numbers: 'Line numbers', whitespace: 'Show whitespace',
};

function selector(key) {
  const captions = { wrap: ['No wrap', 'Soft wrap'], font: options.font.map((size) => `${size} px`) };
  return `<select data-pref="${key}" title="${labels[key]}" aria-label="${labels[key]}">
    ${options[key].map((value, index) =>
      `<option value="${value}">${captions[key]?.[index] ?? value}</option>`).join('')}
  </select>`;
}

function settingsHtml() {
  return `<div class="file-popup" data-popup="settings" hidden>
    <h3>Editor settings</h3>
    ${Object.keys(labels).map((key) => `<label class="option-row">
      ${labels[key]}${['numbers', 'whitespace'].includes(key) ?
        `<input type="checkbox" data-pref="${key}" />` : selector(key)}
    </label>`).join('')}
    <div class="popup-divider"></div>
    ${menuButton('reset', 'Restore defaults', 'rotateCcw')}
  </div>`;
}

function actionsHtml(edit, json) {
  return `<div class="file-popup file-actions-menu" data-popup="more" hidden>
    <div class="menu-stats"></div>
    <div class="compact-actions">
      ${menuButton('find', edit ? 'Find and replace' : 'Find in file', 'search')}
      ${menuButton('symbols', 'Symbols', 'outline')}
      ${menuButton('settings', 'Editor settings', 'settings')}
    </div>
    ${menuButton('jump', 'Go to line…', 'hash', edit ? 'Ctrl G' : 'L')}
    ${menuButton('focus', 'Focus mode', 'focus')}
    ${menuButton('top', 'Back to top', 'up')}
    <div class="popup-divider"></div>
    ${edit ? `<div data-edit-actions>
      <div class="compact-actions">
        ${menuButton('undo', 'Undo', 'undo')}
        ${menuButton('redo', 'Redo', 'redo')}
      </div>
      ${json ? menuButton('format', 'Format JSON', 'braces') : ''}
      ${menuButton('sort', 'Sort selected lines', 'sort')}
      ${menuButton('trim', 'Trim trailing whitespace', 'trim')}
      <div class="popup-divider"></div>
    </div>` : ''}
    ${menuButton('raw', 'View raw file', 'fileText')}
    ${menuButton('file:copy-file', 'Copy file contents', 'copy')}
    ${menuButton('path', 'Copy path', 'file')}
    ${menuButton('link', 'Copy local line link', 'link')}
    ${menuButton('file:download-file', 'Download file', 'download')}
    <div class="popup-divider"></div>
    ${menuButton('file:rename-file', 'Rename…', 'pencil')}
    ${menuButton('file:duplicate-file', 'Duplicate', 'copyPlus')}
    ${menuButton('file:delete-file', 'Delete…', 'trash')}
  </div>`;
}

function navigationHtml() {
  return `<div class="file-popup symbol-popup" data-popup="symbols" hidden>
    <h3>Symbols</h3>
    <input type="search" id="symbol-filter" placeholder="Filter symbols" aria-label="Filter symbols" autocomplete="off" />
    <div class="symbol-list"></div>
  </div>
  <form class="file-popup" data-popup="jump" hidden>
    <label for="go-line">Go to line or range</label>
    <div class="jump-fields">
      <input type="text" id="go-line" placeholder="12 or 12-24" autocomplete="off" spellcheck="false" aria-describedby="jump-hint"/>
      <button type="submit" class="btn-primary btn-sm">Go</button>
    </div>
    <p id="jump-hint" aria-live="polite"></p>
  </form>`;
}

function panelHtml({ repo, filePath, edit, kind, previewable, viewHref, editHref }) {
  const dir = parentPath(filePath);
  const parts = dir ? dir.split('/') : [];
  const folders = [repo.name, ...parts].map((label, index) => {
    const path = escapeHtml(parts.slice(0, index).join('/'));
    return `<button type="button" data-tool="reveal" data-folder="${path}" title="Show ${escapeHtml(label)} in Files">${escapeHtml(label)}</button>`;
  });
  const name = escapeHtml(baseName(filePath));
  const tab = (page, label, glyph) =>
    `<button type="button" class="file-tab" data-page="${page}" aria-pressed="false">${icon(glyph)}${label}</button>`;
  const sourceTab = edit ? tab('source', 'Edit', 'pencil') : tab('source', 'Code', 'code');
  const previewTab = tab('preview', 'Preview', 'eye');
  return `
    <nav class="file-path" aria-label="File path">
      <div class="explorer-toggle">${button('sidebar', 'Toggle file explorer', 'sidebar')}</div>
      <div class="mobile-toggle">${button('file:open-files-drawer', 'Open files', 'folderTree')}</div>
      <span class="path-dirs" title="${escapeHtml(filePath)}">${folders.join(' / ')}</span>
      <span class="path-slash">/</span>
      <strong class="path-name" title="${name}">${name}</strong>
      ${button('path', 'Copy path', 'copy')}
      <div class="path-end">
        ${button('focus', 'Focus mode', 'focus')}
      </div>
    </nav>
    <section class="code-stage" data-mode="${edit ? 'edit' : 'view'}" aria-label="${name}">
      <div class="code-toolbar">
        <div class="file-tools">
          <div class="file-tabs" role="group" aria-label="File display">
            ${edit ? sourceTab + previewTab : (previewable ? previewTab : '') + sourceTab}
          </div>
          <div class="file-info">
            <span class="file-stats"></span>
            <button type="button" data-tool="top" title="Back to top" class="pinned-name">${icon('up')}${name}</button>
          </div>
          <div class="tool-actions">
            ${edit ? `<div class="quick-settings">
              ${selector('indent')}${selector('width')}${selector('wrap')}
            </div>
            <div class="button-group undo-tools">
              ${button('undo', 'Undo', 'undo')}${button('redo', 'Redo', 'redo')}
            </div>` : ''}
            <div class="find-tool">${button('find', edit ? 'Find and replace' : 'Find in file', 'search')}</div>
            ${edit ? `
              <a class="file-btn bordered" data-mode-link="view" href="${viewHref}" title="View file" aria-label="View file">
                ${icon('eye')}<span>View</span>
              </a>
              <button type="button" class="file-btn save-btn" id="save-file-btn" data-action="save-file" disabled>
                ${icon('check')} <span>Saved</span>
              </button>` : `
              <div class="button-group raw-tools">
                ${button('raw', 'View raw file', null, 'Raw', 'aria-pressed="false"')}
                ${button('file:copy-file', 'Copy file contents', 'copy')}
                ${button('file:download-file', 'Download file', 'download')}
              </div>
              <a class="file-btn bordered" data-mode-link="edit" href="${editHref}" title="Edit file" aria-label="Edit file">
                ${icon('pencil')}
              </a>`}
            <div class="symbol-tool">${button('symbols', 'Symbols', 'outline')}</div>
            <div class="settings-tool">${button('settings', 'Editor settings', 'settings')}</div>
            ${button('more', 'File actions', 'moreHorizontal', '', 'id="file-menu-btn"')}
          </div>
        </div>
        <div data-search-panel></div>
        <div class="range-tools" hidden>
          ${button('jump', 'Change line range', 'hash', '<span></span>')}
          ${button('copy-lines', 'Copy lines', 'copy', 'Copy lines')}
          ${button('link', 'Copy local line link', 'link', 'Copy link')}
          ${button('clear', 'Clear line highlight', 'x')}
        </div>
        ${navigationHtml()}${settingsHtml()}${actionsHtml(edit, kind.id === 'json')}
      </div>
      <div id="editor-host" class="editor-host"></div>
      <div class="file-output" hidden></div>
      <div class="code-statusbar">
        <div class="status-group">
          <span class="status-item" id="save-status">${edit
            ? `<span class="text-success">${icon('check', 'size-3.5')}</span>Saved locally`
            : `${icon('lock', 'size-3')} Read-only`}</span>
          <span class="status-item"><span class="lang-dot" style="background:${kind.color}"></span>${kind.label}</span>
        </div>
        <div class="status-group">
          <button type="button" data-tool="settings" class="desktop-only" id="status-indent"></button>
          <span class="desktop-only">UTF-8</span>
          <button type="button" data-tool="jump" id="status-cursor" title="Go to line"></button>
        </div>
      </div>
    </section>`;
}
export function createFilePanel({
  root, repo, filePath, mode, viewHref, editHref, onChange, onSave, lines, restore, revealFolder,
}) {
  const host = root.querySelector('#stage-host');
  const edit = mode === 'edit';
  const kind = getFileKind(filePath);
  const previewable = kind.id === 'md' || ['html', 'htm', 'svg'].includes(extensionOf(filePath));
  const content = repo.files[filePath].content;
  const compact = matchMedia('(max-width: 639px)').matches;
  let prefs = preferences(null, compact);
  try {
    prefs = preferences(JSON.parse(localStorage.getItem(preferenceKey)), compact);
  } catch {
    // Storage is optional for display preferences.
  }

  host.innerHTML = panelHtml({ repo, filePath, edit, kind, previewable, viewHref, editHref });
  const find = (selector) => host.querySelector(selector);
  const all = (selector) => host.querySelectorAll(selector);
  const toolbar = find('.code-toolbar');
  const stage = find('.code-stage');
  const code = find('#editor-host');
  const output = find('.file-output');
  const symbolFilter = find('#symbol-filter');
  const symbolList = find('.symbol-list');
  const lineInput = find('#go-line');
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let currentPage = 'source';
  let sourceScroll = 0;
  let popup = null;
  let trigger = null;
  let outline = [];
  let statsTimer;

  function updateStats(text) {
    const stats = fileStats(text);
    find('.file-stats').textContent = stats;
    find('.menu-stats').textContent = stats;
    find('.file-tabs').title = stats;
  }

  function updateCursor({ line, col, selected, range, canUndo, canRedo }) {
    const suffix = selected ? ` (${selected} selected)` : '';
    find('#status-cursor').textContent = `Ln ${line}, Col ${col}${suffix}`;
    all('[data-tool="undo"]').forEach((el) => { el.disabled = !canUndo; });
    all('[data-tool="redo"]').forEach((el) => { el.disabled = !canRedo; });
    const bar = find('.range-tools');
    bar.hidden = !range || currentPage !== 'source';
    if (range) bar.querySelector('span').textContent = lineLabel(range);
  }

  const editor = createCodeView({
    host: code, toolbar, content, filePath, mode, prefs, onSave, onCursor: updateCursor,
    onChange(text) {
      onChange(text);
      clearTimeout(statsTimer);
      statsTimer = setTimeout(() => updateStats(text), 120);
    },
  });
  const { view } = editor;

  function syncPreferences() {
    all('[data-pref]').forEach((control) => {
      const value = prefs[control.dataset.pref];
      if (control.type === 'checkbox') control.checked = value;
      else control.value = String(value);
    });
    find('#status-indent').textContent = `${prefs.indent} · ${prefs.width}`;
    stage.style.setProperty('--code-size', `${prefs.font}px`);
    stage.style.setProperty('--tab-size', prefs.width);
    stage.classList.toggle('soft-wrap', prefs.wrap);
  }

  function savePreferences() {
    syncPreferences();
    editor.configure(prefs);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(prefs));
    } catch {
      toast('Settings apply to this file only. Browser storage is unavailable.', 'info');
    }
  }

  function pinToolbar() {
    const top = parseFloat(getComputedStyle(toolbar).top);
    const pinned = stage.getBoundingClientRect().top <= top;
    toolbar.classList.toggle('is-pinned', pinned);
    if (popup) sizePopup();
  }

  function keepPosition(change) {
    const offset = stage.getBoundingClientRect().top;
    change();
    if (window.scrollY) window.scrollBy(0, stage.getBoundingClientRect().top - offset);
    view.requestMeasure();
    pinToolbar();
  }

  function syncLayout() {
    const focused = root.classList.contains('is-focused');
    all('[data-tool="focus"]').forEach((el) => {
      const label = focused ? 'Exit focus mode' : 'Focus mode';
      el.title = label;
      el.setAttribute('aria-label', label);
      el.setAttribute('aria-pressed', String(focused));
      el.innerHTML = icon(focused ? 'minimize' : 'focus') +
        (el.closest('.file-popup') ? `<span>${label}</span>` : '');
    });
    find('[data-tool="sidebar"]').setAttribute('aria-expanded', String(!root.classList.contains('hide-tree')));
  }

  function changePage(page) {
    if (page === currentPage) return;
    if (currentPage === 'source') sourceScroll = window.scrollY;
    currentPage = page;
    stage.dataset.page = page;
    const link = find('.file-actions-menu [data-tool="link"]');
    const linkLabel = page === 'source' ? 'Copy local line link' : 'Copy local file link';
    link.title = linkLabel;
    link.setAttribute('aria-label', linkLabel);
    link.querySelector('span').textContent = linkLabel;
    const rendered = page === 'preview' && previewable;
    const showOutput = page === 'raw' || rendered;
    editor.preview(page !== 'source');
    find('.range-tools').hidden = page !== 'source' || !editor.getRange();
    all('button[data-page]').forEach((el) => {
      el.setAttribute('aria-pressed', String(el.dataset.page === page));
    });
    all('[data-tool="raw"]').forEach((el) => {
      el.setAttribute('aria-pressed', String(page === 'raw'));
      el.title = page === 'raw' ? 'Return to code' : 'View raw file';
      el.setAttribute('aria-label', el.title);
      const caption = el.querySelector('span');
      if (caption) caption.textContent = el.title;
    });
    code.hidden = showOutput;
    output.hidden = !showOutput;
    output.replaceChildren();
    if (page === 'raw') {
      const raw = document.createElement('pre');
      raw.textContent = editor.getText();
      output.append(raw);
    } else if (rendered) {
      output.textContent = 'Rendering preview…';
      import('./preview.js').then(({ renderPreview }) => {
        if (!signal.aborted && currentPage === 'preview') {
          renderPreview(output, editor.getText(), repo, filePath, kind.id);
        }
      }).catch(() => {
        if (!signal.aborted && currentPage === 'preview') output.textContent = 'Preview unavailable. Open the source to read this file.';
      });
    }
    if (page === 'source') {
      window.scrollTo(0, sourceScroll);
      view.requestMeasure();
    } else if (toolbar.classList.contains('is-pinned')) {
      window.scrollBy(0, stage.getBoundingClientRect().top - parseFloat(getComputedStyle(toolbar).top));
    }
    pinToolbar();
  }

  function jump(range) {
    changePage('source');
    editor.focus();
    editor.mark(range, true);
  }

  function showLines(spec) {
    if (!spec) return editor.mark(null);
    const range = parseLines(spec, view.state.doc.lines);
    if (range) jump(range);
    else toast('That line is outside this file.', 'error');
  }

  function filterSymbols() {
    const query = symbolFilter.value.trim().toLowerCase();
    const matches = outline.filter(({ name }) => name.toLowerCase().includes(query));
    const rows = matches.slice(0, 200).map(({ name, kind, line }) => `
      <button type="button" data-line="${line}" class="symbol-row">
        <span class="symbol-kind">${kind}</span>
        <span class="symbol-name">${highlightMatch(name, query)}</span>
        <span class="symbol-number">${line}</span>
      </button>`);
    if (!rows.length) rows.push(`<p>${query ? 'No matching symbols.' : 'No symbols found in this file.'}</p>`);
    if (matches.length > 200) rows.push('<p>Showing 200 results. Filter to narrow the list.</p>');
    symbolList.innerHTML = rows.join('');
    symbolList.scrollTop = 0;
  }

  function sizePopup() {
    const rect = toolbar.getBoundingClientRect();
    const height = window.innerHeight - rect.bottom - 14;
    popup.style.maxHeight = `${Math.max(120, height)}px`;
  }

  function closePopup(restoreFocus = false) {
    if (!popup) return;
    popup.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger?.focus({ preventScroll: true });
    popup = trigger = null;
  }

  function openPopup(name, opener) {
    const panel = find(`[data-popup="${name}"]`);
    const wasOpen = popup === panel;
    const source = opener.closest('.file-popup') ? trigger : opener;
    closePopup();
    if (wasOpen) return;
    popup = panel;
    trigger = source;
    trigger?.setAttribute('aria-expanded', 'true');
    if (window.innerHeight - toolbar.getBoundingClientRect().bottom < 275) {
      window.scrollBy(0, Math.max(0, toolbar.getBoundingClientRect().top - parseFloat(getComputedStyle(toolbar).top)));
    }
    sizePopup();
    popup.hidden = false;
    popup.scrollTop = 0;
    if (name === 'symbols') {
      symbolFilter.value = '';
      outline = symbols(view.state);
      filterSymbols();
    } else if (name === 'jump') {
      lineInput.value = lineLabel(editor.getRange() ?? selectedLines(view.state));
      find('#jump-hint').textContent = `Lines 1–${view.state.doc.lines}`;
    }
    const focus = [...popup.querySelectorAll('input, select, button:enabled')].find((el) => el.offsetParent);
    focus?.focus({ preventScroll: true });
    if (name === 'jump') lineInput.select();
  }

  async function copy(text, message) {
    const ok = await copyToClipboard(text);
    if (!signal.aborted) toast(ok ? message : 'Could not copy to the clipboard.', ok ? 'success' : 'error');
  }

  function editFile(tool) {
    if (view.state.readOnly) return;
    if (tool === 'undo') undo(view);
    if (tool === 'redo') redo(view);
    const annotations = isolateHistory.of('full');
    if (tool === 'trim') {
      const changed = deleteTrailingWhitespace({
        state: view.state,
        dispatch: ({ changes }) => view.dispatch({ changes, annotations }),
      });
      if (!changed) toast('No trailing whitespace found.', 'info');
    }
    if (tool === 'sort') {
      const changes = sortLines(view.state, editor.getRange());
      if (!changes) return toast('Select at least two lines to sort.', 'info');
      view.dispatch({ changes, annotations, selection: { anchor: changes.from, head: changes.to } });
    }
    if (tool === 'format') {
      const changes = formatJson(view.state.doc.toString(), prefs, extensionOf(filePath) === 'jsonc');
      if (!changes) return toast('Fix the JSON syntax before formatting.', 'error');
      if (changes.length) view.dispatch({ changes, annotations });
      else toast('JSON is already formatted.', 'info');
    }
    editor.focus();
  }

  function run(tool, opener) {
    if (['settings', 'more', 'symbols', 'jump'].includes(tool)) return openPopup(tool, opener);
    if (tool !== 'reset') closePopup();
    const range = editor.getRange() ?? selectedLines(view.state);
    switch (tool) {
      case 'find':
        changePage('source');
        openSearchPanel(view);
        break;
      case 'raw':
        changePage(currentPage === 'raw' ? 'source' : 'raw');
        break;
      case 'path':
        copy(filePath, 'Copied file path.');
        break;
      case 'link': {
        const href = currentPage === 'source' ? `${viewHref}?lines=${lineLabel(range)}` : viewHref;
        copy(new URL(href, window.location.href).href, 'Copied local link for this browser.');
        break;
      }
      case 'copy-lines':
        copy(view.state.sliceDoc(view.state.doc.line(range.from).from, view.state.doc.line(range.to).to), 'Copied lines.');
        break;
      case 'clear':
        editor.mark(null);
        break;
      case 'top':
        window.scrollTo(0, 0);
        break;
      case 'reveal':
        keepPosition(() => {
          root.classList.remove('is-focused', 'hide-tree');
          syncLayout();
        });
        revealFolder(opener.dataset.folder);
        break;
      case 'sidebar':
      case 'focus':
        keepPosition(() => {
          root.classList.toggle(tool === 'focus' ? 'is-focused' : 'hide-tree');
          syncLayout();
        });
        break;
      case 'reset':
        prefs = preferences(null, compact);
        savePreferences();
        break;
      default:
        editFile(tool);
    }
  }

  function click(event) {
    const line = event.target.closest('[data-line]');
    const tab = event.target.closest('button[data-page]');
    const control = event.target.closest('[data-tool]');
    if (line) {
      closePopup();
      showLines(line.dataset.line);
    } else if (tab) {
      closePopup();
      changePage(tab.dataset.page);
      if (edit && tab.dataset.page === 'source') editor.focus();
    } else if (control) {
      run(control.dataset.tool, control);
    } else if (event.target.closest('[data-action], a[data-mode-link]')) {
      closePopup();
    }
  }

  function keydown(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey) return;
    const target = event.target;
    if (target !== document.body && !root.contains(target)) return;
    if (popup) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePopup(true);
      } else if (target === symbolFilter && event.key === 'Enter') {
        event.preventDefault();
        symbolList.querySelector('button')?.click();
      } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && !target.matches('select')) {
        const items = [...popup.querySelectorAll('input, button:enabled')].filter((el) => el.offsetParent);
        if (!items.length) return;
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        items[(items.indexOf(target) + step + items.length) % items.length].focus();
      }
      return;
    }
    if (target.closest('input, textarea, select, .cm-panel') && event.key !== 'Escape') return;
    const modifier = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    if (modifier && key === 's' && edit) {
      event.preventDefault();
      onSave();
    } else if (!modifier && !edit && key === 'l') {
      event.preventDefault();
      openPopup('jump', find('#file-menu-btn'));
    } else if (modifier && key === 'f' && currentPage === 'source') {
      event.preventDefault();
      run('find');
    } else if (key === 'escape') {
      if (searchPanelOpen(view.state)) closeSearchPanel(view);
      else if (editor.getRange()) editor.mark(null);
      else if (root.classList.contains('is-focused')) run('focus');
    }
  }

  // Ctrl+G finds the next match when search is open and jumps to a line otherwise.
  document.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'g' ||
        event.altKey || event.shiftKey || event.isComposing || popup || searchPanelOpen(view.state)) return;
    if (event.target !== document.body && !host.contains(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    openPopup('jump', find('#file-menu-btn'));
  }, { capture: true, signal });

  host.addEventListener('click', click, { signal });
  host.addEventListener('change', (event) => {
    const key = event.target.dataset.pref;
    if (!key) return;
    const control = event.target;
    prefs[key] = control.type === 'checkbox' ? control.checked : options[key][control.selectedIndex];
    savePreferences();
  }, { signal });
  find('[data-popup="jump"]').addEventListener('submit', (event) => {
    event.preventDefault();
    const range = parseLines(lineInput.value, view.state.doc.lines);
    if (!range) {
      find('#jump-hint').textContent = `Enter a line or range between 1 and ${view.state.doc.lines}.`;
      lineInput.select();
      return;
    }
    closePopup();
    jump(range);
  }, { signal });
  symbolFilter.addEventListener('input', filterSymbols, { signal });
  const dismiss = (event) => {
    if (popup && !popup.contains(event.target) && !trigger?.contains(event.target)) closePopup();
  };
  document.addEventListener('pointerdown', dismiss, { signal });
  document.addEventListener('focusin', dismiss, { signal });
  document.addEventListener('keydown', keydown, { signal });
  window.addEventListener('scroll', pinToolbar, { signal, passive: true });
  window.addEventListener('resize', pinToolbar, { signal });

  all('[data-popup]').forEach((el) => {
    const name = el.dataset.popup;
    el.id = `file-${name}-panel`;
    all(`[data-tool="${name}"]`).forEach((button) => {
      button.setAttribute('aria-controls', el.id);
      button.setAttribute('aria-expanded', 'false');
    });
  });
  updateStats(content);
  syncLayout();
  syncPreferences();
  find('[data-page="source"]').setAttribute('aria-pressed', 'true');
  stage.dataset.page = 'source';
  if (!edit && kind.id === 'md' && !lines && !restore) changePage('preview');
  pinToolbar();

  requestAnimationFrame(() => {
    if (signal.aborted) return;
    if (edit) editor.focus();
    if (lines) showLines(lines);
    else if (restore) {
      if (restore.range) editor.mark(restore.range);
      else view.dispatch({ selection: restore.selection });
      view.scrollDOM.scrollLeft = restore.left;
      window.scrollTo(0, restore.top);
    }
  });

  return {
    getText: editor.getText,
    showLines,
    snapshot() {
      return {
        top: currentPage === 'source' ? window.scrollY : sourceScroll,
        left: view.scrollDOM.scrollLeft,
        selection: view.state.selection,
        range: editor.getRange(),
      };
    },
    destroy() {
      lifetime.abort();
      clearTimeout(statsTimer);
      editor.destroy();
    },
  };
}
