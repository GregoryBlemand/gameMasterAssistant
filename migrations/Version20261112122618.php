<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261112122618 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les attributs de combat optionnels des PNJ : PV, capacités, résistances et immunités.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE npcs ADD COLUMN max_hp INTEGER DEFAULT NULL');
        $this->addSql('ALTER TABLE npcs ADD COLUMN current_hp INTEGER DEFAULT NULL');
        $this->addSql('ALTER TABLE npcs ADD COLUMN abilities CLOB DEFAULT \'[]\' NOT NULL');
        $this->addSql('ALTER TABLE npcs ADD COLUMN resistances CLOB DEFAULT \'[]\' NOT NULL');
        $this->addSql('ALTER TABLE npcs ADD COLUMN immunities CLOB DEFAULT \'[]\' NOT NULL');
    }

    public function down(Schema $schema): void
    {
        // SQLite ne sait pas retirer une colonne : on reconstruit la table.
        $this->addSql('CREATE TEMPORARY TABLE __temp__npcs AS SELECT id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id FROM npcs');
        $this->addSql('DROP TABLE npcs');
        $this->addSql('CREATE TABLE npcs (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, role VARCHAR(180) NOT NULL, description CLOB NOT NULL, secret CLOB NOT NULL, attitude VARCHAR(40) NOT NULL, location VARCHAR(180) NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_29902F9EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('INSERT INTO npcs (id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id) SELECT id, created_at, updated_at, name, role, description, secret, attitude, location, campaign_id FROM __temp__npcs');
        $this->addSql('DROP TABLE __temp__npcs');
        $this->addSql('CREATE INDEX IDX_29902F9EF639F774 ON npcs (campaign_id)');
    }
}
