<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\PasswordResetToken;
use App\Entity\User;
use App\Repository\PasswordResetTokenRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Émet et consomme les jetons de réinitialisation de mot de passe (1 heure,
 * usage unique). Chaque émission invalide les jetons encore actifs.
 */
final class PasswordResetService
{
    public const TTL = 3_600;

    public function __construct(
        private readonly PasswordResetTokenRepository $tokens,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    /** @return string Jeton en clair, à transmettre par email. */
    public function issue(User $user): string
    {
        $this->tokens->invalidateActiveForUser($user);

        $plain = bin2hex(random_bytes(32));
        $token = new PasswordResetToken(
            $user,
            hash('sha256', $plain),
            new \DateTimeImmutable('+' . self::TTL . ' seconds')
        );
        $this->entityManager->persist($token);

        return $plain;
    }

    /**
     * Valide le jeton, le consomme et renvoie l'utilisateur concerné.
     *
     * @throws PasswordResetException
     */
    public function consume(string $plainToken): User
    {
        if ('' === trim($plainToken)) {
            throw new PasswordResetException('Jeton de réinitialisation manquant.');
        }

        $token = $this->tokens->findOneByPlainToken($plainToken);
        if (null === $token || !$token->isActive()) {
            throw new PasswordResetException('Jeton de réinitialisation invalide ou expiré.');
        }

        $user = $token->getUser();
        if (null === $user) {
            throw new PasswordResetException('Compte introuvable.');
        }

        $token->consume();

        return $user;
    }
}
