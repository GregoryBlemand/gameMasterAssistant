import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './lib/api.js';
import { AppContext } from './lib/app-context.js';
import { hashTarget, useHashRoute } from './lib/hash.js';
import { initials } from './lib/utils.js';
import { useToast } from './components/ToastProvider.jsx';
import { CampaignForm } from './components/CampaignForm.jsx';
import { DashboardView } from './views/DashboardView.jsx';
import { CharactersView } from './views/CharactersView.jsx';
import { AbilitiesView } from './views/AbilitiesView.jsx';
import { AdventureView } from './views/AdventureView.jsx';
import { ToolsView } from './views/ToolsView.jsx';
import { FALLBACK_SYSTEMS, resolveSystem } from './systems/index.js';

const STORAGE_KEY = 'gamemaster.campaignId';

const NAV_BASE = [
  { name: 'dashboard', icon: '⌂' },
  { name: 'characters', icon: '♟' },
  { name: 'abilities', icon: '✦' },
  { name: 'adventure', icon: '🗺' },
  { name: 'tools', icon: '⚄' }
];

function navLabel(name, system) {
  const isCats = system?.id === 'cats';
  if (name === 'dashboard') return 'Tableau de bord';
  if (name === 'characters') return isCats ? 'Chatons' : 'Personnages';
  if (name === 'abilities') return isCats ? 'Talents & miagie' : 'Capacités & sorts';
  if (name === 'adventure') return 'Aventure';
  if (name === 'tools') return 'Outils du MJ';
  return name;
}

function buildNavItems(system) {
  return NAV_BASE.map((item) => ({ ...item, label: navLabel(item.name, system) }));
}

export function App() {
  const route = useHashRoute();
  const toast = useToast();
  const [campaigns, setCampaigns] = useState([]);
  const [systems, setSystems] = useState(FALLBACK_SYSTEMS);
  const [campaignId, setCampaignId] = useState(null);
  const [party, setParty] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fatalError, setFatalError] = useState(null);
  const [header, setHeader] = useState({ title: 'Tableau de bord', subtitle: '', actions: null });
  const [campaignModal, setCampaignModal] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const campaign = useMemo(
    () => campaigns.find((item) => item.id === campaignId) || null,
    [campaigns, campaignId]
  );

  const system = useMemo(
    () => resolveSystem(systems, campaign?.system),
    [systems, campaign?.system]
  );

  const navItems = useMemo(() => buildNavItems(system), [system]);
  const routeLabels = useMemo(
    () => Object.fromEntries(navItems.map((item) => [item.name, item.label])),
    [navItems]
  );

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  const navigate = useCallback(
    (path) => {
      const target = hashTarget(path);
      setNavOpen(false);
      const nextName = target.replace(/^#\/?/, '').split('/')[0] || 'dashboard';
      setHeader({ title: routeLabels[nextName] || 'Tableau de bord', subtitle: '', actions: null });
      if (window.location.hash === target) refresh();
      else window.location.hash = target;
    },
    [refresh, routeLabels]
  );

  const loadCampaigns = useCallback(async (preferredId) => {
    const list = await api.campaigns();
    setCampaigns(list);
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    const preferred = preferredId != null ? list.find((item) => item.id === Number(preferredId)) : null;
    const storedCampaign = list.find((item) => item.id === stored);
    const next = preferred || storedCampaign || list[0] || null;
    setCampaignId(next?.id ?? null);
    if (next) localStorage.setItem(STORAGE_KEY, String(next.id));
    else localStorage.removeItem(STORAGE_KEY);
    return list;
  }, []);

  const refreshChrome = useCallback(async () => {
    if (!campaignId) {
      setParty([]);
      return;
    }
    try {
      setParty(await api.characters(campaignId));
    } catch {
      setParty([]);
    }
  }, [campaignId]);

  useEffect(() => {
    let cancelled = false;
    api
      .gameSystems()
      .then((list) => {
        if (!cancelled && Array.isArray(list) && list.length) setSystems(list);
      })
      .catch(() => {
        /* Le catalogue local sert de secours. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadCampaigns();
        if (!cancelled && !window.location.hash) window.location.hash = '#/dashboard';
      } catch (err) {
        if (!cancelled) setFatalError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadCampaigns]);

  useEffect(() => {
    if (campaignId) localStorage.setItem(STORAGE_KEY, String(campaignId));
    else localStorage.removeItem(STORAGE_KEY);
  }, [campaignId]);

  useEffect(() => {
    refreshChrome();
  }, [refreshChrome, refreshKey]);

  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
    return () => document.body.classList.remove('nav-open');
  }, [navOpen]);

  const context = {
    api,
    campaign,
    campaignId,
    campaigns,
    navigate,
    refresh,
    refreshChrome,
    refreshKey,
    setHeader,
    systems,
    system,
    systemId: system?.id || 'dnd5e',
    toast
  };

  const switchCampaign = (value) => {
    setCampaignId(Number(value));
    navigate('dashboard');
  };

  const handleCampaignSaved = async (saved) => {
    await loadCampaigns(saved.id);
    navigate('dashboard');
  };

  const handleCampaignDeleted = async () => {
    localStorage.removeItem(STORAGE_KEY);
    await loadCampaigns();
    navigate('dashboard');
  };

  const welcomeHeader = {
    title: 'Bienvenue',
    subtitle: 'Créez votre première campagne pour commencer',
    actions: null
  };
  const activeHeader = campaignId ? header : welcomeHeader;

  let content;
  if (loading) {
    content = (
      <div className="empty">
        <div className="empty-icon">⏳</div>
        <div className="empty-title">Chargement…</div>
      </div>
    );
  } else if (fatalError) {
    content = (
      <div className="panel">
        <div className="empty">
          <div className="empty-icon">⚠</div>
          <div className="empty-title">Le serveur est injoignable</div>
          <p className="muted">{fatalError}</p>
          <button
            className="btn btn-primary"
            type="button"
            onClick={() => {
              setLoading(true);
              setFatalError(null);
              loadCampaigns()
                .catch((err) => setFatalError(err.message))
                .finally(() => setLoading(false));
            }}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  } else if (!campaignId) {
    content = <Welcome onCreate={() => setCampaignModal({ campaign: null })} />;
  } else if (route.name === 'characters') {
    content = <CharactersView params={route.params} />;
  } else if (route.name === 'abilities') {
    content = <AbilitiesView />;
  } else if (route.name === 'adventure') {
    content = <AdventureView params={route.params} />;
  } else if (route.name === 'tools') {
    content = <ToolsView />;
  } else {
    content = <DashboardView />;
  }

  return (
    <AppContext.Provider value={context}>
      <div className="app">
        <aside className="sidebar" id="sidebar">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              ⚔
            </div>
            <div className="brand-text">
              <strong>Table du Maître</strong>
              <span>Assistant de JDR</span>
            </div>
          </div>

          <div className="campaign-switcher">
            <label htmlFor="campaign-select">Campagne</label>
            <select
              id="campaign-select"
              aria-label="Choisir une campagne"
              value={campaignId ?? ''}
              disabled={!campaigns.length}
              onChange={(event) => switchCampaign(event.target.value)}
            >
              {campaigns.length ? (
                campaigns.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))
              ) : (
                <option>Aucune campagne</option>
              )}
            </select>
            {system ? (
              <div className="system-badge" title={system.description || system.label}>
                <span aria-hidden="true">{system.icon}</span>
                <span>{system.short_label || system.label}</span>
              </div>
            ) : null}
            <div className="campaign-switcher-actions">
              <button
                className="btn btn-ghost btn-sm"
                id="edit-campaign"
                type="button"
                title="Modifier la campagne"
                disabled={!campaign}
                onClick={() => setCampaignModal({ campaign })}
              >
                ✎ Modifier
              </button>
              <button
                className="btn btn-ghost btn-sm"
                id="new-campaign"
                type="button"
                title="Nouvelle campagne"
                onClick={() => setCampaignModal({ campaign: null })}
              >
                ＋ Nouvelle
              </button>
            </div>
          </div>

          <nav className="nav" aria-label="Navigation principale">
            {navItems.map((item) => (
              <a
                key={item.name}
                href={`#/${item.name}`}
                data-route={item.name}
                className={`nav-item ${route.name === item.name ? 'active' : ''}`}
                onClick={() => setNavOpen(false)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="party-mini" id="party-mini">
              {party.map((character) => (
                <button
                  key={character.id}
                  className="mini-avatar"
                  title={
                    character.system === 'cats'
                      ? `${character.name} — ${character.system_data?.childhood || 'Chaton'}`
                      : `${character.name} — ${character.class} ${character.level}`
                  }
                  style={{ background: character.color || '#d9b25e' }}
                  type="button"
                  onClick={() => navigate(`characters/${character.id}`)}
                >
                  {initials(character.name)}
                </button>
              ))}
            </div>
            <div className="hint">
              Données sauvegardées localement dans <code>data/gamemaster.db</code>
            </div>
          </div>
        </aside>

        {navOpen ? <div className="scrim" id="scrim" onClick={() => setNavOpen(false)} /> : null}

        <main className="main" id="main">
          <header className="topbar">
            <button
              className="icon-btn menu-btn"
              id="menu-btn"
              type="button"
              aria-label="Ouvrir le menu"
              onClick={() => setNavOpen((value) => !value)}
            >
              ☰
            </button>
            <div className="topbar-title">
              <h1 id="view-title">{activeHeader.title}</h1>
              <p id="view-subtitle">{activeHeader.subtitle}</p>
            </div>
            <div className="topbar-actions" id="view-actions">
              {activeHeader.actions}
            </div>
          </header>
          <div className="view" id="view" tabIndex={-1}>
            {content}
          </div>
        </main>
      </div>

      {campaignModal ? (
        <CampaignForm
          campaign={campaignModal.campaign}
          onClose={() => setCampaignModal(null)}
          onSaved={handleCampaignSaved}
          onDeleted={handleCampaignDeleted}
        />
      ) : null}
    </AppContext.Provider>
  );
}

function Welcome({ onCreate }) {
  return (
    <div className="hero">
      <div className="hero-eyebrow">Table du Maître</div>
      <h2 className="hero-title">Préparez votre prochaine aventure</h2>
      <p className="hero-desc">
        Gérez les fiches de vos joueurs, leurs capacités, la trame de l’aventure, les PNJ et les quêtes — le tout
        depuis un seul écran.
      </p>
      <button className="btn btn-primary" id="welcome-create" type="button" onClick={onCreate}>
        Créer une campagne
      </button>
    </div>
  );
}
