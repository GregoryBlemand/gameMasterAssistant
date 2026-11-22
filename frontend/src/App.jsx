import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, clearToken, setToken } from './lib/api.js';
import { AppContext } from './lib/app-context.js';
import { hashTarget, parseHash, useHashRoute } from './lib/hash.js';
import { initials } from './lib/utils.js';
import { useToast } from './components/ToastProvider.jsx';
import { CampaignForm } from './components/CampaignForm.jsx';
import { InviteModal } from './components/InviteModal.jsx';
import { MembersModal } from './components/MembersModal.jsx';
import { AuthView } from './views/AuthView.jsx';
import { VerifyEmailView } from './views/VerifyEmailView.jsx';
import { ForgotPasswordView } from './views/ForgotPasswordView.jsx';
import { ResetPasswordView } from './views/ResetPasswordView.jsx';
import { TwoFactorView } from './views/TwoFactorView.jsx';
import { CampaignsView } from './views/CampaignsView.jsx';
import { InviteView } from './views/InviteView.jsx';
import { DashboardView } from './views/DashboardView.jsx';
import { CharactersView } from './views/CharactersView.jsx';
import { PlayerSpace } from './views/PlayerSpace.jsx';
import { AbilitiesView } from './views/AbilitiesView.jsx';
import { AdventureView } from './views/AdventureView.jsx';
import { ToolsView } from './views/ToolsView.jsx';
import { FALLBACK_SYSTEMS, resolveSystem } from './systems/index.js';

const STORAGE_KEY = 'gamemaster.campaignId';
const PENDING_INVITE_KEY = 'gamemaster.pendingInvite';

const GM_NAV = [
  { name: 'dashboard', icon: '⌂' },
  { name: 'characters', icon: '♟' },
  { name: 'abilities', icon: '✦' },
  { name: 'adventure', icon: '🗺' },
  { name: 'tools', icon: '⚄' }
];

const PLAYER_NAV = [{ name: 'characters', icon: '♟' }];

function navLabel(name, system) {
  const isCats = system?.id === 'cats';
  const isCyberpunk = system?.id === 'cyberpunk';
  if (name === 'dashboard') return 'Tableau de bord';
  if (name === 'characters') return isCats ? 'Mes chatons' : isCyberpunk ? 'L’équipe' : 'Mes fiches';
  if (name === 'abilities') {
    return isCats ? 'Talents & miagie' : isCyberpunk ? 'Capacités & cyberware' : 'Capacités & sorts';
  }
  if (name === 'adventure') return 'Aventure';
  if (name === 'tools') return 'Outils du MJ';
  return name;
}

function buildNavItems(system) {
  return GM_NAV.map((item) => ({ ...item, label: navLabel(item.name, system) }));
}

function routeTitle(name, role, system) {
  if (name === 'campaigns') return 'Mes campagnes';
  if (name === 'characters') return role === 'gm' ? navLabel('characters', system) : 'Mes fiches';
  return buildNavItems(system).find((item) => item.name === name)?.label || 'Table du Maître';
}

export function App() {
  const route = useHashRoute();
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [campaigns, setCampaigns] = useState([]);
  const [campaignsReady, setCampaignsReady] = useState(false);
  const [systems, setSystems] = useState(FALLBACK_SYSTEMS);
  const [campaignId, setCampaignId] = useState(null);
  const [party, setParty] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fatalError, setFatalError] = useState(null);
  const [header, setHeader] = useState({ title: 'Table du Maître', subtitle: '', actions: null });
  const [campaignModal, setCampaignModal] = useState(null);
  const [inviteCampaign, setInviteCampaign] = useState(null);
  const [membersCampaign, setMembersCampaign] = useState(null);
  const [invitationPreview, setInvitationPreview] = useState(null);
  const [pendingInvite, setPendingInvite] = useState(() => sessionStorage.getItem(PENDING_INVITE_KEY) || '');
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

  const roleFor = useCallback(
    (id) => user?.campaigns?.find((item) => item.id === id)?.role || null,
    [user]
  );

  const role = campaignId ? roleFor(campaignId) : null;
  const isGameMaster = role === 'gm';

  const navItems = useMemo(() => {
    if (!isGameMaster) return PLAYER_NAV.map((item) => ({ ...item, label: 'Mes fiches' }));
    return buildNavItems(system);
  }, [isGameMaster, system]);

  const routeLabels = useMemo(
    () => Object.fromEntries(navItems.map((item) => [item.name, item.label])),
    [navItems]
  );

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);

  const navigate = useCallback(
    (path) => {
      const target = hashTarget(path);
      setNavOpen(false);
      if (window.location.hash === target) {
        if (target === '#/campaigns') {
          // Recharger les campagnes si l’utilisateur reclique sur le lien courant.
          api.campaigns().then(setCampaigns).catch(() => {});
        }
        refresh();
        return;
      }
      window.location.hash = target;
    },
    [refresh]
  );

  const refreshSession = useCallback(async () => {
    const me = await api.me();
    setUser(me);
    return me;
  }, []);

  const loadCampaigns = useCallback(async (preferredId) => {
    const list = await api.campaigns();
    setCampaigns(list);
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    const preferred = preferredId != null ? list.find((item) => item.id === Number(preferredId)) : null;
    const storedCampaign = list.find((item) => item.id === stored);
    const next = preferred || storedCampaign || null;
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

  // Restauration de la session au chargement.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Sans token en mémoire, le client tente le refresh via le cookie HttpOnly.
        const me = await api.me();
        if (!cancelled) setUser(me);
      } catch {
        clearToken();
      } finally {
        if (!cancelled) setAuthReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Expiration du token signalée par le client API.
  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setCampaigns([]);
      setCampaignId(null);
      setParty([]);
      // Un lien direct vers un parcours public (inscription, vérification d'email,
      // reset, 2FA, invitation) ne doit pas être détourné vers la connexion :
      // le sonde `/api/me` sans cookie échoue toujours en 401 au chargement.
      const publicRoute = ['login', 'register', 'verify-email', 'forgot-password', 'reset-password', '2fa', 'invite']
        .includes(parseHash().name);
      if (window.location.hash && !publicRoute) {
        window.location.hash = '#/login';
      }
    };
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  // Catalogue des systèmes.
  useEffect(() => {
    if (!user) return undefined;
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
  }, [user?.id]);

  // Chargement initial des campagnes après connexion.
  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    setLoading(true);
    setCampaignsReady(false);
    setFatalError(null);
    loadCampaigns()
      .catch((err) => {
        if (!cancelled) setFatalError(err.message);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setCampaignsReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, loadCampaigns]);

  useEffect(() => {
    if (!campaignId) {
      if (campaignsReady) localStorage.removeItem(STORAGE_KEY);
      setParty([]);
      return;
    }
    localStorage.setItem(STORAGE_KEY, String(campaignId));
    refreshChrome();
  }, [campaignId, campaignsReady, refreshChrome, refreshKey]);

  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
    return () => document.body.classList.remove('nav-open');
  }, [navOpen]);

  // Redirections de confort selon le rôle et la route.
  useEffect(() => {
    if (!user) return;
    // Les parcours de compte restent accessibles même connecté (lien d’email).
    if (['verify-email', 'forgot-password', 'reset-password', '2fa'].includes(route.name)) return;
    if (route.name === 'login' || route.name === 'register') {
      window.location.hash = pendingInvite ? `#/invite/${pendingInvite}` : '#/campaigns';
      return;
    }
    if (route.name === 'invite') return;
    if (!campaignsReady) return;
    if (!campaignId) {
      if (route.name !== 'campaigns') window.location.hash = '#/campaigns';
      return;
    }
    if ((role === 'player' || role == null) && ['dashboard', 'abilities', 'adventure', 'tools'].includes(route.name)) {
      window.location.hash = '#/characters';
    }
  }, [user, route.name, campaignId, campaignsReady, role, pendingInvite]);

  useEffect(() => {
    if (!user) return;
    if (route.name === 'campaigns') {
      setHeader({ title: 'Mes campagnes', subtitle: user.display_name || '', actions: null });
    } else {
      setHeader((current) => ({
        ...current,
        title: routeTitle(route.name, role, system)
      }));
    }
  }, [route.name, role, system, user]);

  // Ajuste le titre du bandeau lors d’un changement de campagne.
  useEffect(() => {
    if (!user || route.name === 'campaigns' || route.name === 'invite') return;
    setHeader((current) => {
      if (current.title === 'Mes campagnes') {
        return { ...current, title: routeTitle(route.name, role, system), subtitle: campaign?.title || '' };
      }
      return current;
    });
  }, [campaign?.title, role, route.name, system, user]);

  const handleAuthenticated = async (authenticatedUser) => {
    let sessionUser = authenticatedUser;
    try {
      // Le token vient d’être stocké : on recharge le profil complet (campagnes et rôles).
      sessionUser = await api.me();
    } catch {
      /* On garde le profil renvoyé par la connexion. */
    }
    setUser(sessionUser);
    setAuthReady(true);
    const target = pendingInvite || sessionStorage.getItem(PENDING_INVITE_KEY);
    if (target) {
      setPendingInvite(target);
      navigate(`invite/${target}`);
    } else {
      navigate('campaigns');
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      /* Le token est sans état. */
    }
    clearToken();
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    setUser(null);
    setCampaigns([]);
    setCampaignId(null);
    setParty([]);
    setPendingInvite('');
    setInvitationPreview(null);
    setToken('');
    window.location.hash = '#/login';
  };

  const handleRequireAuth = (mode, preview, token) => {
    const inviteToken = token || route.params[0] || pendingInvite;
    if (inviteToken) {
      sessionStorage.setItem(PENDING_INVITE_KEY, inviteToken);
      setPendingInvite(inviteToken);
    }
    if (preview) setInvitationPreview(preview);
    navigate(mode);
  };

  const handleJoined = async (result) => {
    try {
      const me = await refreshSession();
      setUser(me);
      await loadCampaigns(result.campaign.id);
      setCampaignId(result.campaign.id);
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    setPendingInvite('');
    setInvitationPreview(null);
    navigate(result.role === 'gm' ? 'dashboard' : 'characters');
  };

  const openCampaign = (item) => {
    const campaignRole = item.role || roleFor(item.id);
    setCampaignId(item.id);
    navigate(campaignRole === 'gm' ? 'dashboard' : 'characters');
  };

  const switchCampaign = (value) => {
    const item = campaigns.find((entry) => entry.id === Number(value));
    if (item) openCampaign(item);
  };

  const handleCampaignSaved = async (saved) => {
    try {
      const me = await refreshSession();
      setUser(me);
      await loadCampaigns(saved.id);
      setCampaignId(saved.id);
    } catch (err) {
      toast(err.message, 'error');
    }
    navigate('dashboard');
  };

  const handleCampaignDeleted = async () => {
    try {
      const me = await refreshSession();
      setUser(me);
      await loadCampaigns();
    } catch (err) {
      toast(err.message, 'error');
    }
    setCampaignId(null);
    navigate('campaigns');
  };

  // --- Rendu non authentifié -------------------------------------------------
  if (!authReady) {
    return (
      <div className="auth-screen">
        <div className="empty">
          <div className="empty-icon">⏳</div>
          <div className="empty-title">Chargement de la table…</div>
        </div>
      </div>
    );
  }

  // --- Parcours de compte (accessibles avec ou sans session) -----------------
  if (route.name === 'verify-email') {
    return (
      <VerifyEmailView
        token={route.params[0]}
        onAuthenticated={handleAuthenticated}
        onGoLogin={() => navigate('login')}
      />
    );
  }

  if (route.name === 'forgot-password') {
    return <ForgotPasswordView onGoLogin={() => navigate('login')} />;
  }

  if (route.name === 'reset-password') {
    return (
      <ResetPasswordView
        token={route.params[0]}
        onAuthenticated={handleAuthenticated}
        onGoLogin={() => navigate('login')}
      />
    );
  }

  if (route.name === '2fa') {
    if (!user) {
      window.location.hash = '#/login';
      return null;
    }
    return (
      <TwoFactorView
        user={user}
        onUpdated={refreshSession}
        onGoCampaigns={() => navigate('campaigns')}
      />
    );
  }

  if (!user) {
    if (route.name === 'invite' && route.params[0]) {
      return (
        <InviteView
          token={route.params[0]}
          user={null}
          onRequireAuth={(mode, preview) => handleRequireAuth(mode, preview, route.params[0])}
          onJoined={() => {}}
          onGoCampaigns={() => navigate('login')}
        />
      );
    }
    return (
      <AuthView
        mode={route.name === 'register' ? 'register' : 'login'}
        invitation={invitationPreview}
        onAuthenticated={handleAuthenticated}
        onSwitch={(mode) => navigate(mode)}
      />
    );
  }

  if (route.name === 'invite' && route.params[0]) {
    return (
      <InviteView
        token={route.params[0]}
        user={user}
        onRequireAuth={(mode, preview) => handleRequireAuth(mode, preview, route.params[0])}
        onJoined={handleJoined}
        onGoCampaigns={() => navigate('campaigns')}
      />
    );
  }

  // --- Contexte de l’application --------------------------------------------
  const context = {
    api,
    user,
    campaign,
    campaignId,
    campaigns,
    isGameMaster,
    navigate,
    openCampaign,
    openInvite: (item) => setInviteCampaign(item),
    openMembers: (item) => setMembersCampaign(item),
    openCreate: () => setCampaignModal({ campaign: null }),
    refresh,
    refreshChrome,
    refreshKey,
    refreshSession,
    role,
    roleFor,
    setHeader,
    systems,
    system,
    systemId: system?.id || 'dnd5e',
    toast
  };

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
  } else if (route.name === 'campaigns' || !campaignId) {
    content = <CampaignsView />;
  } else if (route.name === 'characters') {
    content = <CharactersView params={route.params} />;
  } else if (!isGameMaster) {
    content = <PlayerSpace />;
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

          <button className="campaigns-link" type="button" onClick={() => navigate('campaigns')}>
            <span aria-hidden="true">◧</span> Mes campagnes
          </button>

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
                    {roleFor(item.id) === 'gm' ? ' · MJ' : ''}
                  </option>
                ))
              ) : (
                <option>Aucune campagne</option>
              )}
            </select>
            {system && campaign ? (
              <div className="system-badge" title={system.description || system.label}>
                <span aria-hidden="true">{system.icon}</span>
                <span>{system.short_label || system.label}</span>
              </div>
            ) : null}
            <div className="campaign-switcher-actions">
              {isGameMaster && campaign ? (
                <>
                  <button
                    className="btn btn-ghost btn-sm"
                    id="edit-campaign"
                    type="button"
                    title="Modifier la campagne"
                    onClick={() => setCampaignModal({ campaign })}
                  >
                    ✎ Modifier
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    id="invite-campaign"
                    type="button"
                    title="Inviter des joueurs"
                    onClick={() => setInviteCampaign(campaign)}
                  >
                    🔗 Inviter
                  </button>
                </>
              ) : null}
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
            {campaign
              ? navItems.map((item) => (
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
                ))
              : null}
          </nav>

          <div className="sidebar-foot">
            {campaign ? (
              <div className="party-mini" id="party-mini">
                {party.map((character) => (
                  <button
                    key={character.id}
                    className="mini-avatar"
                    title={
                      system?.id === 'cats'
                        ? `${character.name} — ${character.system_data?.childhood || 'Chaton'}`
                        : system?.id === 'cyberpunk'
                          ? `${character.name} — ${character.system_data?.role || 'Edgerunner'}`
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
            ) : null}

            <div className="account-box">
              <div className="account-avatar">{initials(user.display_name || user.email)}</div>
              <div className="account-id">
                <strong>{user.display_name}</strong>
                <span>{user.email}</span>
              </div>
              <button
                className="icon-btn"
                id="account-2fa"
                type="button"
                title={user.two_factor_enabled ? 'Double authentification activée' : 'Activer la double authentification'}
                onClick={() => navigate('2fa')}
              >
                🔐
              </button>
              <button className="icon-btn" type="button" title="Se déconnecter" onClick={handleLogout}>
                ⎋
              </button>
            </div>
            <div className="hint">Données sauvegardées sur le serveur.</div>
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
              <h1 id="view-title">{header.title}</h1>
              <p id="view-subtitle">{header.subtitle}</p>
            </div>
            <div className="topbar-actions" id="view-actions">
              {header.actions}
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

      {inviteCampaign ? (
        <InviteModal campaign={inviteCampaign} onClose={() => setInviteCampaign(null)} />
      ) : null}

      {membersCampaign ? (
        <MembersModal campaign={membersCampaign} onClose={() => setMembersCampaign(null)} />
      ) : null}
    </AppContext.Provider>
  );
}
