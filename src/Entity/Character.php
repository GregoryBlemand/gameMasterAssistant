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
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: \App\Repository\CharacterRepository::class)]
#[ORM\Table(name: 'characters')]
#[ORM\Index(name: 'idx_characters_campaign_name', columns: ['campaign_id', 'name'])]
#[ApiResource(
    operations: [
        new GetCollection(security: "is_granted('ROLE_USER')"),
        new Post(security: "is_granted('ROLE_USER')"),
        new Get(security: "is_granted('CHARACTER_VIEW', object)"),
        new Patch(security: "is_granted('CHARACTER_EDIT', object)"),
        new Delete(security: "is_granted('CHARACTER_DELETE', object)"),
    ],
    normalizationContext: ['groups' => ['read', 'character:read']],
    denormalizationContext: ['groups' => ['character:write']],
    order: ['name' => 'ASC']
)]
class Character extends BaseEntity implements CampaignScopedInterface
{
    #[ORM\ManyToOne(inversedBy: 'characters')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['character:write'])]
    private ?Campaign $campaign = null;

    #[ORM\Column(type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le nom du personnage est obligatoire.')]
    #[Groups(['character:read', 'character:write'])]
    private string $name = '';

    #[ORM\Column(type: 'string', length: 120)]
    #[SerializedName('player_name')]
    #[Groups(['character:read', 'character:write'])]
    private string $playerName = '';

    #[ORM\Column(type: 'string', length: 80)]
    #[Groups(['character:read', 'character:write'])]
    private string $race = '';

    #[ORM\Column(name: 'character_class', type: 'string', length: 80)]
    #[SerializedName('class')]
    #[Groups(['character:read', 'character:write'])]
    private string $class = '';

    #[ORM\Column(type: 'string', length: 120)]
    #[Groups(['character:read', 'character:write'])]
    private string $subclass = '';

    #[ORM\Column(type: 'integer')]
    #[Groups(['character:read', 'character:write'])]
    private int $level = 1;

    #[ORM\Column(type: 'string', length: 80)]
    #[Groups(['character:read', 'character:write'])]
    private string $background = '';

    #[ORM\Column(type: 'string', length: 60)]
    #[Groups(['character:read', 'character:write'])]
    private string $alignment = '';

    #[ORM\Column(type: 'integer')]
    #[Groups(['character:read', 'character:write'])]
    private int $xp = 0;

    #[ORM\Column(type: 'integer')]
    #[SerializedName('armor_class')]
    #[Groups(['character:read', 'character:write'])]
    private int $armorClass = 10;

    #[ORM\Column(type: 'integer')]
    #[Groups(['character:read', 'character:write'])]
    private int $speed = 30;

    #[ORM\Column(type: 'integer')]
    #[SerializedName('max_hp')]
    #[Groups(['character:read', 'character:write'])]
    private int $maxHp = 10;

    #[ORM\Column(type: 'integer')]
    #[SerializedName('current_hp')]
    #[Groups(['character:read', 'character:write'])]
    private int $currentHp = 10;

    #[ORM\Column(type: 'integer')]
    #[SerializedName('temp_hp')]
    #[Groups(['character:read', 'character:write'])]
    private int $tempHp = 0;

    #[ORM\Column(type: 'string', length: 20)]
    #[SerializedName('hit_dice_max')]
    #[Groups(['character:read', 'character:write'])]
    private string $hitDiceMax = '1d8';

    #[ORM\Column(type: 'integer')]
    #[SerializedName('hit_dice_used')]
    #[Groups(['character:read', 'character:write'])]
    private int $hitDiceUsed = 0;

    #[ORM\Column(type: 'integer')]
    #[SerializedName('initiative_bonus')]
    #[Groups(['character:read', 'character:write'])]
    private int $initiativeBonus = 0;

    #[ORM\Column(name: 'strength', type: 'integer')]
    #[SerializedName('str')]
    #[Groups(['character:read', 'character:write'])]
    private int $str = 10;

    #[ORM\Column(name: 'dexterity', type: 'integer')]
    #[SerializedName('dex')]
    #[Groups(['character:read', 'character:write'])]
    private int $dex = 10;

    #[ORM\Column(name: 'constitution', type: 'integer')]
    #[SerializedName('con')]
    #[Groups(['character:read', 'character:write'])]
    private int $con = 10;

    #[ORM\Column(name: 'intelligence', type: 'integer')]
    #[SerializedName('int')]
    #[Groups(['character:read', 'character:write'])]
    private int $int = 10;

    #[ORM\Column(name: 'wisdom', type: 'integer')]
    #[SerializedName('wis')]
    #[Groups(['character:read', 'character:write'])]
    private int $wis = 10;

    #[ORM\Column(name: 'charisma', type: 'integer')]
    #[SerializedName('cha')]
    #[Groups(['character:read', 'character:write'])]
    private int $cha = 10;

    #[ORM\Column(type: 'string', length: 3)]
    #[SerializedName('spellcasting_ability')]
    #[Groups(['character:read', 'character:write'])]
    private string $spellcastingAbility = '';

    /** @var array<int, string> */
    #[ORM\Column(type: 'json')]
    #[SerializedName('saving_throw_profs')]
    #[Groups(['character:read', 'character:write'])]
    private array $savingThrowProfs = [];

    /** @var array<string, string> */
    #[ORM\Column(type: 'json')]
    #[SerializedName('skill_profs')]
    #[Groups(['character:read', 'character:write'])]
    private array $skillProfs = [];

    /** @var array<int, array<string, mixed>> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $attacks = [];

    /** @var array<int, array<string, mixed>> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $features = [];

    /** @var array<int, array<string, mixed>> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $spells = [];

    /** @var array<string, array{max: int, used: int}> */
    #[ORM\Column(type: 'json')]
    #[SerializedName('spell_slots')]
    #[Groups(['character:read', 'character:write'])]
    private array $spellSlots = [];

    /** @var array<int, array<string, mixed>> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $equipment = [];

    /** @var array<string, int> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $currencies = [];

    /** @var array<int, string> */
    #[ORM\Column(type: 'json')]
    #[Groups(['character:read', 'character:write'])]
    private array $conditions = [];

    /** @var array{successes: int, failures: int} */
    #[ORM\Column(type: 'json')]
    #[SerializedName('death_saves')]
    #[Groups(['character:read', 'character:write'])]
    private array $deathSaves = [];

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $appearance = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $personality = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $ideals = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $bonds = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $flaws = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    private string $backstory = '';

    #[ORM\Column(type: 'text')]
    #[Groups(['character:read', 'character:write'])]
    #[ApiProperty(security: "object == null or is_granted('CHARACTER_GM_NOTES', object)")]
    private string $notes = '';

    #[ORM\Column(name: 'player_notes', type: 'text', options: ['default' => ''])]
    #[SerializedName('player_notes')]
    #[Groups(['character:read', 'character:write'])]
    #[ApiProperty(
        security: "object == null or is_granted('CHARACTER_PLAYER_NOTES', object)",
        securityPostDenormalize: "object == null or is_granted('CHARACTER_PLAYER_NOTES_WRITE', object)"
    )]
    private string $playerNotes = '';

    #[ORM\Column(type: 'string', length: 9)]
    #[Groups(['character:read', 'character:write'])]
    private string $color = '#c9a227';

    /** @var array<string, mixed> */
    #[ORM\Column(name: 'system_data', type: 'json', options: ['default' => '[]'])]
    #[SerializedName('system_data')]
    #[Groups(['character:read', 'character:write'])]
    private array $systemData = [];

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'player_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    private ?User $player = null;

    #[ORM\ManyToOne(targetEntity: User::class)]
    #[ORM\JoinColumn(name: 'proposed_to_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    private ?User $proposedTo = null;

    private bool $currentHpTouched = false;

    private bool $playerReassignmentAllowed = false;

    #[Groups(['character:read'])]
    #[SerializedName('player_id')]
    public function getPlayerId(): ?int
    {
        return $this->player?->getId();
    }

    #[Groups(['character:read'])]
    #[SerializedName('player_display_name')]
    public function getPlayerDisplayName(): ?string
    {
        return $this->player?->getDisplayName();
    }

    #[Groups(['character:read'])]
    #[SerializedName('proposed_to_id')]
    public function getProposedToId(): ?int
    {
        return $this->proposedTo?->getId();
    }

    public function getPlayer(): ?User
    {
        return $this->player;
    }

    public function setPlayer(?User $player): self
    {
        $this->player = $player;

        return $this;
    }

    public function getProposedTo(): ?User
    {
        return $this->proposedTo;
    }

    public function setProposedTo(?User $proposedTo): self
    {
        $this->proposedTo = $proposedTo;

        return $this;
    }

    public function isPlayerReassignmentAllowed(): bool
    {
        return $this->playerReassignmentAllowed;
    }

    public function allowPlayerReassignment(bool $allowed = true): self
    {
        $this->playerReassignmentAllowed = $allowed;

        return $this;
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

    public function getPlayerName(): string
    {
        return $this->playerName;
    }

    public function setPlayerName(?string $playerName): self
    {
        $this->playerName = $playerName ?? '';

        return $this;
    }

    public function getRace(): string
    {
        return $this->race;
    }

    public function setRace(?string $race): self
    {
        $this->race = $race ?? '';

        return $this;
    }

    public function getClass(): string
    {
        return $this->class;
    }

    public function setClass(?string $class): self
    {
        $this->class = $class ?? '';

        return $this;
    }

    public function getSubclass(): string
    {
        return $this->subclass;
    }

    public function setSubclass(?string $subclass): self
    {
        $this->subclass = $subclass ?? '';

        return $this;
    }

    public function getLevel(): int
    {
        return $this->level;
    }

    public function setLevel(?int $level): self
    {
        $this->level = max(1, $level ?? 1);

        return $this;
    }

    public function getBackground(): string
    {
        return $this->background;
    }

    public function setBackground(?string $background): self
    {
        $this->background = $background ?? '';

        return $this;
    }

    public function getAlignment(): string
    {
        return $this->alignment;
    }

    public function setAlignment(?string $alignment): self
    {
        $this->alignment = $alignment ?? '';

        return $this;
    }

    public function getXp(): int
    {
        return $this->xp;
    }

    public function setXp(?int $xp): self
    {
        $this->xp = max(0, $xp ?? 0);

        return $this;
    }

    public function getArmorClass(): int
    {
        return $this->armorClass;
    }

    public function setArmorClass(?int $armorClass): self
    {
        $this->armorClass = $armorClass ?? 10;

        return $this;
    }

    public function getSpeed(): int
    {
        return $this->speed;
    }

    public function setSpeed(?int $speed): self
    {
        $this->speed = $speed ?? 30;

        return $this;
    }

    public function getMaxHp(): int
    {
        return $this->maxHp;
    }

    public function setMaxHp(?int $maxHp): self
    {
        $this->maxHp = max(0, $maxHp ?? 0);
        if (!$this->currentHpTouched) {
            $this->currentHp = $this->maxHp;
        }

        return $this;
    }

    public function getCurrentHp(): int
    {
        return $this->currentHp;
    }

    public function setCurrentHp(?int $currentHp): self
    {
        $this->currentHp = $currentHp ?? 0;
        $this->currentHpTouched = true;

        return $this;
    }

    public function getTempHp(): int
    {
        return $this->tempHp;
    }

    public function setTempHp(?int $tempHp): self
    {
        $this->tempHp = max(0, $tempHp ?? 0);

        return $this;
    }

    public function getHitDiceMax(): string
    {
        return $this->hitDiceMax;
    }

    public function setHitDiceMax(?string $hitDiceMax): self
    {
        $this->hitDiceMax = $hitDiceMax ?? '1d8';

        return $this;
    }

    public function getHitDiceUsed(): int
    {
        return $this->hitDiceUsed;
    }

    public function setHitDiceUsed(?int $hitDiceUsed): self
    {
        $this->hitDiceUsed = max(0, $hitDiceUsed ?? 0);

        return $this;
    }

    public function getInitiativeBonus(): int
    {
        return $this->initiativeBonus;
    }

    public function setInitiativeBonus(?int $initiativeBonus): self
    {
        $this->initiativeBonus = $initiativeBonus ?? 0;

        return $this;
    }

    public function getStr(): int
    {
        return $this->str;
    }

    public function setStr(?int $str): self
    {
        $this->str = $str ?? 10;

        return $this;
    }

    public function getDex(): int
    {
        return $this->dex;
    }

    public function setDex(?int $dex): self
    {
        $this->dex = $dex ?? 10;

        return $this;
    }

    public function getCon(): int
    {
        return $this->con;
    }

    public function setCon(?int $con): self
    {
        $this->con = $con ?? 10;

        return $this;
    }

    public function getInt(): int
    {
        return $this->int;
    }

    public function setInt(?int $int): self
    {
        $this->int = $int ?? 10;

        return $this;
    }

    public function getWis(): int
    {
        return $this->wis;
    }

    public function setWis(?int $wis): self
    {
        $this->wis = $wis ?? 10;

        return $this;
    }

    public function getCha(): int
    {
        return $this->cha;
    }

    public function setCha(?int $cha): self
    {
        $this->cha = $cha ?? 10;

        return $this;
    }

    public function getSpellcastingAbility(): string
    {
        return $this->spellcastingAbility;
    }

    public function setSpellcastingAbility(?string $spellcastingAbility): self
    {
        $this->spellcastingAbility = $spellcastingAbility ?? '';

        return $this;
    }

    /** @return array<int, string> */
    public function getSavingThrowProfs(): array
    {
        return $this->savingThrowProfs;
    }

    /** @param array<int, string> $savingThrowProfs */
    public function setSavingThrowProfs(?array $savingThrowProfs): self
    {
        $this->savingThrowProfs = array_values($savingThrowProfs ?? []);

        return $this;
    }

    /** @return array<string, string> */
    public function getSkillProfs(): array
    {
        return $this->skillProfs;
    }

    /** @param array<string, string> $skillProfs */
    public function setSkillProfs(?array $skillProfs): self
    {
        $this->skillProfs = $skillProfs ?? [];

        return $this;
    }

    /** @return array<int, array<string, mixed>> */
    public function getAttacks(): array
    {
        return $this->attacks;
    }

    /** @param array<int, array<string, mixed>> $attacks */
    public function setAttacks(?array $attacks): self
    {
        $this->attacks = array_values($attacks ?? []);

        return $this;
    }

    /** @return array<int, array<string, mixed>> */
    public function getFeatures(): array
    {
        return $this->features;
    }

    /** @param array<int, array<string, mixed>> $features */
    public function setFeatures(?array $features): self
    {
        $this->features = array_values($features ?? []);

        return $this;
    }

    /** @return array<int, array<string, mixed>> */
    public function getSpells(): array
    {
        return $this->spells;
    }

    /** @param array<int, array<string, mixed>> $spells */
    public function setSpells(?array $spells): self
    {
        $this->spells = array_values($spells ?? []);

        return $this;
    }

    /** @return array<string, array{max: int, used: int}> */
    public function getSpellSlots(): array
    {
        return $this->spellSlots;
    }

    /** @param array<string, array{max: int, used: int}> $spellSlots */
    public function setSpellSlots(?array $spellSlots): self
    {
        $this->spellSlots = $spellSlots ?? [];

        return $this;
    }

    /** @return array<int, array<string, mixed>> */
    public function getEquipment(): array
    {
        return $this->equipment;
    }

    /** @param array<int, array<string, mixed>> $equipment */
    public function setEquipment(?array $equipment): self
    {
        $this->equipment = array_values($equipment ?? []);

        return $this;
    }

    /** @return array<string, int> */
    public function getCurrencies(): array
    {
        return $this->currencies;
    }

    /** @param array<string, int> $currencies */
    public function setCurrencies(?array $currencies): self
    {
        $this->currencies = $currencies ?? [];

        return $this;
    }

    /** @return array<int, string> */
    public function getConditions(): array
    {
        return $this->conditions;
    }

    /** @param array<int, string> $conditions */
    public function setConditions(?array $conditions): self
    {
        $this->conditions = array_values($conditions ?? []);

        return $this;
    }

    /** @return array{successes: int, failures: int} */
    public function getDeathSaves(): array
    {
        return $this->deathSaves;
    }

    /** @param array{successes: int, failures: int} $deathSaves */
    public function setDeathSaves(?array $deathSaves): self
    {
        $this->deathSaves = $deathSaves ?? [];

        return $this;
    }

    public function getAppearance(): string
    {
        return $this->appearance;
    }

    public function setAppearance(?string $appearance): self
    {
        $this->appearance = $appearance ?? '';

        return $this;
    }

    public function getPersonality(): string
    {
        return $this->personality;
    }

    public function setPersonality(?string $personality): self
    {
        $this->personality = $personality ?? '';

        return $this;
    }

    public function getIdeals(): string
    {
        return $this->ideals;
    }

    public function setIdeals(?string $ideals): self
    {
        $this->ideals = $ideals ?? '';

        return $this;
    }

    public function getBonds(): string
    {
        return $this->bonds;
    }

    public function setBonds(?string $bonds): self
    {
        $this->bonds = $bonds ?? '';

        return $this;
    }

    public function getFlaws(): string
    {
        return $this->flaws;
    }

    public function setFlaws(?string $flaws): self
    {
        $this->flaws = $flaws ?? '';

        return $this;
    }

    public function getBackstory(): string
    {
        return $this->backstory;
    }

    public function setBackstory(?string $backstory): self
    {
        $this->backstory = $backstory ?? '';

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

    public function getPlayerNotes(): string
    {
        return $this->playerNotes;
    }

    public function setPlayerNotes(?string $playerNotes): self
    {
        $this->playerNotes = $playerNotes ?? '';

        return $this;
    }

    public function getColor(): string
    {
        return $this->color;
    }

    public function setColor(?string $color): self
    {
        $this->color = $color ?: '#c9a227';

        return $this;
    }

    #[Groups(['character:read'])]
    public function getSystem(): string
    {
        return $this->campaign?->getSystem() ?: 'dnd5e';
    }

    /** @return array<string, mixed> */
    public function getSystemData(): array
    {
        return $this->systemData;
    }

    /** @param array<string, mixed> $systemData */
    public function setSystemData(?array $systemData): self
    {
        $this->systemData = $systemData ?? [];

        return $this;
    }

    #[ORM\PrePersist]
    public function initCurrentHp(): void
    {
        if (!$this->currentHpTouched) {
            $this->currentHp = $this->maxHp;
        }
    }
}
