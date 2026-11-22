<?php

declare(strict_types=1);

/**
 * Test de bout en bout des scripts bin/backup-db et bin/restore-db (T-PROD-08).
 * Nécessite ext-pdo_sqlite. Sortie 77 si l'extension est absente (test non exécutable).
 */

if (!\in_array('sqlite', PDO::getAvailableDrivers(), true)) {
    fwrite(STDERR, "Test ignoré : l'extension PDO SQLite est requise.\n");
    exit(77);
}

$root = \dirname(__DIR__);
$temporary = sys_get_temp_dir() . '/gma-backup-test-' . bin2hex(random_bytes(6));
$assertions = 0;

function check(bool $condition, string $message): void
{
    global $assertions;
    ++$assertions;
    if (!$condition) {
        throw new RuntimeException($message);
    }
}

function connect(string $path): PDO
{
    return new PDO('sqlite:' . $path, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
}

/** @param list<string> $arguments @return array{0: list<string>, 1: int} */
function runScript(string $script, array $arguments): array
{
    $command = escapeshellarg(PHP_BINARY) . ' ' . escapeshellarg($script);
    foreach ($arguments as $argument) {
        $command .= ' ' . escapeshellarg($argument);
    }

    $output = [];
    $status = 0;
    exec($command . ' 2>&1', $output, $status);

    return [$output, $status];
}

function removeTree(string $directory): void
{
    if (!is_dir($directory)) {
        return;
    }
    $items = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($items as $item) {
        $item->isDir() ? @rmdir($item->getPathname()) : @unlink($item->getPathname());
    }
    @rmdir($directory);
}

try {
    mkdir($temporary . '/data', 0700, true);
    mkdir($temporary . '/backups', 0700, true);
    $database = $temporary . '/data/gamemaster.db';
    $backups = $temporary . '/backups';

    $source = connect($database);
    $source->exec('PRAGMA journal_mode = WAL');
    $source->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL)');
    foreach (['mj@example.test', 'pj@example.test', 'ops@example.test'] as $email) {
        $source->exec("INSERT INTO users (email) VALUES ('" . $email . "')");
    }

    [$output, $status] = runScript($root . '/bin/backup-db', [
        '--database=' . $database,
        '--output=' . $backups,
        '--keep=2',
        '--json',
    ]);
    check(0 === $status, 'La sauvegarde doit réussir : ' . implode("\n", $output));
    $report = json_decode(implode("\n", $output), true, 512, JSON_THROW_ON_ERROR);
    check('ok' === $report['integrity'], 'La sauvegarde doit être intègre.');
    check(is_file($report['backup']), 'Le fichier de sauvegarde doit exister.');
    check('consistent' === $report['mode'], 'Le mode par défaut doit être le mode cohérent.');
    check(is_string($report['sha256']) && 64 === \strlen($report['sha256']), 'Un SHA-256 doit être fourni.');
    $backupPath = (string) $report['backup'];

    // Écriture postérieure à la sauvegarde : l'instantané doit rester à 3 utilisateurs.
    $source->exec("INSERT INTO users (email) VALUES ('apres@example.test')");

    mkdir($temporary . '/restored', 0700, true);
    $restored = $temporary . '/restored/gamemaster.db';
    [$output, $status] = runScript($root . '/bin/restore-db', [$backupPath, '--database=' . $restored]);
    check(0 === $status, 'La restauration doit réussir : ' . implode("\n", $output));
    $copy = connect($restored);
    check(3 === (int) $copy->query('SELECT COUNT(*) FROM users')->fetchColumn(), 'La base restaurée doit contenir 3 utilisateurs.');
    check('ok' === $copy->query('PRAGMA integrity_check')->fetchColumn(), 'La base restaurée doit être intègre.');
    unset($copy);

    // Refus d'écraser une base existante sans --force.
    [$output, $status] = runScript($root . '/bin/restore-db', [$backupPath, '--database=' . $restored]);
    check(0 !== $status, 'La restauration doit refuser d\'écraser sans --force.');

    // Remplacement avec archive de l'ancienne base.
    mkdir($temporary . '/overwrite', 0700, true);
    $overwritten = $temporary . '/overwrite/gamemaster.db';
    $old = connect($overwritten);
    $old->exec('CREATE TABLE ancienne (id INTEGER)');
    unset($old);
    [$output, $status] = runScript($root . '/bin/restore-db', [$backupPath, '--database=' . $overwritten, '--force', '--json']);
    check(0 === $status, 'Le remplacement forcé doit réussir : ' . implode("\n", $output));
    $report = json_decode(implode("\n", $output), true, 512, JSON_THROW_ON_ERROR);
    check(is_string($report['archive']) && is_file($report['archive']), 'L\'ancienne base doit être archivée.');
    $new = connect($overwritten);
    check(3 === (int) $new->query('SELECT COUNT(*) FROM users')->fetchColumn(), 'La base remplacée doit contenir 3 utilisateurs.');
    unset($new);

    // Rétention : seules les N sauvegardes les plus récentes sont conservées.
    for ($i = 0; $i < 3; ++$i) {
        runScript($root . '/bin/backup-db', ['--database=' . $database, '--output=' . $backups, '--keep=2']);
    }
    $files = glob($backups . '/gamemaster-*.db') ?: [];
    check(2 === \count($files), 'La rétention doit conserver exactement 2 sauvegardes, ' . \count($files) . ' trouvées.');

    // Mode copie à froid (une fois l'application « arrêtée » dans ce test).
    unset($source);
    @unlink($database . '-wal');
    @unlink($database . '-shm');
    [$output, $status] = runScript($root . '/bin/backup-db', [
        '--database=' . $database,
        '--output=' . $backups,
        '--keep=0',
        '--cold',
    ]);
    check(0 === $status, 'La sauvegarde à froid doit réussir : ' . implode("\n", $output));
    check(str_contains(implode("\n", $output), 'copie à froid'), 'Le mode froid doit être annoncé.');

    printf("OK — %d assertions (backup WAL, restauration, archive, rétention, copie à froid).\n", $assertions);
    exit(0);
} catch (Throwable $exception) {
    fwrite(STDERR, "Échec : " . $exception->getMessage() . "\n");
    exit(1);
} finally {
    removeTree($temporary);
}
