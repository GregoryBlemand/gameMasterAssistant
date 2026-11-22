<?php

declare(strict_types=1);

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: \App\Repository\QuestRepository::class)]
#[ORM\Table(name: 'quests')]
#[ORM\Index(name: 'idx_quests_campaign_id', columns: ['campaign_id', 'id'])]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(securityPostDenormalize: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Get(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Patch(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Delete(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
    ],
    normalizationContext: ['groups' => ['read', 'quest:read']],
    denormalizationContext: ['groups' => ['quest:write']],
    order: ['id' => 'ASC']
)]
class Quest extends BaseEntity implements CampaignScopedInterface
{
    #[ORM\ManyToOne(inversedBy: 'quests')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['quest:write'])]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le titre de la quête est obligatoire.')]
    #[Groups(['quest:read', 'quest:write'])]
    private string $title = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['quest:read', 'quest:write'])]
    private string $description = '';

    #[ORM\Column(type: 'string', length: 20)]
    #[Groups(['quest:read', 'quest:write'])]
    private string $status = 'open';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['quest:read', 'quest:write'])]
    private string $reward = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['quest:read', 'quest:write'])]
    private string $notes = '';

    public function getCampaign(): ?Campaign
    {
        return $this->campaign;
    }

    public function setCampaign(?Campaign $campaign): self
    {
        $this->campaign = $campaign;

        return $this;
    }

    public function getTitle(): string
    {
        return $this->title;
    }

    public function setTitle(string $title): self
    {
        $this->title = $title;

        return $this;
    }

    public function getDescription(): string
    {
        return $this->description;
    }

    public function setDescription(?string $description): self
    {
        $this->description = $description ?? '';

        return $this;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function setStatus(?string $status): self
    {
        $this->status = $status ?? 'open';

        return $this;
    }

    public function getReward(): string
    {
        return $this->reward;
    }

    public function setReward(?string $reward): self
    {
        $this->reward = $reward ?? '';

        return $this;
    }

    public function getNotes(): string
    {
        return $this->notes;
    }

    public function setNotes(?string $notes): self
    {
        $this->notes = $notes ?? '';

        return $this;
    }
}
