export function EmptyState({ icon, title, text, actionLabel, onAction, inline = false }) {
  return (
    <div className={inline ? 'empty' : 'panel'} style={inline ? { padding: 24 } : undefined}>
      <div className="empty">
        <div className="empty-icon">{icon}</div>
        <div className="empty-title">{title}</div>
        {text ? <p className="muted">{text}</p> : null}
        {actionLabel ? (
          <button className="btn btn-primary" type="button" onClick={onAction}>
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
}
