<?php

declare(strict_types=1);

namespace App\Security;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Limite les vérifications du second facteur : 5 essais / 5 min par utilisateur,
 * avec un seau IP global plus large (4×) pour neutraliser les attaques réparties
 * sur plusieurs comptes. Les compteurs sont remis à zéro après succès.
 */
final class TwoFactorRateLimiter
{
    public function __construct(
        private readonly RateLimiter $limiter,
        #[Autowire('%env(int:TWO_FACTOR_RATE_LIMIT)%')]
        private readonly int $limit = 5,
        #[Autowire('%env(int:TWO_FACTOR_RATE_WINDOW)%')]
        private readonly int $window = 300,
    ) {
    }

    public function hit(int $userId, string $ip): RateLimit
    {
        $user = $this->limiter->hit('2fa:user:' . $userId, $this->limit, $this->window);
        if (!$user->allowed) {
            return $user;
        }

        return $this->limiter->hit('2fa:ip:' . $ip, $this->limit * 4, $this->window);
    }

    public function reset(int $userId, string $ip): void
    {
        $this->limiter->reset('2fa:user:' . $userId, $this->window);
        $this->limiter->reset('2fa:ip:' . $ip, $this->window);
    }
}
