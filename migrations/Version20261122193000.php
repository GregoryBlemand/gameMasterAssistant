<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Double authentification TOTP (phase 8).
 *
 * Le secret TOTP chiffré et la date d'activation sont portés par `users`.
 * Les codes de récupération sont stockés séparément, sous forme d'empreintes
 * SHA-256, avec un index sur l'utilisateur pour la génération/révocation.
 */
final class Version20261122193000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les colonnes TOTP et la table des codes de récupération 2FA.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE users ADD COLUMN two_factor_secret VARCHAR(255) DEFAULT NULL');
        $this->addSql('ALTER TABLE users ADD COLUMN two_factor_enabled_at DATETIME DEFAULT NULL');
        $this->addSql('CREATE TABLE two_factor_recovery_codes (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, code_hash VARCHAR(64) NOT NULL, used_at DATETIME DEFAULT NULL, user_id INTEGER NOT NULL, CONSTRAINT FK_2FA_RECOVERY_USER FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX uniq_two_factor_recovery_code_hash ON two_factor_recovery_codes (code_hash)');
        $this->addSql('CREATE INDEX idx_two_factor_recovery_codes_user ON two_factor_recovery_codes (user_id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP INDEX idx_two_factor_recovery_codes_user');
        $this->addSql('DROP INDEX uniq_two_factor_recovery_code_hash');
        $this->addSql('DROP TABLE two_factor_recovery_codes');
        $this->addSql('ALTER TABLE users DROP COLUMN two_factor_enabled_at');
        $this->addSql('ALTER TABLE users DROP COLUMN two_factor_secret');
    }
}
