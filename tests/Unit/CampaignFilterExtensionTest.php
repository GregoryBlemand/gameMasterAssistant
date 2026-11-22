<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use ApiPlatform\Doctrine\Orm\Util\QueryNameGeneratorInterface;
use App\Doctrine\CampaignFilterExtension;
use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\Npc;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\QueryBuilder;
use PHPUnit\Framework\Attributes\AllowMockObjectsWithoutExpectations;
use PHPUnit\Framework\TestCase;
use Symfony\Bundle\SecurityBundle\Security;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\RequestStack;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/**
 * Branches simples de l'extension de filtrage par campagne (T-FIX-03 / T-AUTHZ-UT-02).
 */
#[AllowMockObjectsWithoutExpectations]
final class CampaignFilterExtensionTest extends TestCase
{
    use EntityIdsTrait;

    public function testAnonymousGetsAnEmptyCollectionEvenForUnscopedResources(): void
    {
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->extension(null)->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            User::class
        );

        self::assertSame(['1 = 0'], $wheres);
        self::assertSame([], $parameters);
    }

    public function testUnscopedResourceIsLeftUntouchedForAuthenticatedUsers(): void
    {
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->extension($this->user(1))->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            User::class
        );

        self::assertSame([], $wheres);
    }

    public function testCampaignCollectionIsRestrictedByOwnershipAndMembershipAndIgnoresCampaignId(): void
    {
        $user = $this->user(2);
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->extension($user, null, $this->campaigns(), null, '/?campaignId=12')->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Campaign::class
        );

        self::assertCount(1, $wheres);
        self::assertSame('(c.owner = :scope_owner OR c.id IN (SELECT 1))', $wheres[0]);
        self::assertSame([
            ['scope_owner', $user],
            ['scope_member', $user],
        ], $parameters);
    }

    public function testUnknownCampaignIdReturnsAnEmptyCollection(): void
    {
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn(null);

        $this->extension($this->user(3), null, $campaigns, null, '/?campaignId=999')->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Npc::class
        );

        self::assertSame(['1 = 0'], $wheres);
    }

    public function testNonGameMasterCannotListNpcsOfAnotherCampaign(): void
    {
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->expectException(AccessDeniedHttpException::class);
        $this->expectExceptionMessageIsOrContains('Accès refusé à cette campagne.');

        $this->extension($this->user(4), null, $this->campaigns(new Campaign()), false, '/?campaignId=5')->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Npc::class
        );
    }

    public function testNonMemberCannotListCharactersEvenWithAValidCampaign(): void
    {
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->expectException(AccessDeniedHttpException::class);
        $this->expectExceptionMessageIsOrContains('Accès refusé à cette campagne.');

        $this->extension($this->user(5), null, $this->campaigns(new Campaign()), false, '/?campaignId=5')->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Character::class
        );
    }

    public function testGameMasterGetsTheCampaignParameter(): void
    {
        $user = $this->user(6);
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);
        $nameGenerator = $this->createStub(QueryNameGeneratorInterface::class);
        $nameGenerator->method('generateParameterName')->willReturn('campaignId_0');

        $this->extension($user, true, $this->campaigns(new Campaign()), false, '/?campaignId=5')->applyToCollection(
            $queryBuilder,
            $nameGenerator,
            Character::class
        );

        self::assertSame(['IDENTITY(c.campaign) = :campaignId_0'], $wheres);
        self::assertSame([['campaignId_0', 5]], $parameters);
    }

    public function testPlayerGetsCharacterRestrictionIncludingProposedCharacters(): void
    {
        $user = $this->user(7);
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);
        $nameGenerator = $this->createStub(QueryNameGeneratorInterface::class);
        $nameGenerator->method('generateParameterName')->willReturn('campaignId_0');

        $this->extension($user, false, $this->campaigns(new Campaign()), true, '/?campaignId=5')->applyToCollection(
            $queryBuilder,
            $nameGenerator,
            Character::class
        );

        self::assertCount(2, $wheres);
        self::assertSame('(c.player = :scope_owner OR c.proposedTo = :scope_owner)', $wheres[1]);
        self::assertSame([['campaignId_0', 5], ['scope_owner', $user]], $parameters);
    }

    public function testInvalidCampaignIdFallsBackToGlobalCharacterRestriction(): void
    {
        $user = $this->user(8);
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->extension($user, null, null, null, '/?campaignId=abc')->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Character::class
        );

        self::assertCount(1, $wheres);
        self::assertStringContainsString('c.player = :scope_owner OR c.proposedTo = :scope_owner', $wheres[0]);
        self::assertSame([
            ['scope_owner', $user],
            ['scope_member', $user],
            ['scope_gm_role', CampaignMembership::ROLE_GM],
        ], $parameters);
    }

    public function testOtherScopedResourcesOnlySeeOwnedAndCoGmCampaigns(): void
    {
        $user = $this->user(9);
        $wheres = [];
        $parameters = [];
        $queryBuilder = $this->queryBuilder($wheres, $parameters);

        $this->extension($user)->applyToCollection(
            $queryBuilder,
            $this->createStub(QueryNameGeneratorInterface::class),
            Npc::class
        );

        self::assertCount(1, $wheres);
        self::assertStringContainsString('IDENTITY(c.campaign) IN (SELECT 1) OR IDENTITY(c.campaign) IN (SELECT 1)', $wheres[0]);
        self::assertSame([
            ['scope_owner', $user],
            ['scope_co_gm', $user],
            ['scope_co_gm_role', CampaignMembership::ROLE_GM],
        ], $parameters);
    }

    private function extension(
        ?User $user,
        ?bool $isGameMaster = null,
        ?CampaignRepository $campaigns = null,
        ?bool $hasMembership = null,
        string $uri = '/'
    ): CampaignFilterExtension {
        $security = $this->createStub(Security::class);
        $security->method('getUser')->willReturn($user);

        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('isGameMaster')->willReturn($isGameMaster ?? false);
        $memberships->method('hasMembership')->willReturn($hasMembership ?? false);

        $requestStack = new RequestStack();
        $requestStack->push(Request::create($uri));

        return new CampaignFilterExtension(
            $requestStack,
            $security,
            $campaigns ?? $this->campaigns(),
            $memberships
        );
    }

    private function campaigns(?Campaign $campaign = null): CampaignRepository
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn($campaign ?? new Campaign());

        return $campaigns;
    }

    /** @param list<string> $wheres @param list<array{string, mixed}> $parameters */
    private function queryBuilder(array &$wheres, array &$parameters): QueryBuilder
    {
        $subQuery = $this->createStub(QueryBuilder::class);
        $subQuery->method('select')->willReturnSelf();
        $subQuery->method('from')->willReturnSelf();
        $subQuery->method('where')->willReturnSelf();
        $subQuery->method('andWhere')->willReturnSelf();
        $subQuery->method('getDQL')->willReturn('SELECT 1');

        $entityManager = $this->createStub(EntityManagerInterface::class);
        $entityManager->method('createQueryBuilder')->willReturn($subQuery);

        $queryBuilder = $this->createStub(QueryBuilder::class);
        $queryBuilder->method('getRootAliases')->willReturn(['c']);
        $queryBuilder->method('getEntityManager')->willReturn($entityManager);
        $queryBuilder->method('andWhere')->willReturnCallback(static function (string $dql) use (&$wheres, &$queryBuilder): QueryBuilder {
            $wheres[] = $dql;

            return $queryBuilder;
        });
        $queryBuilder->method('setParameter')->willReturnCallback(static function (string $name, mixed $value) use (&$parameters, &$queryBuilder): QueryBuilder {
            $parameters[] = [$name, $value];

            return $queryBuilder;
        });

        return $queryBuilder;
    }

    private function user(int $id): User
    {
        $user = new User();
        $this->setEntityId($user, $id);

        return $user;
    }
}
