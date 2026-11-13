<?php

declare(strict_types=1);

namespace App\Security;

use Psr\Cache\CacheItemPoolInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Compteur à fenêtre fixe adossé au cache applicatif.
 *
 * Utilisé pour freiner les tentatives de connexion échouées et les créations
 * de compte. Le compteur est remis à zéro (`reset`) après une opération
 * réussie afin de ne pas pénaliser les usages légitimes.
 */
final class RateLimiter
{
    public function __construct(
        #[Autowire(service: 'cache.app')]
        private readonly CacheItemPoolInterface $cache,
    ) {
    }

    public function hit(string $key, int $limit, int $window): RateLimit
    {
        $window = max(1, $window);
        $bucket = $this->bucket($key, $window);

        $item = $this->cache->getItem($bucket);
        $count = (int) ($item->isHit() ? $item->get() : 0) + 1;
        $item->set($count);
        $item->expiresAfter($window * 2);
        $this->cache->save($item);

        $retryAfter = $window - (time() % $window);

        return new RateLimit($count <= $limit, max(0, $limit - $count), $count, $retryAfter);
    }

    public function reset(string $key, int $window): void
    {
        $this->cache->deleteItem($this->bucket($key, max(1, $window)));
    }

    private function bucket(string $key, int $window): string
    {
        return sprintf('rate.%s.%d', hash('sha256', $key), intdiv(time(), $window));
    }
}
