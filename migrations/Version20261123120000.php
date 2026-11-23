<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Table des illustrations de scène, exécutable sur SQLite et MySQL.
 *
 * Le SQL est généré par doctrine:schema:update --dump-sql sur les deux
 * plateformes : les migrations historiques restent SQLite-only et la baseline
 * MySQL décrit l'état antérieur au lot B.
 */
final class Version20261123120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les illustrations de scène (SQLite et MySQL).';
    }

    public function up(Schema $schema): void
    {
        if ($this->platform instanceof AbstractMySQLPlatform) {
            $this->addSql('CREATE TABLE illustrations (id INT AUTO_INCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, type VARCHAR(20) NOT NULL, caption VARCHAR(255) DEFAULT NULL, original_name VARCHAR(180) NOT NULL, file_name VARCHAR(180) NOT NULL, mime_type VARCHAR(100) NOT NULL, size INT NOT NULL, width INT NOT NULL, height INT NOT NULL, campaign_id INT NOT NULL, scene_id INT NOT NULL, npc_id INT DEFAULT NULL, INDEX idx_illustrations_scene (scene_id, id), INDEX idx_illustrations_campaign (campaign_id, id), INDEX IDX_830A942DF639F774 (campaign_id), INDEX IDX_830A942D166053B4 (scene_id), INDEX IDX_830A942DCA7D6B89 (npc_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4;');
            $this->addSql('ALTER TABLE illustrations ADD CONSTRAINT FK_830A942DF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE;');
            $this->addSql('ALTER TABLE illustrations ADD CONSTRAINT FK_830A942D166053B4 FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE;');
            $this->addSql('ALTER TABLE illustrations ADD CONSTRAINT FK_830A942DCA7D6B89 FOREIGN KEY (npc_id) REFERENCES npcs (id) ON DELETE SET NULL;');

            return;
        }

        if ($this->platform instanceof SQLitePlatform) {
            $this->addSql('CREATE TABLE illustrations (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, type VARCHAR(20) NOT NULL, caption VARCHAR(255) DEFAULT NULL, original_name VARCHAR(180) NOT NULL, file_name VARCHAR(180) NOT NULL, mime_type VARCHAR(100) NOT NULL, size INTEGER NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, campaign_id INTEGER NOT NULL, scene_id INTEGER NOT NULL, npc_id INTEGER DEFAULT NULL, CONSTRAINT FK_830A942DF639F774 FOREIGN KEY (campaign_id) REFERENCES campaigns (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_830A942D166053B4 FOREIGN KEY (scene_id) REFERENCES scenes (id) ON DELETE CASCADE NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_830A942DCA7D6B89 FOREIGN KEY (npc_id) REFERENCES npcs (id) ON DELETE SET NULL NOT DEFERRABLE INITIALLY IMMEDIATE);');
            $this->addSql('CREATE INDEX idx_illustrations_scene ON illustrations (scene_id, id);');
            $this->addSql('CREATE INDEX idx_illustrations_campaign ON illustrations (campaign_id, id);');
            $this->addSql('CREATE INDEX IDX_830A942DF639F774 ON illustrations (campaign_id);');
            $this->addSql('CREATE INDEX IDX_830A942D166053B4 ON illustrations (scene_id);');
            $this->addSql('CREATE INDEX IDX_830A942DCA7D6B89 ON illustrations (npc_id);');

            return;
        }

        $this->skipIf(true, 'Plateforme non prise en charge pour les illustrations.');
    }

    public function down(Schema $schema): void
    {
        if ($this->platform instanceof AbstractMySQLPlatform || $this->platform instanceof SQLitePlatform) {
            $this->addSql('DROP TABLE illustrations');
        }
    }
}
