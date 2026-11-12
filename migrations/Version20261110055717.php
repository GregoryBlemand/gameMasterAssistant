<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261110055717 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute la table de jointure scenes_npcs pour assigner des PNJ aux scènes.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE scenes_npcs (scene_id INTEGER NOT NULL, npc_id INTEGER NOT NULL, PRIMARY KEY (scene_id, npc_id), CONSTRAINT FK_3ADF8BA166053B4 FOREIGN KEY (scene_id) REFERENCES scenes (id) NOT DEFERRABLE INITIALLY IMMEDIATE, CONSTRAINT FK_3ADF8BACA7D6B89 FOREIGN KEY (npc_id) REFERENCES npcs (id) NOT DEFERRABLE INITIALLY IMMEDIATE)');
        $this->addSql('CREATE INDEX IDX_3ADF8BA166053B4 ON scenes_npcs (scene_id)');
        $this->addSql('CREATE INDEX IDX_3ADF8BACA7D6B89 ON scenes_npcs (npc_id)');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE scenes_npcs');
    }
}
