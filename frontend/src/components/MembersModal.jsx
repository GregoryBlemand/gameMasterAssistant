import { useCallback, useEffect, useState } from 'react';
import { Modal } from './Modal.jsx';
import { useToast } from './ToastProvider.jsx';
import { useConfirm } from './DialogProvider.jsx';
import { useApp } from '../lib/app-context.js';

function roleBadge(member) {
  if (member.is_owner) return <span className="pill gold">⚖ MJ propriétaire</span>;
  if (member.role === 'gm') return <span className="pill gold">⚖ Co-MJ</span>;
  return <span className="pill blue">🎲 Joueur·se</span>;
}

function characterOwner(character) {
  if (character.player_display_name) return character.player_display_name;
  if (character.proposed_to_id) return 'Proposition en attente';
  return 'Non assignée';
}

export function MembersModal({ campaign, onClose }) {
  const { api, user, refreshChrome } = useApp();
  const toast = useToast();
  const confirm = useConfirm();
  const [members, setMembers] = useState(null);
  const [characters, setCharacters] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);

  const isOwner = user?.campaigns?.find((item) => item.id === campaign.id)?.owner === true;

  const load = useCallback(async () => {
    setError(null);
    try {
      const [memberList, characterList] = await Promise.all([
        api.campaignMembers(campaign.id),
        api.characters(campaign.id)
      ]);
      setMembers(memberList || []);
      setCharacters(characterList || []);
    } catch (err) {
      setError(err.message);
    }
  }, [api, campaign.id]);

  useEffect(() => {
    load();
  }, [load]);

  const players = (members || []).filter((member) => member.role === 'player');

  const changeRole = async (member, role) => {
    setBusy(`member-${member.id}`);
    try {
      const updated = await api.updateMemberRole(campaign.id, member.id, role);
      setMembers((list) => (list || []).map((item) => (item.id === member.id ? updated : item)));
      toast(
        role === 'gm'
          ? `${member.display_name} est maintenant co-MJ.`
          : `${member.display_name} est maintenant joueur·se.`
      );
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const removeMember = async (member) => {
    const ok = await confirm({
      title: 'Retirer le membre',
      message: `Retirer ${member.display_name} de la campagne ? Ses fiches redeviendront non assignées.`,
      confirmLabel: 'Retirer',
      danger: true
    });
    if (!ok) return;
    setBusy(`member-${member.id}`);
    try {
      await api.removeMember(campaign.id, member.id);
      setMembers((list) => (list || []).filter((item) => item.id !== member.id));
      setCharacters((list) =>
        (list || []).map((character) =>
          character.player_id === member.id || character.proposed_to_id === member.id
            ? { ...character, player_id: null, player_display_name: null, proposed_to_id: null }
            : character
        )
      );
      await refreshChrome();
      toast(`${member.display_name} a été retiré·e de la campagne.`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const assign = async (character, value) => {
    const userId = value === '' ? null : Number(value);
    setBusy(`character-${character.id}`);
    try {
      const updated = await api.assignCharacter(character.id, userId);
      setCharacters((list) =>
        (list || []).map((item) => (item.id === character.id ? { ...item, ...updated } : item))
      );
      await refreshChrome();
      toast(
        userId == null
          ? `« ${character.name} » est de nouveau libre.`
          : `« ${character.name} » est assignée à ${updated.player_display_name || 'ce joueur'}.`
      );
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const removeCharacter = async (character) => {
    const ok = await confirm({
      title: 'Retirer la fiche',
      message: `Supprimer définitivement « ${character.name} » de la campagne ?`,
      confirmLabel: 'Supprimer',
      danger: true
    });
    if (!ok) return;
    setBusy(`character-${character.id}`);
    try {
      await api.deleteCharacter(character.id);
      setCharacters((list) => (list || []).filter((item) => item.id !== character.id));
      await refreshChrome();
      toast(`« ${character.name} » a été retirée de la campagne.`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      title="Membres & fiches"
      subtitle={campaign.title}
      wide
      onClose={onClose}
      footer={
        <button className="btn btn-ghost" type="button" onClick={onClose}>
          Fermer
        </button>
      }
    >
      {error ? <div className="form-error">{error}</div> : null}

      <div className="form-section-title">Membres</div>
      {!members ? (
        <p className="muted small">Chargement…</p>
      ) : (
        <div className="member-list">
          {members.map((member) => (
            <div className="member-row" data-member-id={member.id} key={member.id}>
              <div className="member-id">
                <strong>{member.display_name}</strong>
                <span className="tiny muted">{member.email}</span>
              </div>
              {roleBadge(member)}
              {isOwner && !member.is_owner ? (
                <div className="member-actions">
                  <select
                    aria-label={`Rôle de ${member.display_name}`}
                    data-act="member-role"
                    value={member.role}
                    disabled={busy === `member-${member.id}`}
                    onChange={(event) => changeRole(member, event.target.value)}
                  >
                    <option value="player">Joueur·se</option>
                    <option value="gm">Co-MJ</option>
                  </select>
                  <button
                    className="btn btn-ghost btn-sm"
                    data-act="member-remove"
                    type="button"
                    disabled={busy === `member-${member.id}`}
                    onClick={() => removeMember(member)}
                  >
                    Retirer
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}
      {!isOwner ? (
        <p className="tiny muted">
          Seul le propriétaire de la campagne peut changer les rôles ou retirer un membre.
        </p>
      ) : null}

      <div className="form-section-title" style={{ marginTop: 22 }}>
        Fiches
      </div>
      {!characters ? (
        <p className="muted small">Chargement…</p>
      ) : characters.length ? (
        <div className="member-list">
          {characters.map((character) => {
            const options = players.some((member) => member.id === character.player_id)
              ? players
              : character.player_id
                ? [
                    ...players,
                    {
                      id: character.player_id,
                      display_name: character.player_display_name || `Joueur ${character.player_id}`
                    }
                  ]
                : players;
            const free = !character.player_id && !character.proposed_to_id;
            return (
              <div className="member-row" data-character-id={character.id} key={character.id}>
                <div className="member-id">
                  <strong>{character.name}</strong>
                  <span className="tiny muted" data-role="character-owner">
                    {characterOwner(character)}
                  </span>
                </div>
                <select
                  aria-label={`Assigner ${character.name}`}
                  data-act="character-assign"
                  value={character.player_id ?? ''}
                  disabled={busy === `character-${character.id}`}
                  onChange={(event) => assign(character, event.target.value)}
                >
                  <option value="">Non assignée</option>
                  {options.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.display_name}
                    </option>
                  ))}
                </select>
                {free ? (
                  <button
                    className="btn btn-ghost btn-sm"
                    data-act="character-remove"
                    type="button"
                    disabled={busy === `character-${character.id}`}
                    onClick={() => removeCharacter(character)}
                  >
                    🗑 Retirer
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="muted small">Aucune fiche dans cette campagne.</p>
      )}
    </Modal>
  );
}
