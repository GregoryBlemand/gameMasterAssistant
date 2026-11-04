<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261104114209 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE campaigns (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description CLOB NOT NULL, setting VARCHAR(180) NOT NULL, level_range VARCHAR(40) NOT NULL, status VARCHAR(20) NOT NULL)');
        $this->addSql('CREATE TABLE characters (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, player_name VARCHAR(120) NOT NULL, race VARCHAR(80) NOT NULL, character_class VARCHAR(80) NOT NULL, subclass VARCHAR(120) NOT NULL, level INTEGER NOT NULL, background VARCHAR(80) NOT NULL, alignment VARCHAR(60) NOT NULL, xp INTEGER NOT NULL, armor_class INTEGER NOT NULL, speed INTEGER NOT NULL, max_hp INTEGER NOT NULL, current_hp INTEGER NOT NULL, temp_hp INTEGER NOT NULL, hit_dice_max VARCHAR(20) NOT NULL, hit_dice_used INTEGER NOT NULL, initiative_bonus INTEGER NOT NULL, strength INTEGER NOT NULL, dexterity INTEGER NOT NULL, constitution INTEGER NOT NULL, intelligence INTEGER NOT NULL, wisdom INTEGER NOT NULL, charisma INTEGER NOT NULL, spellcasting_ability VARCHAR(3) NOT NULL, saving_throw_profs CLOB NOT NULL, skill_profs CLOB NOT NULL, attacks CLOB NOT NULL, features CLOB NOT NULL, spells CLOB NOT NULL, spell_slots CLOB NOT NULL, equipment CLOB NOT NULL, currencies CLOB NOT NULL, conditions CLOB NOT NULL, death_saves CLOB NOT NULL, appearance CLOB NOT NULL, personality CLOB NOT NULL, ideals CLOB NOT NULL, bonds CLOB NOT NULL, flaws CLOB NOT NULL, backstory CLOB NOT NULL, notes CLOB NOT NULL, color VARCHAR(9) NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_3A29410EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_3A29410EF639F774 ON characters (campaign_id)');
        $this->addSql('CREATE TABLE npcs (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, name VARCHAR(180) NOT NULL, role VARCHAR(180) NOT NULL, description CLOB NOT NULL, secret CLOB NOT NULL, attitude VARCHAR(40) NOT NULL, location VARCHAR(180) NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_29902F9EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_29902F9EF639F774 ON npcs (campaign_id)');
        $this->addSql('CREATE TABLE quests (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, description CLOB NOT NULL, status VARCHAR(20) NOT NULL, reward VARCHAR(180) NOT NULL, notes CLOB NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_989E5D34F639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_989E5D34F639F774 ON quests (campaign_id)');
        $this->addSql('CREATE TABLE scenes (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, summary CLOB NOT NULL, content CLOB NOT NULL, status VARCHAR(20) NOT NULL, location VARCHAR(180) NOT NULL, order_index INTEGER NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_7DD18D2EF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_7DD18D2EF639F774 ON scenes (campaign_id)');
        $this->addSql('CREATE TABLE session_notes (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, title VARCHAR(180) NOT NULL, content CLOB NOT NULL, session_date VARCHAR(20) NOT NULL, campaign_id INTEGER NOT NULL, CONSTRAINT FK_DA661E5AF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_DA661E5AF639F774 ON session_notes (campaign_id)');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('DROP TABLE campaigns');
        $this->addSql('DROP TABLE characters');
        $this->addSql('DROP TABLE npcs');
        $this->addSql('DROP TABLE quests');
        $this->addSql('DROP TABLE scenes');
        $this->addSql('DROP TABLE session_notes');
    }
}
