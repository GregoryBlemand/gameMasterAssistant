<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use PHPUnit\Framework\TestCase;

/**
 * Exécution de docker/entrypoint-prod.sh avec des commandes factices (T-PROD-UT-01).
 *
 * Les stubs enregistrent les appels dans un journal : on vérifie l'ordre des
 * étapes, l'absence de seed et l'arrêt immédiat si la configuration est invalide.
 */
final class ProdEntrypointTest extends TestCase
{
    private string $baseDir = '';
    private string $workDir = '';
    private string $binDir = '';
    private string $logFile = '';

    protected function setUp(): void
    {
        $this->baseDir = sys_get_temp_dir() . '/gma-entrypoint-' . bin2hex(random_bytes(6));
        $this->workDir = $this->baseDir . '/work';
        $this->binDir = $this->baseDir . '/bin';
        $this->logFile = $this->baseDir . '/calls.log';

        mkdir($this->workDir, 0777, true);
        mkdir($this->binDir, 0777, true);
        touch($this->logFile);
    }

    protected function tearDown(): void
    {
        $this->removeDirectory($this->baseDir);
    }

    public function testValidConfigurationRunsEveryStepInOrderWithoutSeeding(): void
    {
        $result = $this->runEntrypoint(true);
        $calls = $this->calls();

        self::assertSame(0, $result['status'], $result['stderr']);
        self::assertSame([
            'check-prod-env',
            'php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration --env=prod --no-debug',
            'php bin/console dbal:run-sql PRAGMA journal_mode=WAL --env=prod --no-debug',
            'php bin/console cache:clear --no-warmup --env=prod --no-debug',
            'php bin/console cache:warmup --env=prod --no-debug',
            'chown -R www-data:www-data data var public',
            'app-ready'
        ], $calls);
        self::assertStringNotContainsString('app:seed', implode("\n", $calls));
    }

    public function testInvalidConfigurationStopsBeforeAnyPhpCommand(): void
    {
        $result = $this->runEntrypoint(false);

        self::assertSame(1, $result['status']);
        self::assertSame(['check-prod-env'], $this->calls());
    }

    /** @return array{status: int, stdout: string, stderr: string} */
    private function runEntrypoint(bool $configurationIsValid): array
    {
        $log = escapeshellarg($this->logFile);
        $this->stub('check-prod-env', "echo 'check-prod-env' >> {$log}\nexit " . ($configurationIsValid ? '0' : '1'));
        $this->stub('php', 'echo "php $*" >> ' . $log);
        $this->stub('chown', 'echo "chown $*" >> ' . $log);
        $this->stub('id', 'echo 0');
        $this->stub('app-ready', "echo 'app-ready' >> " . $log);

        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w']
        ];
        $entrypoint = \dirname(__DIR__, 2) . '/docker/entrypoint-prod.sh';
        $process = proc_open(['sh', $entrypoint, 'app-ready'], $descriptors, $pipes, $this->workDir, [
            'PATH' => $this->binDir . ':/usr/bin:/bin'
        ]);
        self::assertIsResource($process);

        fclose($pipes[0]);
        $stdout = stream_get_contents($pipes[1]);
        $stderr = stream_get_contents($pipes[2]);
        fclose($pipes[1]);
        fclose($pipes[2]);

        return [
            'status' => proc_close($process),
            'stdout' => false === $stdout ? '' : $stdout,
            'stderr' => false === $stderr ? '' : $stderr
        ];
    }

    private function stub(string $name, string $body): void
    {
        $path = $this->binDir . '/' . $name;
        file_put_contents($path, "#!/bin/sh\n" . $body . "\n");
        chmod($path, 0755);
    }

    /** @return list<string> */
    private function calls(): array
    {
        $lines = explode("\n", trim((string) file_get_contents($this->logFile)));

        return array_values(array_filter($lines, static fn (string $line): bool => '' !== $line));
    }

    private function removeDirectory(string $directory): void
    {
        if (!is_dir($directory)) {
            return;
        }
        foreach (scandir($directory) ?: [] as $entry) {
            if ('.' === $entry || '..' === $entry) {
                continue;
            }
            $path = $directory . '/' . $entry;
            is_dir($path) ? $this->removeDirectory($path) : unlink($path);
        }
        rmdir($directory);
    }
}
