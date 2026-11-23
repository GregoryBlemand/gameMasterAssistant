<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Character;
use App\GameSystem\CatsSystem;
use App\GameSystem\CyberpunkSystem;
use App\GameSystem\Dnd5eSystem;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires des rulepacks D&D 5e, D&C et Cyberpunk (T-FIX-03).
 */
final class GameSystemsTest extends TestCase
{
    public function testDndIdentityDefaultsAndSchema(): void
    {
        $system = new Dnd5eSystem();

        self::assertSame('dnd5e', $system->getId());
        self::assertSame('Donjons & Dragons 5e', $system->getLabel());
        self::assertSame('D&D 5e', $system->getShortLabel());
        self::assertSame('🐉', $system->getIcon());
        self::assertSame([
            ['id' => 'feature', 'label' => 'Capacités'],
            ['id' => 'spell', 'label' => 'Sorts'],
        ], $system->getAbilityKinds());

        $defaults = $system->getCharacterDefaults();
        self::assertCount(14, $defaults);
        self::assertSame(1, $defaults['level']);
        self::assertSame(10, $defaults['str']);
        self::assertSame(10, $defaults['armor_class']);
        self::assertSame([], $defaults['spells']);

        $keys = array_column($system->getCharacterSchema(), 'key');
        self::assertSame(
            ['level', 'str', 'dex', 'con', 'int', 'wis', 'cha', 'armor_class', 'max_hp', 'current_hp'],
            $keys
        );
        self::assertSame(['key' => 'level', 'label' => 'Niveau', 'type' => 'integer', 'min' => 1, 'max' => 20, 'group' => 'Identité'], $system->getCharacterSchema()[0]);

        // Les données DnD restent dans les colonnes legacy : aucune validation de schéma.
        self::assertSame([], $system->validateCharacterData(['level' => -50, 'str' => 'x']));
    }

    public function testDndCollectAbilitiesFromLegacyFields(): void
    {
        $character = new Character();
        $character->setFeatures([
            ['name' => 'Second souffle', 'description' => 'Récupérer', 'uses' => 1, 'used' => true],
        ]);
        $character->setSpells([
            ['name' => 'Magic Missile', 'level' => 1, 'school' => 'Évocation', 'prepared' => false],
            ['name' => 'Light', 'prepared' => true],
            ['name' => 'Dark', 'prepared' => null],
        ]);

        $abilities = (new Dnd5eSystem())->collectAbilities($character);

        self::assertCount(4, $abilities);
        self::assertSame([
            'kind' => 'feature',
            'name' => 'Second souffle',
            'description' => 'Récupérer',
            'source' => '',
            'uses' => 1,
            'used' => true,
        ], $abilities[0]);
        self::assertSame('spell', $abilities[1]['kind']);
        self::assertSame(1, $abilities[1]['spell_level']);
        self::assertFalse($abilities[1]['prepared']);
        self::assertTrue($abilities[2]['prepared']);
        self::assertTrue($abilities[3]['prepared'], 'prepared vaut true sauf false explicite.');
        self::assertSame(0, $abilities[3]['spell_level']);
    }

    public function testCatsDefaultsSchemaAndMetadata(): void
    {
        $system = new CatsSystem();

        self::assertSame('cats', $system->getId());
        self::assertSame('Donjons & Chatons', $system->getLabel());
        self::assertSame('D&C', $system->getShortLabel());
        self::assertSame('🐱', $system->getIcon());
        self::assertSame(3, $system->getCharacterDefaults()['costaud']);
        self::assertSame(6, $system->getCharacterDefaults()['heart_current']);
        self::assertSame('Bouger son popotin', array_key_first(CatsSystem::TALENTS));
        self::assertCount(30, CatsSystem::CHILDHOODS);
        self::assertCount(6, CatsSystem::VOIES);

        $schema = $system->getCharacterSchema();
        self::assertCount(12, $schema);
        self::assertSame(['key' => 'costaud', 'label' => 'Costaud', 'type' => 'integer', 'min' => 1, 'max' => 5, 'group' => 'Qualités', 'description' => 'Force, rapidité et agilité.'], $schema[0]);
        self::assertSame('costaud + malin', $schema[3]['max_formula']);
        self::assertSame('mignon', $schema[4]['max_formula']);
        self::assertSame(array_keys(CatsSystem::TALENTS), $schema[8]['options']);
        self::assertSame(array_keys(CatsSystem::VOIES), $schema[9]['fields'][1]['options']);

        $array = $system->toArray();
        self::assertSame('cats', $array['id']);
        self::assertSame(CatsSystem::QUALITIES, $array['meta']['qualities']);
        self::assertSame(CatsSystem::TALENTS, $array['meta']['talents']);
        self::assertSame(CatsSystem::CHILDHOODS, $array['meta']['childhoods']);
        self::assertSame(CatsSystem::VOIES, $array['meta']['voies']);
    }

    public function testCatsValidationAcceptsEmptyAndValidData(): void
    {
        $system = new CatsSystem();

        self::assertSame([], $system->validateCharacterData([]));
        self::assertSame([], $system->validateCharacterData([
            'costaud' => 3,
            'malin' => 3,
            'mignon' => 3,
            'heart_current' => 6,
            'friendship_current' => 3,
            'childhood' => 'Miage',
            'talents' => ['Cuisiner'],
            'spells' => [['name' => 'Miaou', 'voie' => 'Tours', 'difficulty' => 2, 'used' => false]],
            'equipment' => [['name' => 'Ballon', 'qty' => 2]],
            'experience' => 10,
        ]));
    }

    public function testCatsValidationReportsQualityAndPointErrors(): void
    {
        $errors = (new CatsSystem())->validateCharacterData([
            'costaud' => 6,
            'malin' => 'x',
            'mignon' => 0,
            'heart_current' => 10,
            'friendship_current' => -1,
        ]);

        self::assertSame([
            'La qualité « Costaud » doit être un entier entre 1 et 5.',
            'La qualité « Malin » doit être un entier entre 1 et 5.',
            'La qualité « Mignon » doit être un entier entre 1 et 5.',
            'Les points de cœur doivent être un entier entre 0 et 9.',
            'Les points d’amitié doivent être un entier entre 0 et 0.',
        ], $errors, 'Une qualité hors bornes conserve sa valeur pour le calcul, une qualité non entière retombe sur son défaut.');
    }

    #[DataProvider('catsInvalidDataProvider')]
    public function testCatsValidationRejectsInvalidFields(array $data, string $expected): void
    {
        self::assertContains($expected, (new CatsSystem())->validateCharacterData($data));
    }

    public static function catsInvalidDataProvider(): iterable
    {
        yield 'enfance' => [['childhood' => 42], 'Le champ « childhood » doit être une chaîne de caractères.'];
        yield 'talents' => [['talents' => 'Cuisiner'], 'Les talents doivent être une liste.'];
        yield 'talent vide' => [['talents' => [7, '']], 'Chaque talent doit être un nom non vide.'];
        yield 'sorts' => [['spells' => 'x'], 'Les sorts doivent être une liste.'];
        yield 'sort' => [['spells' => ['x']], 'Le sort #1 doit être un objet.'];
        yield 'nom du sort' => [['spells' => [[]]], 'Le sort #1 doit avoir un nom.'];
        yield 'voie' => [['spells' => [['name' => 'X', 'voie' => 'Inconnue']]], 'Le sort #1 a une voie inconnue.'];
        yield 'qualité' => [['spells' => [['name' => 'X', 'quality' => 'x']]], 'Le sort #1 a une qualité inconnue.'];
        yield 'difficulté' => [['spells' => [['name' => 'X', 'difficulty' => 0]]], 'Le sort #1 a une difficulté invalide (1 à 4).'];
        yield 'utilisé' => [['spells' => [['name' => 'X', 'used' => 1]]], 'Le sort #1 a un indicateur « utilisé » invalide.'];
        yield 'objets' => [['equipment' => 'x'], 'Les objets importants doivent être une liste.'];
        yield 'objet' => [['equipment' => [['qty' => 1]]], 'L’objet important #1 doit avoir un nom.'];
        yield 'quantité' => [['equipment' => [['name' => 'Ballon', 'qty' => -1]]], 'La quantité de l’objet « Ballon » doit être un entier positif.'];
        yield 'expérience' => [['experience' => -1], 'L’expérience doit être un entier positif.'];
    }

    public function testCatsCollectAbilitiesMergesDefaultsAndDerivesQuality(): void
    {
        $character = new Character();
        $character->setSystemData([
            'talents' => ['Cuisiner', '', 42],
            'spells' => [
                ['name' => 'Sort valide', 'voie' => 'Ateliers', 'difficulty' => '3', 'used' => 1],
                ['name' => 'Sort sans voie', 'quality' => 'mignon'],
                ['voie' => 'Tours'],
                'invalide',
            ],
        ]);

        $abilities = (new CatsSystem())->collectAbilities($character);

        self::assertCount(3, $abilities);
        self::assertSame([
            'kind' => 'talent',
            'name' => 'Cuisiner',
            'description' => 'Préparation de repas à partir des ingrédients disponibles.',
            'source' => 'Talent',
            'uses' => '',
        ], $abilities[0]);
        self::assertSame(['kind' => 'spell', 'name' => 'Sort valide', 'description' => '', 'voie' => 'Ateliers', 'quality' => 'malin', 'difficulty' => 3, 'used' => true], $abilities[1]);
        self::assertSame(['kind' => 'spell', 'name' => 'Sort sans voie', 'description' => '', 'voie' => '', 'quality' => 'mignon', 'difficulty' => 1, 'used' => false], $abilities[2]);
    }

    public function testCyberpunkIdentityDefaultsSchemaAndMetadata(): void
    {
        $system = new CyberpunkSystem();

        self::assertSame('cyberpunk', $system->getId());
        self::assertSame('Cyberpunk RED', $system->getLabel());
        self::assertSame('Cyberpunk', $system->getShortLabel());
        self::assertSame('🌆', $system->getIcon());
        self::assertSame([['id' => 'role_ability', 'label' => 'Capacités de rôle'], ['id' => 'cyberware', 'label' => 'Cyberware']], $system->getAbilityKinds());

        $defaults = $system->getCharacterDefaults();
        self::assertCount(20, $defaults);
        self::assertSame(5, $defaults['int']);
        self::assertSame(25, $defaults['hp_current']);
        self::assertSame(50, $defaults['humanity_current']);
        self::assertSame(500, $defaults['eurobucks']);
        self::assertSame('Solo', $defaults['role']);

        $schema = $system->getCharacterSchema();
        self::assertSame('int', $schema[0]['key']);
        self::assertSame(10, $schema[3]['max']);
        self::assertSame('10 + 5 * ceil(body / 2)', $schema[10]['max_formula']);
        self::assertSame('emp * 10', $schema[11]['max_formula']);
        self::assertSame(array_keys(CyberpunkSystem::ROLES), $schema[15]['options']);
        self::assertSame(array_keys(CyberpunkSystem::SKILLS), $schema[17]['fields'][0]['options']);

        $array = $system->toArray();
        self::assertSame(CyberpunkSystem::STATS, $array['meta']['stats']);
        self::assertSame(CyberpunkSystem::ROLES, $array['meta']['roles']);
        self::assertSame(CyberpunkSystem::SKILLS, $array['meta']['skills']);
    }

    public function testCyberpunkValidationAcceptsEmptyAndValidData(): void
    {
        $system = new CyberpunkSystem();

        self::assertSame([], $system->validateCharacterData([]));
        self::assertSame([], $system->validateCharacterData([
            'body' => 10,
            'emp' => 8,
            'hp_current' => 35,
            'humanity_current' => 80,
            'armor' => 20,
            'eurobucks' => 0,
            'improvement_points' => 2,
            'role' => 'Solo',
            'role_ability_notes' => 'Notes',
            'skills' => [['name' => 'Corps à corps', 'level' => 4, 'notes' => '']],
            'weapons' => [['name' => 'Pistolet', 'damage' => '2d6', 'range' => '50 m', 'notes' => '']],
            'cyberware' => [['name' => 'Implant', 'humanity_cost' => 2, 'notes' => '']],
        ]));
    }

    public function testCyberpunkValidationComputesDynamicBounds(): void
    {
        $errors = (new CyberpunkSystem())->validateCharacterData([
            'body' => 'x',
            'emp' => 'x',
            'hp_current' => 30,
            'humanity_current' => 60,
        ]);

        self::assertSame([
            'La caractéristique « Corps » doit être un entier entre 1 et 10.',
            'La caractéristique « Empathie » doit être un entier entre 1 et 10.',
            'Les points de vie doivent être un entier entre 0 et 25.',
            'L’humanité doit être un entier entre 0 et 50.',
        ], $errors);

        self::assertSame([], (new CyberpunkSystem())->validateCharacterData([
            'body' => 1,
            'emp' => 10,
            'hp_current' => 15,
            'humanity_current' => 100,
        ]));
    }

    #[DataProvider('cyberpunkInvalidDataProvider')]
    public function testCyberpunkValidationRejectsInvalidFields(array $data, string $expected): void
    {
        self::assertContains($expected, (new CyberpunkSystem())->validateCharacterData($data));
    }

    public static function cyberpunkInvalidDataProvider(): iterable
    {
        yield 'armure' => [['armor' => 21], 'L’armure doit être un entier entre 0 et 20.'];
        yield 'eurobucks' => [['eurobucks' => -1], 'Le champ « eurobucks » doit être un entier positif.'];
        yield 'rôle' => [['role' => 'Inconnu'], 'Le rôle doit être l’un des rôles Cyberpunk RED proposés.'];
        yield 'notes de rôle' => [['role_ability_notes' => 42], 'La capacité de rôle doit être une chaîne de caractères.'];
        yield 'compétences' => [['skills' => 'x'], 'Les compétences doivent être une liste.'];
        yield 'compétence' => [['skills' => ['x']], 'La compétence #1 doit être un objet.'];
        yield 'nom de compétence' => [['skills' => [['name' => 'x']]], 'La compétence #1 a un nom inconnu.'];
        yield 'niveau' => [['skills' => [['name' => 'Corps à corps', 'level' => 11]]], 'La compétence #1 a un niveau invalide (0 à 10).'];
        yield 'notes de compétence' => [['skills' => [['name' => 'Corps à corps', 'notes' => 42]]], 'La compétence #1 a des notes invalides.'];
        yield 'armes' => [['weapons' => 'x'], 'Les armes doivent être une liste.'];
        yield 'arme' => [['weapons' => [['damage' => '2d6']]], 'L’arme #1 doit avoir un nom.'];
        yield 'dégâts' => [['weapons' => [['name' => 'Pistolet', 'damage' => 42]]], 'Le champ « damage » de l’arme « Pistolet » doit être une chaîne.'];
        yield 'cyberware' => [['cyberware' => 'x'], 'Le cyberware doit être une liste.'];
        yield 'implant' => [['cyberware' => [['humanity_cost' => 1]]], 'Le cyberware #1 doit avoir un nom.'];
        yield 'coût' => [['cyberware' => [['name' => 'Implant', 'humanity_cost' => -1]]], 'Le coût d’humanité de « Implant » doit être un entier positif.'];
        yield 'notes d’implant' => [['cyberware' => [['name' => 'Implant', 'notes' => 42]]], 'Les notes de « Implant » doivent être une chaîne.'];
    }

    public function testCyberpunkCollectAbilities(): void
    {
        $character = new Character();
        $character->setSystemData([
            'role' => 'Solo',
            'role_ability_notes' => '0',
            'cyberware' => [
                ['name' => 'Implant', 'notes' => 'Amélioration', 'humanity_cost' => '3'],
                ['name' => '', 'notes' => 'ignoré'],
                'invalide',
            ],
        ]);

        $abilities = (new CyberpunkSystem())->collectAbilities($character);

        self::assertCount(2, $abilities);
        self::assertSame([
            'kind' => 'role_ability',
            'name' => CyberpunkSystem::ROLES['Solo']['ability'],
            'description' => CyberpunkSystem::ROLES['Solo']['description'],
            'source' => 'Solo',
            'uses' => '',
            'used' => false,
        ], $abilities[0]);
        self::assertSame([
            'kind' => 'cyberware',
            'name' => 'Implant',
            'description' => 'Amélioration',
            'source' => 'Cyberware',
            'humanity_cost' => 3,
            'uses' => '',
            'used' => false,
        ], $abilities[1]);
    }

    public function testPartialDataDoesNotInjectCharacterDefaults(): void
    {
        $dnd = new Dnd5eSystem();
        self::assertSame([], $dnd->validatePartialData(['level' => 3, 'dex' => 14]));
        self::assertSame(
            ['Le niveau doit être un entier entre 1 et 20.', 'La caractéristique « dex » doit être un entier entre 1 et 30.'],
            $dnd->validatePartialData(['level' => 0, 'dex' => 99])
        );

        $cats = new CatsSystem();
        // Avec le validateur PJ, {costaud: 1} serait rejeté (cœur par défaut 6 > 4).
        self::assertSame([], $cats->validatePartialData(['costaud' => 1]));
        self::assertSame([], $cats->validatePartialData(['heart_current' => 12]));
        self::assertSame(
            ['La qualité « Costaud » doit être un entier entre 1 et 5.', 'Chaque talent doit être un nom non vide.'],
            $cats->validatePartialData(['costaud' => 9, 'talents' => [42]])
        );
        self::assertSame([], $cats->validateCharacterData([]));

        $cyberpunk = new CyberpunkSystem();
        // Avec le validateur PJ, {body: 4} serait rejeté (PV par défaut 25 > 20).
        self::assertSame([], $cyberpunk->validatePartialData(['body' => 4]));
        self::assertSame([], $cyberpunk->validatePartialData(['hp_current' => 999]));
        self::assertSame(
            ['La caractéristique « Réflexes » doit être un entier entre 1 et 10.', 'Le rôle doit être l’un des rôles Cyberpunk RED proposés.'],
            $cyberpunk->validatePartialData(['ref' => 42, 'role' => 'Inconnu'])
        );
        self::assertSame([], $cyberpunk->validateCharacterData([]));
    }
}
