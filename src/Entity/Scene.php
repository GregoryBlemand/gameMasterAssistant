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
use Symfony\Component\Validator\Context\ExecutionContextInterface;

#[ORM\Entity(repositoryClass: \App\Repository\SceneRepository::class)]
#[ORM\Table(name: 'scenes')]
#[ORM\Index(name: 'idx_scenes_campaign_order', columns: ['campaign_id', 'order_index', 'id'])]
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

    /**
     * PNJ assignés à la scène. Un même PNJ peut apparaître dans plusieurs
     * scènes de la campagne ; l'assignation est portée par la scène.
     *
     * Les colonnes de jointure sont déclarées sans « ON DELETE CASCADE » :
     * SQLite n'applique pas les clés étrangères par défaut dans ce projet,
     * l'ORM purge donc lui-même les lignes de jointure lors des suppressions.
     *
     * @var Collection<int, Npc>
     */
    #[ORM\ManyToMany(targetEntity: Npc::class, inversedBy: 'scenes')]
    #[ORM\JoinTable(name: 'scenes_npcs')]
    #[ORM\JoinColumn(name: 'scene_id', referencedColumnName: 'id')]
    #[ORM\InverseJoinColumn(name: 'npc_id', referencedColumnName: 'id')]
    #[ORM\OrderBy(['name' => 'ASC'])]
    #[Groups(['scene:write'])]
    private Collection $npcs;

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

    /**
     * Illustrations multiples de la scène (lieux, PNJ, objets, autres).
     *
     * @var Collection<int, Illustration>
     */
    #[ORM\OneToMany(mappedBy: 'scene', targetEntity: Illustration::class, cascade: ['remove'], orphanRemoval: true)]
    private Collection $illustrations;

    public function __construct()
    {
        parent::__construct();
        $this->npcs = new ArrayCollection();
        $this->illustrations = new ArrayCollection();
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

    /** @return Collection<int, Npc> */
    public function getNpcs(): Collection
    {
        return $this->npcs;
    }

    /** @return Collection<int, Illustration> */
    public function getIllustrations(): Collection
    {
        return $this->illustrations;
    }

    /** @return list<int> identifiants des PNJ assignés à la scène */
    #[Groups(['scene:read'])]
    #[SerializedName('npc_ids')]
    public function getNpcIds(): array
    {
        return array_values(array_map(
            static fn (Npc $npc): int => (int) $npc->getId(),
            $this->npcs->toArray()
        ));
    }

    public function hasNpc(Npc $npc): bool
    {
        return $this->npcs->contains($npc);
    }

    public function addNpc(Npc $npc): self
    {
        if (!$this->npcs->contains($npc)) {
            $this->npcs->add($npc);
            $npc->addScene($this);
        }

        return $this;
    }

    public function removeNpc(Npc $npc): self
    {
        if ($this->npcs->removeElement($npc)) {
            $npc->removeScene($this);
        }

        return $this;
    }

    /**
     * Un PNJ ne peut être assigné qu'à une scène de sa propre campagne :
     * la validation rejette sinon l'écriture avec une violation sur « npcs ».
     */
    #[Assert\Callback]
    public function validateNpcCampaigns(ExecutionContextInterface $context): void
    {
        if (null === $this->campaign) {
            return;
        }

        foreach ($this->npcs as $npc) {
            if ($npc->getCampaign()?->getId() !== $this->campaign->getId()) {
                $context->buildViolation('Le PNJ « {{ npc }} » n’appartient pas à la même campagne que la scène.')
                    ->setParameter('{{ npc }}', $npc->getName())
                    ->atPath('npcs')
                    ->addViolation();
            }
        }
    }
}
