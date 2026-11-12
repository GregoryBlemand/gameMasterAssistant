<?php

declare(strict_types=1);

namespace App\Security;

/**
 * Jeton de rafraîchissement inconnu, expiré ou révoqué.
 */
final class RefreshTokenException extends \RuntimeException
{
}
