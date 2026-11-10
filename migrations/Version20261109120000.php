<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261109120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute les notes personnelles du joueur sur les personnages.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE characters ADD COLUMN player_notes CLOB NOT NULL DEFAULT ''");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE characters DROP COLUMN player_notes');
    }
}
