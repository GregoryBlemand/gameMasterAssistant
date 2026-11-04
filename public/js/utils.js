export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

export function abilityMod(score) {
  return Math.floor((Number(score) - 10) / 2);
}

export function fmtMod(value) {
  const n = Number(value) || 0;
  return n >= 0 ? `+${n}` : `${n}`;
}

export function proficiencyBonus(level) {
  return 2 + Math.floor((Math.max(1, Number(level) || 1) - 1) / 4);
}

export function initials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function debounce(fn, delay = 220) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function hpPercent(current, max) {
  const m = Number(max) || 0;
  if (m <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((Number(current) / m) * 100)));
}

export function hpClass(current, max) {
  const pct = hpPercent(current, max);
  if (pct <= 25) return 'low';
  if (pct <= 50) return 'warn';
  return '';
}

export function hpBar(cur, max, large = false) {
  const pct = hpPercent(cur, max);
  return `<div class="hp-bar ${large ? 'lg' : ''}"><div class="hp-fill ${hpClass(cur, max)}" style="width:${pct}%"></div></div>`;
}

export function slug(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/* ------------------------------------------------------------------- Toast */

export function toast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .25s, transform .25s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(16px)';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/* ------------------------------------------------------------------- Modal */

let activeModal = null;

export function closeModal() {
  if (!activeModal) return;
  const { backdrop, onClose } = activeModal;
  activeModal = null;
  document.removeEventListener('keydown', onEscape, true);
  document.body.style.overflow = '';
  backdrop.remove();
  if (typeof onClose === 'function') onClose();
}

function onEscape(event) {
  if (event.key === 'Escape') {
    event.stopPropagation();
    closeModal();
  }
}

export function openModal({
  title = '',
  subtitle = '',
  body = '',
  footer = '',
  wide = false,
  onMount,
  onClose,
  dismissable = true
} = {}) {
  closeModal();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${escapeAttr(title)}">
      <div class="modal-head">
        <div>
          <h2>${escapeHtml(title)}</h2>
          ${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ''}
        </div>
        <button class="modal-close" type="button" aria-label="Fermer">×</button>
      </div>
      <div class="modal-body"></div>
      ${footer ? '<div class="modal-foot"></div>' : ''}
    </div>`;

  const modal = backdrop.querySelector('.modal');
  const bodyEl = modal.querySelector('.modal-body');
  const footerEl = modal.querySelector('.modal-foot');
  if (body instanceof Node) bodyEl.appendChild(body);
  else bodyEl.innerHTML = body;
  if (footerEl) {
    if (footer instanceof Node) footerEl.appendChild(footer);
    else footerEl.innerHTML = footer;
  }

  document.getElementById('modal-root').appendChild(backdrop);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onEscape, true);

  activeModal = { backdrop, modal, onClose };

  const closeBtn = modal.querySelector('.modal-close');
  if (dismissable) {
    closeBtn.style.display = '';
    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) closeModal();
    });
  } else {
    closeBtn.style.display = 'none';
  }

  const controller = { backdrop, modal, close: closeModal, closeBtn };
  if (typeof onMount === 'function') onMount(controller);

  const focusTarget = modal.querySelector('[autofocus], input, textarea, select, button');
  if (focusTarget) focusTarget.focus();

  return controller;
}

export function confirmDialog({
  title = 'Confirmer',
  message = 'Êtes-vous sûr ?',
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = false
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
      closeModal();
    };

    openModal({
      title,
      body: `<p class="confirm-text">${escapeHtml(message)}</p>`,
      footer: `
        <button class="btn btn-ghost" data-act="cancel" type="button">${escapeHtml(cancelLabel)}</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok" type="button">${escapeHtml(confirmLabel)}</button>`,
      onMount: ({ modal }) => {
        modal.querySelector('[data-act="cancel"]').addEventListener('click', () => finish(false));
        modal.querySelector('[data-act="ok"]').addEventListener('click', () => finish(true));
      },
      onClose: () => finish(false)
    });
  });
}

/* -------------------------------------------------------------- DOM helper */

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(child));
  }
  return node;
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

export function readForm(form) {
  const data = {};
  for (const [key, value] of new FormData(form).entries()) {
    data[key] = value;
  }
  return data;
}
