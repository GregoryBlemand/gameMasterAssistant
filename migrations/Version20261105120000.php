<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261105120000 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Ajoute le système de jeu des campagnes et les données système des personnages.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql("ALTER TABLE campaigns ADD COLUMN system VARCHAR(50) NOT NULL DEFAULT 'dnd5e'");
        $this->addSql("ALTER TABLE characters ADD COLUMN system_data CLOB NOT NULL DEFAULT '[]'");
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE characters DROP COLUMN system_data');
        $this->addSql('ALTER TABLE campaigns DROP COLUMN system');
    }
}
