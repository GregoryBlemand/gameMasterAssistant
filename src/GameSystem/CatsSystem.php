<?php

declare(strict_types=1);

namespace App\GameSystem;

use App\Entity\Character;

final class CatsSystem extends AbstractGameSystem
{
    public const QUALITIES = [
        'costaud' => [
            'label' => 'Costaud',
            'short' => 'COU',
            'description' => 'Force, rapidité et agilité.',
        ],
        'malin' => [
            'label' => 'Malin',
            'short' => 'MAL',
            'description' => 'Vigilance, réflexion et inventivité.',
        ],
        'mignon' => [
            'label' => 'Mignon',
            'short' => 'MIG',
            'description' => 'Charme, attention et diplomatie.',
        ],
    ];

    public const TALENTS = [
        'Bouger son popotin' => 'Maîtrise sportive des déplacements et des acrobaties.',
        'Bricoler des trucs et des machins' => 'Savoir-faire manuel appliqué aux objets et aux inventions.',
        'Connaître les lois et les légendes' => 'Culture générale nourrie par les récits et les enseignements des anciens.',
        'Connaître les pays et les peuples' => 'Connaissance du monde acquise sur les routes et dans les auberges.',
        'Convaincre et baratiner' => 'Talent des Chatons qui parlent avec aisance et assurance.',
        'Cueillir et chasser' => 'Savoir pratique pour trouver des ressources dans la nature.',
        'Cuisiner' => 'Préparation de repas à partir des ingrédients disponibles.',
        'Dessiner et peindre' => 'Observation et représentation du monde sur le papier.',
        'Faire de la musique' => 'Interprétation d’un vaste répertoire vocal et musical.',
        'Faire les poches' => 'Subtiliser de petits objets, par jeu ou pour les voler.',
        'Feuler et menacer' => 'Effrayer un adversaire par des gestes et des paroles, sans le toucher.',
        'Griffer' => 'Combattre avec ses griffes ou une arme, au risque de blesser ou de tuer.',
        'Herboriser' => 'Connaître les usages de plantes et de pierres inhabituelles.',
        'Lire, écrire et compter' => 'Savoir lire, écrire et compter avec aisance.',
        'Lire le ciel et les étoiles' => 'Observer le ciel pour s’orienter, prévoir le temps et répondre à certaines questions.',
        'Observer et fouiller' => 'Examiner son environnement avec attention en utilisant tous ses sens.',
        'Rester calme et impassible' => 'Supporter la douleur et la pression sans montrer de faiblesse.',
        'S’occuper des bêtes' => 'Prendre soin des bêtes, les dresser et utiliser leurs capacités.',
        'Se cacher dans les ombres' => 'Échapper aux regards en restant immobile ou dans l’ombre.',
        'Se déplacer en silence' => 'Se déplacer sans bruit et sans se faire remarquer.',
        'Séduire et charmer' => 'Charmer avec des caresses et des ronrons.',
        'Soigner blessures et maladies' => 'Donner des soins avec des remèdes simples et des points de suture.',
        'Trouver son chemin' => 'S’orienter dans la nature et lire les traces.',
        'Trouver une information' => 'S’orienter en ville, y faire de bonnes affaires et obtenir des renseignements.',
    ];

    public const VOIES = [
        'Tours' => 'costaud',
        "Grand'salles" => 'costaud',
        'Ateliers' => 'malin',
        'Champs' => 'malin',
        'Villes' => 'mignon',
        'Caravanes' => 'mignon',
    ];

    public const CHILDHOODS = [
        'Jeune noble',
        'Chaton de la campagne',
        'Chaton marchand',
        'Enfant de soldat',
        'Chapprenti',
        'Chaton abandonné',
        'Miage',
        'Chaton-Huant',
        'Loup-miaou',
        'Miaoumie',
        'Chat-teigne',
        'Chaton du futur',
        'Chiot',
        'Moinillon',
        'Raton',
        'Ourson',
        'Poisson-Chaton',
        'Choupisson',
        'Moussaillon',
        'Pigeonneau',
        'Tortillon',
        'Lapereau de Garanne',
        'Binturong',
        'Chaton Robot',
        'Musicien',
        'Chamane',
        'Chagrine',
        'Ornithon',
        'Écureuillon',
        'Chaltimbanque',
    ];

    public function getId(): string
    {
        return 'cats';
    }

    public function getLabel(): string
    {
        return 'Donjons & Chatons';
    }

    public function getShortLabel(): string
    {
        return 'D&C';
    }

    public function getDescription(): string
    {
        return 'Aventures félines au Royaume des Chats : système 3D6, qualités Costaud/Malin/Mignon, points de cœur et d’amitié, talents et miagie.';
    }

    public function getIcon(): string
    {
        return '🐱';
    }

    /** @return list<array{id: string, label: string}> */
    public function getAbilityKinds(): array
    {
        return [
            ['id' => 'talent', 'label' => 'Talents'],
            ['id' => 'spell', 'label' => 'Sorts de miagie'],
        ];
    }

    /** @return array<string, mixed> */
    public function getCharacterDefaults(): array
    {
        return [
            'costaud' => 3,
            'malin' => 3,
            'mignon' => 3,
            'heart_current' => 6,
            'friendship_current' => 3,
            'childhood' => '',
            'gift' => '',
            'trait' => '',
            'talents' => [],
            'spells' => [],
            'equipment' => [],
            'experience' => 0,
        ];
    }

    /** @return list<array<string, mixed>> */
    public function getCharacterSchema(): array
    {
        $schema = [];

        foreach (self::QUALITIES as $key => $quality) {
            $schema[] = [
                'key' => $key,
                'label' => $quality['label'],
                'type' => 'integer',
                'min' => 1,
                'max' => 5,
                'group' => 'Qualités',
                'description' => $quality['description'],
            ];
        }

        $schema[] = [
            'key' => 'heart_current',
            'label' => 'Points de cœur actuels',
            'type' => 'integer',
            'min' => 0,
            'max_formula' => 'costaud + malin',
            'group' => 'Points',
        ];
        $schema[] = [
            'key' => 'friendship_current',
            'label' => 'Points d’amitié actuels',
            'type' => 'integer',
            'min' => 0,
            'max_formula' => 'mignon',
            'group' => 'Points',
        ];
        $schema[] = [
            'key' => 'childhood',
            'label' => 'Enfance',
            'type' => 'select',
            'options' => self::CHILDHOODS,
            'group' => 'Identité',
        ];
        $schema[] = ['key' => 'gift', 'label' => 'Don', 'type' => 'text', 'group' => 'Identité'];
        $schema[] = ['key' => 'trait', 'label' => 'Trait de caractère', 'type' => 'text', 'group' => 'Identité'];
        $schema[] = [
            'key' => 'talents',
            'label' => 'Talents',
            'type' => 'multi_select',
            'options' => array_keys(self::TALENTS),
            'group' => 'Talents',
        ];
        $schema[] = [
            'key' => 'spells',
            'label' => 'Sorts de miagie',
            'type' => 'collection',
            'group' => 'Miagie',
            'fields' => [
                ['key' => 'name', 'label' => 'Nom', 'type' => 'text'],
                ['key' => 'voie', 'label' => 'Voie', 'type' => 'select', 'options' => array_keys(self::VOIES)],
                ['key' => 'difficulty', 'label' => 'Difficulté', 'type' => 'integer', 'min' => 1, 'max' => 4],
                ['key' => 'description', 'label' => 'Description', 'type' => 'text'],
                ['key' => 'used', 'label' => 'Utilisé', 'type' => 'boolean'],
            ],
        ];
        $schema[] = [
            'key' => 'equipment',
            'label' => 'Objets importants',
            'type' => 'collection',
            'group' => 'Équipement',
            'fields' => [
                ['key' => 'name', 'label' => 'Objet', 'type' => 'text'],
                ['key' => 'qty', 'label' => 'Quantité', 'type' => 'integer', 'min' => 0],
                ['key' => 'notes', 'label' => 'Notes', 'type' => 'text'],
            ],
        ];
        $schema[] = ['key' => 'experience', 'label' => 'Expérience', 'type' => 'integer', 'min' => 0, 'group' => 'Progression'];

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
        // Les valeurs par défaut servent uniquement de repli pour les formules
        // de bornes ; en mode partiel elles ne sont jamais validées ni exposées.
        $qualities = array_intersect_key($defaults, array_flip(array_keys(self::QUALITIES)));

        foreach (array_keys(self::QUALITIES) as $key) {
            if ($partial && !\array_key_exists($key, $data)) {
                continue;
            }

            $value = $data[$key] ?? $defaults[$key];
            if (!is_int($value) || $value < 1 || $value > 5) {
                $errors[] = sprintf('La qualité « %s » doit être un entier entre 1 et 5.', self::QUALITIES[$key]['label']);
            }
            $qualities[$key] = is_int($value) ? $value : (int) $defaults[$key];
        }

        $heartMax = $qualities['costaud'] + $qualities['malin'];
        $friendshipMax = $qualities['mignon'];
        // En mode partiel, une borne haute dépendant de qualités absentes n'est pas contrôlée.
        $heartMaxKnown = !$partial || (\array_key_exists('costaud', $data) && \array_key_exists('malin', $data));
        $friendshipMaxKnown = !$partial || \array_key_exists('mignon', $data);

        if (!$partial || \array_key_exists('heart_current', $data)) {
            $heart = $data['heart_current'] ?? $defaults['heart_current'];
            if (!is_int($heart) || $heart < 0 || ($heartMaxKnown && $heart > $heartMax)) {
                $errors[] = sprintf('Les points de cœur doivent être un entier entre 0 et %d.', $heartMax);
            }
        }

        if (!$partial || \array_key_exists('friendship_current', $data)) {
            $friendship = $data['friendship_current'] ?? $defaults['friendship_current'];
            if (!is_int($friendship) || $friendship < 0 || ($friendshipMaxKnown && $friendship > $friendshipMax)) {
                $errors[] = sprintf('Les points d’amitié doivent être un entier entre 0 et %d.', $friendshipMax);
            }
        }

        foreach (['childhood', 'gift', 'trait'] as $key) {
            if (isset($data[$key]) && !is_string($data[$key])) {
                $errors[] = sprintf('Le champ « %s » doit être une chaîne de caractères.', $key);
            }
        }

        if (isset($data['talents'])) {
            if (!is_array($data['talents'])) {
                $errors[] = 'Les talents doivent être une liste.';
            } else {
                foreach ($data['talents'] as $talent) {
                    if (!is_string($talent) || '' === trim($talent)) {
                        $errors[] = 'Chaque talent doit être un nom non vide.';
                        break;
                    }
                }
            }
        }

        if (isset($data['spells'])) {
            if (!is_array($data['spells'])) {
                $errors[] = 'Les sorts doivent être une liste.';
            } else {
                foreach ($data['spells'] as $index => $spell) {
                    $label = sprintf('Le sort #%d', $index + 1);
                    if (!is_array($spell)) {
                        $errors[] = sprintf('%s doit être un objet.', $label);
                        continue;
                    }
                    if (!isset($spell['name']) || !is_string($spell['name']) || '' === trim($spell['name'])) {
                        $errors[] = sprintf('%s doit avoir un nom.', $label);
                    }
                    if (isset($spell['voie']) && !array_key_exists($spell['voie'], self::VOIES)) {
                        $errors[] = sprintf('%s a une voie inconnue.', $label);
                    }
                    if (isset($spell['quality']) && !array_key_exists($spell['quality'], self::QUALITIES)) {
                        $errors[] = sprintf('%s a une qualité inconnue.', $label);
                    }
                    if (isset($spell['difficulty']) && (!is_int($spell['difficulty']) || $spell['difficulty'] < 1 || $spell['difficulty'] > 4)) {
                        $errors[] = sprintf('%s a une difficulté invalide (1 à 4).', $label);
                    }
                    if (isset($spell['used']) && !is_bool($spell['used'])) {
                        $errors[] = sprintf('%s a un indicateur « utilisé » invalide.', $label);
                    }
                }
            }
        }

        if (isset($data['equipment'])) {
            if (!is_array($data['equipment'])) {
                $errors[] = 'Les objets importants doivent être une liste.';
            } else {
                foreach ($data['equipment'] as $index => $item) {
                    if (!is_array($item) || !isset($item['name']) || !is_string($item['name']) || '' === trim($item['name'])) {
                        $errors[] = sprintf('L’objet important #%d doit avoir un nom.', $index + 1);
                        continue;
                    }
                    if (isset($item['qty']) && (!is_int($item['qty']) || $item['qty'] < 0)) {
                        $errors[] = sprintf('La quantité de l’objet « %s » doit être un entier positif.', $item['name']);
                    }
                }
            }
        }

        if (isset($data['experience']) && (!is_int($data['experience']) || $data['experience'] < 0)) {
            $errors[] = 'L’expérience doit être un entier positif.';
        }

        return $errors;
    }

    /** @return list<array<string, mixed>> */
    public function collectAbilities(Character $character): array
    {
        $data = array_replace($this->getCharacterDefaults(), $character->getSystemData());
        $abilities = [];

        $talents = is_array($data['talents'] ?? null) ? $data['talents'] : [];
        foreach ($talents as $talent) {
            if (!is_string($talent) || '' === trim($talent)) {
                continue;
            }
            $abilities[] = [
                'kind' => 'talent',
                'name' => $talent,
                'description' => self::TALENTS[$talent] ?? '',
                'source' => 'Talent',
                'uses' => '',
            ];
        }

        $spells = is_array($data['spells'] ?? null) ? $data['spells'] : [];
        foreach ($spells as $spell) {
            if (!is_array($spell) || '' === trim((string) ($spell['name'] ?? ''))) {
                continue;
            }
            $voie = (string) ($spell['voie'] ?? '');
            $abilities[] = [
                'kind' => 'spell',
                'name' => (string) $spell['name'],
                'description' => (string) ($spell['description'] ?? ''),
                'voie' => $voie,
                'quality' => (string) ($spell['quality'] ?? (self::VOIES[$voie] ?? '')),
                'difficulty' => (int) ($spell['difficulty'] ?? 1),
                'used' => (bool) ($spell['used'] ?? false),
            ];
        }

        return $abilities;
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return parent::toArray() + [
            'meta' => [
                'qualities' => self::QUALITIES,
                'talents' => self::TALENTS,
                'childhoods' => self::CHILDHOODS,
                'voies' => self::VOIES,
            ],
        ];
    }
}
