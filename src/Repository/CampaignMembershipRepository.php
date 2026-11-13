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

    /**
     * Rôle effectif de l'utilisateur sur la campagne : le propriétaire est
     * toujours MJ, sinon le rôle de son adhésion (`gm` ou `player`).
     */
    public function roleFor(Campaign $campaign, User $user): ?string
    {
        if ($campaign->getOwner()?->getId() === $user->getId()) {
            return CampaignMembership::ROLE_GM;
        }

        return $this->findFor($campaign, $user)?->getRole();
    }

    public function isGameMaster(Campaign $campaign, User $user): bool
    {
        return CampaignMembership::ROLE_GM === $this->roleFor($campaign, $user);
    }

    /** @return list<CampaignMembership> */
    public function findByCampaign(Campaign $campaign): array
    {
        return $this->findBy(['campaign' => $campaign], ['joinedAt' => 'ASC']);
    }
}
