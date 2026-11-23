<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\SerializedName;

#[ORM\Entity(repositoryClass: \App\Repository\CampaignInvitationRepository::class)]
#[ORM\Table(name: 'campaign_invitations')]
#[ORM\UniqueConstraint(name: 'uniq_invitation_token', columns: ['token'])]
class CampaignInvitation extends BaseEntity
{
    #[ORM\ManyToOne(targetEntity: Campaign::class, inversedBy: 'invitations')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 64)]
    private string $token = '';

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'created_by_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    #[SerializedName('created_by')]
    private ?User $createdBy = null;

    #[ORM\Column(type: 'integer', nullable: true)]
    #[SerializedName('max_uses')]
    private ?int $maxUses = 1;

    #[ORM\Column(type: 'integer', options: ['default' => 0])]
    #[SerializedName('used_count')]
    private int $usedCount = 0;

    #[ORM\Column(type: 'datetime_immutable')]
    #[SerializedName('expires_at')]
    private \DateTimeImmutable $expiresAt;

    #[ORM\Column(type: 'datetime_immutable', nullable: true)]
    #[SerializedName('revoked_at')]
    private ?\DateTimeImmutable $revokedAt = null;

    public function __construct(?Campaign $campaign = null, ?User $createdBy = null, int $expiresInDays = 7)
    {
        parent::__construct();
        $this->campaign = $campaign;
        $this->createdBy = $createdBy;
        $this->expiresAt = (new \DateTimeImmutable())->modify(sprintf('+%d days', max(1, $expiresInDays)));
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

    public function getToken(): string
    {
        return $this->token;
    }

    public function setToken(string $token): self
    {
        $this->token = $token;

        return $this;
    }

    public function getCreatedBy(): ?User
    {
        return $this->createdBy;
    }

    public function setCreatedBy(?User $createdBy): self
    {
        $this->createdBy = $createdBy;

        return $this;
    }

    public function getMaxUses(): ?int
    {
        return $this->maxUses;
    }

    public function setMaxUses(?int $maxUses): self
    {
        $this->maxUses = $maxUses;

        return $this;
    }

    public function getUsedCount(): int
    {
        return $this->usedCount;
    }

    public function incrementUsedCount(): self
    {
        ++$this->usedCount;

        return $this;
    }

    public function getExpiresAt(): \DateTimeImmutable
    {
        return $this->expiresAt;
    }

    public function setExpiresAt(\DateTimeImmutable $expiresAt): self
    {
        $this->expiresAt = $expiresAt;

        return $this;
    }

    public function getRevokedAt(): ?\DateTimeImmutable
    {
        return $this->revokedAt;
    }

    public function revoke(): self
    {
        $this->revokedAt = new \DateTimeImmutable();

        return $this;
    }

    public function getInvalidReason(): ?string
    {
        if (null !== $this->revokedAt) {
            return 'revoked';
        }
        if ($this->expiresAt <= new \DateTimeImmutable()) {
            return 'expired';
        }
        if (null !== $this->maxUses && $this->usedCount >= $this->maxUses) {
            return 'exhausted';
        }

        return null;
    }

    public function isValid(): bool
    {
        return null === $this->getInvalidReason();
    }
}
