<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261107002454 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE campaign_invitations (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, token VARCHAR(64) NOT NULL, max_uses INTEGER DEFAULT NULL, used_count INTEGER DEFAULT 0 NOT NULL, expires_at DATETIME NOT NULL, revoked_at DATETIME DEFAULT NULL, campaign_id INTEGER NOT NULL, created_by_id INTEGER DEFAULT NULL, CONSTRAINT FK_FBED2C54F639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_FBED2C54B03A8386 FOREIGN KEY (created_by_id) REFERENCES users (id) ON DELETE SET NULL NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX uniq_invitation_token ON campaign_invitations (token)');
        $this->addSql('CREATE INDEX IDX_FBED2C54F639F774 ON campaign_invitations (campaign_id)');
        $this->addSql('CREATE INDEX IDX_FBED2C54B03A8386 ON campaign_invitations (created_by_id)');
        $this->addSql('CREATE TABLE campaign_memberships (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, role VARCHAR(20) NOT NULL, joined_at DATETIME NOT NULL, campaign_id INTEGER NOT NULL, user_id INTEGER NOT NULL, CONSTRAINT FK_5E907B8CF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_5E907B8CA76ED395 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE UNIQUE INDEX uniq_membership_campaign_user ON campaign_memberships (campaign_id, user_id)');
        $this->addSql('CREATE INDEX IDX_5E907B8CF639F774 ON campaign_memberships (campaign_id)');
        $this->addSql('CREATE INDEX IDX_5E907B8CA76ED395 ON campaign_memberships (user_id)');
        $this->addSql('CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, email VARCHAR(180) NOT NULL, password VARCHAR(255) NOT NULL, display_name VARCHAR(120) NOT NULL, roles CLOB NOT NULL)');
        $this->addSql('CREATE UNIQUE INDEX uniq_users_email ON users (email)');
        $this->addSql('CREATE TEMPORARY TABLE __temp__campaigns AS SELECT id, created_at, updated_at, title, description, setting, level_range, status, system FROM campaigns');
        $this->addSql('DROP TABLE campaigns');
        $this->addSql('CREATE TABLE campaigns (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description CLOB NOT NULL, setting VARCHAR(180) NOT NULL, level_range VARCHAR(40) NOT NULL, status VARCHAR(20) NOT NULL, system VARCHAR(50) DEFAULT \'dnd5e\' NOT NULL, owner_id INTEGER DEFAULT NULL, CONSTRAINT FK_E37374707E3C61F9 FOREIGN KEY (owner_id) REFERENCES users (id) ON DELETE SET NULL NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('INSERT INTO campaigns (id, created_at, updated_at, title, description, setting, level_range, status, system) SELECT id, created_at, updated_at, title, description, setting, level_range, status, system FROM __temp__campaigns');
        $this->addSql('DROP TABLE __temp__campaigns');
        $this->addSql('CREATE INDEX IDX_E37374707E3C61F9 ON campaigns (owner_id)');
        $this->addSql('CREATE TEMPORARY TABLE __temp__characters AS SELECT id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, campaign_id, system_data FROM characters');
        $this->addSql('DROP TABLE characters');
        $this->addSql('CREATE TABLE characters (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, player_name VARCHAR(120) NOT NULL, race VARCHAR(80) NOT NULL, character_class VARCHAR(80) NOT NULL, subclass VARCHAR(120) NOT NULL, level INTEGER NOT NULL, background VARCHAR(80) NOT NULL, alignment VARCHAR(60) NOT NULL, xp INTEGER NOT NULL, armor_class INTEGER NOT NULL, speed INTEGER NOT NULL, max_hp INTEGER NOT NULL, current_hp INTEGER NOT NULL, temp_hp INTEGER NOT NULL, hit_dice_max VARCHAR(20) NOT NULL, hit_dice_used INTEGER NOT NULL, initiative_bonus INTEGER NOT NULL, strength INTEGER NOT NULL, dexterity INTEGER NOT NULL, constitution INTEGER NOT NULL, intelligence INTEGER NOT NULL, wisdom INTEGER NOT NULL, charisma INTEGER NOT NULL, spellcasting_ability VARCHAR(3) NOT NULL, saving_throw_profs CLOB NOT NULL, skill_profs CLOB NOT NULL, attacks CLOB NOT NULL, features CLOB NOT NULL, spells CLOB NOT NULL, spell_slots CLOB NOT NULL, equipment CLOB NOT NULL, currencies CLOB NOT NULL, conditions CLOB NOT NULL, death_saves CLOB NOT NULL, appearance CLOB NOT NULL, personality CLOB NOT NULL, ideals CLOB NOT NULL, bonds CLOB NOT NULL, flaws CLOB NOT NULL, backstory CLOB NOT NULL, notes CLOB NOT NULL, color VARCHAR(9) NOT NULL, campaign_id INTEGER NOT NULL, system_data CLOB DEFAULT \'[]\' NOT NULL, player_id INTEGER DEFAULT NULL, proposed_to_id INTEGER DEFAULT NULL, CONSTRAINT FK_3A29410EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON UPDATE NO ACTION ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_3A29410E99E6F5DF FOREIGN KEY (player_id) REFERENCES users (id) ON DELETE SET NULL NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_3A29410E4067C359 FOREIGN KEY (proposed_to_id) REFERENCES users (id) ON DELETE SET NULL NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('INSERT INTO characters (id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, campaign_id, system_data) SELECT id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, campaign_id, system_data FROM __temp__characters');
        $this->addSql('DROP TABLE __temp__characters');
        $this->addSql('CREATE INDEX IDX_3A29410EF639F774 ON characters (campaign_id)');
        $this->addSql('CREATE INDEX IDX_3A29410E99E6F5DF ON characters (player_id)');
        $this->addSql('CREATE INDEX IDX_3A29410E4067C359 ON characters (proposed_to_id)');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('DROP TABLE campaign_invitations');
        $this->addSql('DROP TABLE campaign_memberships');
        $this->addSql('DROP TABLE users');
        $this->addSql('CREATE TEMPORARY TABLE __temp__campaigns AS SELECT id, created_at, updated_at, title, description, setting, level_range, status, system FROM campaigns');
        $this->addSql('DROP TABLE campaigns');
        $this->addSql('CREATE TABLE campaigns (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description CLOB NOT NULL, setting VARCHAR(180) NOT NULL, level_range VARCHAR(40) NOT NULL, status VARCHAR(20) NOT NULL, system VARCHAR(50) DEFAULT \'dnd5e\' NOT NULL)');
        $this->addSql('INSERT INTO campaigns (id, created_at, updated_at, title, description, setting, level_range, status, system) SELECT id, created_at, updated_at, title, description, setting, level_range, status, system FROM __temp__campaigns');
        $this->addSql('DROP TABLE __temp__campaigns');
        $this->addSql('CREATE TEMPORARY TABLE __temp__characters AS SELECT id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, system_data, campaign_id FROM characters');
        $this->addSql('DROP TABLE characters');
        $this->addSql('CREATE TABLE characters (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, player_name VARCHAR(120) NOT NULL, race VARCHAR(80) NOT NULL, character_class VARCHAR(80) NOT NULL, subclass VARCHAR(120) NOT NULL, level INTEGER NOT NULL, background VARCHAR(80) NOT NULL, alignment VARCHAR(60) NOT NULL, xp INTEGER NOT NULL, armor_class INTEGER NOT NULL, speed INTEGER NOT NULL, max_hp INTEGER NOT NULL, current_hp INTEGER NOT NULL, temp_hp INTEGER NOT NULL, hit_dice_max VARCHAR(20) NOT NULL, hit_dice_used INTEGER NOT NULL, initiative_bonus INTEGER NOT NULL, strength INTEGER NOT NULL, dexterity INTEGER NOT NULL, constitution INTEGER NOT NULL, intelligence INTEGER NOT NULL, wisdom INTEGER NOT NULL, charisma INTEGER NOT NULL, spellcasting_ability VARCHAR(3) NOT NULL, saving_throw_profs CLOB NOT NULL, skill_profs CLOB NOT NULL, attacks CLOB NOT NULL, features CLOB NOT NULL, spells CLOB NOT NULL, spell_slots CLOB NOT NULL, equipment CLOB NOT NULL, currencies CLOB NOT NULL, conditions CLOB NOT NULL, death_saves CLOB NOT NULL, appearance CLOB NOT NULL, personality CLOB NOT NULL, ideals CLOB NOT NULL, bonds CLOB NOT NULL, flaws CLOB NOT NULL, backstory CLOB NOT NULL, notes CLOB NOT NULL, color VARCHAR(9) NOT NULL, system_data CLOB DEFAULT \'[]\' NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_3A29410EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('INSERT INTO characters (id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, system_data, campaign_id) SELECT id, created_at, updated_at, name, player_name, race, character_class, subclass, level, background, alignment, xp, armor_class, speed, max_hp, current_hp, temp_hp, hit_dice_max, hit_dice_used, initiative_bonus, strength, dexterity, constitution, intelligence, wisdom, charisma, spellcasting_ability, saving_throw_profs, skill_profs, attacks, features, spells, spell_slots, equipment, currencies, conditions, death_saves, appearance, personality, ideals, bonds, flaws, backstory, notes, color, system_data, campaign_id FROM __temp__characters');
        $this->addSql('DROP TABLE __temp__characters');
        $this->addSql('CREATE INDEX IDX_3A29410EF639F774 ON characters (campaign_id)');
    }
}
