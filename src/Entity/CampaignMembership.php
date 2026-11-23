<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\SerializedName;

#[ORM\Entity(repositoryClass: \App\Repository\CampaignMembershipRepository::class)]
#[ORM\Table(name: 'campaign_memberships')]
#[ORM\UniqueConstraint(name: 'uniq_membership_campaign_user', columns: ['campaign_id', 'user_id'])]
class CampaignMembership extends BaseEntity
{
    public const ROLE_GM = 'gm';
    public const ROLE_PLAYER = 'player';

    #[ORM\ManyToOne(targetEntity: Campaign::class, inversedBy: 'memberships')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private ?Campaign $campaign = null;

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'user_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private ?User $user = null;

    #[ORM\Column(type: 'string', length: 20)]
    private string $role = self::ROLE_PLAYER;

    #[ORM\Column(type: 'datetime_immutable')]
    #[SerializedName('joined_at')]
    private \DateTimeImmutable $joinedAt;

    public function __construct(?Campaign $campaign = null, ?User $user = null, string $role = self::ROLE_PLAYER)
    {
        parent::__construct();
        $this->campaign = $campaign;
        $this->user = $user;
        $this->role = $role;
        $this->joinedAt = new \DateTimeImmutable();
    }

    public function getCampaign(): ?Campaign
    {
        return $this->campaign;
    }

    public function setCampaign(?Campaign $campaign): self
    {
        $this->campaign = $campaign;

        return $this;
    }

    public function getUser(): ?User
    {
        return $this->user;
    }

    public function setUser(?User $user): self
    {
        $this->user = $user;

        return $this;
    }

    public function getRole(): string
    {
        return $this->role;
    }

    public function setRole(string $role): self
    {
        $this->role = $role;

        return $this;
    }

    public function getJoinedAt(): \DateTimeImmutable
    {
        return $this->joinedAt;
    }

    public function isGameMaster(): bool
    {
        return self::ROLE_GM === $this->role;
    }
}
