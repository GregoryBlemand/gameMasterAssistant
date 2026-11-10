import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { useToast } from './ToastProvider.jsx';
import { EditButton } from './EditButton.jsx';

/**
 * Notes personnelles du joueur, éditables directement depuis sa fiche.
 * Le panneau est visible par le joueur propriétaire et par le MJ, mais seul
 * le joueur propriétaire peut modifier le contenu.
 */
export function PlayerNotesPanel({ character, onSaved }) {
  const { api, user, isGameMaster } = useApp();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (!editing) return;
    const node = textareaRef.current;
    if (!node) return;
    node.focus();
    const end = node.value.length;
    node.setSelectionRange(end, end);
  }, [editing]);

  if (!character) return null;

  const isPlayerOwner = character.player_id != null && character.player_id === user?.id;
  const canRead = isPlayerOwner || (isGameMaster && character.player_id != null);
  if (!canRead) return null;

  const notes = character.player_notes || '';

  const startEditing = () => {
    setDraft(notes);
    setEditing(true);
  };

  const cancel = () => {
    if (saving) return;
    setEditing(false);
    setDraft('');
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await api.updateCharacter(character.id, { player_notes: draft });
      onSaved?.(saved);
      setEditing(false);
      setDraft('');
      toast('Notes du joueur enregistrées.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  };

  return (
    <section className="panel sheet-section player-notes-panel" data-player-notes={character.id}>
      <div className="panel-head">
        <div className="panel-title">
          <span className="dot">✎</span> Notes du joueur
        </div>
        {isPlayerOwner && !editing ? (
          <EditButton
            data-act="edit-player-notes"
            label={notes ? 'Modifier mes notes' : 'Ajouter des notes'}
            onClick={startEditing}
          />
        ) : null}
      </div>
      <div className="panel-body">
        {editing ? (
          <div className="player-notes-editor">
            <textarea
              id="player-notes-editor"
              ref={textareaRef}
              value={draft}
              aria-label="Notes du joueur"
              placeholder="Vos notes personnelles…"
              disabled={saving}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="player-notes-actions">
              <span className="muted tiny">Ctrl/⌘ + Entrée pour enregistrer · Échap pour annuler</span>
              <div className="row gap-sm">
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  data-act="cancel-player-notes"
                  onClick={cancel}
                  disabled={saving}
                >
                  Annuler
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  data-act="save-player-notes"
                  onClick={save}
                  disabled={saving}
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>
          </div>
        ) : notes ? (
          <div className="prose">{notes}</div>
        ) : (
          <p className="muted player-notes-empty">
            {isPlayerOwner
              ? 'Aucune note pour le moment. Utilisez le crayon pour en ajouter.'
              : 'Le joueur n’a pas encore écrit de notes.'}
          </p>
        )}
      </div>
    </section>
  );
}
