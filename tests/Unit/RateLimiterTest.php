<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Security\RateLimiter;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;

/**
 * Tests unitaires de RateLimiter (T-AUTH-UT-03).
 */
final class RateLimiterTest extends TestCase
{
    public function testHitsAreCountedAndRefusedAboveTheLimit(): void
    {
        $limiter = new RateLimiter(new ArrayAdapter());

        $first = $limiter->hit('connexion:203.0.113.10', 2, 300);
        self::assertTrue($first->allowed);
        self::assertSame(1, $first->count);
        self::assertSame(1, $first->remaining);

        $second = $limiter->hit('connexion:203.0.113.10', 2, 300);
        self::assertTrue($second->allowed);
        self::assertSame(2, $second->count);
        self::assertSame(0, $second->remaining);

        $third = $limiter->hit('connexion:203.0.113.10', 2, 300);
        self::assertFalse($third->allowed);
        self::assertSame(3, $third->count);
        self::assertSame(0, $third->remaining);
    }

    public function testBucketsAreIsolatedByKeyAndWindow(): void
    {
        $limiter = new RateLimiter(new ArrayAdapter());

        self::assertSame(1, $limiter->hit('cle-a', 5, 300)->count);
        self::assertSame(1, $limiter->hit('cle-b', 5, 300)->count);
        self::assertSame(1, $limiter->hit('cle-a', 5, 60)->count);
        self::assertSame(2, $limiter->hit('cle-a', 5, 300)->count);
    }

    public function testResetClearsOnlyTheRequestedBucket(): void
    {
        $limiter = new RateLimiter(new ArrayAdapter());

        $limiter->hit('cle-a', 5, 300);
        self::assertSame(2, $limiter->hit('cle-a', 5, 300)->count);
        $limiter->hit('cle-b', 5, 300);

        $limiter->reset('cle-a', 300);

        self::assertSame(1, $limiter->hit('cle-a', 5, 300)->count);
        self::assertSame(2, $limiter->hit('cle-b', 5, 300)->count);
    }

    public function testRetryAfterIsBoundedByTheWindow(): void
    {
        $limit = (new RateLimiter(new ArrayAdapter()))->hit('cle', 5, 300);

        self::assertGreaterThan(0, $limit->retryAfter);
        self::assertLessThanOrEqual(300, $limit->retryAfter);
    }

    public function testWindowIsClampedToOneSecond(): void
    {
        $limiter = new RateLimiter(new ArrayAdapter());

        $first = $limiter->hit('cle', 5, 0);
        $second = $limiter->hit('cle', 5, -10);

        self::assertSame(1, $first->count);
        self::assertSame(2, $second->count);
        self::assertLessThanOrEqual(1, $second->retryAfter);
    }

    public function testCacheKeyHashesTheIdentifier(): void
    {
        $cache = new ArrayAdapter();
        $limiter = new RateLimiter($cache);
        $raw = 'utilisateur-42';

        $limiter->hit($raw, 5, 300);

        $hashedKey = 'rate.' . hash('sha256', $raw) . '.' . intdiv(time(), 300);
        self::assertTrue($cache->getItem($hashedKey)->isHit());
        self::assertFalse($cache->getItem('rate.' . $raw . '.' . intdiv(time(), 300))->isHit());
    }

    public function testCacheItemExpiryCoversTwoWindows(): void
    {
        $item = $this->createMock(\Psr\Cache\CacheItemInterface::class);
        $item->method('isHit')->willReturn(false);
        $item->expects($this->once())->method('set')->with(1);
        $item->expects($this->once())->method('expiresAfter')->with(600);

        $cache = $this->createMock(\Psr\Cache\CacheItemPoolInterface::class);
        $cache->method('getItem')->willReturn($item);
        $cache->expects($this->once())->method('save')->with($item);

        $limit = (new RateLimiter($cache))->hit('cle', 5, 300);

        self::assertTrue($limit->allowed);
    }
}
