import { useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';

/** Demande d’un lien de réinitialisation (réponse volontairement constante). */
export function ForgotPasswordView({ onGoLogin }) {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setSending(true);
    try {
      await api.forgotPassword(email.trim());
      setSent(true);
      toast('Si un compte existe, un email vient de partir.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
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
            <span>Mot de passe oublié</span>
          </div>
        </div>

        {sent ? (
          <>
            <h1>Email envoyé</h1>
            <p className="muted">
              Si un compte existe pour <strong>{email}</strong>, un lien de réinitialisation vient
              d’être envoyé.
            </p>
            <div className="form-notice" id="forgot-password-sent">
              <p>Le lien expire dans 1 heure et ne peut servir qu’une fois.</p>
              <p className="tiny muted">
                En développement, les messages sont écrits dans <code>var/mail/</code>.
              </p>
            </div>
            <button className="btn btn-primary btn-block" type="button" onClick={onGoLogin}>
              Retour à la connexion
            </button>
          </>
        ) : (
          <>
            <h1>Réinitialiser le mot de passe</h1>
            <p className="muted">
              Indiquez l’adresse de votre compte : nous vous enverrons un lien pour choisir un
              nouveau mot de passe.
            </p>
            <form className="auth-form" onSubmit={submit}>
              <div className="field">
                <label htmlFor="forgot-email">Adresse email *</label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="vous@exemple.test"
                />
              </div>

              {error ? <div className="form-error">{error}</div> : null}

              <button className="btn btn-primary btn-block" type="submit" disabled={sending}>
                {sending ? 'Un instant…' : 'Envoyer le lien'}
              </button>
            </form>
            <div className="auth-switch">
              <button className="link-btn" type="button" onClick={onGoLogin}>
                Revenir à la connexion
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
