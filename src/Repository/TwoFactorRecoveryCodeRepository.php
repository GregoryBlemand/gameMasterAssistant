<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\TwoFactorRecoveryCode;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<TwoFactorRecoveryCode>
 */
class TwoFactorRecoveryCodeRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, TwoFactorRecoveryCode::class);
    }

    /**
     * Consomme un code en une seule UPDATE conditionnelle : deux requêtes
     * concurrentes ne peuvent pas toutes deux marquer le même code comme utilisé.
     */
    public function consume(User $user, string $codeHash, ?\DateTimeImmutable $now = null): bool
    {
        $now ??= new \DateTimeImmutable();

        $affected = $this->createQueryBuilder('code')
            ->update()
            ->set('code.usedAt', ':now')
            ->where('code.user = :user')
            ->andWhere('code.codeHash = :hash')
            ->andWhere('code.usedAt IS NULL')
            ->setParameter('user', $user)
            ->setParameter('hash', $codeHash)
            ->setParameter('now', $now)
            ->getQuery()
            ->execute();

        return 1 === $affected;
    }

    /** Supprime tous les codes d'un utilisateur (désactivation, régénération, reset). */
    public function deleteForUser(User $user): void
    {
        $this->createQueryBuilder('code')
            ->delete()
            ->where('code.user = :user')
            ->setParameter('user', $user)
            ->getQuery()
            ->execute();
    }

    public function countActiveForUser(User $user): int
    {
        return (int) $this->createQueryBuilder('code')
            ->select('COUNT(code.id)')
            ->where('code.user = :user')
            ->andWhere('code.usedAt IS NULL')
            ->setParameter('user', $user)
            ->getQuery()
            ->getSingleScalarResult();
    }
}
