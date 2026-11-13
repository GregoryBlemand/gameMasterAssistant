import { useApp } from '../lib/app-context.js';
import { CAMPAIGN_STATUS } from '../lib/labels.js';
import { resolveSystem } from '../systems/index.js';

function RoleBadge({ role, owner }) {
  if (role !== 'gm') return <span className="pill blue">🎲 Joueur·se</span>;
  return owner ? (
    <span className="pill gold">⚖ MJ propriétaire</span>
  ) : (
    <span className="pill gold">⚖ Co-MJ</span>
  );
}

export function CampaignsView() {
  const { campaigns, systems, roleFor, openCampaign, openInvite, openMembers, openCreate, user } = useApp();

  return (
    <div className="campaigns-view">
      <section className="hero campaigns-hero">
        <div className="hero-eyebrow">Votre table</div>
        <h2 className="hero-title">Bonjour {user?.display_name || 'aventurier·ère'}</h2>
        <p className="hero-desc">
          Choisissez une campagne pour reprendre la partie. Les maîtres de jeu retrouvent leur tableau de bord,
          les joueurs leurs fiches de personnage.
        </p>
        <div className="row wrap gap-sm">
          <button className="btn btn-primary" type="button" onClick={openCreate}>
            ＋ Créer une campagne
          </button>
        </div>
      </section>

      {!campaigns.length ? (
        <div className="panel">
          <div className="empty">
            <div className="empty-icon">🗺</div>
            <div className="empty-title">Aucune campagne pour l’instant</div>
            <p className="muted">
              Créez votre première campagne, ou rejoignez celle d’un maître de jeu grâce à un lien d’invitation.
            </p>
            <button className="btn btn-primary" type="button" onClick={openCreate}>
              Créer ma première campagne
            </button>
          </div>
        </div>
      ) : (
        <div className="campaign-grid">
          {campaigns.map((campaign) => {
            const role = roleFor(campaign.id);
            const owner = user?.campaigns?.find((item) => item.id === campaign.id)?.owner === true;
            const system = resolveSystem(systems, campaign.system);
            const status = CAMPAIGN_STATUS[campaign.status];
            return (
              <article
                key={campaign.id}
                className={`campaign-card ${role === 'gm' ? 'is-gm' : 'is-player'}`}
                data-campaign-id={campaign.id}
                style={{ '--campaign-color': role === 'gm' ? '#d9b25e' : '#7aa8d9' }}
              >
                <button className="campaign-card-main" type="button" onClick={() => openCampaign(campaign)}>
                  <div className="campaign-card-top">
                    <div className="campaign-icon" aria-hidden="true">
                      {system?.icon || '🎲'}
                    </div>
                    <div>
                      <h3>{campaign.title}</h3>
                      <div className="small muted">{system?.label || 'Système de jeu'}</div>
                    </div>
                  </div>
                  <p className="campaign-desc">
                    {campaign.description || 'Aucune description pour le moment.'}
                  </p>
                  <div className="campaign-meta">
                    <RoleBadge role={role} owner={owner} />
                    {status ? <span className={`pill ${status.css}`}>{status.label}</span> : null}
                    {campaign.setting ? <span className="pill">📍 {campaign.setting}</span> : null}
                    {campaign.level_range ? <span className="pill">⚔ {campaign.level_range}</span> : null}
                  </div>
                </button>
                <div className="campaign-card-actions">
                  <button className="btn btn-primary btn-sm" type="button" onClick={() => openCampaign(campaign)}>
                    {role === 'gm' ? 'Ouvrir la table' : 'Voir mes fiches'}
                  </button>
                  {role === 'gm' ? (
                    <>
                      <button className="btn btn-ghost btn-sm" data-act="open-members" type="button" onClick={() => openMembers(campaign)}>
                        👥 Membres
                      </button>
                      <button className="btn btn-ghost btn-sm" type="button" onClick={() => openInvite(campaign)}>
                        🔗 Inviter
                      </button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
