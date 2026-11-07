import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal.jsx';
import { useConfirm } from './DialogProvider.jsx';
import { useToast } from './ToastProvider.jsx';
import { useApp } from '../lib/app-context.js';
import { readForm } from '../lib/utils.js';

export function CampaignForm({ campaign = null, onClose, onSaved, onDeleted }) {
  const { api, systems, isGameMaster } = useApp();
  const confirm = useConfirm();
  const toast = useToast();
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [characterCount, setCharacterCount] = useState(null);
  const isEdit = Boolean(campaign?.id);
  const systemLocked = isEdit && Number(characterCount) > 0;
  const currentSystem =
    systems.find((item) => item.id === (campaign?.system || 'dnd5e')) ||
    systems[0] ||
    { id: 'dnd5e', label: 'Donjons & Dragons 5e', icon: '🐉' };

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    api
      .characters(campaign.id)
      .then((list) => {
        if (!cancelled) setCharacterCount(list.length);
      })
      .catch(() => {
        if (!cancelled) setCharacterCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [api, campaign?.id, isEdit]);

  const save = async () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    setSaving(true);
    try {
      const payload = readForm(form);
      const saved = isEdit ? await api.updateCampaign(campaign.id, payload) : await api.createCampaign(payload);
      onClose();
      toast(isEdit ? 'Campagne mise à jour.' : 'Campagne créée.');
      onSaved?.(saved);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Supprimer la campagne',
      message: `Supprimer « ${campaign.title} » ? Les personnages, PNJ, scènes et quêtes associés seront définitivement perdus.`,
      confirmLabel: 'Supprimer définitivement',
      danger: true
    });
    if (!ok) return;
    try {
      await api.deleteCampaign(campaign.id);
      onClose();
      toast('Campagne supprimée.');
      onDeleted?.(campaign);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <Modal
      title={isEdit ? 'Modifier la campagne' : 'Nouvelle campagne'}
      subtitle={isEdit ? campaign.title : 'Donnez un nom et un cadre à votre aventure'}
      onClose={onClose}
      footer={
        <>
          {isEdit && isGameMaster ? (
            <button className="btn btn-danger" data-act="delete" type="button" onClick={remove}>
              Supprimer
            </button>
          ) : null}
          <div className="spacer" />
          <button className="btn btn-ghost" data-act="cancel" type="button" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-primary" data-act="save" type="button" onClick={save} disabled={saving}>
            {isEdit ? 'Enregistrer' : 'Créer la campagne'}
          </button>
        </>
      }
    >
      <form
        id="campaign-form"
        ref={formRef}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {!isEdit ? (
          <div className="field">
            <label htmlFor="c-system">Système de jeu *</label>
            <select id="c-system" name="system" defaultValue={campaign?.system || 'dnd5e'} autoFocus>
              {systems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icon} {item.label}
                </option>
              ))}
            </select>
            <p className="muted tiny" style={{ marginTop: 6 }}>
              Choisissez d’abord le système : il détermine les fiches, les capacités et les outils disponibles.
            </p>
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="c-title">Titre de la campagne *</label>
          <input
            id="c-title"
            name="title"
            required
            autoFocus={isEdit}
            defaultValue={campaign?.title || ''}
            placeholder="Ex. Les Ombres de Valmore"
          />
        </div>
        <div className="field">
          <label htmlFor="c-description">Description</label>
          <textarea
            id="c-description"
            name="description"
            defaultValue={campaign?.description || ''}
            placeholder="Le pitch de votre campagne…"
          />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="c-setting">Lieu / univers</label>
            <input
              id="c-setting"
              name="setting"
              defaultValue={campaign?.setting || ''}
              placeholder="Ex. Royaume de Hauterive"
            />
          </div>
          <div className="field">
            <label htmlFor="c-level">Niveaux</label>
            <input
              id="c-level"
              name="level_range"
              defaultValue={campaign?.level_range || ''}
              placeholder="Ex. Niveau 1 à 5"
            />
          </div>
        </div>
        {isEdit ? (
        <div className="field">
          <label htmlFor="c-system">Système de jeu</label>
          {systemLocked ? (
            <>
              <input type="hidden" name="system" value={campaign?.system || 'dnd5e'} />
              <div className="locked-field" id="c-system-locked">
                <span aria-hidden="true">{currentSystem.icon}</span>
                <strong>{currentSystem.label}</strong>
                <span className="pill gold">🔒 verrouillé</span>
              </div>
              <p className="muted tiny" style={{ marginTop: 6 }}>
                Le système ne peut plus être changé : {characterCount} personnage
                {Number(characterCount) > 1 ? 's existent' : ' existe'} déjà dans cette campagne.
              </p>
            </>
          ) : (
            <select id="c-system" name="system" defaultValue={campaign?.system || 'dnd5e'}>
              {systems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icon} {item.label}
                </option>
              ))}
            </select>
          )}
        </div>
        ) : null}
        <div className="field">
          <label htmlFor="c-status">Statut</label>
          <select id="c-status" name="status" defaultValue={campaign?.status || 'active'}>
            <option value="active">En cours</option>
            <option value="paused">En pause</option>
            <option value="done">Terminée</option>
          </select>
        </div>
      </form>
    </Modal>
  );
}
