<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Command\MigrateToMysqlCommand;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;

/** Validation de la commande de migration SQLite → MySQL (T-DB-UT-01). */
final class MigrateToMysqlCommandTest extends TestCase
{
    /** @var array<string, mixed> */
    private array $serverBackup = [];

    protected function setUp(): void
    {
        $this->serverBackup = $_SERVER;
        unset($_SERVER['DATABASE_URL'], $_SERVER['MYSQL_DATABASE_URL']);
    }

    protected function tearDown(): void
    {
        $_SERVER = $this->serverBackup;
        parent::tearDown();
    }

    public function testTableOrderKeepsParentsBeforeChildren(): void
    {
        $tables = MigrateToMysqlCommand::tableOrder();

        self::assertSame([
            'users',
            'campaigns',
            'characters',
            'npcs',
            'scenes',
            'scenes_npcs',
            'illustrations',
            'quests',
            'session_notes',
            'campaign_invitations',
            'campaign_memberships',
            'refresh_tokens',
            'password_reset_tokens',
            'two_factor_recovery_codes',
        ], $tables);
        self::assertLessThan(
            array_search('scenes_npcs', $tables, true),
            array_search('scenes', $tables, true)
        );
        self::assertLessThan(
            array_search('scenes_npcs', $tables, true),
            array_search('npcs', $tables, true)
        );
    }

    public function testMysqlAndMariadbSchemesAreAccepted(): void
    {
        MigrateToMysqlCommand::validateUrls(
            'sqlite:///%kernel.project_dir%/data/gamemaster.db',
            'mysql://gma:gma_dev_only@mysql:3306/gamemaster?serverVersion=8.4&charset=utf8mb4'
        );
        MigrateToMysqlCommand::validateUrls(
            'sqlite:///%kernel.project_dir%/data/gamemaster.db',
            'mariadb://gma:gma_dev_only@mysql:3306/gamemaster?serverVersion=11.4'
        );

        self::addToAssertionCount(1);
    }

    #[DataProvider('invalidUrls')]
    public function testInvalidUrlsAreRejected(string $from, string $to, string $message): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage($message);

        MigrateToMysqlCommand::validateUrls($from, $to);
    }

    /** @return iterable<string, array{string, string, string}> */
    public static function invalidUrls(): iterable
    {
        yield 'source manquante' => ['', 'mysql://u:p@mysql/db', 'URL source manquante'];
        yield 'cible manquante' => ['sqlite:///data.db', '', 'URL cible manquante'];
        yield 'source MySQL' => ['mysql://u:p@mysql/db', 'mysql://u:p@mysql/db', 'source doit être une URL sqlite'];
        yield 'cible SQLite' => ['sqlite:///data.db', 'sqlite:///other.db', 'cible doit être une URL mysql'];
        yield 'cible PostgreSQL' => ['sqlite:///data.db', 'postgres://u:p@db/app', 'cible doit être une URL mysql'];
    }

    public function testCommandFailsBeforeConnectingOnInvalidUrls(): void
    {
        $tester = new CommandTester(new MigrateToMysqlCommand());

        $status = $tester->execute([
            '--from' => 'mysql://u:p@mysql/db',
            '--to' => 'mysql://u:p@mysql/db',
        ]);

        self::assertSame(Command::INVALID, $status);
        self::assertStringContainsString('source doit être une URL sqlite', $tester->getDisplay());
    }

    public function testCommandRequiresAnExplicitTargetWhenEnvironmentIsEmpty(): void
    {
        $tester = new CommandTester(new MigrateToMysqlCommand());

        $status = $tester->execute(['--from' => 'sqlite:///data/gamemaster.db']);

        self::assertSame(Command::INVALID, $status);
        self::assertStringContainsString('URL cible manquante', $tester->getDisplay());
        self::assertStringContainsString('MYSQL_DATABASE_URL', $tester->getDisplay());
    }

    public function testMigrationsKeepTheirPlatformGuards(): void
    {
        $migrations = glob(\dirname(__DIR__, 2) . '/migrations/Version*.php');
        self::assertIsArray($migrations);
        self::assertNotEmpty($migrations);

        $baseline = 0;
        $crossPlatform = 0;
        $npcSheet = 0;
        foreach ($migrations as $migration) {
            $source = (string) file_get_contents($migration);
            if (str_contains($migration, 'Version20261123110000.php')) {
                ++$baseline;
                self::assertStringContainsString('AbstractMySQLPlatform', $source);
                self::assertStringContainsString('CREATE TABLE', $source);
                continue;
            }

            if (str_contains($migration, 'Version20261123120000.php')) {
                ++$crossPlatform;
                self::assertStringContainsString('AbstractMySQLPlatform', $source);
                self::assertStringContainsString('SQLitePlatform', $source);
                self::assertStringContainsString('CREATE TABLE illustrations', $source);
                continue;
            }

            if (str_contains($migration, 'Version20261123130000.php')) {
                ++$npcSheet;
                self::assertStringContainsString('AbstractMySQLPlatform', $source);
                self::assertStringContainsString('SQLitePlatform', $source);
                self::assertStringContainsString('ADD system_data', $source);
                self::assertStringContainsString('ADD COLUMN system_data', $source);
                continue;
            }

            self::assertStringContainsString('extends SqliteOnlyMigration', $source, $migration);
        }

        self::assertSame(1, $baseline);
        self::assertSame(1, $crossPlatform);
        self::assertSame(1, $npcSheet);
    }
}
