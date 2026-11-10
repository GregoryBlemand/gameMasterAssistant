import { EditButton } from './EditButton.jsx';

/**
 * Panneau de fiche éditable sur place.
 * Le bouton crayon bascule uniquement la section concernée en mode édition.
 */
export function InlinePanel({
  section,
  title,
  icon,
  editing = false,
  onEdit,
  aside = null,
  className = '',
  bodyClassName = '',
  view,
  edit
}) {
  return (
    <section className={`panel sheet-section${className ? ` ${className}` : ''}`} data-section={section}>
      <div className="panel-head">
        <div className="panel-title">
          <span className="dot">{icon}</span> {title}
        </div>
        <div className="row gap-sm wrap">
          {aside}
          {!editing && onEdit ? (
            <EditButton
              data-act="edit-section"
              data-section={section}
              label={`Modifier : ${title}`}
              onClick={onEdit}
            />
          ) : null}
        </div>
      </div>
      <div className={`panel-body${bodyClassName ? ` ${bodyClassName}` : ''}`}>{editing ? edit : view}</div>
    </section>
  );
}

export function SectionActions({ onCancel, saving = false, saveLabel = 'Enregistrer' }) {
  return (
    <div className="inline-section-actions">
      <button
        className="btn btn-ghost btn-sm"
        type="button"
        data-act="cancel-section"
        onClick={onCancel}
        disabled={saving}
      >
        Annuler
      </button>
      <button className="btn btn-primary btn-sm" type="submit" data-act="save-section" disabled={saving}>
        {saving ? 'Enregistrement…' : saveLabel}
      </button>
    </div>
  );
}
