<?php

declare(strict_types=1);

namespace App\Security;

/**
 * Jeton de réinitialisation de mot de passe inconnu, expiré ou déjà utilisé.
 */
final class PasswordResetException extends \RuntimeException
{
}
