<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Les migrations historiques ont été générées pour SQLite (AUTOINCREMENT,
 * CLOB, contraintes NOT DEFERRABLE). Elles restent exécutables telles quelles
 * sur SQLite et sont ignorées sur MySQL, où un schéma de baseline unique
 * reproduit l'état final depuis les métadonnées Doctrine.
 */
abstract class SqliteOnlyMigration extends AbstractMigration
{
    public function preUp(Schema $schema): void
    {
        $this->skipIf(
            $this->platform instanceof AbstractMySQLPlatform,
            'Migration SQLite historique : le schéma MySQL est créé par la baseline.'
        );
    }

    public function preDown(Schema $schema): void
    {
        $this->skipIf(
            $this->platform instanceof AbstractMySQLPlatform,
            'Migration SQLite historique : le schéma MySQL est supprimé par la baseline.'
        );
    }
}
