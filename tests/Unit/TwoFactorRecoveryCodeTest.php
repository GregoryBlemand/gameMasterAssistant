<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\User;
use App\Repository\TwoFactorRecoveryCodeRepository;
use App\Security\TwoFactorRecoveryCodeService;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;

final class TwoFactorRecoveryCodeTest extends TestCase
{
    public function testRegenerationReturnsTenUniquePlainCodesAndOnlyHashesArePersisted(): void
    {
        $user = new User();
        $persisted = [];

        $repository = $this->createMock(TwoFactorRecoveryCodeRepository::class);
        $repository->expects($this->once())->method('deleteForUser')->with($user);
        $repository->expects($this->never())->method('consume');

        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->exactly(10))
            ->method('persist')
            ->willReturnCallback(static function (object $entity) use (&$persisted): void {
                $persisted[] = $entity;
            });
        $entityManager->expects($this->once())->method('flush');

        $service = new TwoFactorRecoveryCodeService($repository, $entityManager);
        $codes = $service->regenerate($user);

        self::assertCount(10, $codes);
        self::assertCount(10, array_unique($codes));
        foreach ($codes as $code) {
            self::assertMatchesRegularExpression('/^[A-F0-9]{4}(-[A-F0-9]{4}){2}$/', $code);
            self::assertTrue($service->isRecoveryCode($code));
        }
        self::assertCount(10, $persisted);
        foreach ($persisted as $entity) {
            self::assertNotContains($entity->getCodeHash(), $codes);
            self::assertSame(64, \strlen($entity->getCodeHash()));
        }
    }

    public function testConsumptionNormalizesTheCodeAndIsForwardedToRepository(): void
    {
        $user = new User();
        $plain = 'AbCd-EfGh-IjKl';
        $expectedHash = hash('sha256', 'ABCDEFGHIJKL');

        $repository = $this->createMock(TwoFactorRecoveryCodeRepository::class);
        $repository->expects($this->exactly(2))
            ->method('consume')
            ->with($user, $expectedHash)
            ->willReturnOnConsecutiveCalls(true, false);
        $repository->expects($this->never())->method('deleteForUser');

        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('persist');
        $entityManager->expects($this->never())->method('flush');

        $service = new TwoFactorRecoveryCodeService($repository, $entityManager);

        self::assertTrue($service->consume($user, $plain));
        self::assertFalse($service->consume($user, $plain));
        self::assertFalse($service->isRecoveryCode('123456'));
    }
}
