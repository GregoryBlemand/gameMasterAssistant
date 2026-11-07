<?php

declare(strict_types=1);

namespace App\Repository;

use App\Entity\Campaign;
use App\Entity\CampaignInvitation;
use Doctrine\Bundle\DoctrineBundle\Repository\ServiceEntityRepository;
use Doctrine\Persistence\ManagerRegistry;

/**
 * @extends ServiceEntityRepository<CampaignInvitation>
 */
class CampaignInvitationRepository extends ServiceEntityRepository
{
    public function __construct(ManagerRegistry $registry)
    {
        parent::__construct($registry, CampaignInvitation::class);
    }

    public function findOneByToken(string $token): ?CampaignInvitation
    {
        return $this->findOneBy(['token' => $token]);
    }

    /** @return list<CampaignInvitation> */
    public function findByCampaign(Campaign $campaign): array
    {
        return $this->findBy(['campaign' => $campaign], ['createdAt' => 'DESC']);
    }
}
