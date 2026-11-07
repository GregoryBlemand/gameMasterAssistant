import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from './Modal.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirm } from './DialogProvider.jsx';
import { useApp } from '../lib/app-context.js';
import { formatDate } from '../lib/utils.js';

function inviteUrl(token) {
  return `${window.location.origin}${window.location.pathname}#/invite/${token}`;
}

function invitationState(invitation) {
  if (invitation.revoked_at) return { label: 'Révoquée', css: 'red' };
  if (new Date(invitation.expires_at).getTime() <= Date.now()) return { label: 'Expirée', css: 'red' };
  if (invitation.max_uses != null && invitation.used_count >= invitation.max_uses) {
    return { label: 'Épuisée', css: 'gold' };
  }
  return { label: 'Active', css: 'green' };
}

export function InviteModal({ campaign, onClose }) {
  const { api } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [invitations, setInvitations] = useState(null);
  const [selected, setSelected] = useState(null);
  const [maxUses, setMaxUses] = useState('1');
  const [days, setDays] = useState('7');
  const [creating, setCreating] = useState(false);
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);

  const load = async () => {
    try {
      const list = await api.invitations(campaign.id);
      setInvitations(list);
      setSelected((current) => current || list.find((item) => !invitationState(item).css.includes('red')) || list[0] || null);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign.id]);

  const selectedUrl = useMemo(() => (selected ? inviteUrl(selected.token) : null), [selected]);

  useEffect(() => {
    let cancelled = false;
    setQr(null);
    if (!selectedUrl) return undefined;
    QRCode.toDataURL(selectedUrl, {
      width: 280,
      margin: 1,
      color: { dark: '#211c15', light: '#fffdf7' }
    })
      .then((value) => {
        if (!cancelled) setQr(value);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedUrl]);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      const invitation = await api.createInvitation(campaign.id, {
        max_uses: maxUses === 'unlimited' ? null : 1,
        expires_in_days: Number(days) || 7
      });
      const full = { ...invitation, url: inviteUrl(invitation.token) };
      setInvitations((list) => [full, ...(list || [])]);
      setSelected(full);
      toast('Invitation créée.');
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const revoke = async (invitation) => {
    const ok = await confirm({
      title: 'Révoquer le lien',
      message: 'Ce lien ne permettra plus de rejoindre la campagne. Les personnes déjà membres restent membres.',
      confirmLabel: 'Révoquer',
      danger: true
    });
    if (!ok) return;
    try {
      await api.revokeInvitation(campaign.id, invitation.id);
      setInvitations((list) =>
        (list || []).map((item) =>
          item.id === invitation.id ? { ...item, revoked_at: new Date().toISOString() } : item
        )
      );
      setSelected((current) =>
        current?.id === invitation.id ? { ...current, revoked_at: new Date().toISOString() } : current
      );
      toast('Invitation révoquée.');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const copy = async () => {
    if (!selectedUrl) return;
    try {
      await navigator.clipboard.writeText(selectedUrl);
      toast('Lien copié dans le presse-papiers.');
    } catch {
      toast('Copie impossible : sélectionnez le lien manuellement.', 'error');
    }
  };

  return (
    <Modal
      title="Inviter des joueurs"
      subtitle={campaign.title}
      wide
      onClose={onClose}
      footer={
        <button className="btn btn-ghost" type="button" onClick={onClose}>
          Fermer
        </button>
      }
    >
      <div className="invite-modal-grid">
        <section>
          <div className="form-section-title">Nouveau lien</div>
          <div className="field">
            <label htmlFor="inv-uses">Nombre d’utilisations</label>
            <select id="inv-uses" value={maxUses} onChange={(event) => setMaxUses(event.target.value)}>
              <option value="1">Usage unique</option>
              <option value="unlimited">Réutilisable (plusieurs joueurs)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="inv-days">Validité (jours)</label>
            <input
              id="inv-days"
              type="number"
              min="1"
              max="365"
              value={days}
              onChange={(event) => setDays(event.target.value)}
            />
          </div>
          <button className="btn btn-primary btn-block" type="button" onClick={create} disabled={creating}>
            {creating ? 'Création…' : '＋ Générer un lien et un QR code'}
          </button>

          {error ? <div className="form-error">{error}</div> : null}

          <div className="form-section-title" style={{ marginTop: 22 }}>
            Liens existants
          </div>
          {!invitations ? (
            <p className="muted small">Chargement…</p>
          ) : invitations.length ? (
            <div className="invitation-list">
              {invitations.map((invitation) => {
                const state = invitationState(invitation);
                return (
                  <div
                    key={invitation.id}
                    className={`invitation-row ${selected?.id === invitation.id ? 'selected' : ''}`}
                  >
                    <button className="invitation-select" type="button" onClick={() => setSelected(invitation)}>
                      <span className={`pill ${state.css}`}>{state.label}</span>
                      <span className="small">
                        {invitation.max_uses == null ? 'Réutilisable' : 'Usage unique'} ·{' '}
                        {invitation.used_count}/{invitation.max_uses == null ? '∞' : invitation.max_uses} usage
                        {invitation.used_count > 1 ? 's' : ''}
                      </span>
                      <span className="tiny muted">Expire le {formatDate(invitation.expires_at)}</span>
                    </button>
                    {!invitation.revoked_at ? (
                      <button
                        className="icon-btn"
                        type="button"
                        title="Révoquer ce lien"
                        onClick={() => revoke(invitation)}
                      >
                        ✕
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="muted small">Aucun lien pour l’instant.</p>
          )}
        </section>

        <section className="qr-panel">
          <div className="form-section-title">À scanner par les joueurs</div>
          {selected ? (
            <>
              <div className="qr-frame">
                {qr ? <img src={qr} alt="QR code d’invitation à la campagne" /> : <div className="qr-loading">…</div>}
              </div>
              <div className="small muted qr-campaign">{campaign.title}</div>
              <div className="qr-url">{selectedUrl}</div>
              <div className="row gap-sm wrap" style={{ justifyContent: 'center' }}>
                <button className="btn btn-ghost btn-sm" type="button" onClick={copy}>
                  ⧉ Copier le lien
                </button>
                <a className="btn btn-ghost btn-sm" href={selectedUrl} target="_blank" rel="noreferrer">
                  ↗ Ouvrir
                </a>
              </div>
              <p className="tiny muted" style={{ textAlign: 'center' }}>
                {selected.max_uses == null
                  ? 'Ce lien peut être utilisé par plusieurs personnes.'
                  : 'Ce lien ne peut être utilisé qu’une seule fois.'}{' '}
                Expire le {formatDate(selected.expires_at)}.
              </p>
            </>
          ) : (
            <div className="qr-frame empty">
              <span className="muted small">Générez un lien pour afficher son QR code.</span>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
