<?php

declare(strict_types=1);

namespace App\Security;

use App\Repository\UserRepository;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Exception\AuthenticationException;
use Symfony\Component\Security\Core\Exception\CustomUserMessageAuthenticationException;
use Symfony\Component\Security\Http\Authenticator\AbstractAuthenticator;
use Symfony\Component\Security\Http\Authenticator\Passport\Badge\UserBadge;
use Symfony\Component\Security\Http\Authenticator\Passport\Passport;
use Symfony\Component\Security\Http\Authenticator\Passport\SelfValidatingPassport;
use Symfony\Component\Security\Http\EntryPoint\AuthenticationEntryPointInterface;

final class JwtAuthenticator extends AbstractAuthenticator implements AuthenticationEntryPointInterface
{
    public function __construct(
        private readonly JwtService $jwt,
        private readonly UserRepository $users,
        private readonly RefreshTokenService $refreshTokens,
    ) {
    }

    public function supports(Request $request): ?bool
    {
        return $request->headers->has('Authorization')
            && str_starts_with((string) $request->headers->get('Authorization'), 'Bearer ');
    }

    public function authenticate(Request $request): Passport
    {
        $header = (string) $request->headers->get('Authorization');
        $token = trim(substr($header, 7));

        if ('' === $token) {
            throw new CustomUserMessageAuthenticationException('Token manquant.');
        }

        try {
            $payload = $this->jwt->decode($token);
        } catch (JwtException $exception) {
            throw new CustomUserMessageAuthenticationException($exception->getMessage());
        }

        $userId = $payload['sub'] ?? null;
        if (null === $userId) {
            throw new CustomUserMessageAuthenticationException('Token sans utilisateur.');
        }

        $sessionId = $payload['sid'] ?? null;
        if (null === $sessionId || !$this->refreshTokens->isSessionActive((int) $sessionId)) {
            throw new CustomUserMessageAuthenticationException('Session expirée ou révoquée.');
        }

        $issuedAt = isset($payload['iat']) ? (int) $payload['iat'] : 0;

        return new SelfValidatingPassport(new UserBadge(
            (string) $userId,
            function (string $id) use ($issuedAt): object {
                $user = $this->users->find((int) $id);
                if (null === $user) {
                    throw new CustomUserMessageAuthenticationException('Utilisateur introuvable.');
                }

                $enabledAt = $user->getTwoFactorEnabledAt();
                if ($user->isTwoFactorEnabled() && null !== $enabledAt && $issuedAt < $enabledAt->getTimestamp()) {
                    throw new CustomUserMessageAuthenticationException('Session antérieure à l’activation de la 2FA.');
                }

                return $user;
            }
        ));
    }

    public function onAuthenticationSuccess(Request $request, \Symfony\Component\Security\Core\Authentication\Token\TokenInterface $token, string $firewallName): ?Response
    {
        return null;
    }

    public function onAuthenticationFailure(Request $request, AuthenticationException $exception): ?Response
    {
        return new JsonResponse([
            'error' => 'Authentification requise.',
            'detail' => $exception->getMessageKey(),
        ], Response::HTTP_UNAUTHORIZED);
    }

    public function start(Request $request, ?AuthenticationException $authException = null): Response
    {
        return new JsonResponse([
            'error' => 'Authentification requise.',
            'detail' => 'Fournissez un token Bearer valide.',
        ], Response::HTTP_UNAUTHORIZED);
    }
}
