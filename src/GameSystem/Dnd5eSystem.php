<?php

declare(strict_types=1);

namespace App\GameSystem;

use App\Entity\Character;

final class Dnd5eSystem extends AbstractGameSystem
{
    public function getId(): string
    {
        return 'dnd5e';
    }

    public function getLabel(): string
    {
        return 'Donjons & Dragons 5e';
    }

    public function getShortLabel(): string
    {
        return 'D&D 5e';
    }

    public function getDescription(): string
    {
        return 'Le jeu de rôle fantasy de référence : caractéristiques, classes, sorts et jets de sauvegarde.';
    }

    public function getIcon(): string
    {
        return '🐉';
    }

    /** @return list<array{id: string, label: string}> */
    public function getAbilityKinds(): array
    {
        return [
            ['id' => 'feature', 'label' => 'Capacités'],
            ['id' => 'spell', 'label' => 'Sorts'],
        ];
    }

    /** @return array<string, mixed> */
    public function getCharacterDefaults(): array
    {
        return [
            'level' => 1,
            'armor_class' => 10,
            'max_hp' => 10,
            'current_hp' => 10,
            'str' => 10,
            'dex' => 10,
            'con' => 10,
            'int' => 10,
            'wis' => 10,
            'cha' => 10,
            'attacks' => [],
            'features' => [],
            'spells' => [],
            'equipment' => [],
        ];
    }

    /** @return list<array<string, mixed>> */
    public function getCharacterSchema(): array
    {
        return [
            ['key' => 'level', 'label' => 'Niveau', 'type' => 'integer', 'min' => 1, 'max' => 20, 'group' => 'Identité'],
            ['key' => 'str', 'label' => 'Force', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'dex', 'label' => 'Dextérité', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'con', 'label' => 'Constitution', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'int', 'label' => 'Intelligence', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'wis', 'label' => 'Sagesse', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'cha', 'label' => 'Charisme', 'type' => 'integer', 'min' => 1, 'max' => 30, 'group' => 'Caractéristiques'],
            ['key' => 'armor_class', 'label' => "Classe d'armure", 'type' => 'integer', 'min' => 0, 'group' => 'Combat'],
            ['key' => 'max_hp', 'label' => 'Points de vie maximum', 'type' => 'integer', 'min' => 0, 'group' => 'Combat'],
            ['key' => 'current_hp', 'label' => 'Points de vie actuels', 'type' => 'integer', 'min' => 0, 'group' => 'Combat'],
        ];
    }

    /**
     * Les PNJ D&D ne renseignent souvent que quelques caractéristiques : seules
     * les clés présentes sont validées, sans application des valeurs par défaut du personnage.
     *
     * @param array<string, mixed> $data
     *
     * @return list<string>
     */
    public function validatePartialData(array $data): array
    {
        $errors = [];
        $bounds = [
            'level' => [1, 20, 'Le niveau doit être un entier entre 1 et 20.'],
            'armor_class' => [0, null, "La classe d'armure doit être un entier positif ou nul."],
            'max_hp' => [0, null, 'Les points de vie maximum doivent être un entier positif ou nul.'],
            'current_hp' => [0, null, 'Les points de vie actuels doivent être un entier positif ou nul.'],
        ];

        foreach (['str', 'dex', 'con', 'int', 'wis', 'cha'] as $key) {
            $bounds[$key] = [1, 30, sprintf('La caractéristique « %s » doit être un entier entre 1 et 30.', $key)];
        }

        foreach ($bounds as $key => [$min, $max, $message]) {
            if (!\array_key_exists($key, $data)) {
                continue;
            }
            $value = $data[$key];
            if (!is_int($value) || $value < $min || (null !== $max && $value > $max)) {
                $errors[] = $message;
            }
        }

        return $errors;
    }

    /** @return list<array<string, mixed>> */
    public function collectAbilities(Character $character): array
    {
        $abilities = [];

        foreach ($character->getFeatures() as $feature) {
            $abilities[] = [
                'kind' => 'feature',
                'name' => $feature['name'] ?? '',
                'description' => $feature['description'] ?? '',
                'source' => $feature['source'] ?? '',
                'uses' => $feature['uses'] ?? '',
                'used' => (bool) ($feature['used'] ?? false),
            ];
        }

        foreach ($character->getSpells() as $spell) {
            $abilities[] = [
                'kind' => 'spell',
                'name' => $spell['name'] ?? '',
                'description' => $spell['description'] ?? '',
                'school' => $spell['school'] ?? '',
                'spell_level' => $spell['level'] ?? 0,
                'casting_time' => $spell['casting_time'] ?? '',
                'range' => $spell['range'] ?? '',
                'duration' => $spell['duration'] ?? '',
                'concentration' => (bool) ($spell['concentration'] ?? false),
                'ritual' => (bool) ($spell['ritual'] ?? false),
                'prepared' => false !== ($spell['prepared'] ?? true),
                'used' => (bool) ($spell['used'] ?? false),
            ];
        }

        return $abilities;
    }
}
