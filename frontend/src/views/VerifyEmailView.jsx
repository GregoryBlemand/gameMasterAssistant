import { useEffect, useRef, useState } from 'react';
import { api, setSession } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';

/**
 * Activation du compte depuis le lien reçu par email.
 *
 * Le jeton est à usage unique : on le consomme une seule fois, même sous
 * StrictMode (d’où le `useRef` qui garde la trace de l’appel déjà lancé).
 */
export function VerifyEmailView({ token, onAuthenticated, onGoLogin }) {
  const toast = useToast();
  const [state, setState] = useState('pending');
  const [error, setError] = useState(null);
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    if (!token) {
      setState('error');
      setError('Lien de vérification incomplet.');
      return;
    }

    let cancelled = false;
    api
      .verifyEmail(token)
      .then((data) => {
        if (cancelled) return;
        setSession(data);
        setState('verified');
        toast('Adresse email vérifiée. Bienvenue à la table !');
        // La connexion est immédiate : on laisse l’app reprendre la main.
        onAuthenticated?.(data.user);
      })
      .catch((err) => {
        if (cancelled) return;
        setState('error');
        setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [token, onAuthenticated, toast]);

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            ⚔
          </div>
          <div>
            <strong>Table du Maître</strong>
            <span>Vérification de l’adresse email</span>
          </div>
        </div>

        {state === 'pending' ? (
          <div className="empty" style={{ padding: 28 }}>
            <div className="empty-icon">⏳</div>
            <div className="empty-title">Activation de votre compte…</div>
          </div>
        ) : state === 'verified' ? (
          <>
            <h1>Compte activé</h1>
            <p className="muted">
              Votre adresse email est vérifiée, vous êtes maintenant connecté·e.
            </p>
            <div className="form-notice" id="verify-email-success">
              <p>Redirection vers vos campagnes…</p>
            </div>
          </>
        ) : (
          <>
            <h1>Lien invalide</h1>
            <div className="form-error">{error}</div>
            <p className="muted">
              Le lien a peut-être expiré ou déjà servi. Connectez-vous : vous pourrez demander un
              nouvel email de vérification depuis l’écran de connexion.
            </p>
            <button className="btn btn-primary btn-block" type="button" onClick={onGoLogin}>
              Aller à la connexion
            </button>
          </>
        )}
      </div>
    </div>
  );
}
