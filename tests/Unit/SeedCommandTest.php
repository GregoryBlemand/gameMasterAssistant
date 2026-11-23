<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Command\SeedCommand;
use App\Entity\Campaign;
use App\Entity\CampaignInvitation;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\Illustration;
use App\Entity\Note;
use App\Entity\Npc;
use App\Entity\Quest;
use App\Entity\Scene;
use App\Entity\User;
use App\Repository\CampaignRepository;
use App\Repository\UserRepository;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Query;
use PHPUnit\Framework\Attributes\AllowMockObjectsWithoutExpectations;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

/**
 * Tests du mode --prod de app:seed (T-PROD-UT-01).
 *
 * Toutes les dépendances sont simulées : aucun accès à la base, aucune donnée
 * de démonstration n'est créée pendant les tests.
 */
#[AllowMockObjectsWithoutExpectations]
final class SeedCommandTest extends TestCase
{
    private EntityManagerInterface $entityManager;
    private CampaignRepository $campaigns;
    private UserRepository $users;
    private UserPasswordHasherInterface $passwordHasher;

    /** @var array<string, mixed> */
    private array $serverBackup;
    /** @var array<string, mixed> */
    private array $envBackup;

    protected function setUp(): void
    {
        $this->entityManager = $this->createMock(EntityManagerInterface::class);
        $this->campaigns = $this->createMock(CampaignRepository::class);
        $this->users = $this->createMock(UserRepository::class);
        $this->passwordHasher = $this->createMock(UserPasswordHasherInterface::class);

        $this->serverBackup = $_SERVER;
        $this->envBackup = $_ENV;
        unset($_SERVER['SEED_OWNER_EMAIL'], $_ENV['SEED_OWNER_EMAIL']);
        putenv('SEED_OWNER_EMAIL');
    }

    protected function tearDown(): void
    {
        $_SERVER = $this->serverBackup;
        $_ENV = $this->envBackup;
        putenv('SEED_OWNER_EMAIL');
    }

    public function testProdAndForceAreIncompatible(): void
    {
        $this->users->expects($this->never())->method('findOneByEmail');
        $this->campaigns->expects($this->never())->method('findOneBy');
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute(['--prod' => true, '--force' => true, '--owner' => 'owner@domaine.tld']);

        self::assertSame(Command::FAILURE, $status);
        self::assertStringContainsString('--prod et --force sont incompatibles', $tester->getDisplay());
    }

    public function testProdRequiresAnExistingOwner(): void
    {
        $this->users->expects($this->never())->method('findOneByEmail');
        $this->campaigns->expects($this->never())->method('findOneBy');
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute(['--prod' => true]);

        self::assertSame(Command::FAILURE, $status);
        self::assertStringContainsString('exige un propriétaire existant', $tester->getDisplay());
        self::assertStringContainsString('SEED_OWNER_EMAIL', $tester->getDisplay());
    }

    public function testOwnerCanComeFromSeedOwnerEmailEnvironmentVariable(): void
    {
        $_SERVER['SEED_OWNER_EMAIL'] = 'owner@domaine.tld';
        $this->users->expects($this->once())
            ->method('findOneByEmail')
            ->with('owner@domaine.tld')
            ->willReturn(null);
        $this->campaigns->expects($this->never())->method('findOneBy');
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute(['--prod' => true]);

        self::assertSame(Command::FAILURE, $status);
        self::assertStringContainsString('Aucun compte ne correspond à owner@domaine.tld', $tester->getDisplay());
    }

    public function testOwnerMustHaveAVerifiedEmail(): void
    {
        $owner = new User();
        $owner->setEmail('owner@domaine.tld');
        $this->users->expects($this->once())
            ->method('findOneByEmail')
            ->with('owner@domaine.tld')
            ->willReturn($owner);
        $this->campaigns->expects($this->never())->method('findOneBy');
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute(['--prod' => true, '--owner' => 'owner@domaine.tld']);

        self::assertSame(Command::FAILURE, $status);
        self::assertStringContainsString('doit avoir son email vérifié', $tester->getDisplay());
    }

    public function testProdSeedCreatesNoDemoAccountAndNoAssignedPlayer(): void
    {
        $owner = new User();
        $owner->setEmail('owner@domaine.tld');
        $owner->markEmailVerified();

        $this->users->expects($this->once())
            ->method('findOneByEmail')
            ->with('owner@domaine.tld')
            ->willReturn($owner);
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->entityManager->expects($this->never())->method('createQuery');
        $this->campaigns->expects($this->atLeastOnce())->method('findOneBy')->willReturn(null);

        $persisted = [];
        $this->entityManager->method('persist')
            ->willReturnCallback(static function (object $entity) use (&$persisted): void {
                $persisted[] = $entity;
            });
        $this->entityManager->expects($this->once())
            ->method('wrapInTransaction')
            ->willReturnCallback(static function (callable $callback): void {
                $callback();
            });

        $tester = $this->tester();
        $status = $tester->execute(['--prod' => true, '--owner' => 'owner@domaine.tld']);
        $display = $tester->getDisplay();

        self::assertSame(Command::SUCCESS, $status, $display);
        self::assertStringContainsString('Aucun compte de démonstration créé.', $display);
        self::assertStringNotContainsString('mj@exemple.test', $display);
        self::assertStringNotContainsString('pj@exemple.test', $display);

        $createdCampaigns = array_values(array_filter(
            $persisted,
            static fn (object $entity): bool => $entity instanceof Campaign
        ));
        self::assertNotEmpty($createdCampaigns);
        foreach ($createdCampaigns as $campaign) {
            self::assertSame($owner, $campaign->getOwner());
        }

        $unwanted = array_filter(
            $persisted,
            static fn (object $entity): bool => $entity instanceof User || $entity instanceof CampaignMembership
        );
        self::assertSame([], $unwanted);
    }

    #[DataProvider('incompatibleSelectionProvider')]
    public function testIncompatibleSelectionOptionsAreRejected(string $first, string $second): void
    {
        $this->users->expects($this->never())->method('findOneByEmail');
        $this->campaigns->expects($this->never())->method('findOneBy');
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute([$first => true, $second => true]);

        self::assertSame(Command::FAILURE, $status);
        self::assertStringContainsString('sont incompatibles', $tester->getDisplay());
    }

    public static function incompatibleSelectionProvider(): iterable
    {
        $options = ['--cats', '--cats-box', '--dnd', '--cyberpunk'];
        foreach ($options as $i => $first) {
            foreach (\array_slice($options, $i + 1) as $second) {
                yield $first . ' + ' . $second => [$first, $second];
            }
        }
    }

    public function testSecondRunSkipsExistingCampaignsWithoutCreatingAnything(): void
    {
        $mj = (new User())->setEmail('mj@exemple.test');
        $pj = (new User())->setEmail('pj@exemple.test');
        $mj->markEmailVerified();
        $pj->markEmailVerified();
        $this->users->method('findOneByEmail')->willReturnCallback(
            static fn (string $email): User => 'mj@exemple.test' === $email ? $mj : $pj
        );
        $this->passwordHasher->expects($this->never())->method('hashPassword');
        $this->campaigns->expects($this->exactly(4))->method('findOneBy')->willReturn(new Campaign());
        $this->entityManager->expects($this->never())->method('persist');
        $this->entityManager->expects($this->never())->method('createQuery');
        $this->entityManager->expects($this->never())->method('wrapInTransaction');
        $tester = $this->tester();

        $status = $tester->execute([]);

        self::assertSame(Command::SUCCESS, $status);
        self::assertStringContainsString('Les campagnes d’exemple sont déjà présentes', $tester->getDisplay());
        self::assertStringNotContainsString('Données d’exemple chargées', $tester->getDisplay());
    }

    public function testForcePurgesJoinTableAndResetsSqliteSequence(): void
    {
        $statements = [];
        $connection = $this->createStub(Connection::class);
        $connection->method('executeStatement')->willReturnCallback(
            static function (string $sql) use (&$statements): int {
                $statements[] = $sql;

                return 0;
            }
        );
        $connection->method('getDatabasePlatform')->willReturn(new SQLitePlatform());
        $this->entityManager->method('getConnection')->willReturn($connection);
        $queries = [];
        $query = $this->createStub(Query::class);
        $query->method('execute')->willReturn(0);
        $this->entityManager->method('createQuery')->willReturnCallback(
            static function (string $sql) use ($query, &$queries): Query {
                $queries[] = $sql;

                return $query;
            }
        );
        $this->campaigns->method('findOneBy')->willReturn(null);
        $this->campaigns->method('findAll')->willReturn([]);
        $this->entityManager->expects($this->once())->method('wrapInTransaction')->willReturnCallback(
            static function (callable $callback): void {
                $callback();
            }
        );

        $status = $this->tester()->execute(['--force' => true]);

        self::assertSame(Command::SUCCESS, $status);
        self::assertSame(['DELETE FROM scenes_npcs', 'DELETE FROM sqlite_sequence'], $statements);
        self::assertSame([
            'DELETE FROM ' . CampaignInvitation::class,
            'DELETE FROM ' . CampaignMembership::class,
            'DELETE FROM ' . Character::class,
            'DELETE FROM ' . Illustration::class,
            'DELETE FROM ' . Npc::class,
            'DELETE FROM ' . Scene::class,
            'DELETE FROM ' . Quest::class,
            'DELETE FROM ' . Note::class,
        ], $queries);
    }

    private function tester(): CommandTester
    {
        return new CommandTester(new SeedCommand(
            $this->entityManager,
            $this->campaigns,
            $this->users,
            $this->passwordHasher
        ));
    }
}
