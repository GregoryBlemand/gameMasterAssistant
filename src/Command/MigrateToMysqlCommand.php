<?php

declare(strict_types=1);

namespace App\Command;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\DBAL\Platforms\AbstractMySQLPlatform;
use Doctrine\DBAL\Tools\DsnParser;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

/**
 * Copie une base SQLite de développement vers une base MySQL vide.
 *
 * Les identifiants ne sont jamais écrits dans les logs : seuls les schémas
 * d'URL et le nom de la base cible sont affichés. La cible doit avoir reçu les
 * migrations (baseline MySQL) et être vide ; en cas d'erreur, la transaction
 * est annulée.
 */
#[AsCommand(
    name: 'app:db:migrate-to-mysql',
    description: 'Copie les données d une base SQLite de dev vers une base MySQL vide.'
)]
final class MigrateToMysqlCommand extends Command
{
    /** Ordre de copie : parents avant enfants, jointure après ses deux cibles. */
    private const TABLES = [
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
    ];

    protected function configure(): void
    {
        $this
            ->addOption('from', null, InputOption::VALUE_REQUIRED, 'URL SQLite source (défaut : DATABASE_URL).')
            ->addOption('to', null, InputOption::VALUE_REQUIRED, 'URL MySQL cible (défaut : MYSQL_DATABASE_URL).')
            ->setHelp(
                "Exemple :\n\n"
                . "  php bin/console app:db:migrate-to-mysql \\\n"
                . "    --from 'sqlite:///%kernel.project_dir%/data/gamemaster.db' \\\n"
                . "    --to 'mysql://gma:gma_dev_only@mysql:3306/gamemaster?serverVersion=8.4&charset=utf8mb4'\n\n"
                . "Appliquez d'abord les migrations sur la cible. La copie est refusée si une table cible contient déjà des lignes."
            );
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $from = $this->optionOrEnv($input, 'from', 'DATABASE_URL');
        $to = $this->optionOrEnv($input, 'to', 'MYSQL_DATABASE_URL');

        try {
            self::validateUrls($from, $to);
        } catch (\InvalidArgumentException $exception) {
            $io->error($exception->getMessage());

            return Command::INVALID;
        }

        $source = self::connection($from);
        $target = self::connection($to);

        try {
            if (!$source->getDatabasePlatform() instanceof SQLitePlatform) {
                throw new \RuntimeException('La source doit utiliser le pilote SQLite.');
            }
            if (!$target->getDatabasePlatform() instanceof AbstractMySQLPlatform) {
                throw new \RuntimeException('La cible doit utiliser le pilote MySQL.');
            }

            $sourceSchema = $source->createSchemaManager();
            $targetSchema = $target->createSchemaManager();
            $missing = array_values(array_filter(
                self::TABLES,
                static fn (string $table): bool => !$sourceSchema->tablesExist([$table])
                    || !$targetSchema->tablesExist([$table])
            ));
            if ([] !== $missing) {
                throw new \RuntimeException('Tables absentes (source ou cible) : ' . implode(', ', $missing)
                    . '. Appliquez les migrations sur les deux bases.');
            }

            $nonEmpty = $this->nonEmptyTables($target);
            if ([] !== $nonEmpty) {
                throw new \RuntimeException('La cible n’est pas vide : ' . implode(', ', $nonEmpty)
                    . '. Utilisez une base dédiée à la migration.');
            }

            $io->text(sprintf(
                'Copie de %s vers la base MySQL `%s` (%d tables).',
                self::redactUrl($from),
                self::databaseName($to),
                \count(self::TABLES)
            ));

            $target->beginTransaction();
            $counts = [];
            foreach (self::TABLES as $table) {
                $rows = $source->fetchAllAssociative('SELECT * FROM ' . $source->quoteIdentifier($table));
                $columns = array_keys($targetSchema->listTableColumns($table));

                foreach ($rows as $row) {
                    $data = [];
                    foreach ($columns as $column) {
                        if (\array_key_exists($column, $row)) {
                            $data[$column] = $row[$column];
                        }
                    }
                    $target->insert($table, $data);
                }

                $counts[$table] = \count($rows);
            }

            foreach (self::TABLES as $table) {
                $sourceCount = (int) $source->fetchOne('SELECT COUNT(*) FROM ' . $source->quoteIdentifier($table));
                $targetCount = (int) $target->fetchOne('SELECT COUNT(*) FROM ' . $target->quoteIdentifier($table));
                if ($sourceCount !== $targetCount || $sourceCount !== $counts[$table]) {
                    throw new \RuntimeException(sprintf(
                        'Comptage incohérent sur `%s` : source=%d, copiées=%d, cible=%d.',
                        $table,
                        $sourceCount,
                        $counts[$table],
                        $targetCount
                    ));
                }
            }

            $target->commit();
        } catch (\Throwable $exception) {
            if ($target->isTransactionActive()) {
                $target->rollBack();
            }
            $io->error('Migration annulée : ' . $exception->getMessage());

            return Command::FAILURE;
        } finally {
            $source->close();
            $target->close();
        }

        $rows = [];
        foreach ($counts as $table => $count) {
            $rows[] = [$table, (string) $count];
        }
        $io->table(['Table', 'Lignes copiées'], $rows);
        $io->success('Migration terminée. Vérifiez les relations avec composer test:integration côté MySQL.');

        return Command::SUCCESS;
    }

    /** @return list<string> */
    public static function tableOrder(): array
    {
        return self::TABLES;
    }

    public static function validateUrls(string $from, string $to): void
    {
        if ('' === $from) {
            throw new \InvalidArgumentException('URL source manquante : utilisez --from ou DATABASE_URL.');
        }
        if ('' === $to) {
            throw new \InvalidArgumentException('URL cible manquante : utilisez --to ou MYSQL_DATABASE_URL.');
        }
        if ('sqlite' !== self::scheme($from)) {
            throw new \InvalidArgumentException('La source doit être une URL sqlite://.');
        }
        if (!\in_array(self::scheme($to), ['mysql', 'mariadb'], true)) {
            throw new \InvalidArgumentException('La cible doit être une URL mysql:// ou mariadb://.');
        }
    }

    private function optionOrEnv(InputInterface $input, string $option, string $env): string
    {
        $value = $input->getOption($option);
        if (\is_string($value) && '' !== $value) {
            return $value;
        }

        return \is_string($_SERVER[$env] ?? null) ? $_SERVER[$env] : '';
    }

    /** @return list<string> */
    private function nonEmptyTables(Connection $connection): array
    {
        $nonEmpty = [];
        foreach (self::TABLES as $table) {
            $count = (int) $connection->fetchOne('SELECT COUNT(*) FROM ' . $connection->quoteIdentifier($table));
            if ($count > 0) {
                $nonEmpty[] = $table;
            }
        }

        return $nonEmpty;
    }

    private static function connection(string $url): Connection
    {
        // DBAL 4 n'interprète plus la clé « url » : le DSN est parsé
        // explicitement, avec les mêmes alias que DoctrineBundle.
        $url = str_replace('%kernel.project_dir%', \dirname(__DIR__, 2), $url);
        $parser = new DsnParser([
            'sqlite' => 'pdo_sqlite',
            'mysql' => 'pdo_mysql',
            'mariadb' => 'pdo_mysql',
        ]);

        return DriverManager::getConnection($parser->parse($url));
    }

    private static function scheme(string $url): string
    {
        // parse_url() échoue sur les URLs SQLite « sqlite:///... » : la
        // reconnaissance du schéma est volontairement indépendante de l'hôte.
        if (1 !== preg_match('/^([a-z][a-z0-9+.-]*):/i', $url, $matches)) {
            return '';
        }

        return strtolower($matches[1]);
    }

    private static function databaseName(string $url): string
    {
        $path = parse_url($url, \PHP_URL_PATH);

        return \is_string($path) ? ltrim($path, '/') : '';
    }

    private static function redactUrl(string $url): string
    {
        $parts = parse_url($url);
        if (!\is_array($parts)) {
            return 'sqlite (url masquée)';
        }

        return sprintf('%s://***@%s%s', $parts['scheme'] ?? 'sqlite', $parts['host'] ?? 'local', $parts['path'] ?? '');
    }
}
