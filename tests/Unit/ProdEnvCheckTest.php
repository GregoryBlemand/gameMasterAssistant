<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use PHPUnit\Framework\TestCase;

/**
 * Tests de docker/check-prod-env.sh (T-PROD-UT-01).
 *
 * Le script est autonome : il est exécuté dans un environnement volontairement
 * minimal (PATH seul) afin qu'aucune variable du poste ne puisse masquer un
 * contrôle manquant. Aucun Docker, PHP-FPM ou base de données n'est requis.
 */
final class ProdEnvCheckTest extends TestCase
{
    private const REQUIRED = [
        'APP_ENV', 'APP_DEBUG', 'APP_SECRET', 'JWT_SECRET', 'APP_URL',
        'DEFAULT_URI', 'MAIL_FROM', 'MAILER_DSN', 'DATABASE_URL',
        'LOGIN_RATE_LIMIT', 'LOGIN_RATE_WINDOW', 'REGISTER_RATE_LIMIT',
        'REGISTER_RATE_WINDOW', 'RECOVERY_RATE_LIMIT', 'RECOVERY_RATE_WINDOW',
        'TWO_FACTOR_RATE_LIMIT', 'TWO_FACTOR_RATE_WINDOW'
    ];

    public function testValidProductionConfigurationIsAccepted(): void
    {
        $result = $this->runCheck();

        self::assertSame(0, $result['status'], $result['stderr']);
        self::assertSame('', $result['stdout']);
        self::assertSame('', $result['stderr']);
    }

    public function testEveryRequiredVariableIsChecked(): void
    {
        foreach (self::REQUIRED as $name) {
            $this->assertRejected([$name => null], "La variable {$name} doit etre definie.");
        }
    }

    public function testDevelopmentAndExampleValuesAreRejected(): void
    {
        $this->assertRejected(['APP_ENV' => 'dev'], 'APP_ENV doit valoir prod.');
        $this->assertRejected(['APP_DEBUG' => '1'], 'APP_DEBUG doit valoir 0.');
        $this->assertRejected(['APP_URL' => '/relatif'], 'APP_URL doit etre une URL http:// ou https://.');
        $this->assertRejected(['DEFAULT_URI' => 'ftp://exemple.org'], 'DEFAULT_URI doit etre une URL http:// ou https://.');
        $this->assertRejected(['MAIL_FROM' => 'sans-adresse'], 'MAIL_FROM doit contenir une adresse email.');
        $this->assertRejected(['MAILER_DSN' => 'null://null'], 'MAILER_DSN doit etre une URL SMTP');
        $this->assertRejected(
            ['MAILER_DSN' => 'smtp://utilisateur:motdepasse@smtp.votre-domaine.example:587?tls=true'],
            "MAILER_DSN utilise une valeur d'exemple"
        );
        $this->assertRejected(
            ['DATABASE_URL' => 'sqlite:///data/gamemaster.db'],
            'DATABASE_URL doit etre une URL SQLite absolue'
        );
        $this->assertRejected(
            ['APP_SECRET' => 'dev-secret-a-remplacer-en-production'],
            'APP_SECRET utilise une valeur de developpement ou un exemple.'
        );
        $this->assertRejected(
            ['JWT_SECRET' => str_repeat('a', 63)],
            'JWT_SECRET doit contenir au moins 64 caracteres'
        );
    }

    public function testInsecureFlagOnlyRelaxesSecretLength(): void
    {
        $shortSecrets = [
            'APP_SECRET' => 'secret-court-a',
            'JWT_SECRET' => 'secret-court-b',
            'ALLOW_INSECURE_SECRETS' => '1'
        ];

        $allowed = $this->runCheck($shortSecrets);
        self::assertSame(0, $allowed['status'], $allowed['stderr']);
        self::assertStringContainsString(
            'Attention : controle de longueur des secrets assoupli (ALLOW_INSECURE_SECRETS=1).',
            $allowed['stderr']
        );

        unset($shortSecrets['ALLOW_INSECURE_SECRETS']);
        $this->assertRejected($shortSecrets, 'APP_SECRET doit contenir au moins 64 caracteres');

        $this->assertRejected(
            [...$shortSecrets, 'ALLOW_INSECURE_SECRETS' => '1', 'APP_SECRET' => 'remplace-moi'],
            'APP_SECRET utilise une valeur de developpement ou un exemple.'
        );
        $this->assertRejected(
            [...$shortSecrets, 'ALLOW_INSECURE_SECRETS' => '1', 'JWT_SECRET' => $shortSecrets['APP_SECRET']],
            'APP_SECRET et JWT_SECRET doivent etre distincts.'
        );
    }

    /** @param array<string, string|null> $overrides */
    private function assertRejected(array $overrides, string $expectedMessage): void
    {
        $result = $this->runCheck($overrides);

        self::assertSame(1, $result['status'], $result['stderr']);
        self::assertStringContainsString($expectedMessage, $result['stderr']);
    }

    /**
     * @param array<string, string|null> $overrides `null` retire la variable
     * @return array{status: int, stdout: string, stderr: string}
     */
    private function runCheck(array $overrides = []): array
    {
        $env = [
            'PATH' => '/usr/bin:/bin',
            'APP_ENV' => 'prod',
            'APP_DEBUG' => '0',
            'APP_SECRET' => str_repeat('a', 64),
            'JWT_SECRET' => str_repeat('b', 64),
            'APP_URL' => 'https://gma.example.org',
            'DEFAULT_URI' => 'https://gma.example.org',
            'MAIL_FROM' => 'Table du Maître <no-reply@gma.example.org>',
            'MAILER_DSN' => 'smtp://user:cle@mail.example.org:587?tls=true',
            'DATABASE_URL' => 'sqlite:////app/data/gamemaster.db',
            'LOGIN_RATE_LIMIT' => '5',
            'LOGIN_RATE_WINDOW' => '300',
            'REGISTER_RATE_LIMIT' => '10',
            'REGISTER_RATE_WINDOW' => '3600',
            'RECOVERY_RATE_LIMIT' => '5',
            'RECOVERY_RATE_WINDOW' => '900',
            'TWO_FACTOR_RATE_LIMIT' => '5',
            'TWO_FACTOR_RATE_WINDOW' => '300'
        ];

        foreach ($overrides as $name => $value) {
            if (null === $value) {
                unset($env[$name]);
            } else {
                $env[$name] = $value;
            }
        }

        $descriptors = [
            0 => ['pipe', 'r'],
            1 => ['pipe', 'w'],
            2 => ['pipe', 'w']
        ];
        $process = proc_open(['sh', \dirname(__DIR__, 2) . '/docker/check-prod-env.sh'], $descriptors, $pipes, null, $env);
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
}
