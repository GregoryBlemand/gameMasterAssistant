<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use PHPUnit\Framework\TestCase;

/**
 * Contrôle statique des artefacts et scripts de production (T-PROD-UT-01).
 */
final class ProdArtifactsTest extends TestCase
{
    public function testFrontendBundleIsBuiltAndReferencedByTheShell(): void
    {
        $root = \dirname(__DIR__, 2);

        foreach (['app.js', 'app.css'] as $asset) {
            $path = $root . '/public/build/' . $asset;
            self::assertFileExists($path);
            self::assertGreaterThan(0, filesize($path), "{$asset} est vide.");
        }

        $shell = (string) file_get_contents($root . '/public/index.html');
        self::assertStringContainsString('/build/app.js', $shell);
        self::assertStringContainsString('/build/app.css', $shell);

        $controller = (string) file_get_contents($root . '/src/Controller/HomeController.php');
        self::assertStringContainsString('public/index.html', $controller);
    }

    public function testEntrypointNeverSeedsAndAlwaysPreparesCache(): void
    {
        $entrypoint = (string) file_get_contents(\dirname(__DIR__, 2) . '/docker/entrypoint-prod.sh');

        self::assertStringNotContainsString('app:seed', $entrypoint);
        self::assertStringContainsString('check-prod-env', $entrypoint);
        self::assertStringContainsString('doctrine:migrations:migrate', $entrypoint);
        self::assertStringContainsString('PRAGMA journal_mode=WAL', $entrypoint);
        self::assertStringContainsString('cache:clear', $entrypoint);
        self::assertStringContainsString('cache:warmup', $entrypoint);
    }

    public function testDockerfilePinsVersionsAndCopiesTheBundle(): void
    {
        $dockerfile = (string) file_get_contents(\dirname(__DIR__, 2) . '/Dockerfile.prod');

        self::assertStringContainsString('node:26.13.1-alpine', $dockerfile);
        self::assertStringContainsString('php:8.5.13-fpm-bookworm', $dockerfile);
        self::assertStringContainsString('COPY --from=frontend /app/public/build /app/public/build', $dockerfile);
    }
}
