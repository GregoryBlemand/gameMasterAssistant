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

#[ORM\Entity(repositoryClass: \App\Repository\NpcRepository::class)]
#[ORM\Table(name: 'npcs')]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(securityPostDenormalize: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Get(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Patch(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Delete(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
    ],
    normalizationContext: ['groups' => ['read', 'npc:read']],
    denormalizationContext: ['groups' => ['npc:write']],
    order: ['name' => 'ASC']
)]
class Npc extends BaseEntity implements CampaignScopedInterface
{
    #[ORM\ManyToOne(inversedBy: 'npcs')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['npc:write'])]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le nom du PNJ est obligatoire.')]
    #[Groups(['npc:read', 'npc:write'])]
    private string $name = '';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['npc:read', 'npc:write'])]
    private string $role = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['npc:read', 'npc:write'])]
    private string $description = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['npc:read', 'npc:write'])]
    private string $secret = '';

    #[ORM\Column(type: 'string', length: 40)]
    #[Groups(['npc:read', 'npc:write'])]
    private string $attitude = 'neutre';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['npc:read', 'npc:write'])]
    private string $location = '';

    public function getCampaign(): ?Campaign
    {
        return $this->campaign;
    }

    public function setCampaign(?Campaign $campaign): self
    {
        $this->campaign = $campaign;

        return $this;
    }

    public function getName(): string
    {
        return $this->name;
    }

    public function setName(string $name): self
    {
        $this->name = $name;

        return $this;
    }

    public function getRole(): string
    {
        return $this->role;
    }

    public function setRole(?string $role): self
    {
        $this->role = $role ?? '';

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

    public function getSecret(): string
    {
        return $this->secret;
    }

    public function setSecret(?string $secret): self
    {
        $this->secret = $secret ?? '';

        return $this;
    }

    public function getAttitude(): string
    {
        return $this->attitude;
    }

    public function setAttitude(?string $attitude): self
    {
        $this->attitude = $attitude ?? 'neutre';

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
}
