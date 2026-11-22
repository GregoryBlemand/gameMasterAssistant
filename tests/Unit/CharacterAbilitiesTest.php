<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\Character;
use App\GameSystem\Dnd5eSystem;
use PHPUnit\Framework\TestCase;

/**
 * Données d'abilities D&D : normalisation et stockage des slots (T-FIX-04 / T-DND-UT-01).
 *
 * Les calculs de modificateurs, bonus de maîtrise, DD et jets restent frontend ;
 * le backend conserve les slots tels quels et collecte les capacités legacy.
 */
final class CharacterAbilitiesTest extends TestCase
{
    public function testSpellSlotsAreStoredWithoutBackendClamp(): void
    {
        $character = new Character();
        $slots = ['1' => ['max' => 3, 'used' => 5], '2' => ['max' => 0, 'used' => 0]];

        self::assertSame($slots, $character->setSpellSlots($slots)->getSpellSlots());
        self::assertSame([], $character->setSpellSlots(null)->getSpellSlots());
    }

    public function testAbilityListsAreAlwaysArrays(): void
    {
        $character = new Character();

        self::assertSame([], $character->setFeatures(null)->getFeatures());
        self::assertSame([], $character->setSpells(null)->getSpells());
        self::assertSame([['name' => 'Second souffle']], $character->setFeatures([['name' => 'Second souffle']])->getFeatures());
    }

    public function testCollectAbilitiesUsesLegacyFieldsRatherThanSpellSlots(): void
    {
        $character = (new Character())
            ->setCampaign((new Campaign())->setSystem('dnd5e'))
            ->setSpellSlots(['1' => ['max' => 3, 'used' => 1]])
            ->setFeatures([['name' => 'Second souffle', 'used' => 1]])
            ->setSpells([['name' => 'Light', 'level' => 0]]);

        $abilities = (new Dnd5eSystem())->collectAbilities($character);

        self::assertCount(2, $abilities);
        self::assertSame('feature', $abilities[0]['kind']);
        self::assertSame('Second souffle', $abilities[0]['name']);
        self::assertTrue($abilities[0]['used']);
        self::assertSame('spell', $abilities[1]['kind']);
        self::assertTrue($abilities[1]['prepared'], 'prepared vaut true sauf false explicite.');
        self::assertSame(0, $abilities[1]['spell_level']);
    }
}
