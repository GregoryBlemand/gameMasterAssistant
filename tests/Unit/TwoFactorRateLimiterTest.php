<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Security\RateLimiter;
use App\Security\TwoFactorRateLimiter;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;

final class TwoFactorRateLimiterTest extends TestCase
{
    public function testFiveAttemptsAreAllowedThenBlockedPerUserAndResetAfterSuccess(): void
    {
        $limiter = new TwoFactorRateLimiter(new RateLimiter(new ArrayAdapter()), 5, 300);

        for ($i = 0; $i < 5; ++$i) {
            self::assertTrue($limiter->hit(12, '203.0.113.10')->allowed, sprintf('Tentative %d refusée.', $i + 1));
        }
        $blocked = $limiter->hit(12, '203.0.113.10');
        self::assertFalse($blocked->allowed);
        self::assertSame(0, $blocked->remaining);
        self::assertGreaterThan(0, $blocked->retryAfter);

        // Le seau IP est global mais plus large (4×) : un autre utilisateur
        // derrière la même IP reste autorisé, ainsi qu'une adresse différente.
        self::assertTrue($limiter->hit(13, '203.0.113.10')->allowed);
        self::assertTrue($limiter->hit(13, '203.0.113.11')->allowed);

        $limiter->reset(12, '203.0.113.10');
        self::assertTrue($limiter->hit(12, '203.0.113.10')->allowed);
    }

    public function testIpBucketIsAlsoEnforced(): void
    {
        $limiter = new TwoFactorRateLimiter(new RateLimiter(new ArrayAdapter()), 2, 300);

        // 4 utilisateurs × 2 essais épuisent le seau IP global (2 × 4).
        for ($user = 1; $user <= 4; ++$user) {
            for ($attempt = 0; $attempt < 2; ++$attempt) {
                self::assertTrue($limiter->hit($user, '198.51.100.4')->allowed);
            }
        }
        $blocked = $limiter->hit(5, '198.51.100.4');
        self::assertFalse($blocked->allowed);
        self::assertGreaterThan(0, $blocked->retryAfter);

        // Une autre adresse n'est pas pénalisée.
        self::assertTrue($limiter->hit(5, '198.51.100.5')->allowed);
    }
}
