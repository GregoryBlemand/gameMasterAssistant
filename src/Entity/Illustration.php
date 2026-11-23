<?php

declare(strict_types=1);

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Serializer\Attribute\Groups;
use Symfony\Component\Serializer\Attribute\SerializedName;
use Symfony\Component\Validator\Constraints as Assert;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/**
 * Illustration d'une scène, stockée hors base dans un répertoire opaque.
 *
 * La campagne est dupliquée volontairement par rapport à la scène : elle sert
 * de garde-fou pour les requêtes et les contrôles d'accès, sans dépendre d'une
 * jointure supplémentaire. Les deux relations sont vérifiées à l'écriture.
 */
#[ORM\Entity(repositoryClass: \App\Repository\IllustrationRepository::class)]
#[ORM\Table(name: 'illustrations')]
#[ORM\Index(name: 'idx_illustrations_scene', columns: ['scene_id', 'id'])]
#[ORM\Index(name: 'idx_illustrations_campaign', columns: ['campaign_id', 'id'])]
class Illustration extends BaseEntity implements CampaignScopedInterface
{
    public const TYPE_LOCATION = 'lieu';
    public const TYPE_NPC = 'pnj';
    public const TYPE_OBJECT = 'objet';
    public const TYPE_OTHER = 'autre';

    public const TYPES = [self::TYPE_LOCATION, self::TYPE_NPC, self::TYPE_OBJECT, self::TYPE_OTHER];

    #[ORM\ManyToOne(inversedBy: 'illustrations')]
    #[ORM\JoinColumn(name: 'campaign_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private ?Campaign $campaign = null;

    #[ORM\ManyToOne(inversedBy: 'illustrations')]
    #[ORM\JoinColumn(name: 'scene_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    #[Groups(['illustration:write'])]
    private ?Scene $scene = null;

    #[ORM\ManyToOne(inversedBy: 'illustrations')]
    #[ORM\JoinColumn(name: 'npc_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    #[Groups(['illustration:write'])]
    private ?Npc $npc = null;

    #[ORM\Column(type: 'string', length: 20)]
    #[Assert\Choice(choices: self::TYPES, message: 'Le type d’illustration est invalide.')]
    #[Groups(['illustration:read', 'illustration:write'])]
    private string $type = self::TYPE_OTHER;

    #[ORM\Column(type: 'string', length: 255, nullable: true)]
    #[Assert\Length(max: 255, maxMessage: 'La légende ne peut pas dépasser {{ limit }} caractères.')]
    #[Groups(['illustration:read', 'illustration:write'])]
    private ?string $caption = null;

    #[ORM\Column(name: 'original_name', type: 'string', length: 180)]
    #[Assert\NotBlank(message: 'Le nom du fichier est obligatoire.')]
    #[Assert\Length(max: 180)]
    #[Groups(['illustration:read'])]
    #[SerializedName('original_name')]
    private string $originalName = '';

    /**
     * Nom opaque généré par le service de stockage ; jamais exposé dans l'API.
     */
    #[ORM\Column(name: 'file_name', type: 'string', length: 180)]
    private string $fileName = '';

    #[ORM\Column(name: 'mime_type', type: 'string', length: 100)]
    #[Groups(['illustration:read'])]
    #[SerializedName('mime_type')]
    private string $mimeType = '';

    #[ORM\Column(type: 'integer')]
    #[Assert\Positive(message: 'La taille du fichier doit être positive.')]
    #[Groups(['illustration:read'])]
    private int $size = 0;

    #[ORM\Column(type: 'integer')]
    #[Assert\Positive(message: 'La largeur de l’image doit être positive.')]
    #[Groups(['illustration:read'])]
    private int $width = 0;

    #[ORM\Column(type: 'integer')]
    #[Assert\Positive(message: 'La hauteur de l’image doit être positive.')]
    #[Groups(['illustration:read'])]
    private int $height = 0;

    public function getCampaign(): ?Campaign
    {
        return $this->campaign;
    }

    public function setCampaign(?Campaign $campaign): self
    {
        if ($campaign === $this->campaign) {
            return $this;
        }

        $previous = $this->campaign;
        $this->campaign = $campaign;
        $previous?->getIllustrations()->removeElement($this);
        $campaign?->getIllustrations()->add($this);

        return $this;
    }

    public function getScene(): ?Scene
    {
        return $this->scene;
    }

    public function setScene(?Scene $scene): self
    {
        if ($scene === $this->scene) {
            return $this;
        }

        $previous = $this->scene;
        $this->scene = $scene;
        $previous?->getIllustrations()->removeElement($this);
        $scene?->getIllustrations()->add($this);

        return $this;
    }

    public function getNpc(): ?Npc
    {
        return $this->npc;
    }

    public function setNpc(?Npc $npc): self
    {
        if ($npc === $this->npc) {
            return $this;
        }

        $previous = $this->npc;
        $this->npc = $npc;
        $previous?->getIllustrations()->removeElement($this);
        $npc?->getIllustrations()->add($this);

        return $this;
    }

    public function getType(): string
    {
        return $this->type;
    }

    public function setType(string $type): self
    {
        $this->type = $type;

        return $this;
    }

    public function getCaption(): ?string
    {
        return $this->caption;
    }

    public function setCaption(?string $caption): self
    {
        $caption = null === $caption ? null : trim($caption);
        $this->caption = (null === $caption || '' === $caption) ? null : $caption;

        return $this;
    }

    public function getOriginalName(): string
    {
        return $this->originalName;
    }

    public function setOriginalName(string $originalName): self
    {
        $this->originalName = $originalName;

        return $this;
    }

    public function getFileName(): string
    {
        return $this->fileName;
    }

    public function setFileName(string $fileName): self
    {
        $this->fileName = $fileName;

        return $this;
    }

    public function getMimeType(): string
    {
        return $this->mimeType;
    }

    public function setMimeType(string $mimeType): self
    {
        $this->mimeType = $mimeType;

        return $this;
    }

    public function getSize(): int
    {
        return $this->size;
    }

    public function setSize(int $size): self
    {
        $this->size = $size;

        return $this;
    }

    public function getWidth(): int
    {
        return $this->width;
    }

    public function setWidth(int $width): self
    {
        $this->width = $width;

        return $this;
    }

    public function getHeight(): int
    {
        return $this->height;
    }

    public function setHeight(int $height): self
    {
        $this->height = $height;

        return $this;
    }

    #[Groups(['illustration:read'])]
    #[SerializedName('scene_id')]
    public function getSceneId(): ?int
    {
        $id = $this->scene?->getId();

        return null === $id ? null : (int) $id;
    }

    #[Groups(['illustration:read'])]
    #[SerializedName('npc_id')]
    public function getNpcId(): ?int
    {
        $id = $this->npc?->getId();

        return null === $id ? null : (int) $id;
    }

    /**
     * La scène, le PNJ éventuel et l'illustration doivent appartenir à la même
     * campagne : cela interdit les références croisées même si un client forge
     * une requête avec un identifiant d'une autre campagne.
     */
    #[Assert\Callback]
    public function validateCampaign(ExecutionContextInterface $context): void
    {
        $campaignId = $this->campaign?->getId();
        if (null === $campaignId) {
            return;
        }

        if ($this->scene?->getCampaign()?->getId() !== $campaignId) {
            $context->buildViolation('La scène n’appartient pas à la même campagne que l’illustration.')
                ->atPath('scene')
                ->addViolation();
        }

        if (null !== $this->npc && $this->npc->getCampaign()?->getId() !== $campaignId) {
            $context->buildViolation('Le PNJ n’appartient pas à la même campagne que l’illustration.')
                ->atPath('npc')
                ->addViolation();
        }
    }
}
