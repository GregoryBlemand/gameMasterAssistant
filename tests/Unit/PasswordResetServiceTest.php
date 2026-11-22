<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\PasswordResetToken;
use App\Entity\User;
use App\Repository\PasswordResetTokenRepository;
use App\Security\PasswordResetException;
use App\Security\PasswordResetService;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires de PasswordResetService (T-AUTH-UT-02).
 */
final class PasswordResetServiceTest extends TestCase
{
    public function testIssueInvalidatesPreviousTokensAndStoresOnlyTheHash(): void
    {
        $user = new User();
        $tokens = $this->createMock(PasswordResetTokenRepository::class);
        $tokens->expects($this->once())->method('invalidateActiveForUser')->with($user);

        $persisted = [];
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())
            ->method('persist')
            ->willReturnCallback(static function (object $entity) use (&$persisted): void {
                $persisted[] = $entity;
            });

        $before = time();
        $plain = (new PasswordResetService($tokens, $entityManager))->issue($user);
        $after = time();

        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $plain);
        self::assertCount(1, $persisted);
        $entity = $persisted[0];
        self::assertInstanceOf(PasswordResetToken::class, $entity);
        self::assertSame(hash('sha256', $plain), $entity->getTokenHash());
        self::assertStringNotContainsString($plain, $entity->getTokenHash());
        self::assertSame($user, $entity->getUser());
        self::assertTrue($entity->isActive());

        $expiry = $entity->getExpiresAt()->getTimestamp();
        self::assertGreaterThanOrEqual($before + PasswordResetService::TTL, $expiry);
        self::assertLessThanOrEqual($after + PasswordResetService::TTL, $expiry);
    }

    public function testConsumeMarksTheTokenAsUsedAndReturnsItsUser(): void
    {
        $user = new User();
        $entity = new PasswordResetToken($user, hash('sha256', 'jeton'), new \DateTimeImmutable('+1 hour'));
        $tokens = $this->createMock(PasswordResetTokenRepository::class);
        $tokens->expects($this->exactly(2))
            ->method('findOneByPlainToken')
            ->with('jeton')
            ->willReturn($entity);
        $service = new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class));

        self::assertSame($user, $service->consume('jeton'));
        self::assertTrue($entity->isUsed());
        self::assertFalse($entity->isActive());
        self::assertNotNull($entity->getUsedAt());

        // Le jeton est à usage unique : la seconde consommation échoue.
        $this->expectException(PasswordResetException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de réinitialisation invalide ou expiré.');
        $service->consume('jeton');
    }

    public function testConsumeRejectsBlankToken(): void
    {
        $tokens = $this->createMock(PasswordResetTokenRepository::class);
        $tokens->expects($this->never())->method('findOneByPlainToken');

        $this->expectException(PasswordResetException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de réinitialisation manquant.');

        (new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class)))->consume(' ');
    }

    public function testConsumeRejectsUnknownToken(): void
    {
        $tokens = $this->createMock(PasswordResetTokenRepository::class);
        $tokens->expects($this->once())->method('findOneByPlainToken')->willReturn(null);

        $this->expectException(PasswordResetException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de réinitialisation invalide ou expiré.');

        (new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class)))->consume('inconnu');
    }

    public function testConsumeRejectsExpiredToken(): void
    {
        $entity = new PasswordResetToken(
            new User(),
            hash('sha256', 'expire'),
            new \DateTimeImmutable('-1 second')
        );
        $tokens = $this->createStub(PasswordResetTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturn($entity);

        $this->expectException(PasswordResetException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de réinitialisation invalide ou expiré.');

        (new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class)))->consume('expire');
    }

    public function testConsumeRejectsTokenWithoutUser(): void
    {
        $orphan = $this->createStub(PasswordResetToken::class);
        $orphan->method('isActive')->willReturn(true);
        $orphan->method('getUser')->willReturn(null);
        $tokens = $this->createStub(PasswordResetTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturn($orphan);

        $this->expectException(PasswordResetException::class);
        $this->expectExceptionMessageIsOrContains('Compte introuvable.');

        (new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class)))->consume('orphelin');
    }

    public function testErrorMessageDoesNotRevealWhyATokenWasRejected(): void
    {
        $unknownTokens = $this->createStub(PasswordResetTokenRepository::class);
        $unknownTokens->method('findOneByPlainToken')->willReturn(null);
        $expired = new PasswordResetToken(
            new User(),
            hash('sha256', 'expire'),
            new \DateTimeImmutable('-1 second')
        );
        $used = new PasswordResetToken(new User(), hash('sha256', 'consomme'), new \DateTimeImmutable('+1 hour'));
        $used->consume();

        $tokens = $this->createStub(PasswordResetTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturnOnConsecutiveCalls(null, $expired, $used);
        $service = new PasswordResetService($tokens, $this->createStub(EntityManagerInterface::class));

        $messages = [];
        foreach (['inconnu', 'expire', 'consomme'] as $candidate) {
            try {
                $service->consume($candidate);
            } catch (PasswordResetException $exception) {
                $messages[] = $exception->getMessage();
            }
        }

        self::assertCount(3, $messages);
        self::assertSame(array_fill(0, 3, 'Jeton de réinitialisation invalide ou expiré.'), $messages);
        self::assertStringNotContainsString('inconnu', $messages[0]);

        // Le service d'émission fournit bien une nouvelle valeur à chaque appel.
        $issuer = new PasswordResetService($unknownTokens, $this->createStub(EntityManagerInterface::class));
        self::assertNotSame($issuer->issue(new User()), $issuer->issue(new User()));
    }

    public function testIssueInvalidatesActiveTokensBeforeCreatingTheReplacement(): void
    {
        $user = new User();
        $sequence = [];
        $tokens = $this->createMock(PasswordResetTokenRepository::class);
        $tokens->expects($this->once())->method('invalidateActiveForUser')->willReturnCallback(
            static function () use (&$sequence): void {
                $sequence[] = 'invalidate';
            }
        );
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist')->willReturnCallback(
            static function () use (&$sequence): void {
                $sequence[] = 'persist';
            }
        );

        (new PasswordResetService($tokens, $entityManager))->issue($user);

        self::assertSame(['invalidate', 'persist'], $sequence);
    }
}
