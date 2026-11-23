<?php

declare(strict_types=1);

namespace App\Entity;

use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: \App\Repository\CampaignRepository::class)]
#[ORM\Table(name: 'campaigns')]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(security: "is_granted('ROLE_USER')"),
        new Get(security: "is_granted('CAMPAIGN_VIEW', object)"),
        new Patch(security: "is_granted('CAMPAIGN_EDIT', object)"),
        new Delete(security: "is_granted('CAMPAIGN_DELETE', object)"),
    ],
    normalizationContext: ['groups' => ['read', 'campaign:read']],
    denormalizationContext: ['groups' => ['campaign:write']],
    order: ['title' => 'ASC']
)]
class Campaign extends BaseEntity
{
    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'owner_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    private ?User $owner = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le titre de la campagne est obligatoire.')]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $title = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $description = '';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $setting = '';

    #[ORM\Column(type: 'string', length: 40)]
    #[SerializedName('level_range')]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $levelRange = '';

    #[ORM\Column(type: 'string', length: 20)]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $status = 'active';

    #[ORM\Column(type: 'string', length: 50, options: ['default' => 'dnd5e'])]
    #[Groups(['campaign:read', 'campaign:write'])]
    private string $system = 'dnd5e';

    /** @var Collection<int, Character> */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Character::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $characters;

    /** @var Collection<int, Npc> */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Npc::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $npcs;

    /** @var Collection<int, Scene> */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Scene::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $scenes;

    /** @var Collection<int, Quest> */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Quest::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $quests;

    /** @var Collection<int, Note> */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Note::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $notes;

    /**
     * Illustrations des scènes de la campagne, purgées avec elle pour éviter
     * tout fichier orphelin après suppression (nettoyage disque en service).
     *
     * @var Collection<int, Illustration>
     */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: Illustration::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $illustrations;

    /**
     * Adhésions des utilisateurs à la campagne. En cascade pour purger les lignes
     * de jointure à la suppression (SQLite n'applique pas les clés étrangères).
     *
     * @var Collection<int, CampaignMembership>
     */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: CampaignMembership::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $memberships;

    /**
     * Invitations actives de la campagne, purgées avec elle pour le même motif.
     *
     * @var Collection<int, CampaignInvitation>
     */
    #[ORM\OneToMany(mappedBy: 'campaign', targetEntity: CampaignInvitation::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $invitations;

    public function __construct()
    {
        parent::__construct();
        $this->characters = new ArrayCollection();
        $this->npcs = new ArrayCollection();
        $this->scenes = new ArrayCollection();
        $this->quests = new ArrayCollection();
        $this->notes = new ArrayCollection();
        $this->illustrations = new ArrayCollection();
        $this->memberships = new ArrayCollection();
        $this->invitations = new ArrayCollection();
    }

    public function getOwner(): ?User
    {
        return $this->owner;
    }

    public function setOwner(?User $owner): self
    {
        $this->owner = $owner;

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

    public function getSetting(): string
    {
        return $this->setting;
    }

    public function setSetting(?string $setting): self
    {
        $this->setting = $setting ?? '';

        return $this;
    }

    public function getLevelRange(): string
    {
        return $this->levelRange;
    }

    public function setLevelRange(?string $levelRange): self
    {
        $this->levelRange = $levelRange ?? '';

        return $this;
    }

    public function getStatus(): string
    {
        return $this->status;
    }

    public function setStatus(?string $status): self
    {
        $this->status = $status ?? 'active';

        return $this;
    }

    public function getSystem(): string
    {
        return $this->system;
    }

    public function setSystem(?string $system): self
    {
        $this->system = $system ?: 'dnd5e';

        return $this;
    }

    /** @return Collection<int, Character> */
    public function getCharacters(): Collection
    {
        return $this->characters;
    }

    /** @return Collection<int, Npc> */
    public function getNpcs(): Collection
    {
        return $this->npcs;
    }

    /** @return Collection<int, Scene> */
    public function getScenes(): Collection
    {
        return $this->scenes;
    }

    /** @return Collection<int, Quest> */
    public function getQuests(): Collection
    {
        return $this->quests;
    }

    /** @return Collection<int, Note> */
    public function getNotes(): Collection
    {
        return $this->notes;
    }

    /** @return Collection<int, Illustration> */
    public function getIllustrations(): Collection
    {
        return $this->illustrations;
    }

    /** @return Collection<int, CampaignMembership> */
    public function getMemberships(): Collection
    {
        return $this->memberships;
    }

    /** @return Collection<int, CampaignInvitation> */
    public function getInvitations(): Collection
    {
        return $this->invitations;
    }
}
