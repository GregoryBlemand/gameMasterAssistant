<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\Illustration;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/** @extends ServiceEntityRepository<Illustration> */
final class IllustrationRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, Illustration::class);
    }

    /** @return list<Illustration> */
    public function findByScene(int $sceneId): array
    {
        /** @var list<Illustration> $illustrations */
        $illustrations = $this->createQueryBuilder('i')
            ->andWhere('IDENTITY(i.scene) = :sceneId')
            ->setParameter('sceneId', $sceneId)
            ->orderBy('i.id', 'ASC')
            ->getQuery()
            ->getResult();

        return $illustrations;
    }

    /** @return list<Illustration> */
    public function findByCampaign(int $campaignId): array
    {
        /** @var list<Illustration> $illustrations */
        $illustrations = $this->createQueryBuilder('i')
            ->andWhere('IDENTITY(i.campaign) = :campaignId')
            ->setParameter('campaignId', $campaignId)
            ->orderBy('i.id', 'ASC')
            ->getQuery()
            ->getResult();

        return $illustrations;
    }
}
