import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app-context.js';
import { useToast } from './ToastProvider.jsx';
import { EditButton } from './EditButton.jsx';

/**
 * Notes privées du MJ, éditables directement depuis la fiche.
 * Le panneau n'est rendu que pour le MJ ; les joueurs ne voient jamais cette section.
 */
export function GmNotesPanel({ character, onSaved }) {
  const { api, isGameMaster } = useApp();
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

  if (!isGameMaster || !character) return null;

  const notes = character.notes || '';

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
      const saved = await api.updateCharacter(character.id, { notes: draft });
      onSaved?.(saved);
      setEditing(false);
      setDraft('');
      toast('Notes du MJ enregistrées.');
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
    <section className="panel sheet-section gm-notes-panel" data-gm-notes={character.id}>
      <div className="panel-head">
        <div className="panel-title">
          <span className="dot">✎</span> Notes du MJ
        </div>
        {!editing ? (
          <EditButton
            data-act="edit-notes"
            label={notes ? 'Modifier les notes du MJ' : 'Ajouter des notes du MJ'}
            onClick={startEditing}
          />
        ) : null}
      </div>
      <div className="panel-body">
        {editing ? (
          <div className="gm-notes-editor">
            <textarea
              id="gm-notes-editor"
              ref={textareaRef}
              value={draft}
              aria-label="Notes du MJ"
              placeholder="Notes privées du MJ…"
              disabled={saving}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="gm-notes-actions">
              <span className="muted tiny">Ctrl/⌘ + Entrée pour enregistrer · Échap pour annuler</span>
              <div className="row gap-sm">
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  data-act="cancel-notes"
                  onClick={cancel}
                  disabled={saving}
                >
                  Annuler
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  data-act="save-notes"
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
          <p className="muted gm-notes-empty">
            Aucune note pour le moment. Utilisez le crayon pour en ajouter.
          </p>
        )}
      </div>
    </section>
  );
}
