<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\GameSystem\AbstractGameSystem;
use App\GameSystem\GameSystemInterface;
use App\GameSystem\GameSystemRegistry;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires du registre des systèmes de jeu (T-FIX-03).
 */
final class GameSystemRegistryTest extends TestCase
{
    public function testEmptyRegistryIsRejected(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessageIsOrContains('Aucun système de jeu n’est enregistré.');

        new GameSystemRegistry([]);
    }

    public function testDnd5eIsTheDefaultWhenRegistered(): void
    {
        $registry = new GameSystemRegistry([
            $cats = $this->system('cats', 'Donjons & Chatons'),
            $dnd = $this->system('dnd5e', 'Donjons & Dragons 5e'),
        ]);

        self::assertSame('dnd5e', $registry->getDefaultId());
        self::assertSame($dnd, $registry->getDefault());
        self::assertTrue($registry->has('cats'));
        self::assertFalse($registry->has('inconnu'));
        self::assertSame($cats, $registry->get('cats'));
    }

    public function testFirstSystemBecomesTheDefaultWithoutDnd5e(): void
    {
        $registry = new GameSystemRegistry([
            $cats = $this->system('cats', 'Donjons & Chatons'),
            $this->system('cyberpunk', 'Cyberpunk RED'),
        ]);

        self::assertSame('cats', $registry->getDefaultId());
        self::assertSame($cats, $registry->getDefault());
    }

    public function testUnknownSystemIsRejected(): void
    {
        $registry = new GameSystemRegistry([$this->system('dnd5e', 'Donjons & Dragons 5e')]);

        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessageIsOrContains('Système de jeu inconnu : « inconnu ».');

        $registry->get('inconnu');
    }

    public function testIdsKeepInsertionOrderWhileAllPutsTheDefaultFirst(): void
    {
        $registry = new GameSystemRegistry([
            $cyberpunk = $this->system('cyberpunk', 'Cyberpunk RED'),
            $cats = $this->system('cats', 'Donjons & Chatons'),
            $dnd = $this->system('dnd5e', 'Donjons & Dragons 5e'),
        ]);

        self::assertSame(['cyberpunk', 'cats', 'dnd5e'], $registry->ids());
        self::assertSame(['dnd5e' => $dnd, 'cats' => $cats, 'cyberpunk' => $cyberpunk], $registry->all());
    }

    public function testDuplicateIdentifiersAreOverwrittenByTheLastSystem(): void
    {
        $registry = new GameSystemRegistry([
            $this->system('dnd5e', 'Premier'),
            $last = $this->system('dnd5e', 'Dernier'),
        ]);

        self::assertSame($last, $registry->get('dnd5e'));
        self::assertSame(['dnd5e'], $registry->ids());
    }

    private function system(string $id, string $label): GameSystemInterface
    {
        return new class($id, $label) extends AbstractGameSystem {
            public function __construct(private string $id, private string $label)
            {
            }

            public function getId(): string
            {
                return $this->id;
            }

            public function getLabel(): string
            {
                return $this->label;
            }
        };
    }
}
