import { useState } from 'react';
import { api, setSession } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';

/** Choix d’un nouveau mot de passe à partir du lien reçu par email. */
export function ResetPasswordView({ token, onAuthenticated, onGoLogin }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setSaving(true);
    try {
      const data = await api.resetPassword(token, password);
      setSession(data);
      toast('Mot de passe mis à jour. Vous êtes connecté·e.');
      // Toutes les anciennes sessions ont été révoquées côté serveur.
      onAuthenticated?.(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            ⚔
          </div>
          <div>
            <strong>Table du Maître</strong>
            <span>Nouveau mot de passe</span>
          </div>
        </div>

        <h1>Choisir un nouveau mot de passe</h1>
        <p className="muted">
          Le lien est valable une heure et à usage unique. Toutes vos sessions ouvertes seront
          déconnectées.
        </p>

        <form className="auth-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="reset-password">Nouveau mot de passe *</label>
            <input
              id="reset-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="8 caractères minimum"
            />
          </div>

          <div className="field">
            <label htmlFor="reset-confirm">Confirmer le mot de passe *</label>
            <input
              id="reset-confirm"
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

          {error ? <div className="form-error">{error}</div> : null}

          <button className="btn btn-primary btn-block" type="submit" disabled={saving}>
            {saving ? 'Un instant…' : 'Valider le nouveau mot de passe'}
          </button>
        </form>

        <div className="auth-switch">
          <button className="link-btn" type="button" onClick={onGoLogin}>
            Revenir à la connexion
          </button>
        </div>
      </div>
    </div>
  );
}
