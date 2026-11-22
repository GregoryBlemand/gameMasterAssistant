<?php

declare(strict_types=1);

namespace App\Tests\Integration;

use Doctrine\DBAL\Connection;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Console\Input\ArrayInput;
use Symfony\Component\Console\Output\BufferedOutput;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * Base des tests d'intégration : base SQLite dédiée, migrée puis isolée par
 * transaction rollback. Les fichiers data/gamemaster_test*.db sont supprimés
 * avant et après la classe de tests (T-FIX-05).
 */
abstract class DatabaseTestCase extends KernelTestCase
{
    private static string $databaseFile = '';

    public static function setUpBeforeClass(): void
    {
        parent::setUpBeforeClass();

        if (!extension_loaded('pdo_sqlite')) {
            throw new \RuntimeException(
                'Les tests d’intégration exigent pdo_sqlite sur PHP 8.5 (ex. docker-compose exec app composer test:integration).'
            );
        }

        self::bootKernel();
        $params = self::getContainer()->get('doctrine')->getConnection()->getParams();
        $path = $params['path'] ?? null;
        if (!\is_string($path) || '' === $path) {
            throw new \RuntimeException('La connexion de test n’utilise pas un fichier SQLite.');
        }
        self::$databaseFile = $path;
        self::removeDatabaseFiles();

        $output = new BufferedOutput();
        $application = new Application(self::$kernel);
        $application->setAutoExit(false);
        $status = $application->run(new ArrayInput([
            'command' => 'doctrine:migrations:migrate',
            '--no-interaction' => true,
        ]), $output);

        if (0 !== $status) {
            throw new \RuntimeException("Migration de la base de test échouée :\n" . $output->fetch());
        }

        self::ensureKernelShutdown();
    }

    public static function tearDownAfterClass(): void
    {
        self::ensureKernelShutdown();
        self::removeDatabaseFiles();
        parent::tearDownAfterClass();
    }

    protected function setUp(): void
    {
        parent::setUp();
        self::bootKernel();
        $this->connection()->beginTransaction();
    }

    protected function tearDown(): void
    {
        $connection = $this->connection();
        if ($connection->isTransactionActive()) {
            $connection->rollBack();
        }
        self::ensureKernelShutdown();
        parent::tearDown();
    }

    protected function connection(): Connection
    {
        return self::getContainer()->get('doctrine')->getConnection();
    }

    /** @param array<string, mixed> $arguments */
    protected function command(string $name, array $arguments = []): string
    {
        // Chaque commande rejoue un processus CLI distinct : on vide l'identity
        // map entre deux exécutions pour ne pas conserver d'entités supprimées.
        self::getContainer()->get('doctrine')->getManager()->clear();

        $application = new Application(self::$kernel);
        $application->setAutoExit(false);
        $tester = new CommandTester($application->find($name));
        $status = $tester->execute($arguments, ['interactive' => false, 'decorated' => false]);
        $display = $tester->getDisplay();

        self::assertSame(0, $status, $display);

        return $display;
    }

    protected function countRows(string $table): int
    {
        return (int) $this->connection()->fetchOne('SELECT COUNT(*) FROM ' . $table);
    }

    private static function removeDatabaseFiles(): void
    {
        foreach ([self::$databaseFile, self::$databaseFile . '-wal', self::$databaseFile . '-shm'] as $file) {
            if ('' !== $file && is_file($file)) {
                unlink($file);
            }
        }
    }
}
