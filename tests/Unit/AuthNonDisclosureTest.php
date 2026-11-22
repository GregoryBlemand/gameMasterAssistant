<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\AuthController;
use App\Entity\User;
use App\Mail\MailService;
use App\Mail\Transport\MailTransportInterface;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use App\Repository\PasswordResetTokenRepository;
use App\Repository\RefreshTokenRepository;
use App\Repository\TwoFactorRecoveryCodeRepository;
use App\Repository\UserRepository;
use App\Security\EmailVerificationService;
use App\Security\JwtService;
use App\Security\PasswordResetService;
use App\Security\RateLimiter;
use App\Security\RefreshTokenService;
use App\Security\TwoFactorChallengeService;
use App\Security\TwoFactorRateLimiter;
use App\Security\TwoFactorRecoveryCodeService;
use App\Security\TwoFactorService;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Cache\Adapter\ArrayAdapter;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Twig\Environment;

/**
 * Règles de non-divulgation des parcours de compte (T-AUTH-UT-03).
 *
 * Les deux endpoints qui révèlent l'envoi d'un email doivent répondre exactement
 * la même chose, que l'adresse existe ou non, afin d'éviter l'énumération de
 * comptes. Les mocks sont injectés dans le vrai contrôleur : aucune base ni
 * aucun serveur n'est nécessaire.
 */
final class AuthNonDisclosureTest extends TestCase
{
    public function testResendVerificationRepliesIdenticallyForKnownAndUnknownEmails(): void
    {
        $known = new User();
        $known->setEmail('connu@exemple.test');
        $known->setDisplayName('Connu');

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmail')->willReturnCallback(
            static fn (string $email): ?User => 'connu@exemple.test' === $email ? $known : null
        );
        $transport = $this->createMock(MailTransportInterface::class);
        $transport->expects($this->once())->method('send')->with('connu@exemple.test');
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('flush');

        $controller = $this->controller($users, $entityManager, $transport);
        $responseKnown = $controller->resendVerification($this->request(['email' => 'connu@exemple.test']));
        $responseUnknown = $controller->resendVerification($this->request(['email' => 'inconnu@exemple.test']));

        $this->assertSameResponse($responseKnown, $responseUnknown);
        self::assertStringNotContainsString('connu@exemple.test', (string) $responseUnknown->getContent());
        self::assertNotNull($known->getEmailVerificationTokenHash());
    }

    public function testForgotPasswordRepliesIdenticallyForKnownAndUnknownEmails(): void
    {
        $known = new User();
        $known->setEmail('connu@exemple.test');
        $known->setDisplayName('Connu');

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmail')->willReturnCallback(
            static fn (string $email): ?User => 'connu@exemple.test' === $email ? $known : null
        );
        $transport = $this->createMock(MailTransportInterface::class);
        $transport->expects($this->once())->method('send')->with('connu@exemple.test');
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('flush');

        $controller = $this->controller($users, $entityManager, $transport);
        $responseKnown = $controller->forgotPassword($this->request(['email' => 'connu@exemple.test']));
        $responseUnknown = $controller->forgotPassword($this->request(['email' => 'inconnu@exemple.test']));

        $this->assertSameResponse($responseKnown, $responseUnknown);
        self::assertStringNotContainsString('connu@exemple.test', (string) $responseUnknown->getContent());
    }

    public function testForgotPasswordDoesNotRevealWhetherTheAccountIsVerified(): void
    {
        $unverified = new User();
        $unverified->setEmail('non-verifie@exemple.test');
        $unverified->setDisplayName('Non vérifié');
        $verified = new User();
        $verified->setEmail('verifie@exemple.test');
        $verified->setDisplayName('Vérifié');
        $verified->markEmailVerified();

        $users = $this->createStub(UserRepository::class);
        $users->method('findOneByEmail')->willReturnCallback(
            static fn (string $email): ?User => match ($email) {
                'non-verifie@exemple.test' => $unverified,
                'verifie@exemple.test' => $verified,
                default => null,
            }
        );
        $transport = $this->createMock(MailTransportInterface::class);
        $transport->expects($this->exactly(2))->method('send');
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->exactly(2))->method('flush');

        $controller = $this->controller($users, $entityManager, $transport);
        $responseUnverified = $controller->forgotPassword($this->request(['email' => 'non-verifie@exemple.test']));
        $responseVerified = $controller->forgotPassword($this->request(['email' => 'verifie@exemple.test']));

        $this->assertSameResponse($responseUnverified, $responseVerified);
    }

    public function testMissingEmailDoesNotRevealAnythingEither(): void
    {
        $users = $this->createMock(UserRepository::class);
        $users->expects($this->never())->method('findOneByEmail');
        $transport = $this->createMock(MailTransportInterface::class);
        $transport->expects($this->never())->method('send');
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('flush');

        $controller = $this->controller($users, $entityManager, $transport);
        $response = $controller->forgotPassword($this->request([]));

        self::assertSame(Response::HTTP_ACCEPTED, $response->getStatusCode());
        self::assertSame(
            'Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.',
            json_decode((string) $response->getContent(), true, 512, \JSON_THROW_ON_ERROR)['message']
        );
    }

    private function assertSameResponse(JsonResponse $first, JsonResponse $second): void
    {
        self::assertSame($first->getStatusCode(), $second->getStatusCode());
        self::assertSame($first->getContent(), $second->getContent());
    }

    /** @param array<string, mixed> $payload */
    private function request(array $payload): Request
    {
        return Request::create(
            '/api/auth/endpoint',
            'POST',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'REMOTE_ADDR' => '203.0.113.10'],
            json_encode($payload, \JSON_THROW_ON_ERROR)
        );
    }

    private function controller(
        UserRepository $users,
        EntityManagerInterface $entityManager,
        MailTransportInterface $transport
    ): AuthController {
        $twig = $this->createStub(Environment::class);
        $twig->method('render')->willReturn('email de test');
        $cache = new ArrayAdapter();

        return new AuthController(
            $users,
            $this->createStub(CampaignRepository::class),
            $this->createStub(CampaignMembershipRepository::class),
            $this->createStub(UserPasswordHasherInterface::class),
            new JwtService('secret-de-test-pour-les-unit-tests'),
            new RefreshTokenService($this->createStub(RefreshTokenRepository::class), $entityManager),
            new EmailVerificationService($users),
            new PasswordResetService($this->createStub(PasswordResetTokenRepository::class), $entityManager),
            new MailService($transport, $twig, 'http://localhost'),
            new RateLimiter($cache),
            new TwoFactorService('secret-de-test-pour-les-unit-tests', $cache),
            new TwoFactorChallengeService($cache),
            new TwoFactorRateLimiter(new RateLimiter($cache)),
            new TwoFactorRecoveryCodeService(
                $this->createStub(TwoFactorRecoveryCodeRepository::class),
                $entityManager
            ),
            $entityManager,
        );
    }
}
