<?php

declare(strict_types=1);

namespace App\GameSystem;

use App\Entity\Character;

/**
 * Cyberpunk RED : jets de d10 + caractéristique + compétence, PV dérivés du
 * corps, humanité réduite par le cyberware et capacités de rôle.
 */
final class CyberpunkSystem extends AbstractGameSystem
{
    public const STATS = [
        'int' => [
            'label' => 'Intelligence',
            'short' => 'INT',
            'description' => 'Mémoire, déduction et maîtrise des systèmes.',
        ],
        'ref' => [
            'label' => 'Réflexes',
            'short' => 'REF',
            'description' => 'Coordination, visée et réactivité au combat.',
        ],
        'dex' => [
            'label' => 'Dextérité',
            'short' => 'DEX',
            'description' => 'Agilité, équilibre et précision des gestes.',
        ],
        'tech' => [
            'label' => 'Technique',
            'short' => 'TECH',
            'description' => 'Bricolage, réparation et manipulation du matériel.',
        ],
        'cool' => [
            'label' => 'Sang-froid',
            'short' => 'COOL',
            'description' => 'Négociation, intimidation et résistance à la pression.',
        ],
        'will' => [
            'label' => 'Volonté',
            'short' => 'WILL',
            'description' => 'Détermination, concentration et résistance mentale.',
        ],
        'luck' => [
            'label' => 'Chance',
            'short' => 'LUCK',
            'description' => 'Points de chance dépensés pour améliorer un jet.',
        ],
        'move' => [
            'label' => 'Mouvement',
            'short' => 'MOVE',
            'description' => 'Vitesse de course et mobilité générale.',
        ],
        'body' => [
            'label' => 'Corps',
            'short' => 'BODY',
            'description' => 'Force physique, endurance et points de vie.',
        ],
        'emp' => [
            'label' => 'Empathie',
            'short' => 'EMP',
            'description' => 'Sociabilité, charisme et humanité disponible.',
        ],
    ];

    public const ROLES = [
        'Solo' => [
            'ability' => 'Sens du combat',
            'description' => 'Mercenaire de combat, spécialiste des armes et de la survie.',
        ],
        'Netrunner' => [
            'ability' => 'Interface',
            'description' => 'Pirate des réseaux et plongeur dans la Matrice.',
        ],
        'Technicien' => [
            'ability' => 'Fabrication',
            'description' => 'Ingénieur de terrain, réparateur et inventeur de gadgets.',
        ],
        'Medtech' => [
            'ability' => 'Médecine',
            'description' => 'Chirurgien de rue, spécialiste des implants et des urgences.',
        ],
        'Média' => [
            'ability' => 'Crédibilité',
            'description' => 'Journaliste ou influenceur en quête de vérité.',
        ],
        'Agent de la loi' => [
            'ability' => 'Renforts',
            'description' => 'Flic, garde-frontière ou agent d’une corpo.',
        ],
        'Cadre' => [
            'ability' => 'Travail d’équipe',
            'description' => 'Dirigeant d’entreprise ou de faction, expert en ressources.',
        ],
        'Fixer' => [
            'ability' => 'Opérateur',
            'description' => 'Intermédiaire du marché noir, roi des contacts.',
        ],
        'Nomade' => [
            'ability' => 'Moto',
            'description' => 'Membre d’une famille nomade, pilote et logisticien.',
        ],
        'Rockerboy' => [
            'ability' => 'Impact charismatique',
            'description' => 'Musicien rebelle capable de soulever les foules.',
        ],
    ];

    public const SKILLS = [
        'Athlétisme' => 'dex',
        'Bagarre' => 'dex',
        'Corps à corps' => 'dex',
        'Discrétion' => 'dex',
        'Évasion' => 'dex',
        'Armes de poing' => 'ref',
        'Armes longues' => 'ref',
        'Armes lourdes' => 'ref',
        'Conduite' => 'ref',
        'Pilotage' => 'ref',
        'Informatique' => 'int',
        'Perception' => 'int',
        'Expertise' => 'int',
        'Survie' => 'int',
        'Électronique' => 'tech',
        'Premiers secours' => 'tech',
        'Crochetage' => 'tech',
        'Parole' => 'emp',
        'Charme' => 'emp',
        'Intimidation' => 'cool',
        'Persuasion' => 'cool',
        'Marchandage' => 'cool',
        'Résistance' => 'will',
    ];

    public function getId(): string
    {
        return 'cyberpunk';
    }

    public function getLabel(): string
    {
        return 'Cyberpunk RED';
    }

    public function getShortLabel(): string
    {
        return 'Cyberpunk';
    }

    public function getDescription(): string
    {
        return 'Night City et au-delà : jets de d10 + caractéristique + compétence, rôles, humanité, cyberware et eurobucks.';
    }

    public function getIcon(): string
    {
        return '🌆';
    }

    /** @return list<array{id: string, label: string}> */
    public function getAbilityKinds(): array
    {
        return [
            ['id' => 'role_ability', 'label' => 'Capacités de rôle'],
            ['id' => 'cyberware', 'label' => 'Cyberware'],
        ];
    }

    /** @return array<string, mixed> */
    public function getCharacterDefaults(): array
    {
        return [
            'int' => 5,
            'ref' => 5,
            'dex' => 5,
            'tech' => 5,
            'cool' => 5,
            'will' => 5,
            'luck' => 5,
            'move' => 5,
            'body' => 5,
            'emp' => 5,
            'hp_current' => 25,
            'humanity_current' => 50,
            'armor' => 0,
            'eurobucks' => 500,
            'improvement_points' => 0,
            'role' => 'Solo',
            'role_ability_notes' => '',
            'skills' => [],
            'weapons' => [],
            'cyberware' => [],
        ];
    }

    /** @return list<array<string, mixed>> */
    public function getCharacterSchema(): array
    {
        $schema = [];

        foreach (self::STATS as $key => $stat) {
            $schema[] = [
                'key' => $key,
                'label' => $stat['label'],
                'type' => 'integer',
                'min' => 1,
                'max' => 10,
                'group' => 'Caractéristiques',
                'description' => $stat['description'],
            ];
        }

        $schema[] = [
            'key' => 'hp_current',
            'label' => 'Points de vie actuels',
            'type' => 'integer',
            'min' => 0,
            'max_formula' => '10 + 5 * ceil(body / 2)',
            'group' => 'État',
        ];
        $schema[] = [
            'key' => 'humanity_current',
            'label' => 'Humanité actuelle',
            'type' => 'integer',
            'min' => 0,
            'max_formula' => 'emp * 10',
            'group' => 'État',
        ];
        $schema[] = [
            'key' => 'armor',
            'label' => 'Armure (SP)',
            'type' => 'integer',
            'min' => 0,
            'max' => 20,
            'group' => 'État',
        ];
        $schema[] = [
            'key' => 'eurobucks',
            'label' => 'Eurobucks',
            'type' => 'integer',
            'min' => 0,
            'group' => 'État',
        ];
        $schema[] = [
            'key' => 'improvement_points',
            'label' => 'Points d’amélioration',
            'type' => 'integer',
            'min' => 0,
            'group' => 'État',
        ];
        $schema[] = [
            'key' => 'role',
            'label' => 'Rôle',
            'type' => 'select',
            'options' => array_keys(self::ROLES),
            'group' => 'Identité',
        ];
        $schema[] = [
            'key' => 'role_ability_notes',
            'label' => 'Capacité de rôle',
            'type' => 'text',
            'group' => 'Identité',
            'description' => 'Notes et améliorations de la capacité propre au rôle.',
        ];
        $schema[] = [
            'key' => 'skills',
            'label' => 'Compétences',
            'type' => 'collection',
            'group' => 'Compétences',
            'fields' => [
                ['key' => 'name', 'label' => 'Compétence', 'type' => 'select', 'options' => array_keys(self::SKILLS)],
                ['key' => 'level', 'label' => 'Niveau', 'type' => 'integer', 'min' => 0, 'max' => 10],
                ['key' => 'notes', 'label' => 'Notes', 'type' => 'text'],
            ],
        ];
        $schema[] = [
            'key' => 'weapons',
            'label' => 'Armes',
            'type' => 'collection',
            'group' => 'Combat',
            'fields' => [
                ['key' => 'name', 'label' => 'Arme', 'type' => 'text'],
                ['key' => 'damage', 'label' => 'Dégâts', 'type' => 'text'],
                ['key' => 'range', 'label' => 'Portée', 'type' => 'text'],
                ['key' => 'notes', 'label' => 'Notes', 'type' => 'text'],
            ],
        ];
        $schema[] = [
            'key' => 'cyberware',
            'label' => 'Cyberware',
            'type' => 'collection',
            'group' => 'Cyberware',
            'fields' => [
                ['key' => 'name', 'label' => 'Implant', 'type' => 'text'],
                ['key' => 'humanity_cost', 'label' => 'Coût d’humanité', 'type' => 'integer', 'min' => 0],
                ['key' => 'notes', 'label' => 'Notes', 'type' => 'text'],
            ],
        ];

        return $schema;
    }

    /** @param array<string, mixed> $data */
    public function validateCharacterData(array $data): array
    {
        return $this->validateData($data, false);
    }

    /** @param array<string, mixed> $data */
    public function validatePartialData(array $data): array
    {
        return $this->validateData($data, true);
    }

    /**
     * @param array<string, mixed> $data
     *
     * @return list<string>
     */
    private function validateData(array $data, bool $partial): array
    {
        if ([] === $data) {
            return [];
        }

        $errors = [];
        $defaults = $this->getCharacterDefaults();
        // Repli pour les formules de bornes uniquement ; en mode partiel les
        // caractéristiques absentes ne sont ni validées ni exposées.
        $stats = array_intersect_key($defaults, array_flip(array_keys(self::STATS)));

        foreach (array_keys(self::STATS) as $key) {
            if ($partial && !\array_key_exists($key, $data)) {
                continue;
            }

            $value = $data[$key] ?? $defaults[$key];
            if (!is_int($value) || $value < 1 || $value > 10) {
                $errors[] = sprintf('La caractéristique « %s » doit être un entier entre 1 et 10.', self::STATS[$key]['label']);
            }
            $stats[$key] = is_int($value) ? $value : (int) $defaults[$key];
        }

        $hpMax = $this->hpMax($stats['body']);
        $hpMaxKnown = !$partial || \array_key_exists('body', $data);
        if (!$partial || \array_key_exists('hp_current', $data)) {
            $hp = $data['hp_current'] ?? $defaults['hp_current'];
            if (!is_int($hp) || $hp < 0 || ($hpMaxKnown && $hp > $hpMax)) {
                $errors[] = sprintf('Les points de vie doivent être un entier entre 0 et %d.', $hpMax);
            }
        }

        $humanityMax = $stats['emp'] * 10;
        $humanityMaxKnown = !$partial || \array_key_exists('emp', $data);
        if (!$partial || \array_key_exists('humanity_current', $data)) {
            $humanity = $data['humanity_current'] ?? $defaults['humanity_current'];
            if (!is_int($humanity) || $humanity < 0 || ($humanityMaxKnown && $humanity > $humanityMax)) {
                $errors[] = sprintf('L’humanité doit être un entier entre 0 et %d.', $humanityMax);
            }
        }

        if (!$partial || \array_key_exists('armor', $data)) {
            $armor = $data['armor'] ?? $defaults['armor'];
            if (!is_int($armor) || $armor < 0 || $armor > 20) {
                $errors[] = 'L’armure doit être un entier entre 0 et 20.';
            }
        }

        foreach (['eurobucks', 'improvement_points'] as $key) {
            if ($partial && !\array_key_exists($key, $data)) {
                continue;
            }
            $value = $data[$key] ?? $defaults[$key];
            if (!is_int($value) || $value < 0) {
                $errors[] = sprintf('Le champ « %s » doit être un entier positif.', $key);
            }
        }

        if (!$partial || \array_key_exists('role', $data)) {
            $role = $data['role'] ?? $defaults['role'];
            if (!is_string($role) || !array_key_exists($role, self::ROLES)) {
                $errors[] = 'Le rôle doit être l’un des rôles Cyberpunk RED proposés.';
            }
        }

        if (isset($data['role_ability_notes']) && !is_string($data['role_ability_notes'])) {
            $errors[] = 'La capacité de rôle doit être une chaîne de caractères.';
        }

        if (isset($data['skills'])) {
            if (!is_array($data['skills'])) {
                $errors[] = 'Les compétences doivent être une liste.';
            } else {
                foreach ($data['skills'] as $index => $skill) {
                    $label = sprintf('La compétence #%d', $index + 1);
                    if (!is_array($skill)) {
                        $errors[] = sprintf('%s doit être un objet.', $label);
                        continue;
                    }
                    if (!isset($skill['name']) || !is_string($skill['name']) || !array_key_exists($skill['name'], self::SKILLS)) {
                        $errors[] = sprintf('%s a un nom inconnu.', $label);
                    }
                    if (isset($skill['level']) && (!is_int($skill['level']) || $skill['level'] < 0 || $skill['level'] > 10)) {
                        $errors[] = sprintf('%s a un niveau invalide (0 à 10).', $label);
                    }
                    if (isset($skill['notes']) && !is_string($skill['notes'])) {
                        $errors[] = sprintf('%s a des notes invalides.', $label);
                    }
                }
            }
        }

        if (isset($data['weapons'])) {
            if (!is_array($data['weapons'])) {
                $errors[] = 'Les armes doivent être une liste.';
            } else {
                foreach ($data['weapons'] as $index => $weapon) {
                    if (!is_array($weapon) || !isset($weapon['name']) || !is_string($weapon['name']) || '' === trim($weapon['name'])) {
                        $errors[] = sprintf('L’arme #%d doit avoir un nom.', $index + 1);
                        continue;
                    }
                    foreach (['damage', 'range', 'notes'] as $key) {
                        if (isset($weapon[$key]) && !is_string($weapon[$key])) {
                            $errors[] = sprintf('Le champ « %s » de l’arme « %s » doit être une chaîne.', $key, $weapon['name']);
                        }
                    }
                }
            }
        }

        if (isset($data['cyberware'])) {
            if (!is_array($data['cyberware'])) {
                $errors[] = 'Le cyberware doit être une liste.';
            } else {
                foreach ($data['cyberware'] as $index => $implant) {
                    if (!is_array($implant) || !isset($implant['name']) || !is_string($implant['name']) || '' === trim($implant['name'])) {
                        $errors[] = sprintf('Le cyberware #%d doit avoir un nom.', $index + 1);
                        continue;
                    }
                    if (isset($implant['humanity_cost']) && (!is_int($implant['humanity_cost']) || $implant['humanity_cost'] < 0)) {
                        $errors[] = sprintf('Le coût d’humanité de « %s » doit être un entier positif.', $implant['name']);
                    }
                    if (isset($implant['notes']) && !is_string($implant['notes'])) {
                        $errors[] = sprintf('Les notes de « %s » doivent être une chaîne.', $implant['name']);
                    }
                }
            }
        }

        return $errors;
    }

    /** @return list<array<string, mixed>> */
    public function collectAbilities(Character $character): array
    {
        $data = array_replace($this->getCharacterDefaults(), $character->getSystemData());
        $abilities = [];

        $role = is_string($data['role'] ?? null) ? $data['role'] : '';
        if (isset(self::ROLES[$role])) {
            $abilities[] = [
                'kind' => 'role_ability',
                'name' => self::ROLES[$role]['ability'],
                'description' => (string) ($data['role_ability_notes'] ?? '') ?: self::ROLES[$role]['description'],
                'source' => $role,
                'uses' => '',
                'used' => false,
            ];
        }

        $cyberware = is_array($data['cyberware'] ?? null) ? $data['cyberware'] : [];
        foreach ($cyberware as $implant) {
            if (!is_array($implant) || '' === trim((string) ($implant['name'] ?? ''))) {
                continue;
            }
            $abilities[] = [
                'kind' => 'cyberware',
                'name' => (string) $implant['name'],
                'description' => (string) ($implant['notes'] ?? ''),
                'source' => 'Cyberware',
                'humanity_cost' => (int) ($implant['humanity_cost'] ?? 0),
                'uses' => '',
                'used' => false,
            ];
        }

        return $abilities;
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return parent::toArray() + [
            'meta' => [
                'stats' => self::STATS,
                'roles' => self::ROLES,
                'skills' => self::SKILLS,
            ],
        ];
    }

    private function hpMax(int $body): int
    {
        return 10 + 5 * (int) ceil($body / 2);
    }
}
