<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Données de fiche système optionnelles des PNJ (SQLite et MySQL).
 *
 * La baseline MySQL (Version20261123110000) décrit l'état antérieur au lot C :
 * les colonnes ajoutées ici ne doivent donc pas y être modifiées.
 */
final class Version20261123130000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute system_data, armor_class et initiative_bonus aux PNJ (SQLite et MySQL).';
    }

    public function up(Schema $schema): void
    {
        if ($this->platform instanceof AbstractMySQLPlatform) {
            // MySQL 8.4 n'accepte pas DEFAULT '[]' sur une colonne JSON : la
            // valeur est toujours fournie par l'entité (tableau vide).
            $this->addSql('ALTER TABLE npcs ADD system_data JSON NOT NULL, ADD armor_class INT DEFAULT NULL, ADD initiative_bonus INT DEFAULT NULL;');

            return;
        }

        if ($this->platform instanceof SQLitePlatform) {
            $this->addSql("ALTER TABLE npcs ADD COLUMN system_data CLOB DEFAULT '[]' NOT NULL");
            $this->addSql('ALTER TABLE npcs ADD COLUMN armor_class INTEGER DEFAULT NULL');
            $this->addSql('ALTER TABLE npcs ADD COLUMN initiative_bonus INTEGER DEFAULT NULL');

            return;
        }

        $this->skipIf(true, 'Plateforme non prise en charge pour les données système des PNJ.');
    }

    public function down(Schema $schema): void
    {
        if ($this->platform instanceof AbstractMySQLPlatform) {
            $this->addSql('ALTER TABLE npcs DROP system_data, DROP armor_class, DROP initiative_bonus;');

            return;
        }

        if (!$this->platform instanceof SQLitePlatform) {
            return;
        }

        // SQLite ne sait pas retirer une colonne : on reconstruit la table.
        $this->addSql('CREATE TEMPORARY TABLE __temp__npc_sheet AS SELECT id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id, max_hp, current_hp, abilities, resistances, immunities FROM npcs');
        $this->addSql('DROP TABLE npcs');
        $this->addSql("CREATE TABLE npcs (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, role VARCHAR(180) NOT NULL, description CLOB NOT NULL, secret CLOB NOT NULL, attitude VARCHAR(40) NOT NULL, location VARCHAR(180) NOT NULL, campaign_id INTEGER NOT NULL, max_hp INTEGER DEFAULT NULL, current_hp INTEGER DEFAULT NULL, abilities CLOB DEFAULT '[]' NOT NULL, resistances CLOB DEFAULT '[]' NOT NULL, immunities CLOB DEFAULT '[]' NOT NULL, CONSTRAINT FK_29902F9EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)");
        $this->addSql('INSERT INTO npcs (id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id, max_hp, current_hp, abilities, resistances, immunities) SELECT id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id, max_hp, current_hp, abilities, resistances, immunities FROM __temp__npc_sheet');
        $this->addSql('DROP TABLE __temp__npc_sheet');
        $this->addSql('CREATE INDEX IDX_29902F9EF639F774 ON npcs (campaign_id)');
        $this->addSql('CREATE INDEX idx_npcs_campaign_name ON npcs (campaign_id, name)');
    }
}
