<?php

declare(strict_types=1);

namespace App\Security;

use App\Entity\RefreshToken;
use App\Entity\User;
use App\Repository\RefreshTokenRepository;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Émet, valide et révoque les jetons de rafraîchissement opaques.
 *
 * Seule l'empreinte SHA-256 est conservée en base. Chaque rafraîchissement
 * effectue une rotation : l'ancien jeton est révoqué et remplacé, ce qui rend
 * sa réutilisation impossible.
 */
final class RefreshTokenService
{
    /** Durée de vie d'un refresh token : 30 jours. */
    public const TTL = 2_592_000;

    public function __construct(
        private readonly RefreshTokenRepository $tokens,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    /** @return array{token: string, entity: RefreshToken} */
    public function issue(User $user): array
    {
        $this->tokens->purge($user);

        $plain = bin2hex(random_bytes(32));
        $entity = new RefreshToken(
            $user,
            hash('sha256', $plain),
            new \DateTimeImmutable('+' . self::TTL . ' seconds')
        );

        $this->entityManager->persist($entity);

        return ['token' => $plain, 'entity' => $entity];
    }

    /**
     * Valide un refresh token et le remplace par un nouveau (rotation).
     *
     * @return array{user: User, token: string, entity: RefreshToken}
     *
     * @throws RefreshTokenException
     */
    public function rotate(string $plainToken): array
    {
        $current = $this->requireActive($plainToken);
        $user = $current->getUser();

        if (null === $user) {
            throw new RefreshTokenException('Session invalide.');
        }

        $current->revoke();
        $issued = $this->issue($user);

        return ['user' => $user, 'token' => $issued['token'], 'entity' => $issued['entity']];
    }

    /** @throws RefreshTokenException */
    public function requireActive(string $plainToken): RefreshToken
    {
        if ('' === trim($plainToken)) {
            throw new RefreshTokenException('Jeton de rafraîchissement manquant.');
        }

        $token = $this->tokens->findOneByPlainToken($plainToken);
        if (null === $token || !$token->isActive()) {
            throw new RefreshTokenException('Jeton de rafraîchissement invalide ou expiré.');
        }

        return $token;
    }

    public function isSessionActive(int $sessionId): bool
    {
        return null !== $this->tokens->findActive($sessionId);
    }

    /**
     * Révoque la session portée par l'access token et, si fourni, le jeton
     * de rafraîchissement transmis par le client.
     */
    public function revoke(?int $sessionId, ?string $plainToken = null): void
    {
        if (null !== $sessionId) {
            $session = $this->tokens->find($sessionId);
            $session?->revoke();
        }

        if (null !== $plainToken && '' !== trim($plainToken)) {
            $this->tokens->findOneByPlainToken($plainToken)?->revoke();
        }
    }

    /** Révoque toutes les sessions d'un utilisateur (changement de mot de passe). */
    public function revokeAllForUser(User $user): void
    {
        $this->tokens->revokeAllForUser($user);
    }
}
