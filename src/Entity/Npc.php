<?php

declare(strict_types=1);

namespace App\Entity;

use ApiPlatform\Metadata\ApiProperty;
use ApiPlatform\Metadata\ApiResource;
use ApiPlatform\Metadata\Delete;
use ApiPlatform\Metadata\Get;
use ApiPlatform\Metadata\GetCollection;
use ApiPlatform\Metadata\Patch;
use ApiPlatform\Metadata\Post;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\Persistence\Event\LifecycleEventArgs;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

#[ORM\Entity(repositoryClass: \App\Repository\NpcRepository::class)]
#[ORM\HasLifecycleCallbacks]
#[ORM\Table(name: 'npcs')]
#[ORM\Index(name: 'idx_npcs_campaign_name', columns: ['campaign_id', 'name'])]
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

    /**
     * Scènes auxquelles ce PNJ est assigné (côté inverse : l'assignation
     * est portée par la scène, un PNJ peut figurer dans plusieurs scènes).
     *
     * @var Collection<int, Scene>
     */
    #[ORM\ManyToMany(targetEntity: Scene::class, mappedBy: 'npcs')]
    private Collection $scenes;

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

    /**
     * Secret MJ : jamais exposé si les PNJ deviennent un jour lisibles par les PJ.
     */
    #[ORM\Column(type: 'text')]
    #[ApiProperty(security: "object == null or is_granted('CAMPAIGN_EDIT', object.getCampaign())")]
    #[Groups(['npc:read', 'npc:write'])]
    private string $secret = '';

    #[ORM\Column(type: 'string', length: 40)]
    #[Groups(['npc:read', 'npc:write'])]
    private string $attitude = 'neutre';

    #[ORM\Column(type: 'string', length: 180)]
    #[Groups(['npc:read', 'npc:write'])]
    private string $location = '';

    /**
     * Points de vie maximum ; null = PNJ non combattant ou non renseigné.
     */
    #[ORM\Column(type: 'integer', nullable: true)]
    #[Assert\PositiveOrZero(message: 'Les points de vie maximum doivent être positifs ou nuls.')]
    #[Groups(['npc:read', 'npc:write'])]
    #[SerializedName('max_hp')]
    private ?int $maxHp = null;

    /**
     * Points de vie courants ; null = non suivi (affiché comme les PV maximum).
     */
    #[ORM\Column(type: 'integer', nullable: true)]
    #[Assert\PositiveOrZero(message: 'Les points de vie courants doivent être positifs ou nuls.')]
    #[Groups(['npc:read', 'npc:write'])]
    #[SerializedName('current_hp')]
    private ?int $currentHp = null;

    /**
     * Capacités spéciales : liste d'objets `{ name, description }`.
     *
     * @var array<int, array{name?: string, description?: string}>
     */
    #[ORM\Column(type: 'json', options: ['default' => '[]'])]
    #[Assert\Type(type: 'array', message: 'Les capacités doivent être une liste.')]
    #[Groups(['npc:read', 'npc:write'])]
    private array $abilities = [];

    /**
     * Résistances aux types de dégâts (ex. « feu », « contondant non magique »).
     *
     * @var list<string>
     */
    #[ORM\Column(type: 'json', options: ['default' => '[]'])]
    #[Assert\Type(type: 'array', message: 'Les résistances doivent être une liste.')]
    #[Groups(['npc:read', 'npc:write'])]
    private array $resistances = [];

    /**
     * Immunités aux types de dégâts ou aux états (ex. « poison », « charmé »).
     *
     * @var list<string>
     */
    #[ORM\Column(type: 'json', options: ['default' => '[]'])]
    #[Assert\Type(type: 'array', message: 'Les immunités doivent être une liste.')]
    #[Groups(['npc:read', 'npc:write'])]
    private array $immunities = [];

    /**
     * Données de la fiche système (D&D, D&C, Cyberpunk) : chaque clé est
     * optionnelle, un PNJ léger reste donc valide avec un tableau vide.
     *
     * @var array<string, mixed>
     */
    #[ORM\Column(name: 'system_data', type: 'json', options: ['default' => '[]'])]
    #[Assert\Type(type: 'array', message: 'Les données système doivent être un objet.')]
    #[SerializedName('system_data')]
    #[Groups(['npc:read', 'npc:write'])]
    private array $systemData = [];

    /**
     * Classe d'armure de la fiche PJ, null = non renseignée.
     */
    #[ORM\Column(type: 'integer', nullable: true)]
    #[Assert\PositiveOrZero(message: 'La classe d’armure doit être positive ou nulle.')]
    #[Groups(['npc:read', 'npc:write'])]
    #[SerializedName('armor_class')]
    private ?int $armorClass = null;

    /**
     * Bonus d'initiative du PNJ, null = jet nu.
     */
    #[ORM\Column(type: 'integer', nullable: true)]
    #[Groups(['npc:read', 'npc:write'])]
    #[SerializedName('initiative_bonus')]
    private ?int $initiativeBonus = null;

    /**
     * Illustrations qui référencent ce PNJ. SQLite n'appliquant pas les clés
     * étrangères dans ce projet, le preRemove détache explicitement la liaison.
     *
     * @var Collection<int, Illustration>
     */
    #[ORM\OneToMany(mappedBy: 'npc', targetEntity: Illustration::class)]
    private Collection $illustrations;

    public function __construct()
    {
        parent::__construct();
        $this->scenes = new ArrayCollection();
        $this->illustrations = new ArrayCollection();
    }

    /**
     * SQLite n'applique pas les clés étrangères dans ce projet : la liaison
     * `npc_id` est donc purgée en SQL avant la suppression, puis synchronisée
     * en mémoire pour les entités déjà chargées. Le fichier reste attaché à la
     * scène et n'est pas supprimé.
     */
    #[ORM\PreRemove]
    public function detachIllustrations(LifecycleEventArgs $args): void
    {
        $args->getObjectManager()
            ->createQuery('UPDATE App\Entity\Illustration i SET i.npc = NULL WHERE i.npc = :npc')
            ->setParameter('npc', $this)
            ->execute();

        foreach ($this->illustrations->toArray() as $illustration) {
            $illustration->setNpc(null);
        }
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

    public function getMaxHp(): ?int
    {
        return $this->maxHp;
    }

    public function setMaxHp(?int $maxHp): self
    {
        $this->maxHp = $maxHp;

        return $this;
    }

    public function getCurrentHp(): ?int
    {
        return $this->currentHp;
    }

    public function setCurrentHp(?int $currentHp): self
    {
        $this->currentHp = $currentHp;

        return $this;
    }

    /** @return array<int, array{name?: string, description?: string}> */
    public function getAbilities(): array
    {
        return $this->abilities;
    }

    /** @param array<int, array{name?: string, description?: string}> $abilities */
    public function setAbilities(?array $abilities): self
    {
        $this->abilities = array_values($abilities ?? []);

        return $this;
    }

    /** @return list<string> */
    public function getResistances(): array
    {
        return $this->resistances;
    }

    /** @param list<string> $resistances */
    public function setResistances(?array $resistances): self
    {
        $this->resistances = self::normalizeTags($resistances);

        return $this;
    }

    /** @return list<string> */
    public function getImmunities(): array
    {
        return $this->immunities;
    }

    /** @param list<string> $immunities */
    public function setImmunities(?array $immunities): self
    {
        $this->immunities = self::normalizeTags($immunities);

        return $this;
    }

    /** @return array<string, mixed> */
    public function getSystemData(): array
    {
        return $this->systemData;
    }

    /** @param array<string, mixed>|null $systemData */
    public function setSystemData(?array $systemData): self
    {
        $this->systemData = $systemData ?? [];

        return $this;
    }

    public function getArmorClass(): ?int
    {
        return $this->armorClass;
    }

    public function setArmorClass(?int $armorClass): self
    {
        $this->armorClass = $armorClass;

        return $this;
    }

    public function getInitiativeBonus(): ?int
    {
        return $this->initiativeBonus;
    }

    public function setInitiativeBonus(?int $initiativeBonus): self
    {
        $this->initiativeBonus = $initiativeBonus;

        return $this;
    }

    /** Système de jeu hérité de la campagne, comme sur une fiche joueur. */
    #[Groups(['npc:read'])]
    public function getSystem(): string
    {
        return $this->campaign?->getSystem() ?: 'dnd5e';
    }

    /**
     * Les PV courants ne peuvent pas dépasser les PV maximum ; les deux champs
     * restent optionnels pour les PNJ non combattants.
     */
    #[Assert\Callback]
    public function validateHitPoints(ExecutionContextInterface $context): void
    {
        // Les valeurs négatives sont déjà signalées par PositiveOrZero : on ne
        // compare que des PV cohérents pour éviter une violation redondante.
        if (null === $this->maxHp || null === $this->currentHp) {
            return;
        }

        if ($this->maxHp >= 0 && $this->currentHp >= 0 && $this->currentHp > $this->maxHp) {
            $context->buildViolation('Les points de vie courants ne peuvent pas dépasser les points de vie maximum.')
                ->atPath('current_hp')
                ->addViolation();
        }
    }

    /**
     * Nettoie une liste de libellés libres : chaînes seules, sans espaces
     * superflus et sans doublons vides.
     *
     * @param list<string>|null $values
     *
     * @return list<string>
     */
    private static function normalizeTags(?array $values): array
    {
        $clean = array_map(
            static fn ($value): string => is_string($value) ? trim($value) : '',
            $values ?? []
        );

        return array_values(array_filter($clean, static fn (string $value): bool => '' !== $value));
    }

    /** @return Collection<int, Scene> */
    public function getScenes(): Collection
    {
        return $this->scenes;
    }

    /** @return Collection<int, Illustration> */
    public function getIllustrations(): Collection
    {
        return $this->illustrations;
    }

    /** @return list<int> identifiants des scènes où le PNJ apparaît */
    #[Groups(['npc:read'])]
    #[SerializedName('scene_ids')]
    public function getSceneIds(): array
    {
        return array_values(array_map(
            static fn (Scene $scene): int => (int) $scene->getId(),
            $this->scenes->toArray()
        ));
    }

    public function hasScene(Scene $scene): bool
    {
        return $this->scenes->contains($scene);
    }

    /**
     * La synchronisation repasse par le mutateur du côté propriétaire
     * (Scene::addNpc) dont la garde « contains » évite le double ajout.
     */
    public function addScene(Scene $scene): self
    {
        if (!$this->scenes->contains($scene)) {
            $this->scenes->add($scene);
            $scene->addNpc($this);
        }

        return $this;
    }

    public function removeScene(Scene $scene): self
    {
        if ($this->scenes->removeElement($scene)) {
            $scene->removeNpc($this);
        }

        return $this;
    }
}
