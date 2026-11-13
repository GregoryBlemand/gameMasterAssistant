<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\RefreshToken;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<RefreshToken>
 */
class RefreshTokenRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, RefreshToken::class);
    }

    public function findActive(int $id): ?RefreshToken
    {
        $token = $this->find($id);

        return $token?->isActive() ? $token : null;
    }

    public function findOneByPlainToken(string $plainToken): ?RefreshToken
    {
        return $this->findOneBy(['tokenHash' => hash('sha256', $plainToken)]);
    }

    public function purge(User $user, ?\DateTimeImmutable $now = null): void
    {
        $now ??= new \DateTimeImmutable();
        $threshold = $now->modify('-7 days');

        $this->createQueryBuilder('token')
            ->delete()
            ->where('token.user = :user')
            ->andWhere('token.expiresAt < :now OR (token.revokedAt IS NOT NULL AND token.revokedAt < :threshold)')
            ->setParameter('user', $user)
            ->setParameter('now', $now)
            ->setParameter('threshold', $threshold)
            ->getQuery()
            ->execute();
    }

    /** Révoque toutes les sessions actives d'un utilisateur (ex. changement de mot de passe). */
    public function revokeAllForUser(User $user, ?\DateTimeImmutable $now = null): int
    {
        $now ??= new \DateTimeImmutable();

        return $this->createQueryBuilder('token')
            ->update()
            ->set('token.revokedAt', ':now')
            ->where('token.user = :user')
            ->andWhere('token.revokedAt IS NULL')
            ->setParameter('user', $user)
            ->setParameter('now', $now)
            ->getQuery()
            ->execute();
    }
}
