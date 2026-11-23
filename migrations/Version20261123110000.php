<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Schéma MySQL de baseline généré depuis les métadonnées Doctrine.
 *
 * Les migrations historiques SQLite sont ignorées sur MySQL ; celle-ci crée
 * l'état final en une seule passe, avec les types JSON/LONGTEXT natifs, les
 * index de lecture et les clés étrangères. Généré via
 * `doctrine:schema:create --dump-sql` avec serverVersion=8.4, puis corrigé :
 * MySQL 8.4 refuse DEFAULT sur une colonne JSON, les valeurs « [] » sont donc
 * fournies par les entités Doctrine et par la commande de migration.
 */
final class Version20261123110000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Crée le schéma MySQL complet de la base de développement.';
    }

    public function preUp(Schema $schema): void
    {
        $this->skipIf(
            !$this->platform instanceof AbstractMySQLPlatform,
            'Baseline MySQL : aucune action sur SQLite.'
        );
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE characters (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, player_name VARCHAR(120) NOT NULL, race VARCHAR(80) NOT NULL, character_class VARCHAR(80) NOT NULL, subclass VARCHAR(120) NOT NULL, level INT NOT NULL, background VARCHAR(80) NOT NULL, alignment VARCHAR(60) NOT NULL, xp INT NOT NULL, armor_class INT NOT NULL, speed INT NOT NULL, max_hp INT NOT NULL, current_hp INT NOT NULL, temp_hp INT NOT NULL, hit_dice_max VARCHAR(20) NOT NULL, hit_dice_used INT NOT NULL, initiative_bonus INT NOT NULL, strength INT NOT NULL, dexterity INT NOT NULL, constitution INT NOT NULL, intelligence INT NOT NULL, wisdom INT NOT NULL, charisma INT NOT NULL, spellcasting_ability VARCHAR(3) NOT NULL, saving_throw_profs JSON NOT NULL, skill_profs JSON NOT NULL, attacks JSON NOT NULL, features JSON NOT NULL, spells JSON NOT NULL, spell_slots JSON NOT NULL, equipment JSON NOT NULL, currencies JSON NOT NULL, conditions JSON NOT NULL, death_saves JSON NOT NULL, appearance LONGTEXT NOT NULL, personality LONGTEXT NOT NULL, ideals LONGTEXT NOT NULL, bonds LONGTEXT NOT NULL, flaws LONGTEXT NOT NULL, backstory LONGTEXT NOT NULL, notes LONGTEXT NOT NULL, player_notes LONGTEXT NOT NULL, color VARCHAR(9) NOT NULL, system_data JSON NOT NULL, campaign_id INT NOT NULL, player_id INT DEFAULT NULL, proposed_to_id INT DEFAULT NULL, INDEX idx_characters_campaign_name (campaign_id, name), INDEX IDX_3A29410EF639F774 (campaign_id), INDEX IDX_3A29410E99E6F5DF (player_id), INDEX IDX_3A29410E4067C359 (proposed_to_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE scenes (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, summary LONGTEXT NOT NULL, content LONGTEXT NOT NULL, status VARCHAR(20) NOT NULL, location VARCHAR(180) NOT NULL, order_index INT NOT NULL, campaign_id INT NOT NULL, INDEX idx_scenes_campaign_order (campaign_id, order_index, id), INDEX IDX_7DD18D2EF639F774 (campaign_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE scenes_npcs (scene_id INT NOT NULL, npc_id INT NOT NULL, INDEX IDX_3ADF8BA166053B4 (scene_id), INDEX IDX_3ADF8BACA7D6B89 (npc_id), PRIMARY KEY (scene_id, npc_id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE refresh_tokens (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, token_hash VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL, revoked_at DATETIME DEFAULT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_9BACE7E1B3BC57DA (token_hash), INDEX idx_refresh_tokens_user (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE two_factor_recovery_codes (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, code_hash VARCHAR(64) NOT NULL, used_at DATETIME DEFAULT NULL, user_id INT NOT NULL, INDEX idx_two_factor_recovery_codes_user (user_id), UNIQUE INDEX uniq_two_factor_recovery_code_hash (code_hash), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE users (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, email VARCHAR(180) NOT NULL, password VARCHAR(255) NOT NULL, display_name VARCHAR(120) NOT NULL, roles JSON NOT NULL, email_verified_at DATETIME DEFAULT NULL, email_verification_token_hash VARCHAR(64) DEFAULT NULL, email_verification_expires_at DATETIME DEFAULT NULL, two_factor_secret VARCHAR(255) DEFAULT NULL, two_factor_enabled_at DATETIME DEFAULT NULL, INDEX idx_users_verification_token (email_verification_token_hash), UNIQUE INDEX uniq_users_email (email), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE password_reset_tokens (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, token_hash VARCHAR(64) NOT NULL, expires_at DATETIME NOT NULL, used_at DATETIME DEFAULT NULL, user_id INT NOT NULL, UNIQUE INDEX UNIQ_3967A216B3BC57DA (token_hash), INDEX idx_password_reset_tokens_user (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE npcs (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, role VARCHAR(180) NOT NULL, description LONGTEXT NOT NULL, secret LONGTEXT NOT NULL, attitude VARCHAR(40) NOT NULL, location VARCHAR(180) NOT NULL, max_hp INT DEFAULT NULL, current_hp INT DEFAULT NULL, abilities JSON NOT NULL, resistances JSON NOT NULL, immunities JSON NOT NULL, campaign_id INT NOT NULL, INDEX idx_npcs_campaign_name (campaign_id, name), INDEX IDX_29902F9EF639F774 (campaign_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE campaign_invitations (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, token VARCHAR(64) NOT NULL, max_uses INT DEFAULT NULL, used_count INT DEFAULT 0 NOT NULL, expires_at DATETIME NOT NULL, revoked_at DATETIME DEFAULT NULL, campaign_id INT NOT NULL, created_by_id INT DEFAULT NULL, UNIQUE INDEX uniq_invitation_token (token), INDEX IDX_FBED2C54F639F774 (campaign_id), INDEX IDX_FBED2C54B03A8386 (created_by_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE session_notes (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, content LONGTEXT NOT NULL, session_date VARCHAR(20) NOT NULL, campaign_id INT NOT NULL, INDEX idx_notes_campaign_date (campaign_id, session_date, id), INDEX IDX_DA661E5AF639F774 (campaign_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE campaign_memberships (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, role VARCHAR(20) NOT NULL, joined_at DATETIME NOT NULL, campaign_id INT NOT NULL, user_id INT NOT NULL, UNIQUE INDEX uniq_membership_campaign_user (campaign_id, user_id), INDEX IDX_5E907B8CF639F774 (campaign_id), INDEX IDX_5E907B8CA76ED395 (user_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE campaigns (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description LONGTEXT NOT NULL, setting VARCHAR(180) NOT NULL, level_range VARCHAR(40) NOT NULL, status VARCHAR(20) NOT NULL, `system` VARCHAR(50) DEFAULT \'dnd5e\' NOT NULL, owner_id INT DEFAULT NULL, INDEX IDX_E37374707E3C61F9 (owner_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('CREATE TABLE quests (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description LONGTEXT NOT NULL, status VARCHAR(20) NOT NULL, reward VARCHAR(180) NOT NULL, notes LONGTEXT NOT NULL, campaign_id INT NOT NULL, INDEX idx_quests_campaign_id (campaign_id, id), INDEX IDX_989E5D34F639F774 (campaign_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
        $this->addSql('ALTER TABLE characters ADD CONSTRAINT FK_3A29410EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE characters ADD CONSTRAINT FK_3A29410E99E6F5DF FOREIGN KEY (player_id) REFERENCES users (id) ON DELETE SET NULL;');
        $this->addSql('ALTER TABLE characters ADD CONSTRAINT FK_3A29410E4067C359 FOREIGN KEY (proposed_to_id) REFERENCES users (id) ON DELETE SET NULL;');
        $this->addSql('ALTER TABLE scenes ADD CONSTRAINT FK_7DD18D2EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE scenes_npcs ADD CONSTRAINT FK_3ADF8BA166053B4 FOREIGN KEY (scene_id) REFERENCES scenes (id);');
        $this->addSql('ALTER TABLE scenes_npcs ADD CONSTRAINT FK_3ADF8BACA7D6B89 FOREIGN KEY (npc_id) REFERENCES npcs (id);');
        $this->addSql('ALTER TABLE refresh_tokens ADD CONSTRAINT FK_9BACE7E1A76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE two_factor_recovery_codes ADD CONSTRAINT FK_DB8215CDA76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE password_reset_tokens ADD CONSTRAINT FK_3967A216A76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE npcs ADD CONSTRAINT FK_29902F9EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE campaign_invitations ADD CONSTRAINT FK_FBED2C54F639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE campaign_invitations ADD CONSTRAINT FK_FBED2C54B03A8386 FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL;');
        $this->addSql('ALTER TABLE session_notes ADD CONSTRAINT FK_DA661E5AF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE campaign_memberships ADD CONSTRAINT FK_5E907B8CF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE campaign_memberships ADD CONSTRAINT FK_5E907B8CA76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;');
        $this->addSql('ALTER TABLE campaigns ADD CONSTRAINT FK_E37374707E3C61F9 FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL;');
        $this->addSql('ALTER TABLE quests ADD CONSTRAINT FK_989E5D34F639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
    }

    public function preDown(Schema $schema): void
    {
        $this->skipIf(
            !$this->platform instanceof AbstractMySQLPlatform,
            'Baseline MySQL : aucune action sur SQLite.'
        );
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE IF EXISTS characters');
        $this->addSql('DROP TABLE IF EXISTS scenes_npcs');
        $this->addSql('DROP TABLE IF EXISTS refresh_tokens');
        $this->addSql('DROP TABLE IF EXISTS two_factor_recovery_codes');
        $this->addSql('DROP TABLE IF EXISTS password_reset_tokens');
        $this->addSql('DROP TABLE IF EXISTS campaign_invitations');
        $this->addSql('DROP TABLE IF EXISTS campaign_memberships');
        $this->addSql('DROP TABLE IF EXISTS session_notes');
        $this->addSql('DROP TABLE IF EXISTS npcs');
        $this->addSql('DROP TABLE IF EXISTS quests');
        $this->addSql('DROP TABLE IF EXISTS scenes');
        $this->addSql('DROP TABLE IF EXISTS campaigns');
        $this->addSql('DROP TABLE IF EXISTS users');
    }
}
