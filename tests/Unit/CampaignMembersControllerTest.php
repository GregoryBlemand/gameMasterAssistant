<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\CampaignMembersController;
use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use App\Repository\CharacterRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

/**
 * Gestion des membres et effets de bord sur les fiches (T-FIX-04 / T-MEM-UT-01).
 */
final class CampaignMembersControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testListRequiresAnExistingCampaign(): void
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn(null);
        $controller = $this->controller($campaigns);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->list(1);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Campagne introuvable.'], $this->responseData($response));
    }

    public function testDeniedUserCannotListMembers(): void
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($this->campaign());
        $controller = $this->controller($campaigns);
        $controller->setContainer($this->controllerContainer(false));

        $this->expectException(AccessDeniedException::class);

        $controller->list(1);
    }

    public function testOwnerComesFirstAndDuplicatesAreIgnored(): void
    {
        $owner = $this->controllerUser(1, 'mj@example.test', 'MJ');
        $coGm = $this->controllerUser(2, 'co@example.test', 'Co-MJ');
        $player = $this->controllerUser(3, 'pj@example.test', 'PJ');
        $campaign = $this->campaign()->setOwner($owner);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findByCampaign')->willReturn([
            new CampaignMembership($campaign, $owner, CampaignMembership::ROLE_GM),
            new CampaignMembership($campaign, $coGm, CampaignMembership::ROLE_GM),
            new CampaignMembership($campaign, $player, CampaignMembership::ROLE_PLAYER),
        ]);
        $controller = $this->controller($campaigns, $memberships);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->list(1);

        self::assertSame([
            ['id' => 1, 'display_name' => 'MJ', 'email' => 'mj@example.test', 'role' => 'gm', 'is_owner' => true],
            ['id' => 2, 'display_name' => 'Co-MJ', 'email' => 'co@example.test', 'role' => 'gm', 'is_owner' => false],
            ['id' => 3, 'display_name' => 'PJ', 'email' => 'pj@example.test', 'role' => 'player', 'is_owner' => false],
        ], $this->responseData($response));
    }

    public function testOwnerRoleCannotBeChanged(): void
    {
        $owner = $this->controllerUser(1);
        $campaign = $this->campaign()->setOwner($owner);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $controller = $this->controller($campaigns, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->updateRole($this->jsonRequest(['role' => 'player']), 1, 1);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame([
            'error' => 'Le propriétaire de la campagne ne peut pas changer de rôle.',
        ], $this->responseData($response));
    }

    public function testUnknownMemberCannotBeUpdated(): void
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($this->campaign());
        $controller = $this->controller($campaigns, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->updateRole($this->jsonRequest(['role' => 'gm']), 1, 99);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Membre introuvable.'], $this->responseData($response));
    }

    public function testInvalidRoleIsRejected(): void
    {
        $user = $this->controllerUser(2);
        $campaign = $this->campaign();
        $membership = new CampaignMembership($campaign, $user);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($user);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findFor')->willReturn($membership);
        $controller = $this->controller($campaigns, $memberships, $users, $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->updateRole($this->jsonRequest(['role' => 'admin']), 1, 2);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame([
            'error' => 'Le rôle doit valoir « gm » ou « player ».',
        ], $this->responseData($response));
        self::assertSame(CampaignMembership::ROLE_PLAYER, $membership->getRole());
    }

    public function testRoleIsUpdatedAndFlushed(): void
    {
        $user = $this->controllerUser(2, 'co@example.test', 'Co-MJ');
        $campaign = $this->campaign();
        $membership = new CampaignMembership($campaign, $user);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($user);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findFor')->willReturn($membership);
        $controller = $this->controller($campaigns, $memberships, $users, $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->updateRole($this->jsonRequest(['role' => 'gm']), 1, 2);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame([
            'id' => 2,
            'display_name' => 'Co-MJ',
            'email' => 'co@example.test',
            'role' => 'gm',
            'is_owner' => false,
        ], $this->responseData($response));
        self::assertSame(CampaignMembership::ROLE_GM, $membership->getRole());
    }

    public function testOwnerCannotBeRemoved(): void
    {
        $owner = $this->controllerUser(1);
        $campaign = $this->campaign()->setOwner($owner);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $controller = $this->controller($campaigns, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->remove(1, 1);

        self::assertSame(Response::HTTP_UNPROCESSABLE_ENTITY, $response->getStatusCode());
        self::assertSame([
            'error' => 'Le propriétaire de la campagne ne peut pas être retiré.',
        ], $this->responseData($response));
    }

    public function testRemovingAMemberReleasesTheirCharactersAndProposals(): void
    {
        $campaign = $this->campaign();
        $user = $this->controllerUser(2);
        $membership = new CampaignMembership($campaign, $user);
        $owned = (new Character())->setName('Possédée')->setPlayer($user);
        $proposed = (new Character())->setName('Proposée')->setProposedTo($user);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $users = $this->createStub(UserRepository::class);
        $users->method('find')->willReturn($user);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findFor')->willReturn($membership);
        $characters = $this->createStub(CharacterRepository::class);
        $characters->method('findBy')->willReturnCallback(
            static fn (array $criteria): array => isset($criteria['player']) ? [$owned] : [$proposed]
        );
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('remove')->with($membership);
        $entityManager->expects($this->once())->method('flush');
        $controller = $this->controller($campaigns, $memberships, $users, $entityManager, $characters);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->remove(1, 2);

        self::assertSame(Response::HTTP_NO_CONTENT, $response->getStatusCode());
        self::assertNull($owned->getPlayer());
        self::assertNull($proposed->getProposedTo());
        self::assertTrue($owned->isPlayerReassignmentAllowed());
        self::assertTrue($proposed->isPlayerReassignmentAllowed());
    }

    private function campaign(): Campaign
    {
        $campaign = (new Campaign())->setTitle('Valmore');
        $this->setEntityId($campaign, 1);

        return $campaign;
    }

    private function controller(
        ?CampaignRepository $campaigns = null,
        ?CampaignMembershipRepository $memberships = null,
        ?UserRepository $users = null,
        ?EntityManagerInterface $entityManager = null,
        ?CharacterRepository $characters = null,
    ): CampaignMembersController {
        return new CampaignMembersController(
            $campaigns ?? $this->createStub(CampaignRepository::class),
            $memberships ?? $this->createStub(CampaignMembershipRepository::class),
            $users ?? $this->createStub(UserRepository::class),
            $characters ?? $this->createStub(CharacterRepository::class),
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
