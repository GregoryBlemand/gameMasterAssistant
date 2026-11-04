import { api } from './api.js';
import {
  escapeHtml,
  openModal,
  closeModal,
  confirmDialog,
  toast,
  initials,
  readForm
} from './utils.js';
import * as dashboardView from './views/dashboard.js';
import * as charactersView from './views/characters.js';
import * as abilitiesView from './views/abilities.js';
import * as adventureView from './views/adventure.js';
import * as toolsView from './views/tools.js';

const STORAGE_KEY = 'gamemaster.campaignId';

const state = {
  campaigns: [],
  campaignId: null,
  campaign: null,
  route: { name: 'dashboard', params: [] }
};

const dom = {
  sidebar: document.getElementById('sidebar'),
  scrim: document.getElementById('scrim'),
  select: document.getElementById('campaign-select'),
  partyMini: document.getElementById('party-mini'),
  title: document.getElementById('view-title'),
  subtitle: document.getElementById('view-subtitle'),
  actions: document.getElementById('view-actions'),
  view: document.getElementById('view'),
  menuBtn: document.getElementById('menu-btn'),
  editCampaign: document.getElementById('edit-campaign'),
  newCampaign: document.getElementById('new-campaign')
};

/* ------------------------------------------------------------------ Router */

const routes = {
  dashboard: { view: dashboardView, label: 'Tableau de bord' },
  characters: { view: charactersView, label: 'Personnages' },
  abilities: { view: abilitiesView, label: 'Capacités & sorts' },
  adventure: { view: adventureView, label: 'Aventure' },
  tools: { view: toolsView, label: 'Outils du MJ' }
};

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const segments = raw.split('/').filter(Boolean).map(decodeURIComponent);
  if (!segments.length) return { name: 'dashboard', params: [] };
  const [name, ...params] = segments;
  return { name: routes[name] ? name : 'dashboard', params };
}

export function navigate(path) {
  const target = path.startsWith('#') ? path : `#/${path.replace(/^\/+/, '')}`;
  if (location.hash === target) renderRoute();
  else location.hash = target;
}

const ctx = {
  state,
  api,
  navigate,
  reload: () => loadAll(),
  refreshChrome,
  setHeader,
  toast,
  container: dom.view,
  actionsEl: dom.actions
};

function setHeader({ title, subtitle = '', actions = '' }) {
  dom.title.textContent = title;
  dom.subtitle.textContent = subtitle;
  dom.actions.innerHTML = actions;
}

function setActiveNav(name) {
  for (const item of document.querySelectorAll('.nav-item')) {
    item.classList.toggle('active', item.dataset.route === name);
  }
}

function closeNav() {
  document.body.classList.remove('nav-open');
}

async function renderRoute() {
  const route = parseHash();
  state.route = route;
  const entry = routes[route.name] || routes.dashboard;
  setActiveNav(route.name);
  closeNav();

  if (!state.campaignId) {
    renderWelcome();
    return;
  }

  dom.view.innerHTML = '<div class="empty"><div class="empty-icon">⏳</div><div class="empty-title">Chargement…</div></div>';
  setHeader({ title: entry.label, subtitle: '' });

  try {
    await entry.view.render(ctx, route.params);
    dom.view.focus({ preventScroll: true });
  } catch (err) {
    console.error(err);
    setHeader({ title: entry.label, subtitle: '' });
    dom.view.innerHTML = `
      <div class="panel"><div class="empty">
        <div class="empty-icon">⚠</div>
        <div class="empty-title">Impossible de charger cette page</div>
        <p class="muted">${escapeHtml(err.message)}</p>
        <button class="btn btn-primary" id="retry-btn">Réessayer</button>
      </div></div>`;
    document.getElementById('retry-btn')?.addEventListener('click', renderRoute);
  }
}

/* ------------------------------------------------------------- Campaigns */

async function loadCampaigns() {
  state.campaigns = await api.campaigns();
  const stored = Number(localStorage.getItem(STORAGE_KEY));
  const valid = state.campaigns.some((c) => c.id === stored);
  state.campaignId = valid ? stored : state.campaigns[0]?.id ?? null;
  if (state.campaignId) localStorage.setItem(STORAGE_KEY, String(state.campaignId));
  state.campaign = state.campaigns.find((c) => c.id === state.campaignId) || null;
  renderCampaignSelect();
}

function renderCampaignSelect() {
  if (!state.campaigns.length) {
    dom.select.innerHTML = '<option>Aucune campagne</option>';
    dom.select.disabled = true;
    dom.editCampaign.disabled = true;
    return;
  }
  dom.select.disabled = false;
  dom.editCampaign.disabled = false;
  dom.select.innerHTML = state.campaigns
    .map(
      (c) =>
        `<option value="${c.id}" ${c.id === state.campaignId ? 'selected' : ''}>${escapeHtml(c.title)}</option>`
    )
    .join('');
}

async function switchCampaign(id) {
  state.campaignId = Number(id);
  state.campaign = state.campaigns.find((c) => c.id === state.campaignId) || null;
  localStorage.setItem(STORAGE_KEY, String(state.campaignId));
  await refreshChrome();
  navigate('dashboard');
}

async function refreshChrome() {
  if (!state.campaignId) {
    dom.partyMini.innerHTML = '';
    return;
  }
  try {
    const characters = await api.characters(state.campaignId);
    dom.partyMini.innerHTML = characters
      .map(
        (c) =>
          `<button class="mini-avatar" title="${escapeHtml(c.name)} — ${escapeHtml(c.class)} ${c.level}" style="background:${escapeHtml(c.color || '#d9b25e')}" data-char="${c.id}">${escapeHtml(initials(c.name))}</button>`
      )
      .join('');
    for (const btn of dom.partyMini.querySelectorAll('[data-char]')) {
      btn.addEventListener('click', () => navigate(`characters/${btn.dataset.char}`));
    }
  } catch {
    dom.partyMini.innerHTML = '';
  }
}

async function loadAll() {
  await loadCampaigns();
  await refreshChrome();
  await renderRoute();
}

/* --------------------------------------------------------------- Welcome */

function renderWelcome() {
  setActiveNav('dashboard');
  setHeader({ title: 'Bienvenue', subtitle: 'Créez votre première campagne pour commencer' });
  dom.view.innerHTML = `
    <div class="hero">
      <div class="hero-eyebrow">Table du Maître</div>
      <h2 class="hero-title">Préparez votre prochaine aventure</h2>
      <p class="hero-desc">Gérez les fiches de vos joueurs, leurs capacités, la trame de l’aventure, les PNJ et les quêtes — le tout depuis un seul écran.</p>
      <button class="btn btn-primary" id="welcome-create">Créer une campagne</button>
    </div>`;
  document.getElementById('welcome-create').addEventListener('click', () => openCampaignForm());
}

/* ------------------------------------------------------------ Campaign form */

function campaignFormBody(campaign = {}) {
  return `
    <form id="campaign-form">
      <div class="field">
        <label for="c-title">Titre de la campagne *</label>
        <input id="c-title" name="title" required autofocus value="${escapeHtml(campaign.title || '')}" placeholder="Ex. Les Ombres de Valmore" />
      </div>
      <div class="field">
        <label for="c-description">Description</label>
        <textarea id="c-description" name="description" placeholder="Le pitch de votre campagne…">${escapeHtml(campaign.description || '')}</textarea>
      </div>
      <div class="form-grid">
        <div class="field">
          <label for="c-setting">Lieu / univers</label>
          <input id="c-setting" name="setting" value="${escapeHtml(campaign.setting || '')}" placeholder="Ex. Royaume de Hauterive" />
        </div>
        <div class="field">
          <label for="c-level">Niveaux</label>
          <input id="c-level" name="level_range" value="${escapeHtml(campaign.level_range || '')}" placeholder="Ex. Niveau 1 à 5" />
        </div>
      </div>
      <div class="field">
        <label for="c-status">Statut</label>
        <select id="c-status" name="status">
          <option value="active" ${campaign.status === 'active' || !campaign.status ? 'selected' : ''}>En cours</option>
          <option value="paused" ${campaign.status === 'paused' ? 'selected' : ''}>En pause</option>
          <option value="done" ${campaign.status === 'done' ? 'selected' : ''}>Terminée</option>
        </select>
      </div>
    </form>`;
}

function openCampaignForm(campaign = null) {
  const isEdit = Boolean(campaign?.id);
  openModal({
    title: isEdit ? 'Modifier la campagne' : 'Nouvelle campagne',
    subtitle: isEdit ? campaign.title : 'Donnez un nom et un cadre à votre aventure',
    body: campaignFormBody(campaign || {}),
    footer: `
      ${isEdit ? '<button class="btn btn-danger" data-act="delete" type="button">Supprimer</button><div class="spacer"></div>' : '<div class="spacer"></div>'}
      <button class="btn btn-ghost" data-act="cancel" type="button">Annuler</button>
      <button class="btn btn-primary" data-act="save" type="button">${isEdit ? 'Enregistrer' : 'Créer la campagne'}</button>`,
    onMount: ({ modal, close }) => {
      const form = modal.querySelector('#campaign-form');
      const save = async () => {
        if (!form.reportValidity()) return;
        const payload = readForm(form);
        try {
          let saved;
          if (isEdit) saved = await api.updateCampaign(campaign.id, payload);
          else saved = await api.createCampaign(payload);
          close();
          await loadCampaigns();
          state.campaignId = saved.id;
          state.campaign = state.campaigns.find((c) => c.id === saved.id) || null;
          localStorage.setItem(STORAGE_KEY, String(saved.id));
          renderCampaignSelect();
          await refreshChrome();
          toast(isEdit ? 'Campagne mise à jour.' : 'Campagne créée.');
          navigate('dashboard');
        } catch (err) {
          toast(err.message, 'error');
        }
      };

      modal.querySelector('[data-act="save"]').addEventListener('click', save);
      modal.querySelector('[data-act="cancel"]').addEventListener('click', close);
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        save();
      });

      modal.querySelector('[data-act="delete"]')?.addEventListener('click', async () => {
        close();
        const ok = await confirmDialog({
          title: 'Supprimer la campagne',
          message: `Supprimer « ${campaign.title} » ? Les personnages, PNJ, scènes et quêtes associés seront définitivement perdus.`,
          confirmLabel: 'Supprimer définitivement',
          danger: true
        });
        if (!ok) return;
        try {
          await api.deleteCampaign(campaign.id);
          localStorage.removeItem(STORAGE_KEY);
          await loadAll();
          toast('Campagne supprimée.');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  });
}

/* ---------------------------------------------------------------- Events */

dom.select.addEventListener('change', (event) => switchCampaign(event.target.value));
dom.menuBtn.addEventListener('click', () => document.body.classList.toggle('nav-open'));
dom.scrim.addEventListener('click', closeNav);
dom.newCampaign.addEventListener('click', () => openCampaignForm());
dom.editCampaign.addEventListener('click', () => {
  if (state.campaign) openCampaignForm(state.campaign);
});

window.addEventListener('hashchange', renderRoute);

for (const item of document.querySelectorAll('.nav-item')) {
  item.addEventListener('click', () => closeNav());
}

/* ------------------------------------------------------------------ Boot */

(async function boot() {
  try {
    await loadAll();
    if (!location.hash) navigate('dashboard');
    else renderRoute();
  } catch (err) {
    console.error(err);
    dom.view.innerHTML = `
      <div class="panel"><div class="empty">
        <div class="empty-icon">⚠</div>
        <div class="empty-title">Le serveur est injoignable</div>
        <p class="muted">${escapeHtml(err.message)}</p>
      </div></div>`;
  }
})();
