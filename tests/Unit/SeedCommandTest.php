<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Command\SeedCommand;
use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\User;
use App\Repository\CampaignRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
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
