<?php

declare(strict_types=1);

namespace App\GameSystem;

use App\Entity\Character;

interface GameSystemInterface
{
    public function getId(): string;

    public function getLabel(): string;

    public function getShortLabel(): string;

    public function getDescription(): string;

    public function getIcon(): string;

    /** @return list<array{id: string, label: string}> */
    public function getAbilityKinds(): array;

    /** @return array<string, mixed> */
    public function getCharacterDefaults(): array;

    /** @return list<array<string, mixed>> */
    public function getCharacterSchema(): array;

    /**
     * Valide les données propres au système stockées dans Character::systemData.
     *
     * @param array<string, mixed> $data
     *
     * @return list<string> Messages d'erreur, tableau vide si tout est valide.
     */
    public function validateCharacterData(array $data): array;

    /**
     * Valide des données système partielles, sans injecter les valeurs par défaut.
     *
     * Utilisé pour les PNJ : seules les clés effectivement renseignées sont
     * contrôlées, afin qu'un PNJ léger reste valide.
     *
     * @param array<string, mixed> $data
     *
     * @return list<string> Messages d'erreur, tableau vide si tout est valide.
     */
    public function validatePartialData(array $data): array;

    /**
     * Extrait les capacités d'un personnage pour la vue agrégée.
     *
     * @return list<array<string, mixed>>
     */
    public function collectAbilities(Character $character): array;

    /** @return array<string, mixed> */
    public function toArray(): array;
}
