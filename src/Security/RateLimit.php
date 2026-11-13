<?php

declare(strict_types=1);

namespace App\Security;

/**
 * Résultat d'un comptage de limitation de débit (fenêtre fixe).
 */
final readonly class RateLimit
{
    public function __construct(
        public bool $allowed,
        public int $remaining,
        public int $count,
        public int $retryAfter,
    ) {
    }
}
