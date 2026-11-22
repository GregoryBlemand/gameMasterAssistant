<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Indexes de lecture pour les endpoints les plus appelés (T-PROD-11).
 *
 * Les index FK créés à l'origine ne couvrent que le filtre `campaign_id`.
 * `/api/campaigns/{id}/overview` trie aussi par nom, ordre de scène ou date
 * de séance : les index composites évitent un tri complet à chaque appel.
 * L'index sur `users.email_verification_token_hash` accélère la vérification
 * d'email, qui recherche par jeton et non par identifiant.
 */
final class Version20261122183000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les indexes de lecture pour /api/me et /api/campaigns/{id}/overview.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE INDEX idx_characters_campaign_name ON characters (campaign_id, name)');
        $this->addSql('CREATE INDEX idx_npcs_campaign_name ON npcs (campaign_id, name)');
        $this->addSql('CREATE INDEX idx_scenes_campaign_order ON scenes (campaign_id, order_index, id)');
        $this->addSql('CREATE INDEX idx_quests_campaign_id ON quests (campaign_id, id)');
        $this->addSql('CREATE INDEX idx_notes_campaign_date ON session_notes (campaign_id, session_date, id)');
        $this->addSql('CREATE INDEX idx_users_verification_token ON users (email_verification_token_hash)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX idx_users_verification_token');
        $this->addSql('DROP INDEX idx_notes_campaign_date');
        $this->addSql('DROP INDEX idx_quests_campaign_id');
        $this->addSql('DROP INDEX idx_scenes_campaign_order');
        $this->addSql('DROP INDEX idx_npcs_campaign_name');
        $this->addSql('DROP INDEX idx_characters_campaign_name');
    }
}
