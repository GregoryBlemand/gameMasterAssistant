<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\PasswordResetToken;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<PasswordResetToken>
 */
class PasswordResetTokenRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, PasswordResetToken::class);
    }

    public function findOneByPlainToken(string $plainToken): ?PasswordResetToken
    {
        return $this->findOneBy(['tokenHash' => hash('sha256', $plainToken)]);
    }

    /** Révoque les jetons encore actifs d'un utilisateur avant d'en émettre un nouveau. */
    public function invalidateActiveForUser(User $user, ?\DateTimeImmutable $now = null): void
    {
        $now ??= new \DateTimeImmutable();

        $this->createQueryBuilder('token')
            ->update()
            ->set('token.usedAt', ':now')
            ->where('token.user = :user')
            ->andWhere('token.usedAt IS NULL')
            ->setParameter('user', $user)
            ->setParameter('now', $now)
            ->getQuery()
            ->execute();
    }
}
