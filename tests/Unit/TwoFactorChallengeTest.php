<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Security\TwoFactorChallengeService;
use App\Security\TwoFactorException;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;

final class TwoFactorChallengeTest extends TestCase
{
    public function testChallengeIsOpaqueHashedBoundToItsPurposeAndSingleUse(): void
    {
        $cache = new ArrayAdapter();
        $service = new TwoFactorChallengeService($cache);

        $challenge = $service->issue('login', 42, '127.0.0.1', ['secret' => 'chiffré']);
        self::assertMatchesRegularExpression('/^[0-9a-f]{64}$/', $challenge['token']);
        self::assertSame(300, $challenge['expires_in']);

        // La clé de cache ne contient jamais le jeton en clair.
        self::assertSame([], array_filter(
            array_map(static fn ($item): string => $item->getKey(), iterator_to_array($cache->getItems([], ''))),
            static fn (string $key): bool => str_contains($key, $challenge['token'])
        ));

        $data = $service->peek($challenge['token'], 'login', 42);
        self::assertSame(42, $data['user_id']);
        self::assertSame('127.0.0.1', $data['ip']);
        self::assertSame('chiffré', $data['secret']);

        $service->consume($challenge['token'], 'login', 42);

        $this->expectException(TwoFactorException::class);
        $this->expectExceptionMessageIsOrContains('déjà utilisé');
        $service->peek($challenge['token'], 'login', 42);
    }

    public function testChallengeCannotBeUsedForAnotherPurposeOrUser(): void
    {
        $service = new TwoFactorChallengeService(new ArrayAdapter());
        $challenge = $service->issue('enable', 7, '10.0.0.1');

        try {
            $service->peek($challenge['token'], 'login');
            self::fail('Un challenge d’activation ne doit pas servir à la connexion.');
        } catch (TwoFactorException) {
            self::addToAssertionCount(1);
        }

        $this->expectException(TwoFactorException::class);
        $service->peek($challenge['token'], 'enable', 8);
    }

    public function testMalformedAndInvalidatedChallengesAreRejected(): void
    {
        $service = new TwoFactorChallengeService(new ArrayAdapter());

        try {
            $service->peek('pas-un-jeton', 'login');
            self::fail('Un jeton mal formé doit être refusé.');
        } catch (TwoFactorException) {
            self::addToAssertionCount(1);
        }

        $challenge = $service->issue('login', 1, '192.0.2.1');
        $service->invalidate($challenge['token']);

        $this->expectException(TwoFactorException::class);
        $this->expectExceptionMessageIsOrContains('expiré');
        $service->peek($challenge['token'], 'login');
    }
}
