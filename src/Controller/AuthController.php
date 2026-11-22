<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\User;
use App\Mail\MailService;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use App\Repository\UserRepository;
use App\Security\EmailVerificationService;
use App\Security\JwtException;
use App\Security\JwtService;
use App\Security\PasswordResetException;
use App\Security\PasswordResetService;
use App\Security\RateLimit;
use App\Security\RateLimiter;
use App\Security\RefreshTokenException;
use App\Security\RefreshTokenService;
use App\Security\TwoFactorChallengeService;
use App\Security\TwoFactorException;
use App\Security\TwoFactorRateLimiter;
use App\Security\TwoFactorRecoveryCodeService;
use App\Security\TwoFactorService;
use App\Security\VerificationException;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class AuthController extends AbstractController
{
    /** Cookie opaque : le refresh token n'est jamais exposé au JavaScript. */
    private const REFRESH_COOKIE = 'gma_refresh';

    public function __construct(
        private readonly UserRepository $users,
        private readonly CampaignRepository $campaigns,
        private readonly CampaignMembershipRepository $memberships,
        private readonly UserPasswordHasherInterface $passwordHasher,
        private readonly JwtService $jwt,
        private readonly RefreshTokenService $refreshTokens,
        private readonly EmailVerificationService $emailVerification,
        private readonly PasswordResetService $passwordResets,
        private readonly MailService $mailer,
        private readonly RateLimiter $rateLimiter,
        private readonly TwoFactorService $twoFactor,
        private readonly TwoFactorChallengeService $twoFactorChallenges,
        private readonly TwoFactorRateLimiter $twoFactorLimiter,
        private readonly TwoFactorRecoveryCodeService $recoveryCodes,
        private readonly EntityManagerInterface $entityManager,
        #[Autowire('%env(int:LOGIN_RATE_LIMIT)%')]
        private readonly int $loginLimit = 5,
        #[Autowire('%env(int:LOGIN_RATE_WINDOW)%')]
        private readonly int $loginWindow = 300,
        #[Autowire('%env(int:REGISTER_RATE_LIMIT)%')]
        private readonly int $registerLimit = 10,
        #[Autowire('%env(int:REGISTER_RATE_WINDOW)%')]
        private readonly int $registerWindow = 3600,
        #[Autowire('%env(int:RECOVERY_RATE_LIMIT)%')]
        private readonly int $recoveryLimit = 5,
        #[Autowire('%env(int:RECOVERY_RATE_WINDOW)%')]
        private readonly int $recoveryWindow = 900,
        #[Autowire('%env(APP_URL)%')]
        private readonly string $appUrl = 'http://127.0.0.1:8000',
    ) {
    }

    #[Route('/api/auth/register', name: 'api_auth_register', methods: ['POST'])]
    public function register(Request $request): JsonResponse
    {
        $limit = $this->rateLimiter->hit(
            'register:' . $this->clientIp($request),
            $this->registerLimit,
            $this->registerWindow
        );
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        $payload = $this->payload($request);
        $email = trim((string) ($payload['email'] ?? ''));
        $password = (string) ($payload['password'] ?? '');
        $displayName = trim((string) ($payload['display_name'] ?? ''));

        $errors = [];
        if ('' === $email || !filter_var($email, \FILTER_VALIDATE_EMAIL)) {
            $errors[] = 'Une adresse email valide est obligatoire.';
        }
        if (\strlen($password) < 8) {
            $errors[] = 'Le mot de passe doit contenir au moins 8 caractères.';
        }
        if ([] !== $errors) {
            return $this->validationError($errors);
        }

        if (null !== $this->users->findOneByEmail($email)) {
            return new JsonResponse([
                'error' => 'Un compte existe déjà avec cette adresse email.',
            ], Response::HTTP_CONFLICT);
        }

        $user = new User();
        $user->setEmail($email);
        $user->setDisplayName('' !== $displayName ? $displayName : $this->defaultDisplayName($email));
        $user->setPassword($this->passwordHasher->hashPassword($user, $password));

        $verificationToken = $this->emailVerification->issue($user);

        $this->entityManager->persist($user);
        $this->entityManager->flush();

        $this->sendVerificationEmail($user, $verificationToken);

        return new JsonResponse([
            'user' => $this->userPayload($user),
            'email_verified' => false,
            'verification_required' => true,
            'message' => 'Un email de vérification a été envoyé. Consultez votre boîte pour activer votre compte.',
        ], Response::HTTP_CREATED);
    }

    #[Route('/api/auth/login', name: 'api_auth_login', methods: ['POST'])]
    public function login(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $payload = $this->payload($request);
        $email = mb_strtolower(trim((string) ($payload['email'] ?? '')));
        $password = (string) ($payload['password'] ?? '');

        $ip = $this->clientIp($request);
        $pairLimit = $this->rateLimiter->hit(
            'login:' . $ip . ':' . $email,
            $this->loginLimit,
            $this->loginWindow
        );
        $ipLimit = $this->rateLimiter->hit(
            'login-ip:' . $ip,
            $this->loginLimit * 4,
            $this->loginWindow
        );
        if (!$pairLimit->allowed || !$ipLimit->allowed) {
            return $this->tooManyRequests($pairLimit->allowed ? $ipLimit : $pairLimit);
        }

        $user = $this->users->findOneByEmail($email);
        if (null === $user || !$this->passwordHasher->isPasswordValid($user, $password)) {
            return new JsonResponse([
                'error' => 'Identifiants invalides.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        // Identifiants corrects : on remet les compteurs à zéro.
        $this->rateLimiter->reset('login:' . $ip . ':' . $email, $this->loginWindow);
        $this->rateLimiter->reset('login-ip:' . $ip, $this->loginWindow);

        if (!$user->isEmailVerified()) {
            return new JsonResponse([
                'error' => 'Votre adresse email n’est pas encore vérifiée. Consultez le message envoyé à l’inscription.',
                'code' => 'email_not_verified',
                'email' => $user->getEmail(),
            ], Response::HTTP_FORBIDDEN);
        }

        // Avec 2FA, aucun jeton n'est émis avant la vérification du second facteur.
        if ($user->isTwoFactorEnabled()) {
            $challenge = $this->twoFactorChallenges->issue('login', (int) $user->getId(), $ip);

            return $this->noStore(new JsonResponse([
                'two_factor_required' => true,
                'code' => 'two_factor_required',
                'challenge_token' => $challenge['token'],
                'expires_in' => $challenge['expires_in'],
                'email' => $user->getEmail(),
            ]));
        }

        return $this->tokenResponse($user);
    }

    #[Route('/api/auth/verify-email', name: 'api_auth_verify_email', methods: ['POST'])]
    public function verifyEmail(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $payload = $this->payload($request);
        $token = (string) ($payload['token'] ?? '');

        try {
            $user = $this->emailVerification->verify($token);
        } catch (VerificationException $exception) {
            return new JsonResponse(['error' => $exception->getMessage()], Response::HTTP_BAD_REQUEST);
        }

        $this->entityManager->flush();

        return $this->tokenResponse($user);
    }

    #[Route('/api/auth/resend-verification', name: 'api_auth_resend_verification', methods: ['POST'])]
    public function resendVerification(Request $request): JsonResponse
    {
        $payload = $this->payload($request);
        $email = mb_strtolower(trim((string) ($payload['email'] ?? '')));

        $limit = $this->recoveryLimit($request, $email, 'resend');
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        $user = '' !== $email ? $this->users->findOneByEmail($email) : null;
        if (null !== $user && !$user->isEmailVerified()) {
            $token = $this->emailVerification->issue($user);
            $this->entityManager->flush();
            $this->sendVerificationEmail($user, $token);
        }

        return new JsonResponse([
            'ok' => true,
            'message' => 'Si un compte non vérifié existe pour cette adresse, un email vient d’être envoyé.',
        ], Response::HTTP_ACCEPTED);
    }

    #[Route('/api/auth/forgot-password', name: 'api_auth_forgot_password', methods: ['POST'])]
    public function forgotPassword(Request $request): JsonResponse
    {
        $payload = $this->payload($request);
        $email = mb_strtolower(trim((string) ($payload['email'] ?? '')));

        $limit = $this->recoveryLimit($request, $email, 'forgot');
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        $user = '' !== $email ? $this->users->findOneByEmail($email) : null;
        if (null !== $user) {
            $token = $this->passwordResets->issue($user);
            $this->entityManager->flush();
            $this->sendPasswordResetEmail($user, $token);
        }

        return new JsonResponse([
            'ok' => true,
            'message' => 'Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.',
        ], Response::HTTP_ACCEPTED);
    }

    #[Route('/api/auth/reset-password', name: 'api_auth_reset_password', methods: ['POST'])]
    public function resetPassword(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $limit = $this->rateLimiter->hit(
            'reset:' . $this->clientIp($request),
            $this->recoveryLimit,
            $this->recoveryWindow
        );
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        $payload = $this->payload($request);
        $token = (string) ($payload['token'] ?? '');
        $password = (string) ($payload['password'] ?? '');

        if (\strlen($password) < 8) {
            return $this->validationError(['Le mot de passe doit contenir au moins 8 caractères.']);
        }

        try {
            $user = $this->passwordResets->consume($token);
        } catch (PasswordResetException $exception) {
            return new JsonResponse(['error' => $exception->getMessage()], Response::HTTP_BAD_REQUEST);
        }

        $user->setPassword($this->passwordHasher->hashPassword($user, $password));
        $this->refreshTokens->revokeAllForUser($user);
        // Un reset de mot de passe révoque aussi le second facteur : il devra
        // être reconfiguré après reconnexion (T-2FA-09).
        $wasEnabled = $user->isTwoFactorEnabled();
        $secret = $user->getTwoFactorSecret();
        $user->disableTwoFactor();
        $this->recoveryCodes->deleteForUser($user);
        if (null !== $secret && null !== $user->getId()) {
            $this->twoFactor->clearReplay((int) $user->getId(), $this->twoFactor->decryptSecret($secret));
        }
        $this->entityManager->flush();
        if ($wasEnabled) {
            $this->sendSecurityEmail(
                $user,
                'two-factor-disabled.txt.twig',
                'Double authentification désactivée après réinitialisation'
            );
        }

        return $this->tokenResponse($user);
    }

    #[Route('/api/auth/refresh', name: 'api_auth_refresh', methods: ['POST'])]
    public function refresh(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $payload = $this->payload($request);
        $cookieToken = $request->cookies->get(self::REFRESH_COOKIE);
        // Le cookie reste la source de vérité ; le corps n'est accepté que pour
        // les anciens clients qui n'ont pas encore le cookie.
        $refreshToken = \is_string($cookieToken) && '' !== $cookieToken
            ? $cookieToken
            : (string) ($payload['refresh_token'] ?? '');

        try {
            $rotated = $this->refreshTokens->rotate($refreshToken);
        } catch (RefreshTokenException $exception) {
            $response = new JsonResponse([
                'error' => 'Session expirée.',
                'detail' => $exception->getMessage(),
            ], Response::HTTP_UNAUTHORIZED);
            $this->clearRefreshCookie($response);

            return $response;
        }

        $this->entityManager->flush();

        return $this->sessionResponse(
            $rotated['user'],
            $rotated['token'],
            (int) $rotated['entity']->getId()
        );
    }

    #[Route('/api/auth/logout', name: 'api_auth_logout', methods: ['POST'])]
    public function logout(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $sessionId = null;
        $header = (string) $request->headers->get('Authorization');
        if (str_starts_with($header, 'Bearer ')) {
            try {
                $payload = $this->jwt->decode(trim(substr($header, 7)));
                $sessionId = isset($payload['sid']) ? (int) $payload['sid'] : null;
            } catch (JwtException) {
                // L'authentificateur a déjà validé le token ; on révoque seulement
                // le refresh token transmis s'il est présent.
            }
        }

        $body = $this->payload($request);
        $cookieToken = $request->cookies->get(self::REFRESH_COOKIE);
        $refreshToken = \is_string($cookieToken) && '' !== $cookieToken
            ? $cookieToken
            : (isset($body['refresh_token']) ? (string) $body['refresh_token'] : null);

        $this->refreshTokens->revoke($sessionId, $refreshToken);
        $this->entityManager->flush();

        $response = new JsonResponse(['ok' => true]);
        $this->clearRefreshCookie($response);

        return $response;
    }

    #[Route('/api/auth/2fa/enable', name: 'api_auth_2fa_enable', methods: ['POST'])]
    public function enableTwoFactor(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }
        if ($user->isTwoFactorEnabled()) {
            return new JsonResponse([
                'error' => 'La double authentification est déjà activée.',
                'code' => 'two_factor_already_enabled',
            ], Response::HTTP_CONFLICT);
        }

        $secret = $this->twoFactor->generateSecret();
        $challenge = $this->twoFactorChallenges->issue(
            'enable',
            (int) $user->getId(),
            $this->clientIp($request),
            ['secret' => $this->twoFactor->encryptSecret($secret)]
        );

        return $this->noStore(new JsonResponse([
            'challenge_token' => $challenge['token'],
            'expires_in' => $challenge['expires_in'],
            'secret' => $secret,
            'otpauth_url' => $this->twoFactor->provisioningUri($user->getEmail(), $secret),
        ]));
    }

    #[Route('/api/auth/2fa/confirm', name: 'api_auth_2fa_confirm', methods: ['POST'])]
    public function confirmTwoFactor(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $payload = $this->payload($request);
        $token = (string) ($payload['challenge_token'] ?? '');
        $code = (string) ($payload['code'] ?? '');
        $limit = $this->twoFactorLimiter->hit((int) $user->getId(), $this->clientIp($request));
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        try {
            $data = $this->twoFactorChallenges->peek($token, 'enable', (int) $user->getId());
            $secret = $this->twoFactor->decryptSecret((string) $data['secret']);
            if (!$this->twoFactor->verifyCode($secret, $code)) {
                return new JsonResponse([
                    'error' => 'Code de vérification invalide.',
                    'code' => 'invalid_2fa_code',
                ], Response::HTTP_BAD_REQUEST);
            }
            $this->twoFactorChallenges->consume($token, 'enable', (int) $user->getId());
        } catch (TwoFactorException $exception) {
            return new JsonResponse([
                'error' => $exception->getMessage(),
                'code' => 'invalid_challenge',
            ], Response::HTTP_BAD_REQUEST);
        }

        // Le secret lisible sert uniquement à valider le code ; la base ne
        // conserve jamais que la version chiffrée (AES-256-GCM).
        $user->setTwoFactorSecret($this->twoFactor->encryptSecret($secret));
        $user->enableTwoFactor();
        // Toute session ouverte avant l'activation est révoquée ; une nouvelle
        // est émise ci-dessous pour ne pas déconnecter l'utilisateur courant.
        $this->refreshTokens->revokeAllForUser($user);
        $recoveryCodes = $this->recoveryCodes->regenerate($user);
        $this->entityManager->flush();
        $this->twoFactorLimiter->reset((int) $user->getId(), $this->clientIp($request));

        $this->sendSecurityEmail(
            $user,
            'two-factor-enabled.txt.twig',
            'Double authentification activée'
        );

        return $this->withSessionData($this->tokenResponse($user), [
            'two_factor_enabled' => true,
            'two_factor_configured_at' => $user->getTwoFactorEnabledAt()?->format(\DateTimeInterface::ATOM),
            'recovery_codes' => $recoveryCodes,
        ]);
    }

    #[Route('/api/auth/2fa/verify', name: 'api_auth_2fa_verify', methods: ['POST'])]
    public function verifyTwoFactor(Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }

        $payload = $this->payload($request);
        $token = (string) ($payload['challenge_token'] ?? '');
        $code = (string) ($payload['code'] ?? $payload['recovery_code'] ?? '');
        $ip = $this->clientIp($request);

        try {
            $data = $this->twoFactorChallenges->peek($token, 'login');
        } catch (TwoFactorException $exception) {
            return $this->noStore(new JsonResponse([
                'error' => $exception->getMessage(),
                'code' => 'invalid_challenge',
            ], Response::HTTP_BAD_REQUEST));
        }

        $userId = (int) $data['user_id'];
        $limit = $this->twoFactorLimiter->hit($userId, $ip);
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }

        $user = $this->users->find($userId);
        if (null === $user || !$user->isTwoFactorEnabled()) {
            $this->twoFactorChallenges->invalidate($token);

            return new JsonResponse([
                'error' => 'Challenge 2FA invalide.',
                'code' => 'invalid_challenge',
            ], Response::HTTP_BAD_REQUEST);
        }

        $verified = false;
        try {
            if ($this->recoveryCodes->isRecoveryCode($code)) {
                $verified = $this->recoveryCodes->consume($user, $code);
            } else {
                $secret = $user->getTwoFactorSecret();
                $verified = null !== $secret
                    && $this->twoFactor->verifyCode($this->twoFactor->decryptSecret($secret), $code, $userId);
            }
        } catch (TwoFactorException) {
            $verified = false;
        }

        if (!$verified) {
            return new JsonResponse([
                'error' => 'Code de vérification invalide.',
                'code' => 'invalid_2fa_code',
            ], Response::HTTP_BAD_REQUEST);
        }

        $this->twoFactorChallenges->consume($token, 'login', $userId);
        $this->twoFactorLimiter->reset($userId, $ip);

        return $this->tokenResponse($user);
    }

    #[Route('/api/auth/2fa/disable', name: 'api_auth_2fa_disable', methods: ['POST'])]
    public function disableTwoFactor(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }
        if (!$user->isTwoFactorEnabled()) {
            return new JsonResponse([
                'error' => 'La double authentification n’est pas activée.',
                'code' => 'two_factor_not_enabled',
            ], Response::HTTP_BAD_REQUEST);
        }

        $payload = $this->payload($request);
        $ip = $this->clientIp($request);
        $limit = $this->twoFactorLimiter->hit((int) $user->getId(), $ip);
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }
        if (!$this->verifySecondFactorWithPassword($user, $payload)) {
            return new JsonResponse([
                'error' => 'Mot de passe ou code 2FA invalide.',
                'code' => 'invalid_2fa_credentials',
            ], Response::HTTP_BAD_REQUEST);
        }

        $secret = $user->getTwoFactorSecret();
        $user->disableTwoFactor();
        $this->recoveryCodes->deleteForUser($user);
        $this->refreshTokens->revokeAllForUser($user);
        if (null !== $secret) {
            $this->twoFactor->clearReplay((int) $user->getId(), $this->twoFactor->decryptSecret($secret));
        }
        $this->entityManager->flush();
        $this->twoFactorLimiter->reset((int) $user->getId(), $ip);

        $this->sendSecurityEmail(
            $user,
            'two-factor-disabled.txt.twig',
            'Double authentification désactivée'
        );

        return $this->withSessionData($this->tokenResponse($user), ['two_factor_enabled' => false]);
    }

    #[Route('/api/auth/2fa/recovery-codes', name: 'api_auth_2fa_recovery_codes', methods: ['POST'])]
    public function regenerateRecoveryCodes(#[CurrentUser] User $user, Request $request): JsonResponse
    {
        if (null !== $rejection = $this->rejectCrossSite($request)) {
            return $rejection;
        }
        if (!$user->isTwoFactorEnabled()) {
            return new JsonResponse([
                'error' => 'La double authentification n’est pas activée.',
                'code' => 'two_factor_not_enabled',
            ], Response::HTTP_BAD_REQUEST);
        }

        $payload = $this->payload($request);
        $ip = $this->clientIp($request);
        $limit = $this->twoFactorLimiter->hit((int) $user->getId(), $ip);
        if (!$limit->allowed) {
            return $this->tooManyRequests($limit);
        }
        if (!$this->verifySecondFactorWithPassword($user, $payload)) {
            return new JsonResponse([
                'error' => 'Mot de passe ou code 2FA invalide.',
                'code' => 'invalid_2fa_credentials',
            ], Response::HTTP_BAD_REQUEST);
        }

        $codes = $this->recoveryCodes->regenerate($user);
        $this->twoFactorLimiter->reset((int) $user->getId(), $ip);
        $this->sendSecurityEmail(
            $user,
            'two-factor-recovery-regenerated.txt.twig',
            'Codes de secours 2FA régénérés'
        );

        return $this->noStore(new JsonResponse([
            'recovery_codes' => $codes,
            'count' => \count($codes),
            'message' => 'Enregistrez ces codes : ils ne seront plus affichés.',
        ]));
    }

    #[Route('/api/me', name: 'api_me', methods: ['GET'])]
    public function me(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse($this->userPayload($user));
    }

    private function sendVerificationEmail(User $user, string $token): void
    {
        $this->mailer->sendTemplate(
            $user->getEmail(),
            'Vérifiez votre adresse email',
            'email/verification.txt.twig',
            [
                'displayName' => $user->getDisplayName(),
                'link' => $this->mailer->link('verify-email/' . $token),
            ]
        );
    }

    private function sendPasswordResetEmail(User $user, string $token): void
    {
        $this->mailer->sendTemplate(
            $user->getEmail(),
            'Réinitialisation de votre mot de passe',
            'email/reset-password.txt.twig',
            [
                'displayName' => $user->getDisplayName(),
                'link' => $this->mailer->link('reset-password/' . $token),
            ]
        );
    }

    private function sendSecurityEmail(User $user, string $template, string $subject): void
    {
        $this->mailer->sendTemplate(
            $user->getEmail(),
            $subject,
            'email/' . $template,
            [
                'displayName' => $user->getDisplayName(),
                'link' => $this->mailer->link('reset-password'),
            ]
        );
    }

    private function verifySecondFactorWithPassword(User $user, array $payload): bool
    {
        $password = (string) ($payload['password'] ?? '');
        $code = (string) ($payload['code'] ?? '');
        if (!$this->passwordHasher->isPasswordValid($user, $password)) {
            return false;
        }

        $stored = $user->getTwoFactorSecret();
        if (null === $stored || '' === $code) {
            return false;
        }

        try {
            if ($this->twoFactor->verifyCode(
                $this->twoFactor->decryptSecret($stored),
                $code,
                (int) $user->getId()
            )) {
                return true;
            }
        } catch (TwoFactorException) {
            return false;
        }

        return $this->recoveryCodes->isRecoveryCode($code) && $this->recoveryCodes->consume($user, $code);
    }

    private function noStore(JsonResponse $response): JsonResponse
    {
        $response->headers->set('Cache-Control', 'no-store');

        return $response;
    }

    /** @param array<string, mixed> $data */
    private function withSessionData(JsonResponse $response, array $data): JsonResponse
    {
        $response->setData(array_merge((array) $response->getData(), $data));

        return $response;
    }

    private function tokenResponse(User $user, int $status = Response::HTTP_OK): JsonResponse
    {
        $issued = $this->refreshTokens->issue($user);
        $this->entityManager->flush();

        return $this->sessionResponse(
            $user,
            $issued['token'],
            (int) $issued['entity']->getId(),
            $status
        );
    }

    private function sessionResponse(
        User $user,
        string $refreshToken,
        int $sessionId,
        int $status = Response::HTTP_OK
    ): JsonResponse {
        $response = new JsonResponse([
            'token' => $this->jwt->issue($user, $sessionId),
            'expires_in' => $this->jwt->getTtl(),
            'refresh_expires_in' => RefreshTokenService::TTL,
            'user' => $this->userPayload($user),
        ], $status);
        $response->headers->set('Cache-Control', 'no-store');
        $response->headers->setCookie(new Cookie(
            self::REFRESH_COOKIE,
            $refreshToken,
            time() + RefreshTokenService::TTL,
            '/api/auth',
            null,
            str_starts_with($this->appUrl, 'https://'),
            true,
            false,
            Cookie::SAMESITE_STRICT
        ));

        return $response;
    }

    private function clearRefreshCookie(JsonResponse $response): void
    {
        $response->headers->clearCookie(
            self::REFRESH_COOKIE,
            '/api/auth',
            null,
            str_starts_with($this->appUrl, 'https://'),
            true,
            Cookie::SAMESITE_STRICT
        );
        $response->headers->set('Cache-Control', 'no-store');
    }

    /** @return array<string, mixed> */
    private function userPayload(User $user): array
    {
        $campaigns = [];

        foreach ($this->campaigns->findBy(['owner' => $user], ['title' => 'ASC']) as $campaign) {
            $campaigns[$campaign->getId()] = [
                'id' => $campaign->getId(),
                'title' => $campaign->getTitle(),
                'system' => $campaign->getSystem(),
                'role' => 'gm',
                'owner' => true,
            ];
        }

        foreach ($this->memberships->findBy(['user' => $user]) as $membership) {
            $campaign = $membership->getCampaign();
            if (null === $campaign || isset($campaigns[$campaign->getId()])) {
                continue;
            }

            $campaigns[$campaign->getId()] = [
                'id' => $campaign->getId(),
                'title' => $campaign->getTitle(),
                'system' => $campaign->getSystem(),
                'role' => $membership->getRole(),
                'owner' => false,
            ];
        }

        return [
            'id' => $user->getId(),
            'email' => $user->getEmail(),
            'display_name' => $user->getDisplayName(),
            'email_verified' => $user->isEmailVerified(),
            'two_factor_enabled' => $user->isTwoFactorEnabled(),
            'two_factor_configured_at' => $user->getTwoFactorEnabledAt()?->format(\DateTimeInterface::ATOM),
            'campaigns' => array_values($campaigns),
        ];
    }

    /** @return array<string, mixed> */
    private function payload(Request $request): array
    {
        try {
            $payload = json_decode($request->getContent(), true, 512, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return [];
        }

        return \is_array($payload) ? $payload : [];
    }

    private function recoveryLimit(Request $request, string $email, string $scope): RateLimit
    {
        $ipLimit = $this->rateLimiter->hit(
            $scope . '-ip:' . $this->clientIp($request),
            $this->recoveryLimit,
            $this->recoveryWindow
        );
        if (!$ipLimit->allowed) {
            return $ipLimit;
        }

        return $this->rateLimiter->hit(
            $scope . ':' . $email,
            $this->recoveryLimit,
            $this->recoveryWindow
        );
    }

    private function clientIp(Request $request): string
    {
        return $request->getClientIp() ?? 'inconnu';
    }

    /**
     * Le cookie de session est SameSite=Strict ; on refuse en plus toute requête
     * dont l'en-tête Origin provient d'un autre hôte, même si un proxy la transmet.
     */
    private function rejectCrossSite(Request $request): ?JsonResponse
    {
        return $this->isCrossSite($request)
            ? new JsonResponse(['error' => 'Requête refusée (CSRF).'], Response::HTTP_FORBIDDEN)
            : null;
    }

    private function isCrossSite(Request $request): bool
    {
        $origin = $request->headers->get('Origin');
        if (null === $origin || '' === $origin) {
            return false;
        }

        $host = parse_url($origin, \PHP_URL_HOST);

        return !\is_string($host) || !hash_equals($request->getHost(), $host);
    }

    private function tooManyRequests(RateLimit $limit): JsonResponse
    {
        $response = new JsonResponse([
            'error' => 'Trop de tentatives. Patientez quelques instants avant de réessayer.',
        ], Response::HTTP_TOO_MANY_REQUESTS);
        $response->headers->set('Retry-After', (string) $limit->retryAfter);

        return $response;
    }

    /** @param list<string> $errors */
    private function validationError(array $errors): JsonResponse
    {
        return new JsonResponse([
            'error' => implode(' ', $errors),
            'violations' => array_map(
                static fn (string $message): array => ['message' => $message],
                $errors
            ),
        ], Response::HTTP_UNPROCESSABLE_ENTITY);
    }

    private function defaultDisplayName(string $email): string
    {
        $local = explode('@', $email)[0] ?? $email;

        return ucfirst($local);
    }
}
