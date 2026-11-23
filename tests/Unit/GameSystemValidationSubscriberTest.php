<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use ApiPlatform\Validator\Exception\ValidationException;
use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\Npc;
use App\EventSubscriber\GameSystemValidationSubscriber;
use App\GameSystem\CatsSystem;
use App\GameSystem\CyberpunkSystem;
use App\GameSystem\Dnd5eSystem;
use App\GameSystem\GameSystemInterface;
use App\GameSystem\GameSystemRegistry;
use App\Tests\Support\DoctrineEventArgsTrait;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Event\PreUpdateEventArgs;
use Doctrine\ORM\Events;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires du subscriber de validation des systèmes de jeu (T-FIX-03).
 */
final class GameSystemValidationSubscriberTest extends TestCase
{
    use DoctrineEventArgsTrait;

    public function testListenerAttributesCoverPersistAndUpdate(): void
    {
        $attributes = (new \ReflectionClass(GameSystemValidationSubscriber::class))->getAttributes(
            \Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener::class
        );

        self::assertCount(2, $attributes);
        self::assertSame(
            [Events::prePersist, Events::preUpdate],
            array_map(static fn (\ReflectionAttribute $attribute): string => $attribute->newInstance()->event, $attributes)
        );
    }

    public function testValidCampaignPassesPrePersist(): void
    {
        $this->subscriber()->prePersist($this->persistArgs(new Campaign()));

        $this->addToAssertionCount(1);
    }

    public function testUnknownCampaignSystemListsAvailableSystems(): void
    {
        $campaign = (new Campaign())->setSystem('inconnu');

        $exception = $this->catchValidation(fn () => $this->subscriber()->prePersist($this->persistArgs($campaign)));

        self::assertSame(422, $exception->getStatus());
        $this->assertViolations($exception, 'system', [
            'Système de jeu inconnu : « inconnu ». Systèmes disponibles : dnd5e, cats.',
        ]);
    }

    public function testUnrelatedEntitiesAreIgnored(): void
    {
        $subscriber = $this->subscriber();

        $subscriber->prePersist($this->persistArgs(new \stdClass()));
        $changeSet = [];
        $subscriber->preUpdate(new PreUpdateEventArgs(new \stdClass(), $this->createStub(EntityManagerInterface::class), $changeSet));

        $this->addToAssertionCount(1);
    }

    public function testSystemChangeIsRejectedWhenCharactersExist(): void
    {
        $campaign = new Campaign();
        $campaign->getCharacters()->add(new Character());
        $campaign->getCharacters()->add(new Character());
        $changeSet = ['system' => ['dnd5e', 'cats']];

        $exception = $this->catchValidation(fn () => $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($campaign, $this->createStub(EntityManagerInterface::class), $changeSet)
        ));

        $this->assertViolations($exception, 'system', [
            'Le système de jeu ne peut plus être modifié : 2 personnage(s) existent déjà dans cette campagne.',
        ]);
    }

    public function testSystemChangeIsAllowedWithoutCharacters(): void
    {
        $campaign = new Campaign();
        $changeSet = ['system' => ['dnd5e', 'cats']];

        $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($campaign, $this->createStub(EntityManagerInterface::class), $changeSet)
        );

        $this->addToAssertionCount(1);
    }

    public function testUnchangedSystemIsAllowedEvenWithCharacters(): void
    {
        $campaign = new Campaign();
        $campaign->getCharacters()->add(new Character());
        $changeSet = ['system' => ['dnd5e', 'dnd5e']];

        $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($campaign, $this->createStub(EntityManagerInterface::class), $changeSet)
        );

        $this->addToAssertionCount(1);
    }

    public function testCharacterWithoutCampaignIsRejected(): void
    {
        $exception = $this->catchValidation(fn () => $this->subscriber()->prePersist($this->persistArgs(new Character())));

        $this->assertViolations($exception, 'campaign', ['Le personnage doit être rattaché à une campagne.']);
    }

    public function testCharacterInUnknownCampaignSystemIsRejected(): void
    {
        $character = new Character();
        $character->setCampaign((new Campaign())->setSystem('inconnu'));

        $exception = $this->catchValidation(fn () => $this->subscriber()->prePersist($this->persistArgs($character)));

        $this->assertViolations($exception, 'system_data', ['Système de jeu inconnu : « inconnu ».']);
    }

    public function testCharacterDataIsValidatedByItsCampaignRulepack(): void
    {
        $character = new Character();
        $character->setCampaign((new Campaign())->setSystem('cats'));
        $character->setSystemData(['costaud' => 9, 'talents' => [42]]);

        $changeSet = ['name' => ['A', 'B']];
        $exception = $this->catchValidation(fn () => $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($character, $this->createStub(EntityManagerInterface::class), $changeSet)
        ));

        $this->assertViolations($exception, 'system_data', [
            'La qualité « Costaud » doit être un entier entre 1 et 5.',
            'Chaque talent doit être un nom non vide.',
        ]);
    }

    public function testValidCharacterDataPasses(): void
    {
        $character = new Character();
        $character->setCampaign(new Campaign());
        $character->setSystemData(['level' => 5]);

        $this->subscriber()->prePersist($this->persistArgs($character));

        $this->addToAssertionCount(1);
    }

    public function testNpcWithoutCampaignIsRejected(): void
    {
        $exception = $this->catchValidation(fn () => $this->subscriber()->prePersist($this->persistArgs(new Npc())));

        $this->assertViolations($exception, 'campaign', ['Le PNJ doit être rattaché à une campagne.']);
    }

    public function testNpcPartialSheetPassesEvenWithMissingDefaults(): void
    {
        $npc = (new Npc())->setName('Fixer');
        $npc->setCampaign((new Campaign())->setSystem('cyberpunk'));
        $npc->setSystemData(['body' => 4]);

        $this->subscriber(new CyberpunkSystem())->prePersist($this->persistArgs($npc));

        $this->addToAssertionCount(1);
    }

    public function testNpcSheetIsValidatedByItsCampaignRulepack(): void
    {
        $npc = (new Npc())->setName('Chat');
        $npc->setCampaign((new Campaign())->setSystem('cats'));
        $npc->setSystemData(['costaud' => 9, 'talents' => [42]]);
        $changeSet = ['name' => ['A', 'B']];

        $exception = $this->catchValidation(fn () => $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($npc, $this->createStub(EntityManagerInterface::class), $changeSet)
        ));

        $this->assertViolations($exception, 'system_data', [
            'La qualité « Costaud » doit être un entier entre 1 et 5.',
            'Chaque talent doit être un nom non vide.',
        ]);
    }

    public function testSystemChangeIsRejectedWhenAnNpcHasSheetData(): void
    {
        $campaign = (new Campaign())->setSystem('dnd5e');
        $npc = (new Npc())->setName('Aldric');
        $npc->setSystemData(['level' => 3]);
        $campaign->getNpcs()->add($npc);
        $changeSet = ['system' => ['dnd5e', 'cats']];

        $exception = $this->catchValidation(fn () => $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($campaign, $this->createStub(EntityManagerInterface::class), $changeSet)
        ));

        $this->assertViolations($exception, 'system', [
            'Le système de jeu ne peut plus être modifié : 1 PNJ ont des données système dans cette campagne.',
        ]);
    }

    public function testSystemChangeIsAllowedWithNpcsWithoutSheetData(): void
    {
        $campaign = (new Campaign())->setSystem('dnd5e');
        $campaign->getNpcs()->add((new Npc())->setName('Aldric'));
        $changeSet = ['system' => ['dnd5e', 'cats']];

        $this->subscriber()->preUpdate(
            new PreUpdateEventArgs($campaign, $this->createStub(EntityManagerInterface::class), $changeSet)
        );

        $this->addToAssertionCount(1);
    }

    private function subscriber(?GameSystemInterface $system = null): GameSystemValidationSubscriber
    {
        if (null !== $system) {
            return new GameSystemValidationSubscriber(new GameSystemRegistry([$system]));
        }
        return new GameSystemValidationSubscriber(new GameSystemRegistry([
            new Dnd5eSystem(),
            new CatsSystem(),
        ]));
    }


    private function catchValidation(callable $callback): ValidationException
    {
        try {
            $callback();
        } catch (ValidationException $exception) {
            return $exception;
        }

        self::fail('Une ValidationException était attendue.');
    }

    /** @param list<string> $messages */
    private function assertViolations(ValidationException $exception, string $propertyPath, array $messages): void
    {
        $violations = $exception->getConstraintViolationList();
        self::assertCount(\count($messages), $violations);

        $actual = [];
        foreach ($violations as $violation) {
            self::assertSame($propertyPath, $violation->getPropertyPath());
            self::assertSame($violation->getMessage(), $violation->getMessageTemplate());
            $actual[] = $violation->getMessage();
        }
        self::assertSame($messages, $actual);
        self::assertSame(implode("\n", array_map(
            static fn (string $message): string => "$propertyPath: $message",
            $messages
        )), $exception->getMessage());
    }
}
