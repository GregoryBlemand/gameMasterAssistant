import { useEffect, useState } from 'react';
import { Modal } from './Modal.jsx';
import { useToast } from './ToastProvider.jsx';
import { useApp } from '../lib/app-context.js';

export function ProposeModal({ character, onClose, onProposed }) {
  const { api, campaignId } = useApp();
  const toast = useToast();
  const [members, setMembers] = useState(null);
  const [userId, setUserId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api
      .campaignMembers(campaignId)
      .then((list) => {
        if (cancelled) return;
        const players = (list || []).filter((member) => member.role !== 'gm');
        setMembers(players);
        if (character?.proposed_to_id) setUserId(String(character.proposed_to_id));
        else if (players.length === 1) setUserId(String(players[0].id));
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [api, campaignId, character?.proposed_to_id]);

  const submit = async () => {
    if (!userId) return;
    setSaving(true);
    setError(null);
    try {
      await api.proposeCharacter(character.id, Number(userId));
      const member = (members || []).find((item) => item.id === Number(userId));
      toast(`Fiche proposée à ${member?.display_name || 'ce joueur'}.`);
      onProposed?.();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Proposer une fiche"
      subtitle={character?.name || ''}
      onClose={onClose}
      footer={
        <>
          <div className="spacer" />
          <button className="btn btn-ghost" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" type="button" onClick={submit} disabled={!userId || saving}>
            {saving ? 'Envoi…' : 'Proposer la fiche'}
          </button>
        </>
      }
    >
      <p className="muted">
        Le joueur verra cette fiche dans son espace et pourra l’accepter ou la refuser. Elle ne sera attribuée
        qu’après acceptation.
      </p>
      <div className="field">
        <label htmlFor="propose-user">Joueur de la campagne</label>
        {!members ? (
          <p className="muted small">Chargement des membres…</p>
        ) : members.length ? (
          <select id="propose-user" value={userId} onChange={(event) => setUserId(event.target.value)}>
            <option value="">— Choisir un joueur —</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.display_name} ({member.email})
              </option>
            ))}
          </select>
        ) : (
          <p className="muted small">
            Aucun joueur n’a encore rejoint la campagne. Utilisez « Inviter » pour partager un lien ou un QR code.
          </p>
        )}
      </div>
      {error ? <div className="form-error">{error}</div> : null}
    </Modal>
  );
}
