<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

/**
 * Logique métier du repository d'adhésions, sans base de données (T-FIX-03).
 */
final class CampaignMembershipRepositoryTest extends TestCase
{
    use EntityIdsTrait;

    public function testOwnerIsAlwaysGameMasterWithoutQueryingTheDatabase(): void
    {
        $owner = $this->user(1);
        $campaign = (new Campaign())->setOwner($owner);
        $repository = $this->repository();
        $repository->expects($this->never())->method('findOneBy');

        self::assertSame(CampaignMembership::ROLE_GM, $repository->roleFor($campaign, $owner));
        self::assertTrue($repository->isGameMaster($campaign, $owner));
    }

    public function testMembershipRoleIsReadFromTheDatabaseForOtherUsers(): void
    {
        $owner = $this->user(1);
        $member = $this->user(2);
        $campaign = (new Campaign())->setOwner($owner);
        $membership = new CampaignMembership($campaign, $member, CampaignMembership::ROLE_GM);

        $repository = $this->repository();
        $repository->expects($this->exactly(4))
            ->method('findOneBy')
            ->with(['campaign' => $campaign, 'user' => $member])
            ->willReturn($membership);

        self::assertSame($membership, $repository->findFor($campaign, $member));
        self::assertTrue($repository->hasMembership($campaign, $member));
        self::assertSame(CampaignMembership::ROLE_GM, $repository->roleFor($campaign, $member));
        self::assertTrue($repository->isGameMaster($campaign, $member));
    }

    public function testNonMemberHasNoRoleAndIsNotGameMaster(): void
    {
        $campaign = (new Campaign())->setOwner($this->user(1));
        $outsider = $this->user(3);
        $repository = $this->repository();
        $repository->expects($this->exactly(4))->method('findOneBy')->willReturn(null);

        self::assertNull($repository->findFor($campaign, $outsider));
        self::assertFalse($repository->hasMembership($campaign, $outsider));
        self::assertNull($repository->roleFor($campaign, $outsider));
        self::assertFalse($repository->isGameMaster($campaign, $outsider));
    }

    public function testPlayerRoleIsNotConsideredGameMaster(): void
    {
        $campaign = (new Campaign())->setOwner($this->user(1));
        $player = $this->user(4);
        $repository = $this->repository();
        $repository->expects($this->exactly(2))->method('findOneBy')->willReturn(
            new CampaignMembership($campaign, $player, CampaignMembership::ROLE_PLAYER)
        );

        self::assertSame(CampaignMembership::ROLE_PLAYER, $repository->roleFor($campaign, $player));
        self::assertFalse($repository->isGameMaster($campaign, $player));
    }

    /** @return CampaignMembershipRepository&MockObject */
    private function repository(): CampaignMembershipRepository
    {
        return $this->getMockBuilder(CampaignMembershipRepository::class)
            ->disableOriginalConstructor()
            ->onlyMethods(['findOneBy'])
            ->getMock();
    }

    private function user(int $id): User
    {
        $user = new User();
        $this->setEntityId($user, $id);

        return $user;
    }
}
