<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\User;
use App\EventSubscriber\SecurityEntitySubscriber;
use App\Repository\CampaignMembershipRepository;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Event\PreUpdateEventArgs;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

/**
 * Tests unitaires des protections d'entités (T-FIX-03 / T-AUTHZ-UT-02).
 */
final class SecurityEntitySubscriberTest extends TestCase
{
    use EntityIdsTrait;

    public function testNewCampaignGetsItsCreatorAsOwnerAndGameMasterMembership(): void
    {
        $creator = $this->user(1);
        $campaign = new Campaign();
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist')->with($this->callback(
            static fn (object $membership): bool => $membership instanceof CampaignMembership
                && $membership->getCampaign() === $campaign
                && $membership->getUser() === $creator
                && $membership->isGameMaster()
        ));

        $this->subscriber($creator)->prePersist(new PrePersistEventArgs($campaign, $entityManager));

        self::assertSame($creator, $campaign->getOwner());
    }

    public function testCampaignWithAnOwnerAlsoGetsTheGameMasterMembership(): void
    {
        $owner = $this->user(1);
        $campaign = (new Campaign())->setOwner($owner);
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist');

        $this->subscriber(null)->prePersist(new PrePersistEventArgs($campaign, $entityManager));

        self::assertSame($owner, $campaign->getOwner());
    }

    public function testCampaignWithoutOwnerAndWithoutTokenPersistsNothing(): void
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('persist');

        $this->subscriber(null)->prePersist(new PrePersistEventArgs(new Campaign(), $entityManager));

        $this->addToAssertionCount(1);
    }

    public function testPlayerCreatingACharacterIsForcedAsOwnerAndMjNotesAreCleared(): void
    {
        $player = $this->user(2);
        $campaign = (new Campaign())->setOwner($this->user(1));
        $character = (new Character())
            ->setCampaign($campaign)
            ->setPlayer($this->user(3))
            ->setProposedTo($player)
            ->setNotes('secret MJ');
        $memberships = $this->repository(false, true);

        (new SecurityEntitySubscriber($this->tokenStorage($player), $memberships))
            ->prePersist($this->persistArgs($character));

        self::assertSame($player, $character->getPlayer());
        self::assertNull($character->getProposedTo());
        self::assertSame('', $character->getNotes());
    }

    public function testOutsiderCannotCreateACharacter(): void
    {
        $outsider = $this->user(4);
        $character = (new Character())->setCampaign(new Campaign());

        $this->expectException(AccessDeniedException::class);
        $this->expectExceptionMessage('Vous n’êtes pas membre de cette campagne.');

        $this->subscriber($outsider, false, false)->prePersist($this->persistArgs($character));
    }

    public function testGameMasterCanCreateACharacterWithoutBeingForcedAsPlayer(): void
    {
        $gm = $this->user(5);
        $other = $this->user(6);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($other)->setNotes('secret MJ');

        $this->subscriber($gm, true)->prePersist($this->persistArgs($character));

        self::assertSame($other, $character->getPlayer());
        self::assertSame('secret MJ', $character->getNotes());
    }

    public function testAnonymousAndCampaignLessCharactersAreIgnoredOnCreate(): void
    {
        $character = new Character();

        $this->subscriber(null)->prePersist($this->persistArgs($character));
        $this->subscriber($this->user(7))->prePersist($this->persistArgs($character));

        $this->addToAssertionCount(1);
    }

    public function testGameMasterBypassesAllUpdateGuards(): void
    {
        $gm = $this->user(8);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($this->user(9));
        $changeSet = ['notes' => ['a', 'b'], 'player' => ['x', 'y']];

        $this->subscriber($gm, true)->preUpdate($this->updateArgs($character, $changeSet));

        $this->addToAssertionCount(1);
    }

    public function testReassignmentFlagIsConsumedAndBypassesGuards(): void
    {
        $player = $this->user(10);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($player);
        $character->allowPlayerReassignment();
        $changeSet = ['player' => ['x', 'y']];

        $this->subscriber($player)->preUpdate($this->updateArgs($character, $changeSet));

        self::assertFalse($character->isPlayerReassignmentAllowed());
    }

    public function testPlayerCannotModifyAnotherSheet(): void
    {
        $player = $this->user(11);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($this->user(12));

        $this->expectException(AccessDeniedException::class);
        $this->expectExceptionMessage('Vous ne pouvez pas modifier cette fiche.');

        $this->subscriber($player)->preUpdate($this->updateArgs($character, ['name' => ['A', 'B']]));
    }

    #[DataProvider('forbiddenChangeSetProvider')]
    public function testForbiddenChangesAreRejectedForPlayers(array $changeSet, string $message): void
    {
        $player = $this->user(13);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($player);

        $this->expectException(AccessDeniedException::class);
        $this->expectExceptionMessage($message);

        $this->subscriber($player)->preUpdate($this->updateArgs($character, $changeSet));
    }

    public static function forbiddenChangeSetProvider(): iterable
    {
        foreach (['campaign', 'player', 'proposedTo'] as $field) {
            yield $field => [[$field => ['a', 'b']], 'Vous ne pouvez pas réassigner cette fiche.'];
        }
        yield 'notes' => [['notes' => ['a', 'b']], 'Les notes du maître de jeu ne sont pas modifiables par les joueurs.'];
        yield 'spells' => [['spells' => [
            [['name' => 'Boule de feu', 'used' => true]],
            [['name' => 'Boule de feu', 'used' => false]],
        ]], 'Seul le maître du jeu peut recharger les sorts et capacités.'];
        yield 'features' => [['features' => [
            [['name' => 'Second souffle', 'used' => 1]],
            [['name' => 'Second souffle', 'used' => 0]],
        ]], 'Seul le maître du jeu peut recharger les sorts et capacités.'];
        yield 'systemData' => [['systemData' => [
            ['spells' => [['name' => 'Sort', 'used' => true]]],
            ['spells' => [['name' => 'Sort', 'used' => false]]],
        ]], 'Seul le maître du jeu peut recharger les sorts et capacités.'];
    }

    public function testPlayerCanMarkAnAbilityAsUsed(): void
    {
        $player = $this->user(14);
        $character = (new Character())->setCampaign(new Campaign())->setPlayer($player);
        $changeSet = ['spells' => [
            [['name' => 'Boule de feu', 'used' => false]],
            [['name' => 'Boule de feu', 'used' => true]],
        ]];

        $this->subscriber($player)->preUpdate($this->updateArgs($character, $changeSet));

        $this->addToAssertionCount(1);
    }

    public function testOtherEntitiesAndAnonymousUpdatesAreIgnored(): void
    {
        $changeSet = ['notes' => ['a', 'b']];

        $this->subscriber($this->user(15))->preUpdate($this->updateArgs(new Campaign(), $changeSet));
        $this->subscriber(null)->preUpdate($this->updateArgs(new Character(), $changeSet));

        $this->addToAssertionCount(1);
    }

    private function subscriber(?User $user, ?bool $isGameMaster = null, bool $hasMembership = true): SecurityEntitySubscriber
    {
        return new SecurityEntitySubscriber(
            $this->tokenStorage($user),
            $this->repository($isGameMaster ?? false, $hasMembership)
        );
    }

    private function repository(bool $isGameMaster, bool $hasMembership): CampaignMembershipRepository
    {
        return new class($isGameMaster, $hasMembership) extends CampaignMembershipRepository {
            public function __construct(
                private readonly bool $gameMaster,
                private readonly bool $member,
            ) {
            }

            public function isGameMaster(Campaign $campaign, User $user): bool
            {
                return $this->gameMaster;
            }

            public function hasMembership(Campaign $campaign, User $user): bool
            {
                return $this->member;
            }
        };
    }

    private function tokenStorage(?User $user): TokenStorageInterface
    {
        $storage = $this->createStub(TokenStorageInterface::class);
        if (null === $user) {
            $storage->method('getToken')->willReturn(null);

            return $storage;
        }

        $token = $this->createStub(TokenInterface::class);
        $token->method('getUser')->willReturn($user);
        $storage->method('getToken')->willReturn($token);

        return $storage;
    }

    private function persistArgs(object $entity): PrePersistEventArgs
    {
        return new PrePersistEventArgs($entity, $this->createStub(EntityManagerInterface::class));
    }

    /** @param array<string, array{mixed, mixed}> $changeSet */
    private function updateArgs(object $entity, array $changeSet): PreUpdateEventArgs
    {
        return new PreUpdateEventArgs($entity, $this->createStub(EntityManagerInterface::class), $changeSet);
    }

    private function user(int $id): User
    {
        $user = new User();
        $this->setEntityId($user, $id);

        return $user;
    }
}
