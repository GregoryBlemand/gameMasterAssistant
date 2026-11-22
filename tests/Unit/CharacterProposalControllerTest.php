<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\CharacterProposalController;
use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CharacterRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

/**
 * Proposition, acceptation et refus d'une fiche par un joueur (T-FIX-04 / T-PJ-UT-01).
 */
final class CharacterProposalControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testMissingCharacterThrowsNotFound(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn(null);
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer());

        $this->expectException(NotFoundHttpException::class);
        $this->expectExceptionMessage('Personnage introuvable.');

        $controller->propose($this->jsonRequest(['user_id' => 3]), 12);
    }

    public function testDeniedMasterCannotPropose(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($this->character());
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer(false));

        $this->expectException(AccessDeniedException::class);

        $controller->propose($this->jsonRequest(['user_id' => 3]), 12);
    }

    public function testCharacterWithoutCampaignIsRejected(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn(new Character());
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->propose($this->jsonRequest(['user_id' => 3]), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame(['error' => 'Personnage sans campagne.'], $this->responseData($response));
    }

    public function testAssignedCharacterCannotBeProposed(): void
    {
        $character = $this->character()->setPlayer($this->controllerUser(4));
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->propose($this->jsonRequest(['user_id' => 3]), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame([
            'error' => 'Cette fiche est déjà attribuée. Libérez-la avant de la proposer.',
        ], $this->responseData($response));
    }

    public function testUnknownPlayerIsRejected(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($this->character());
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn(null);
        $controller = $this->controller($characters, $users);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->propose($this->jsonRequest(['user' => '/api/users/99']), 12);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Joueur introuvable.'], $this->responseData($response));
    }

    public function testCoMasterCannotBeProposedAsPlayer(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($this->character());
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($this->controllerUser(3));
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('roleFor')->willReturn(CampaignMembership::ROLE_GM);
        $controller = $this->controller($characters, $users, $memberships);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->propose($this->jsonRequest(['user_id' => 3]), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame([
            'error' => 'Ce joueur n’est pas un joueur de la campagne.',
        ], $this->responseData($response));
    }

    public function testProposeOnlySetsTheProposalAndReturnsTheSummary(): void
    {
        $character = $this->character();
        $player = $this->controllerUser(3, 'pj@example.test', 'PJ');
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($player);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('roleFor')->willReturn(CampaignMembership::ROLE_PLAYER);
        $controller = $this->controller($characters, $users, $memberships, $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->propose($this->jsonRequest(['user_id' => 3]), 12);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame([
            'id' => 12,
            'name' => 'Troll',
            'player_id' => null,
            'proposed_to_id' => 3,
            'user_id' => 3,
        ], $this->responseData($response));
        self::assertNull($character->getPlayer());
        self::assertSame($player, $character->getProposedTo());
    }

    public function testAcceptAssignsTheProposedPlayer(): void
    {
        $character = $this->character();
        $proposed = $this->controllerUser(3, 'pj@example.test', 'PJ');
        $character->setProposedTo($proposed);
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters, entityManager: $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept(12, $proposed);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame([
            'id' => 12,
            'name' => 'Troll',
            'player_id' => 3,
            'proposed_to_id' => null,
            'user_id' => 3,
        ], $this->responseData($response));
        self::assertSame($proposed, $character->getPlayer());
        self::assertNull($character->getProposedTo());
        self::assertTrue($character->isPlayerReassignmentAllowed());
    }

    public function testRefuseOnlyClearsTheProposal(): void
    {
        $character = $this->character();
        $proposed = $this->controllerUser(3, 'pj@example.test', 'PJ');
        $owner = $this->controllerUser(4, 'autre@example.test', 'Autre');
        $character->setPlayer($owner)->setProposedTo($proposed);
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters, entityManager: $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->refuse(12, $proposed);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame(3, $this->responseData($response)['user_id']);
        self::assertNull($character->getProposedTo());
        self::assertSame($owner, $character->getPlayer(), 'Un refus ne libère pas la fiche.');
        self::assertTrue($character->isPlayerReassignmentAllowed());
    }

    private function character(): Character
    {
        $character = (new Character())->setName('Troll')->setCampaign(new Campaign());
        $this->setEntityId($character, 12);

        return $character;
    }

    private function controller(
        CharacterRepository $characters,
        ?UserRepository $users = null,
        ?CampaignMembershipRepository $memberships = null,
        ?EntityManagerInterface $entityManager = null,
    ): CharacterProposalController {
        return new CharacterProposalController(
            $characters,
            $users ?? $this->createStub(UserRepository::class),
            $memberships ?? $this->createStub(CampaignMembershipRepository::class),
            $entityManager ?? $this->createStub(EntityManagerInterface::class),
        );
    }

    private function entityManagerFlushedOnce(): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('flush');

        return $entityManager;
    }
}
