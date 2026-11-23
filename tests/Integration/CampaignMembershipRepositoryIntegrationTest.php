<?php

declare(strict_types=1);

namespace App\Tests\Integration;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use Doctrine\ORM\EntityManagerInterface;

/** Rôles, adhésions et requêtes par campagne sur la base SQLite dédiée (T-DATA-UT-03). */
final class CampaignMembershipRepositoryIntegrationTest extends DatabaseTestCase
{
    private EntityManagerInterface $manager;
    private CampaignMembershipRepository $memberships;
    private Campaign $first;
    private Campaign $second;
    private User $owner;
    private User $coGm;
    private User $player;
    private User $outsider;

    protected function setUp(): void
    {
        parent::setUp();

        $manager = self::getContainer()->get('doctrine')->getManager();
        self::assertInstanceOf(EntityManagerInterface::class, $manager);
        $this->manager = $manager;
        $repository = $manager->getRepository(CampaignMembership::class);
        self::assertInstanceOf(CampaignMembershipRepository::class, $repository);
        $this->memberships = $repository;

        $this->owner = $this->user('owner@integration.test', 'Propriétaire');
        $this->coGm = $this->user('cogm@integration.test', 'Co-MJ');
        $this->player = $this->user('player@integration.test', 'Joueur');
        $this->outsider = $this->user('outsider@integration.test', 'Étranger');

        $this->first = $this->campaign('Campagne intégration A', $this->owner);
        $this->second = $this->campaign('Campagne intégration B', $this->owner);

        // Dates fixes pour vérifier l'ordre de findByCampaign sans dépendre de l'horloge.
        $this->membership($this->first, $this->coGm, CampaignMembership::ROLE_GM, '2026-01-02 10:00:00');
        $this->membership($this->first, $this->player, CampaignMembership::ROLE_PLAYER, '2026-01-01 10:00:00');
        $this->membership($this->second, $this->player, CampaignMembership::ROLE_PLAYER, '2026-01-03 10:00:00');

        $this->manager->flush();
    }

    public function testFindForAndHasMembershipReadRealSqliteRows(): void
    {
        $firstCoGm = $this->memberships->findFor($this->first, $this->coGm);
        self::assertInstanceOf(CampaignMembership::class, $firstCoGm);
        self::assertSame(CampaignMembership::ROLE_GM, $firstCoGm->getRole());
        self::assertTrue($this->memberships->hasMembership($this->first, $this->coGm));

        $ownerMembership = $this->memberships->findFor($this->first, $this->owner);
        self::assertInstanceOf(CampaignMembership::class, $ownerMembership);
        self::assertSame(CampaignMembership::ROLE_GM, $ownerMembership->getRole());

        self::assertNull($this->memberships->findFor($this->second, $this->coGm));
        self::assertFalse($this->memberships->hasMembership($this->second, $this->coGm));
        self::assertNull($this->memberships->findFor($this->first, $this->outsider));
        self::assertFalse($this->memberships->hasMembership($this->first, $this->outsider));
    }

    public function testRoleForCombinesOwnershipAndPersistedRoles(): void
    {
        self::assertSame(CampaignMembership::ROLE_GM, $this->memberships->roleFor($this->first, $this->owner));
        self::assertTrue($this->memberships->isGameMaster($this->second, $this->owner));

        self::assertSame(CampaignMembership::ROLE_GM, $this->memberships->roleFor($this->first, $this->coGm));
        self::assertTrue($this->memberships->isGameMaster($this->first, $this->coGm));
        self::assertNull($this->memberships->roleFor($this->second, $this->coGm));
        self::assertFalse($this->memberships->isGameMaster($this->second, $this->coGm));

        self::assertSame(CampaignMembership::ROLE_PLAYER, $this->memberships->roleFor($this->first, $this->player));
        self::assertFalse($this->memberships->isGameMaster($this->first, $this->player));
        self::assertNull($this->memberships->roleFor($this->first, $this->outsider));
        self::assertFalse($this->memberships->isGameMaster($this->first, $this->outsider));
    }

    public function testFindByCampaignIsScopedAndOrderedByJoinedAt(): void
    {
        // Le subscriber crée aussi l'adhésion GM du propriétaire à la création
        // de la campagne ; son joinedAt est postérieur aux dates fixes injectées.
        $first = $this->memberships->findByCampaign($this->first);
        self::assertSame([$this->player, $this->coGm, $this->owner], array_map(
            static fn (CampaignMembership $membership): User => $membership->getUser(),
            $first
        ));
        self::assertSame([
            CampaignMembership::ROLE_PLAYER,
            CampaignMembership::ROLE_GM,
            CampaignMembership::ROLE_GM,
        ], array_map(
            static fn (CampaignMembership $membership): string => $membership->getRole(),
            $first
        ));

        $second = $this->memberships->findByCampaign($this->second);
        self::assertSame([$this->player, $this->owner], array_map(
            static fn (CampaignMembership $membership): User => $membership->getUser(),
            $second
        ));
        self::assertSame($this->second, $second[0]->getCampaign());
    }

    public function testCampaignQueriesAreScopedByOwnerOrMembership(): void
    {
        $campaignsFor = function (User $user): array {
            return $this->manager->getRepository(Campaign::class)
                ->createQueryBuilder('campaign')
                ->leftJoin('campaign.memberships', 'membership')
                ->where('campaign.owner = :user OR membership.user = :user')
                ->setParameter('user', $user)
                ->orderBy('campaign.title', 'ASC')
                ->getQuery()
                ->getResult();
        };

        self::assertSame([$this->first, $this->second], $campaignsFor($this->owner));
        self::assertSame([$this->first], $campaignsFor($this->coGm));
        self::assertSame([$this->first, $this->second], $campaignsFor($this->player));
        self::assertSame([], $campaignsFor($this->outsider));
    }

    private function user(string $email, string $displayName): User
    {
        $user = (new User())
            ->setEmail($email)
            ->setPassword('hash-de-test')
            ->setDisplayName($displayName);
        $this->manager->persist($user);

        return $user;
    }

    private function campaign(string $title, User $owner): Campaign
    {
        $campaign = (new Campaign())
            ->setTitle($title)
            ->setDescription('Campagne de test')
            ->setOwner($owner);
        $this->manager->persist($campaign);

        return $campaign;
    }

    private function membership(Campaign $campaign, User $user, string $role, string $joinedAt): CampaignMembership
    {
        $membership = new CampaignMembership($campaign, $user, $role);
        (new \ReflectionProperty(CampaignMembership::class, 'joinedAt'))
            ->setValue($membership, new \DateTimeImmutable($joinedAt));
        $this->manager->persist($membership);

        return $membership;
    }
}
