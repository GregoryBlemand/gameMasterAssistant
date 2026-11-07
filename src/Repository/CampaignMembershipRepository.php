<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\User;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<CampaignMembership>
 */
class CampaignMembershipRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, CampaignMembership::class);
    }

    public function findFor(Campaign $campaign, User $user): ?CampaignMembership
    {
        return $this->findOneBy(['campaign' => $campaign, 'user' => $user]);
    }

    public function hasMembership(Campaign $campaign, User $user): bool
    {
        return null !== $this->findFor($campaign, $user);
    }

    /** @return list<CampaignMembership> */
    public function findByCampaign(Campaign $campaign): array
    {
        return $this->findBy(['campaign' => $campaign], ['joinedAt' => 'ASC']);
    }
}
