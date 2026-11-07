import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';
import { resolveSystem, FALLBACK_SYSTEMS } from '../systems/index.js';

export function InviteView({ token, user, onRequireAuth, onJoined, onGoCampaigns }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    api
      .invitation(token)
      .then((invitation) => {
        if (!cancelled) setData(invitation);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const system = data?.campaign
    ? resolveSystem(FALLBACK_SYSTEMS, data.campaign.system)
    : null;

  const join = async () => {
    setJoining(true);
    try {
      const result = await api.acceptInvitation(token);
      toast(`Vous avez rejoint « ${result.campaign.title} ».`);
      onJoined?.(result);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="invite-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            ⚔
          </div>
          <div>
            <strong>Table du Maître</strong>
            <span>Invitation à une campagne</span>
          </div>
        </div>

        {error ? (
          <div className="invite-invalid">
            <div className="empty-icon">⚠</div>
            <h1>Invitation introuvable</h1>
            <p className="muted">{error}</p>
            <button className="btn btn-primary" type="button" onClick={onGoCampaigns}>
              Retour à mes campagnes
            </button>
          </div>
        ) : !data ? (
          <div className="empty" style={{ padding: 32 }}>
            <div className="empty-icon">⏳</div>
            <div className="empty-title">Vérification du lien…</div>
          </div>
        ) : (
          <>
            <div className="invite-campaign">
              <div className="invite-eyebrow">Vous êtes invité·e à rejoindre</div>
              <h1>{data.campaign?.title || 'Campagne'}</h1>
              <div className="hero-meta" style={{ justifyContent: 'center' }}>
                {system ? (
                  <span className="pill blue">
                    {system.icon} {system.short_label || system.label}
                  </span>
                ) : null}
                <span className="pill">🎲 {data.gm?.display_name || 'Maître de jeu'}</span>
              </div>
            </div>

            {!data.valid ? (
              <div className="invite-invalid">
                <div className="empty-icon">⌛</div>
                <h2>Ce lien n’est plus valide</h2>
                <p className="muted">
                  {data.reason === 'expired'
                    ? 'Cette invitation a expiré. Demandez un nouveau lien à votre maître de jeu.'
                    : data.reason === 'revoked'
                      ? 'Cette invitation a été révoquée.'
                      : 'Cette invitation a atteint son nombre maximum d’utilisations.'}
                </p>
                {user ? (
                  <button className="btn btn-primary" type="button" onClick={onGoCampaigns}>
                    Retour à mes campagnes
                  </button>
                ) : (
                  <button className="btn btn-primary" type="button" onClick={() => onRequireAuth('login', data)}>
                    Se connecter
                  </button>
                )}
              </div>
            ) : user ? (
              <div className="invite-actions">
                <p className="muted">
                  Vous rejoindrez cette campagne en tant que joueur ou joueuse. Vous pourrez ensuite créer votre
                  fiche de personnage ou accepter une fiche proposée par le maître de jeu.
                </p>
                <button className="btn btn-primary btn-block" type="button" onClick={join} disabled={joining}>
                  {joining ? 'Connexion à la campagne…' : 'Rejoindre la campagne'}
                </button>
                <button className="link-btn" type="button" onClick={onGoCampaigns}>
                  Plus tard, retour à mes campagnes
                </button>
              </div>
            ) : (
              <div className="invite-actions">
                <p className="muted">
                  Connectez-vous ou créez un compte pour accepter cette invitation. Vos fiches et celles proposées
                  par le maître de jeu vous seront alors accessibles.
                </p>
                <button
                  className="btn btn-primary btn-block"
                  type="button"
                  onClick={() => onRequireAuth('login', data)}
                >
                  Se connecter pour rejoindre
                </button>
                <button
                  className="btn btn-ghost btn-block"
                  type="button"
                  onClick={() => onRequireAuth('register', data)}
                >
                  Créer un compte et rejoindre
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
