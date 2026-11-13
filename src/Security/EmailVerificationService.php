<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\User;
use App\Repository\UserRepository;

/**
 * Émet et consomme les jetons de vérification d'adresse email.
 *
 * Le jeton n'est conservé que sous forme d'empreinte SHA-256 sur l'utilisateur,
 * avec une expiration de 24 heures.
 */
final class EmailVerificationService
{
    public const TTL = 86_400;

    public function __construct(private readonly UserRepository $users)
    {
    }

    /** Émet un nouveau jeton et renvoie sa valeur en clair (à envoyer par email). */
    public function issue(User $user): string
    {
        $plain = bin2hex(random_bytes(32));
        $user->startEmailVerification(
            hash('sha256', $plain),
            new \DateTimeImmutable('+' . self::TTL . ' seconds')
        );

        return $plain;
    }

    /**
     * Vérifie le jeton et marque l'email de l'utilisateur comme vérifié.
     *
     * @throws VerificationException
     */
    public function verify(string $plainToken): User
    {
        if ('' === trim($plainToken)) {
            throw new VerificationException('Jeton de vérification manquant.');
        }

        $user = $this->users->findOneByEmailVerificationToken($plainToken);
        if (null === $user || !$user->hasValidEmailVerification(hash('sha256', $plainToken))) {
            throw new VerificationException('Jeton de vérification invalide ou expiré.');
        }

        $user->markEmailVerified();

        return $user;
    }
}
