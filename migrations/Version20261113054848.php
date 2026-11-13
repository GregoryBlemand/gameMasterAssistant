<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261113054848 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute la vérification d’email et les jetons de réinitialisation de mot de passe.';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE password_reset_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, token_hash VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL, used_at DATETIME DEFAULT NULL, user_id INTEGER NOT NULL, CONSTRAINT FK_3967A216A76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX UNIQ_3967A216B3BC57DA ON password_reset_tokens (token_hash)');
        $this->addSql('CREATE INDEX idx_password_reset_tokens_user ON password_reset_tokens (user_id)');
        $this->addSql('ALTER TABLE users ADD COLUMN email_verified_at DATETIME DEFAULT NULL');
        $this->addSql('ALTER TABLE users ADD COLUMN email_verification_token_hash VARCHAR(64) DEFAULT NULL');
        $this->addSql('ALTER TABLE users ADD COLUMN email_verification_expires_at DATETIME DEFAULT NULL');
        // Les comptes existants (créés avant la vérification) restent utilisables.
        $this->addSql('UPDATE users SET email_verified_at = created_at WHERE email_verified_at IS NULL');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('DROP TABLE password_reset_tokens');
        $this->addSql('CREATE TEMPORARY TABLE __temp__users AS SELECT id, created_at, updated_at, email, password, display_name, roles FROM users');
        $this->addSql('DROP TABLE users');
        $this->addSql('CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, email VARCHAR(180) NOT NULL, password VARCHAR(255) NOT NULL, display_name VARCHAR(120) NOT NULL, roles CLOB NOT NULL)');
        $this->addSql('INSERT INTO users (id, created_at, updated_at, email, password, display_name, roles) SELECT id, created_at, updated_at, email, password, display_name, roles FROM __temp__users');
        $this->addSql('DROP TABLE __temp__users');
        $this->addSql('CREATE UNIQUE INDEX uniq_users_email ON users (email)');
    }
}
