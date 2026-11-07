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
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: \App\Repository\SceneRepository::class)]
#[ORM\Table(name: 'scenes')]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(securityPostDenormalize: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Get(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Patch(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Delete(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
    ],
    normalizationContext: ['groups' => ['read', 'scene:read']],
    denormalizationContext: ['groups' => ['scene:write']],
    order: ['orderIndex' => 'ASC', 'id' => 'ASC']
)]
class Scene extends BaseEntity implements CampaignScopedInterface
{
    #[ORM\ManyToOne(inversedBy: 'scenes')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['scene:write'])]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le titre de la scène est obligatoire.')]
    #[Groups(['scene:read', 'scene:write'])]
    private string $title = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['scene:read', 'scene:write'])]
    private string $summary = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['scene:read', 'scene:write'])]
    private string $content = '';

    #[ORM\Column(type: 'string', length: 20)]
    #[Groups(['scene:read', 'scene:write'])]
    private string $status = 'planned';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['scene:read', 'scene:write'])]
    private string $location = '';

    #[ORM\Column(type: 'integer')]
    #[SerializedName('order_index')]
    #[Groups(['scene:read', 'scene:write'])]
    private int $orderIndex = 0;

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

    public function getSummary(): string
    {
        return $this->summary;
    }

    public function setSummary(?string $summary): self
    {
        $this->summary = $summary ?? '';

        return $this;
    }

    public function getContent(): string
    {
        return $this->content;
    }

    public function setContent(?string $content): self
    {
        $this->content = $content ?? '';

        return $this;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function setStatus(?string $status): self
    {
        $this->status = $status ?? 'planned';

        return $this;
    }

    public function getLocation(): string
    {
        return $this->location;
    }

    public function setLocation(?string $location): self
    {
        $this->location = $location ?? '';

        return $this;
    }

    public function getOrderIndex(): int
    {
        return $this->orderIndex;
    }

    public function setOrderIndex(?int $orderIndex): self
    {
        $this->orderIndex = $orderIndex ?? 0;

        return $this;
    }
}
