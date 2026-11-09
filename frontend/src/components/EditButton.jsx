/**
 * Bouton d'édition compact (icône crayon).
 * Le libellé reste accessible via `aria-label` et l'infobulle native.
 */
export function EditButton({ label = 'Modifier', title, size = 'sm', className = '', ...props }) {
  const classes = ['icon-btn', 'edit-btn', size === 'sm' ? 'icon-btn-sm' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      {...props}
      className={classes}
      type="button"
      aria-label={label}
      title={title || label}
    >
      <span aria-hidden="true">✎</span>
    </button>
  );
}
