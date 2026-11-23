<?php

declare(strict_types=1);

namespace App\GameSystem;

use App\Entity\Character;

abstract class AbstractGameSystem implements GameSystemInterface
{
    public function getShortLabel(): string
    {
        return $this->getLabel();
    }

    public function getDescription(): string
    {
        return '';
    }

    public function getIcon(): string
    {
        return '🎲';
    }

    /** @return list<array{id: string, label: string}> */
    public function getAbilityKinds(): array
    {
        return [];
    }

    /** @return array<string, mixed> */
    public function getCharacterDefaults(): array
    {
        return [];
    }

    /** @return list<array<string, mixed>> */
    public function getCharacterSchema(): array
    {
        return [];
    }

    /** @param array<string, mixed> $data */
    public function validateCharacterData(array $data): array
    {
        return [];
    }

    /**
     * Par défaut, un système sans règles spécifiques accepte les données
     * partielles : les rulepacks qui imposent des bornes surchargent cette méthode.
     *
     * @param array<string, mixed> $data
     */
    public function validatePartialData(array $data): array
    {
        return [];
    }

    /** @return list<array<string, mixed>> */
    public function collectAbilities(Character $character): array
    {
        return [];
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'id' => $this->getId(),
            'label' => $this->getLabel(),
            'short_label' => $this->getShortLabel(),
            'description' => $this->getDescription(),
            'icon' => $this->getIcon(),
            'ability_kinds' => $this->getAbilityKinds(),
            'character_defaults' => $this->getCharacterDefaults(),
            'character_schema' => $this->getCharacterSchema(),
        ];
    }
}
