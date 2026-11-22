<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\User;
use App\Repository\UserRepository;
use App\Security\EmailVerificationService;
use App\Security\VerificationException;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires de EmailVerificationService (T-AUTH-UT-02).
 */
final class EmailVerificationServiceTest extends TestCase
{
    public function testIssueStoresOnlyTheHashAndExpiresInTwentyFourHours(): void
    {
        $user = new User();
        $users = $this->createStub(UserRepository::class);
        $service = new EmailVerificationService($users);

        $before = time();
        $plain = $service->issue($user);
        $after = time();

        self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $plain);
        self::assertSame(hash('sha256', $plain), $user->getEmailVerificationTokenHash());
        self::assertStringNotContainsString($plain, (string) $user->getEmailVerificationTokenHash());
        self::assertNull($user->getEmailVerifiedAt());

        $expiresAt = $user->getEmailVerificationExpiresAt();
        self::assertNotNull($expiresAt);
        self::assertGreaterThanOrEqual($before + EmailVerificationService::TTL, $expiresAt->getTimestamp());
        self::assertLessThanOrEqual($after + EmailVerificationService::TTL, $expiresAt->getTimestamp());
    }

    public function testVerifyMarksTheEmailVerifiedAndClearsTheToken(): void
    {
        $user = new User();
        $user->setEmail('candidat@exemple.test');
        $users = $this->createMock(UserRepository::class);
        $service = new EmailVerificationService($users);
        $plain = $service->issue($user);
        $users->expects($this->once())
            ->method('findOneByEmailVerificationToken')
            ->with($plain)
            ->willReturn($user);

        self::assertSame($user, $service->verify($plain));
        self::assertTrue($user->isEmailVerified());
        self::assertNull($user->getEmailVerificationTokenHash());
        self::assertNull($user->getEmailVerificationExpiresAt());
        self::assertFalse($user->hasValidEmailVerification(hash('sha256', $plain)));
    }

    public function testVerifyRejectsBlankToken(): void
    {
        $users = $this->createMock(UserRepository::class);
        $users->expects($this->never())->method('findOneByEmailVerificationToken');

        $this->expectException(VerificationException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de vérification manquant.');

        (new EmailVerificationService($users))->verify('   ');
    }

    public function testVerifyRejectsUnknownToken(): void
    {
        $users = $this->createMock(UserRepository::class);
        $users->expects($this->once())
            ->method('findOneByEmailVerificationToken')
            ->with('inconnu')
            ->willReturn(null);

        $this->expectException(VerificationException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de vérification invalide ou expiré.');

        (new EmailVerificationService($users))->verify('inconnu');
    }

    public function testVerifyRejectsWrongTokenEvenWhenUserIsFound(): void
    {
        $user = new User();
        $service = new EmailVerificationService($this->createStub(UserRepository::class));
        $service->issue($user);

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmailVerificationToken')->willReturn($user);

        $this->expectException(VerificationException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de vérification invalide ou expiré.');

        (new EmailVerificationService($users))->verify('mauvais-jeton');
        self::assertFalse($user->isEmailVerified());
    }

    public function testVerifyRejectsExpiredToken(): void
    {
        $user = new User();
        $service = new EmailVerificationService($this->createStub(UserRepository::class));
        $plain = $service->issue($user);
        $user->startEmailVerification(
            hash('sha256', $plain),
            new \DateTimeImmutable('-1 minute')
        );

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmailVerificationToken')->willReturn($user);

        $this->expectException(VerificationException::class);
        $this->expectExceptionMessageIsOrContains('Jeton de vérification invalide ou expiré.');

        (new EmailVerificationService($users))->verify($plain);
    }

    public function testErrorMessageDoesNotRevealWhyATokenWasRejected(): void
    {
        $user = new User();
        $service = new EmailVerificationService($this->createStub(UserRepository::class));
        $plain = $service->issue($user);
        $user->startEmailVerification(hash('sha256', $plain), new \DateTimeImmutable('-1 minute'));

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmailVerificationToken')->willReturnOnConsecutiveCalls(null, $user, $user);
        $verifier = new EmailVerificationService($users);

        $messages = [];
        foreach (['inconnu', $plain . '-faux', $plain] as $candidate) {
            try {
                $verifier->verify($candidate);
            } catch (VerificationException $exception) {
                $messages[] = $exception->getMessage();
            }
        }

        self::assertCount(3, $messages);
        self::assertSame(array_fill(0, 3, 'Jeton de vérification invalide ou expiré.'), $messages);
        self::assertStringNotContainsString($plain, $messages[0]);
    }
}
