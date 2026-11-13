<?php

declare(strict_types=1);

namespace App\Security;

/**
 * Jeton de vérification d'email inconnu ou expiré.
 */
final class VerificationException extends \RuntimeException
{
}
