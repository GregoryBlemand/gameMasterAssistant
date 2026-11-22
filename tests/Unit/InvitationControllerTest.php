<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\InvitationController;
use App\Entity\Campaign;
use App\Entity\CampaignInvitation;
use App\Entity\CampaignMembership;
use App\Entity\User;
use App\Repository\CampaignInvitationRepository;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Response;

/**
 * Création, consultation, révocation et acceptation des invitations (T-FIX-04 / T-INV-UT-01).
 */
final class InvitationControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testCreateGeneratesATokenAndNormalizesLimits(): void
    {
        $campaign = $this->campaign();
        $creator = $this->controllerUser(1);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $persisted = null;
        $entityManager = $this->entityManagerPersisting($persisted);
        $controller = $this->controller($campaigns, entityManager: $entityManager);
        $controller->setContainer($this->controllerContainer(user: $creator));

        $response = $controller->create($this->jsonRequest(['max_uses' => 0, 'expires_in_days' => 0]), 1);

        self::assertSame(Response::HTTP_CREATED, $response->getStatusCode());
        self::assertInstanceOf(CampaignInvitation::class, $persisted);
        self::assertMatchesRegularExpression('/^[0-9a-f]{64}$/', $persisted->getToken());
        self::assertSame(1, $persisted->getMaxUses());
        self::assertSame($creator, $persisted->getCreatedBy());
        self::assertGreaterThan(new \DateTimeImmutable('+23 hours'), $persisted->getExpiresAt());
        $data = $this->responseData($response);
        self::assertSame('https://table.test/#/invite/' . $persisted->getToken(), $data['url']);
        self::assertSame($persisted->getToken(), $data['token']);
    }

    public function testCreateAcceptsUnlimitedUses(): void
    {
        $campaign = $this->campaign();
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $persisted = null;
        $controller = $this->controller($campaigns, entityManager: $this->entityManagerPersisting($persisted));
        $controller->setContainer($this->controllerContainer(user: $this->controllerUser(1)));

        $response = $controller->create($this->jsonRequest(['max_uses' => null, 'expires_in_days' => 30]), 1);

        self::assertSame(Response::HTTP_CREATED, $response->getStatusCode());
        self::assertNull($persisted?->getMaxUses());
        self::assertGreaterThan(new \DateTimeImmutable('+29 days'), $persisted?->getExpiresAt());
    }

    public function testCreateRequiresAnExistingCampaign(): void
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn(null);
        $controller = $this->controller($campaigns, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->create($this->jsonRequest([]), 99);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Campagne introuvable.'], $this->responseData($response));
    }

    public function testListReturnsAllCampaignInvitations(): void
    {
        $campaign = $this->campaign();
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitation = $this->invitation($campaign, 'jeton');
        $invitations->method('findByCampaign')->willReturn([$invitation]);
        $controller = $this->controller($campaigns, $invitations);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->list(1);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame('jeton', $this->responseData($response)[0]['token']);
    }

    public function testRevokeMarksTheInvitationAsRevoked(): void
    {
        $campaign = $this->campaign();
        $invitation = $this->invitation($campaign, 'jeton');
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('find')->willReturn($invitation);
        $controller = $this->controller($campaigns, $invitations, entityManager: $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->revoke(1, 7);

        self::assertSame(Response::HTTP_NO_CONTENT, $response->getStatusCode());
        self::assertSame('revoked', $invitation->getInvalidReason());
    }

    public function testRevokeRejectsAnInvitationFromAnotherCampaign(): void
    {
        $campaign = $this->campaign();
        $other = (new Campaign())->setTitle('Autre');
        $this->setEntityId($other, 2);
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign);
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('find')->willReturn($this->invitation($other, 'jeton'));
        $controller = $this->controller($campaigns, $invitations, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->revoke(1, 7);

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Invitation introuvable.'], $this->responseData($response));
    }

    public function testShowExposesCampaignAndValidity(): void
    {
        $campaign = $this->campaign();
        $campaign->setOwner($this->controllerUser(1, 'mj@example.test', 'MJ'));
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($this->invitation($campaign, 'jeton'));
        $controller = $this->controller(invitations: $invitations);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->show('jeton');

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        $data = $this->responseData($response);
        self::assertTrue($data['valid']);
        self::assertNull($data['reason']);
        self::assertSame(1, $data['campaign']['id']);
        self::assertSame('Valmore', $data['campaign']['title']);
        self::assertSame('MJ', $data['gm']['display_name']);
    }

    public function testShowReportsInvalidReason(): void
    {
        $invitation = $this->invitation($this->campaign(), 'jeton');
        $invitation->revoke();
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($invitation);
        $controller = $this->controller(invitations: $invitations);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->show('jeton');

        self::assertSame('revoked', $this->responseData($response)['reason']);
        self::assertFalse($this->responseData($response)['valid']);
    }

    public function testShowRequiresAnExistingToken(): void
    {
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn(null);
        $controller = $this->controller(invitations: $invitations);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->show('inconnu');

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Invitation introuvable.'], $this->responseData($response));
    }

    public function testOwnerReopensTheLinkWithoutConsumingAUse(): void
    {
        $owner = $this->controllerUser(1, 'mj@example.test', 'MJ');
        $campaign = $this->campaign()->setOwner($owner);
        $invitation = $this->invitation($campaign, 'jeton');
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($invitation);
        $controller = $this->controller(
            invitations: $invitations,
            entityManager: $this->entityManagerNeverFlushed(),
        );
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept('jeton', $owner);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame('gm', $this->responseData($response)['role']);
        self::assertSame(0, $invitation->getUsedCount());
    }

    public function testExistingMemberDoesNotConsumeAUse(): void
    {
        $campaign = $this->campaign();
        $user = $this->controllerUser(3);
        $invitation = $this->invitation($campaign, 'jeton');
        $membership = new CampaignMembership($campaign, $user, CampaignMembership::ROLE_GM);
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($invitation);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findFor')->willReturn($membership);
        $controller = $this->controller(
            invitations: $invitations,
            memberships: $memberships,
            entityManager: $this->entityManagerNeverFlushed(),
        );
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept('jeton', $user);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame('gm', $this->responseData($response)['role']);
        self::assertSame(0, $invitation->getUsedCount());
    }

    #[DataProvider('invalidReasonProvider')]
    public function testInvalidInvitationReturnsGoneWithTheRightMessage(string $reason, string $message): void
    {
        $campaign = $this->campaign();
        $invitation = $this->invitation($campaign, 'jeton');
        match ($reason) {
            'expired' => $invitation->setExpiresAt(new \DateTimeImmutable('-1 day')),
            'revoked' => $invitation->revoke(),
            'exhausted' => $invitation->incrementUsedCount(),
        };
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($invitation);
        $controller = $this->controller(
            invitations: $invitations,
            entityManager: $this->entityManagerNeverFlushed(),
        );
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept('jeton', $this->controllerUser(3));

        self::assertSame(Response::HTTP_GONE, $response->getStatusCode());
        self::assertSame(['error' => $message, 'reason' => $reason], $this->responseData($response));
    }

    public static function invalidReasonProvider(): iterable
    {
        yield 'expired' => ['expired', 'Cette invitation a expiré.'];
        yield 'revoked' => ['revoked', 'Cette invitation a été révoquée.'];
        yield 'exhausted' => ['exhausted', 'Cette invitation a atteint son nombre maximum d’utilisations.'];
    }

    public function testNewMemberIsPersistedAndTheUseIsConsumed(): void
    {
        $campaign = $this->campaign();
        $user = $this->controllerUser(3);
        $invitation = $this->invitation($campaign, 'jeton');
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn($invitation);
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('findFor')->willReturn(null);
        $persisted = null;
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist')->willReturnCallback(
            static function (object $entity) use (&$persisted): void {
                $persisted = $entity;
            }
        );
        $entityManager->expects($this->once())->method('flush');
        $controller = $this->controller(invitations: $invitations, memberships: $memberships, entityManager: $entityManager);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept('jeton', $user);

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame('player', $this->responseData($response)['role']);
        self::assertInstanceOf(CampaignMembership::class, $persisted);
        self::assertSame($user, $persisted->getUser());
        self::assertSame(1, $invitation->getUsedCount());
    }

    public function testAcceptRequiresAnExistingInvitation(): void
    {
        $invitations = $this->createStub(CampaignInvitationRepository::class);
        $invitations->method('findOneByToken')->willReturn(null);
        $controller = $this->controller(invitations: $invitations, entityManager: $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller->accept('inconnu', $this->controllerUser(3));

        self::assertSame(Response::HTTP_NOT_FOUND, $response->getStatusCode());
        self::assertSame(['error' => 'Invitation introuvable.'], $this->responseData($response));
    }

    private function campaign(): Campaign
    {
        $campaign = (new Campaign())->setTitle('Valmore');
        $this->setEntityId($campaign, 1);

        return $campaign;
    }

    private function invitation(Campaign $campaign, string $token): CampaignInvitation
    {
        return (new CampaignInvitation($campaign, null, 7))->setToken($token)->setMaxUses(1);
    }

    private function controller(
        ?CampaignRepository $campaigns = null,
        ?CampaignInvitationRepository $invitations = null,
        ?CampaignMembershipRepository $memberships = null,
        ?EntityManagerInterface $entityManager = null,
    ): InvitationController {
        return new InvitationController(
            $campaigns ?? $this->createStub(CampaignRepository::class),
            $invitations ?? $this->createStub(CampaignInvitationRepository::class),
            $memberships ?? $this->createStub(CampaignMembershipRepository::class),
            $entityManager ?? $this->createStub(EntityManagerInterface::class),
            'https://table.test/',
        );
    }

    private function entityManagerPersisting(?object &$persisted): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist')->willReturnCallback(
            static function (object $entity) use (&$persisted): void {
                $persisted = $entity;
            }
        );
        $entityManager->expects($this->once())->method('flush');

        return $entityManager;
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
