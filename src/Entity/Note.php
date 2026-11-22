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

#[ORM\Entity(repositoryClass: \App\Repository\NoteRepository::class)]
#[ORM\Table(name: 'session_notes')]
#[ORM\Index(name: 'idx_notes_campaign_date', columns: ['campaign_id', 'session_date', 'id'])]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(securityPostDenormalize: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Get(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Patch(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
        new Delete(security: "is_granted('CAMPAIGN_EDIT', object.getCampaign())"),
    ],
    normalizationContext: ['groups' => ['read', 'note:read']],
    denormalizationContext: ['groups' => ['note:write']],
    order: ['sessionDate' => 'DESC', 'id' => 'DESC']
)]
class Note extends BaseEntity implements CampaignScopedInterface
{
    #[ORM\ManyToOne(inversedBy: 'notes')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['note:write'])]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le titre de la note est obligatoire.')]
    #[Groups(['note:read', 'note:write'])]
    private string $title = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['note:read', 'note:write'])]
    private string $content = '';

    #[ORM\Column(type: 'string', length: 20)]
    #[SerializedName('session_date')]
    #[Groups(['note:read', 'note:write'])]
    private string $sessionDate = '';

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

    public function getContent(): string
    {
        return $this->content;
    }

    public function setContent(?string $content): self
    {
        $this->content = $content ?? '';

        return $this;
    }

    public function getSessionDate(): string
    {
        return $this->sessionDate;
    }

    public function setSessionDate(?string $sessionDate): self
    {
        $this->sessionDate = $sessionDate ?? '';

        return $this;
    }
}
