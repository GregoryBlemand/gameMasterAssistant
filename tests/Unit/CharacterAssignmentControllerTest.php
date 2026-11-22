<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\CharacterAssignmentController;
use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CharacterRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

/**
 * Attribution et libération des fiches par le maître de jeu (T-FIX-04 / T-PJ-UT-01).
 */
final class CharacterAssignmentControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testMissingCharacterReturnsNotFound(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn(null);
        $controller = $this->controller($characters, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user_id' => 2]), 12);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Personnage introuvable.'], $this->responseData($response));
    }

    public function testDeniedMasterIsRejectedBeforeAnyMutation(): void
    {
        $character = $this->character();
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer(false));

        $this->expectException(AccessDeniedException::class);

        $controller($this->jsonRequest(['user_id' => 2]), 12);
    }

    public function testCharacterWithoutCampaignIsRejected(): void
    {
        $character = new Character();
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user_id' => 2]), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame(['error' => 'Personnage sans campagne.'], $this->responseData($response));
    }

    public function testMissingUserIdIsRejected(): void
    {
        $character = $this->character();
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $controller = $this->controller($characters);
        $controller->setContainer($this->controllerContainer());

        $response = $controller(Request::create('/', 'POST', [], [], [], [], '{'), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame(['error' => 'Le champ user_id est requis.'], $this->responseData($response));
    }

    public function testAssigningAPlayerClearsTheProposalAndReturnsTheSummary(): void
    {
        $character = $this->character();
        $proposed = $this->controllerUser(2, 'ancien@example.test', 'Ancien');
        $player = $this->controllerUser(3, 'nouveau@example.test', 'Nouveau');
        $character->setProposedTo($proposed);
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturnCallback(
            static fn (int $id): ?User => 3 === $id ? $player : null
        );
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('hasMembership')->willReturn(true);
        $entityManager = $this->entityManagerFlushedOnce();
        $controller = $this->controller($characters, $users, $memberships, $entityManager);
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user' => '/api/users/3']), 12);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame([
            'id' => 12,
            'name' => 'Troll',
            'player_id' => 3,
            'player_display_name' => 'Nouveau',
            'proposed_to_id' => null,
        ], $this->responseData($response));
        self::assertSame($player, $character->getPlayer());
        self::assertNull($character->getProposedTo());
        self::assertTrue($character->isPlayerReassignmentAllowed());
    }

    public function testNullReleasesTheSheetWithoutLookingUpAUser(): void
    {
        $character = $this->character();
        $player = $this->controllerUser(3);
        $character->setPlayer($player)->setProposedTo($player);
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $users = $this->createMock(UserRepository::class);
        $users->expects($this->never())->method('find');
        $entityManager = $this->entityManagerFlushedOnce();
        $controller = $this->controller($characters, $users, entityManager: $entityManager);
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user_id' => null]), 12);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertNull($this->responseData($response)['player_id']);
        self::assertNull($this->responseData($response)['proposed_to_id']);
        self::assertNull($character->getPlayer());
        self::assertNull($character->getProposedTo());
    }

    public function testUnknownPlayerReturnsNotFound(): void
    {
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($this->character());
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn(null);
        $controller = $this->controller($characters, $users, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user_id' => 99]), 12);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Joueur introuvable.'], $this->responseData($response));
    }

    public function testNonMemberCannotBeAssigned(): void
    {
        $character = $this->character();
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('find')->willReturn($character);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($this->controllerUser(3));
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('hasMembership')->willReturn(false);
        $controller = $this->controller($characters, $users, $memberships, $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['user_id' => 3]), 12);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame(['error' => 'Ce joueur n’est pas membre de la campagne.'], $this->responseData($response));
        self::assertNull($character->getPlayer());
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
    ): CharacterAssignmentController {
        return new CharacterAssignmentController(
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

    private function entityManagerNeverFlushed(): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('flush');

        return $entityManager;
    }
}
