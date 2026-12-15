import HSDropdown from 'preline/plugins/dropdown-non-auto';
import HSOverlay from 'preline/plugins/overlay-non-auto';
import HSTooltip from 'preline/plugins/tooltip-non-auto';
import { icon } from './icons.js';
import { escapeHtml } from './utils.js';

export { HSDropdown, HSOverlay, HSTooltip };

export function initPreline() {
  HSDropdown.autoInit();
  HSTooltip.autoInit();
  HSOverlay.autoInit();
}

export function reinitPreline(keys = ['dropdown', 'tooltip', 'overlay']) {
  if (keys.includes('dropdown')) HSDropdown.autoInit();
  if (keys.includes('tooltip')) HSTooltip.autoInit();
  if (keys.includes('overlay')) HSOverlay.autoInit();
}

export function showOverlay(id) {
  HSOverlay.open(`#${id}`);
}

export function hideOverlay(id) {
  HSOverlay.close(`#${id}`);
}

/** Thin page-loading bar fixed to the top of the viewport. */
class TopProgress {
  constructor() {
    this.bar = document.getElementById('top-progress');
    this.fill = document.getElementById('top-progress-fill');
    this.timers = new Set();
    this.runId = 0;
  }

  later(callback, delay) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      callback();
    }, delay);
    this.timers.add(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }

  start(duration) {
    this.runId += 1;
    const run = this.runId;
    this.clearTimers();

    this.bar.classList.remove('is-done');
    this.bar.classList.add('is-active');
    this.bar.setAttribute('aria-hidden', 'false');
    this.bar.setAttribute('aria-valuenow', '6');

    this.fill.style.transition = 'none';
    this.fill.style.width = '0%';
    this.fill.style.opacity = '';
    void this.fill.offsetWidth;

    window.requestAnimationFrame(() => {
      if (run !== this.runId) return;
      this.fill.style.transition = `width ${Math.round(duration * 0.52)}ms cubic-bezier(0.15, 0.75, 0.25, 1)`;
      this.fill.style.width = '62%';
      this.bar.setAttribute('aria-valuenow', '62');

      this.later(() => {
        if (run !== this.runId) return;
        this.fill.style.transition = `width ${Math.round(duration * 0.36)}ms ease-out`;
        this.fill.style.width = '86%';
        this.bar.setAttribute('aria-valuenow', '86');

        this.later(() => {
          if (run !== this.runId) return;
          this.fill.style.transition = `width ${Math.round(duration * 0.12)}ms linear`;
          this.fill.style.width = '94%';
          this.bar.setAttribute('aria-valuenow', '94');
        }, duration * 0.64);
      }, duration * 0.52);
    });

    return run;
  }

  finish(run) {
    if (run !== undefined && run !== this.runId) return;
    this.clearTimers();

    // Drop the active state as soon as the route is ready; the bar fades out
    // while the fill snaps to 100%, so the visible loading time is the delay.
    this.bar.classList.remove('is-active');
    this.bar.classList.add('is-done');
    this.bar.setAttribute('aria-hidden', 'true');
    this.bar.setAttribute('aria-valuenow', '100');
    this.fill.style.transition = 'width 140ms ease-out';
    this.fill.style.width = '100%';

    this.later(() => {
      if (run !== undefined && run !== this.runId) return;
      this.bar.classList.remove('is-done');
      this.bar.setAttribute('aria-valuenow', '0');
      this.fill.style.transition = 'none';
      this.fill.style.width = '0%';
      this.fill.style.opacity = '';
    }, 230);
  }
}

export const progress = new TopProgress();

/** Escape user text by default. Pass an options object to allow trusted markup. */
export function toast(message, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;

  while (root.children.length >= 3) {
    root.firstElementChild?.remove();
  }

  const iconName = type === 'success' ? 'circleCheck' : type === 'error' ? 'circleAlert' : 'info';
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = `
    <span class="toast-icon">${icon(iconName, 'size-[18px]')}</span>
    <span class="toast-message">${escapeHtml(message)}</span>
    <button type="button" class="toast-close" aria-label="Dismiss notification">${icon('x', 'size-4')}</button>
  `;

  const remove = () => {
    if (!el.isConnected || el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    window.setTimeout(() => el.remove(), 200);
  };

  el.querySelector('.toast-close')?.addEventListener('click', remove);
  root.appendChild(el);
  window.setTimeout(remove, type === 'error' ? 5200 : 3600);
}

let modalState = null;

export function setModalError(message, focusSelector = null) {
  const errorEl = document.querySelector('#form-modal [data-modal-error]');
  if (errorEl) {
    const text = errorEl.querySelector('[data-modal-error-text]');
    if (text) text.textContent = message;
    else errorEl.textContent = message;
    errorEl.hidden = false;
  }
  if (focusSelector) {
    const field = document.querySelector(`#form-modal ${focusSelector}`);
    field?.focus();
    field?.select?.();
  }
}

export function clearModalError() {
  const errorEl = document.querySelector('#form-modal [data-modal-error]');
  if (errorEl) errorEl.hidden = true;
}

/**
 * Opens the shared Preline modal with a form.
 * `onSubmit(data, form)` may return false to keep the dialog open.
 */
export function openFormModal({
  title,
  submitLabel = 'Create',
  submitClass = 'btn-primary',
  body,
  onSubmit,
  focusSelector = null,
  selectOnFocus = false,
}) {
  const titleEl = document.getElementById('form-modal-title');
  const bodyEl = document.getElementById('form-modal-body');
  const submitEl = document.getElementById('form-modal-submit');
  if (!titleEl || !bodyEl || !submitEl) return;

  titleEl.textContent = title;
  bodyEl.innerHTML = body;
  submitEl.textContent = submitLabel;
  submitEl.className = submitClass;
  modalState = { onSubmit, title };

  showOverlay('form-modal');

  window.setTimeout(() => {
    const target =
      (focusSelector && bodyEl.querySelector(focusSelector)) ||
      bodyEl.querySelector('input:not([type="hidden"]):not([type="checkbox"]), select, textarea');
    if (!target) return;
    target.focus();
    if (selectOnFocus && typeof target.select === 'function') target.select();
  }, 210);
}

export function closeFormModal() {
  modalState = null;
  hideOverlay('form-modal');
}

function setupFormModal() {
  const bodyEl = document.getElementById('form-modal-body');
  if (!bodyEl) return;

  bodyEl.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!modalState) return;
    clearModalError();
    const form = event.target;
    const data = Object.fromEntries(new FormData(form).entries());
    const result = modalState.onSubmit?.(data, form);
    if (result !== false) {
      closeFormModal();
    }
  });
}

setupFormModal();
