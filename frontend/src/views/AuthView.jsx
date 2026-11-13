import { useState } from 'react';
import { api, setSession } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';

export function AuthView({ mode = 'login', invitation = null, onAuthenticated, onSwitch }) {
  const toast = useToast();
  const isRegister = mode === 'register';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setNeedsVerification(false);

    if (isRegister && password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSaving(true);
    try {
      const payload = isRegister
        ? { email: email.trim(), password, display_name: displayName.trim() }
        : { email: email.trim(), password };
      if (isRegister) {
        await api.register(payload);
        setPassword('');
        setConfirm('');
        setSent(true);
        toast('Compte créé. Consultez votre email pour l’activer.');
      } else {
        const data = await api.login(payload);
        setSession(data);
        toast('Heureux de vous revoir !');
        onAuthenticated?.(data.user);
      }
    } catch (err) {
      setNeedsVerification(err.data?.code === 'email_not_verified');
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const resend = async () => {
    setResending(true);
    setError(null);
    try {
      await api.resendVerification(email.trim());
      toast('Si le compte existe, un nouvel email de vérification a été envoyé.');
    } catch (err) {
      setError(err.message);
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-decor" aria-hidden="true">
        <span>⚔</span>
      </div>
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            ⚔
          </div>
          <div>
            <strong>Table du Maître</strong>
            <span>Assistant de JDR multi-systèmes</span>
          </div>
        </div>

        {invitation?.campaign ? (
          <div className="invite-context">
            <div className="tiny muted">Vous êtes invité·e à rejoindre</div>
            <strong>{invitation.campaign.title}</strong>
            <div className="small muted">Proposé par {invitation.gm?.display_name || 'le maître de jeu'}</div>
          </div>
        ) : null}

        <h1>{sent ? 'Vérifiez votre boîte mail' : isRegister ? 'Créer un compte' : 'Se connecter'}</h1>
        <p className="muted">
          {sent
            ? 'Dernière étape : activez votre compte depuis le lien reçu.'
            : isRegister
              ? 'Un seul compte pour jouer ou maîtriser plusieurs campagnes.'
              : 'Retrouvez vos campagnes, vos fiches et votre table.'}
        </p>

        {sent ? (
          <div className="form-notice" id="auth-verification-sent">
            <p>
              Un email de vérification a été envoyé à <strong>{email}</strong>.
            </p>
            <p className="tiny muted">
              En développement, les messages sont écrits dans <code>var/mail/</code> : ouvrez le
              dernier fichier pour suivre le lien.
            </p>
            <button
              className="btn btn-ghost btn-block"
              id="auth-resend"
              type="button"
              disabled={resending}
              onClick={resend}
            >
              {resending ? 'Envoi…' : 'Renvoyer l’email de vérification'}
            </button>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            {isRegister ? (
              <div className="field">
                <label htmlFor="auth-name">Nom affiché</label>
                <input
                  id="auth-name"
                  name="display_name"
                  autoComplete="nickname"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Ex. Alex, la rôliste"
                />
              </div>
            ) : null}

            <div className="field">
              <label htmlFor="auth-email">Adresse email *</label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                autoFocus={!isRegister}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="vous@exemple.test"
              />
            </div>

            <div className="field">
              <label htmlFor="auth-password">Mot de passe *</label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
                minLength={isRegister ? 8 : undefined}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={isRegister ? '8 caractères minimum' : 'Votre mot de passe'}
              />
            </div>

            {isRegister ? (
              <div className="field">
                <label htmlFor="auth-confirm">Confirmer le mot de passe *</label>
                <input
                  id="auth-confirm"
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="Retapez votre mot de passe"
                />
              </div>
            ) : null}

            {error ? <div className="form-error">{error}</div> : null}

            {needsVerification ? (
              <button
                className="btn btn-ghost btn-block"
                id="auth-resend"
                type="button"
                disabled={resending}
                onClick={resend}
              >
                {resending ? 'Envoi…' : 'Renvoyer l’email de vérification'}
              </button>
            ) : null}

            <button className="btn btn-primary btn-block" type="submit" disabled={saving}>
              {saving ? 'Un instant…' : isRegister ? 'Créer mon compte' : 'Entrer à la table'}
            </button>
          </form>
        )}

        <div className="auth-switch">
          {sent ? (
            <>
              Déjà vérifié ?{' '}
              <button className="link-btn" type="button" onClick={() => onSwitch?.('login')}>
                Se connecter
              </button>
            </>
          ) : isRegister ? (
            <>
              Déjà un compte ?{' '}
              <button className="link-btn" type="button" onClick={() => onSwitch?.('login')}>
                Se connecter
              </button>
            </>
          ) : (
            <>
              Pas encore de compte ?{' '}
              <button className="link-btn" type="button" onClick={() => onSwitch?.('register')}>
                Créer un compte
              </button>
              <div style={{ marginTop: 8 }}>
                <button
                  className="link-btn"
                  id="auth-forgot"
                  type="button"
                  onClick={() => onSwitch?.('forgot-password')}
                >
                  Mot de passe oublié ?
                </button>
              </div>
            </>
          )}
        </div>

        {!isRegister && !sent ? (
          <div className="demo-hint">
            <div className="tiny muted">Comptes de démonstration</div>
            <code>mj@exemple.test</code> · <code>pj@exemple.test</code>
            <div className="tiny muted">Mot de passe : motdepasse</div>
            <div className="row gap-sm" style={{ marginTop: 8 }}>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => {
                  setEmail('mj@exemple.test');
                  setPassword('motdepasse');
                }}
              >
                Remplir MJ
              </button>
              <button
                className="btn btn-ghost btn-sm"
                type="button"
                onClick={() => {
                  setEmail('pj@exemple.test');
                  setPassword('motdepasse');
                }}
              >
                Remplir PJ
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
