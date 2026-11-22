import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api, setSession } from '../lib/api.js';
import { useToast } from '../components/ToastProvider.jsx';

/**
 * Gestion du second facteur : activation avec QR, codes de secours affichés une
 * seule fois, régénération et désactivation protégées par mot de passe + code.
 * Le secret et le challenge restent en mémoire, jamais dans localStorage.
 */
export function TwoFactorView({ user, onUpdated, onGoCampaigns }) {
  const toast = useToast();
  const [setup, setSetup] = useState(null);
  const [qr, setQr] = useState('');
  const [mode, setMode] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const enabled = Boolean(user?.two_factor_enabled);

  useEffect(() => {
    if (!setup?.otpauth_url) return undefined;
    let alive = true;
    QRCode.toDataURL(setup.otpauth_url, {
      width: 240,
      margin: 1,
      color: { dark: '#211c15', light: '#fffdf7' }
    })
      .then((url) => {
        if (alive) setQr(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [setup?.otpauth_url]);

  const fail = (err) => {
    setError(err.message || 'Action impossible.');
  };

  const startEnable = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await api.twoFactorEnable();
      setSetup(data);
      setMode('enable');
      setCode('');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const confirmEnable = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const data = await api.twoFactorConfirm({
        challenge_token: setup.challenge_token,
        code: code.trim()
      });
      setSession(data);
      setRecoveryCodes(data.recovery_codes || []);
      setAcknowledged(false);
      setSetup(null);
      setCode('');
      setMode(null);
      await onUpdated?.(data.user);
      toast('Double authentification activée.');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const submitProtected = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'regenerate') {
        const data = await api.regenerateRecoveryCodes({ password, code: code.trim() });
        setRecoveryCodes(data.recovery_codes || []);
        setAcknowledged(false);
        toast('Nouveaux codes de secours générés.');
      } else if (mode === 'disable') {
        const data = await api.twoFactorDisable({ password, code: code.trim() });
        setSession(data);
        await onUpdated?.(data.user);
        toast('Double authentification désactivée.');
      }
      setMode(null);
      setCode('');
      setPassword('');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            🔐
          </div>
          <div>
            <strong>Sécurité du compte</strong>
            <span>Double authentification TOTP</span>
          </div>
        </div>

        <h1>Double authentification</h1>
        <p className="muted">
          {enabled
            ? `Active depuis ${new Date(user.two_factor_configured_at).toLocaleDateString('fr-FR')}. Un code à 6 chiffres est demandé à chaque connexion.`
            : 'Ajoutez un second facteur pour protéger votre compte, même si votre mot de passe est compromis.'}
        </p>

        {error ? <div className="form-error" id="2fa-error">{error}</div> : null}

        {!setup && recoveryCodes.length === 0 && !mode ? (
          <div className="form-notice" id="2fa-status">
            <p>
              État : <strong>{enabled ? 'activée' : 'désactivée'}</strong>
            </p>
            {!enabled ? (
              <button className="btn btn-primary btn-block" id="2fa-enable" type="button" disabled={busy} onClick={startEnable}>
                {busy ? 'Préparation…' : 'Activer la 2FA'}
              </button>
            ) : (
              <div className="row gap-sm">
                <button
                  className="btn btn-ghost"
                  id="2fa-regenerate"
                  type="button"
                  onClick={() => {
                    setMode('regenerate');
                    setError(null);
                  }}
                >
                  Régénérer les codes de secours
                </button>
                <button
                  className="btn btn-ghost"
                  id="2fa-disable"
                  type="button"
                  onClick={() => {
                    setMode('disable');
                    setError(null);
                  }}
                >
                  Désactiver
                </button>
              </div>
            )}
          </div>
        ) : null}

        {setup ? (
          <form className="auth-form" id="2fa-setup-form" onSubmit={confirmEnable}>
            <div className="form-notice">
              <p>Scannez ce QR code avec votre application d’authentification :</p>
              {qr ? <img id="2fa-qr" src={qr} alt="QR code d’activation TOTP" width="240" height="240" /> : null}
              <p className="tiny muted">
                Secret manuel : <code id="2fa-secret">{setup.secret}</code>
              </p>
            </div>
            <div className="field">
              <label htmlFor="2fa-code">Code affiché par l’application *</label>
              <input
                id="2fa-code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="123456"
              />
            </div>
            <button className="btn btn-primary btn-block" id="2fa-confirm" type="submit" disabled={busy}>
              {busy ? 'Vérification…' : 'Confirmer l’activation'}
            </button>
          </form>
        ) : null}

        {mode && mode !== 'enable' ? (
          <form className="auth-form" id="2fa-protected-form" onSubmit={submitProtected}>
            <p className="muted">
              {mode === 'disable'
                ? 'Confirmez votre mot de passe et un code 2FA pour désactiver la protection.'
                : 'Confirmez votre mot de passe et un code 2FA pour remplacer les codes de secours.'}
            </p>
            <div className="field">
              <label htmlFor="2fa-password">Mot de passe *</label>
              <input
                id="2fa-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="2fa-code">Code 2FA (ou code de secours) *</label>
              <input
                id="2fa-code"
                name="code"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="123456 ou XXXX-XXXX-XXXX"
              />
            </div>
            <button className="btn btn-primary btn-block" id="2fa-action-submit" type="submit" disabled={busy}>
              {busy ? 'Vérification…' : mode === 'disable' ? 'Désactiver' : 'Générer de nouveaux codes'}
            </button>
            <button
              className="btn btn-ghost btn-block"
              type="button"
              onClick={() => {
                setMode(null);
                setCode('');
                setPassword('');
              }}
            >
              Annuler
            </button>
          </form>
        ) : null}

        {recoveryCodes.length > 0 ? (
          <div className="form-notice" id="2fa-recovery-codes">
            <p>
              <strong>Enregistrez ces codes de secours</strong> : ils ne seront affichés qu’une seule fois.
            </p>
            <ul className="recovery-list">
              {recoveryCodes.map((recoveryCode) => (
                <li key={recoveryCode}>
                  <code data-recovery-code="true">{recoveryCode}</code>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-primary btn-block"
              id="2fa-ack"
              type="button"
              disabled={!acknowledged}
              onClick={() => {
                setRecoveryCodes([]);
                setAcknowledged(false);
                onGoCampaigns?.();
              }}
            >
              J’ai enregistré mes codes
            </button>
            <label className="tiny muted">
              <input
                id="2fa-ack-check"
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
              />{' '}
              Je confirme avoir sauvegardé ces codes hors de cette page.
            </label>
          </div>
        ) : null}

        <div className="auth-switch">
          <button className="link-btn" type="button" onClick={() => onGoCampaigns?.()}>
            Retour aux campagnes
          </button>
          <div style={{ marginTop: 8 }}>
            <button
              className="link-btn"
              id="2fa-not-me"
              type="button"
              onClick={() => {
                window.location.hash = '#/reset-password';
              }}
            >
              Ce n’est pas moi : changer mon mot de passe
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
