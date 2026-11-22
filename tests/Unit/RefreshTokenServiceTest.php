<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\RefreshToken;
use App\Entity\User;
use App\Repository\RefreshTokenRepository;
use App\Security\RefreshTokenException;
use App\Security\RefreshTokenService;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires de RefreshTokenService (T-AUTH-UT-02).
 */
final class RefreshTokenServiceTest extends TestCase
{
    public function testIssueStoresOnlyTheHashAndExpiresInThirtyDays(): void
    {
        $user = new User();
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->once())->method('purge')->with($user);

        $persisted = [];
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())
            ->method('persist')
            ->willReturnCallback(static function (object $entity) use (&$persisted): void {
                $persisted[] = $entity;
            });

        $before = time();
        ['token' => $plain, 'entity' => $entity] = (new RefreshTokenService($tokens, $entityManager))->issue($user);
        $after = time();

        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $plain);
        self::assertCount(1, $persisted);
        self::assertSame($entity, $persisted[0]);
        self::assertSame(hash('sha256', $plain), $entity->getTokenHash());
        self::assertStringNotContainsString($plain, $entity->getTokenHash());
        self::assertSame($user, $entity->getUser());
        self::assertTrue($entity->isActive());
        self::assertNull($entity->getRevokedAt());

        $expiry = $entity->getExpiresAt()->getTimestamp();
        self::assertGreaterThanOrEqual($before + RefreshTokenService::TTL, $expiry);
        self::assertLessThanOrEqual($after + RefreshTokenService::TTL, $expiry);
    }

    public function testRotateRevokesTheCurrentTokenAndIssuesAFreshOne(): void
    {
        $user = new User();
        $current = new RefreshToken($user, hash('sha256', 'ancien'), new \DateTimeImmutable('+1 day'));
        $tokens = $this->createStub(RefreshTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturnCallback(
            static fn (string $plain): ?RefreshToken => 'ancien' === $plain ? $current : null
        );

        $persisted = [];
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())
            ->method('persist')
            ->willReturnCallback(static function (object $entity) use (&$persisted): void {
                $persisted[] = $entity;
            });

        $result = (new RefreshTokenService($tokens, $entityManager))->rotate('ancien');

        self::assertTrue($current->isRevoked());
        self::assertSame($user, $result['user']);
        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $result['token']);
        self::assertNotSame('ancien', $result['token']);
        self::assertSame(hash('sha256', $result['token']), $result['entity']->getTokenHash());
        self::assertSame([$result['entity']], $persisted);

        // La réutilisation de l'ancien jeton est impossible après rotation.
        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de rafraîchissement invalide ou expiré.');
        (new RefreshTokenService($tokens, $entityManager))->requireActive('ancien');
    }

    public function testRotateRejectsATokenWithoutUser(): void
    {
        $orphan = $this->createStub(RefreshToken::class);
        $orphan->method('isActive')->willReturn(true);
        $orphan->method('getUser')->willReturn(null);

        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->once())->method('findOneByPlainToken')->with('jeton')->willReturn($orphan);
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('persist');

        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Session invalide.');

        (new RefreshTokenService($tokens, $entityManager))->rotate('jeton');
    }

    #[DataProvider('blankTokenProvider')]
    public function testRequireActiveRejectsBlankTokens(string $plain): void
    {
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->never())->method('findOneByPlainToken');
        $entityManager = $this->createStub(EntityManagerInterface::class);

        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de rafraîchissement manquant.');

        (new RefreshTokenService($tokens, $entityManager))->requireActive($plain);
    }

    public static function blankTokenProvider(): iterable
    {
        yield 'vide' => [''];
        yield 'espaces' => ['   '];
    }

    public function testRequireActiveRejectsUnknownToken(): void
    {
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->once())->method('findOneByPlainToken')->with('inconnu')->willReturn(null);
        $entityManager = $this->createStub(EntityManagerInterface::class);

        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de rafraîchissement invalide ou expiré.');

        (new RefreshTokenService($tokens, $entityManager))->requireActive('inconnu');
    }

    public function testRequireActiveRejectsExpiredToken(): void
    {
        $user = new User();
        $expired = new RefreshToken($user, hash('sha256', 'expire'), new \DateTimeImmutable('-1 second'));
        $tokens = $this->createStub(RefreshTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturn($expired);
        $entityManager = $this->createStub(EntityManagerInterface::class);

        self::assertTrue($expired->isExpired());
        self::assertFalse($expired->isActive());
        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de rafraîchissement invalide ou expiré.');

        (new RefreshTokenService($tokens, $entityManager))->requireActive('expire');
    }

    public function testRequireActiveRejectsRevokedToken(): void
    {
        $user = new User();
        $revoked = new RefreshToken($user, hash('sha256', 'revoque'), new \DateTimeImmutable('+1 day'));
        $revoked->revoke();
        $tokens = $this->createStub(RefreshTokenRepository::class);
        $tokens->method('findOneByPlainToken')->willReturn($revoked);
        $entityManager = $this->createStub(EntityManagerInterface::class);

        $this->expectException(RefreshTokenException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de rafraîchissement invalide ou expiré.');

        (new RefreshTokenService($tokens, $entityManager))->requireActive('revoque');
    }

    public function testIsSessionActiveDelegatesToRepository(): void
    {
        $user = new User();
        $active = new RefreshToken($user, hash('sha256', 'actif'), new \DateTimeImmutable('+1 day'));
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->exactly(2))
            ->method('findActive')
            ->with(9)
            ->willReturnOnConsecutiveCalls($active, null);
        $service = new RefreshTokenService($tokens, $this->createStub(EntityManagerInterface::class));

        self::assertTrue($service->isSessionActive(9));
        self::assertFalse($service->isSessionActive(9));
    }

    public function testRevokeTargetsBothTheJwtSessionAndThePlainToken(): void
    {
        $user = new User();
        $session = new RefreshToken($user, hash('sha256', 'session'), new \DateTimeImmutable('+1 day'));
        $plainToken = new RefreshToken($user, hash('sha256', 'cookie'), new \DateTimeImmutable('+1 day'));

        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->once())->method('find')->with(5)->willReturn($session);
        $tokens->expects($this->once())->method('findOneByPlainToken')->with('cookie')->willReturn($plainToken);
        $service = new RefreshTokenService($tokens, $this->createStub(EntityManagerInterface::class));

        $service->revoke(5, 'cookie');

        self::assertTrue($session->isRevoked());
        self::assertTrue($plainToken->isRevoked());
    }

    public function testRevokeIgnoresNullSessionAndBlankToken(): void
    {
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->never())->method('find');
        $tokens->expects($this->never())->method('findOneByPlainToken');
        $service = new RefreshTokenService($tokens, $this->createStub(EntityManagerInterface::class));

        $service->revoke(null, '  ');
    }

    public function testRevokeAllForUserIsDelegated(): void
    {
        $user = new User();
        $tokens = $this->createMock(RefreshTokenRepository::class);
        $tokens->expects($this->once())->method('revokeAllForUser')->with($user);
        $service = new RefreshTokenService($tokens, $this->createStub(EntityManagerInterface::class));

        $service->revokeAllForUser($user);
    }
}
