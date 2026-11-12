<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use App\Repository\UserRepository;
use App\Security\JwtException;
use App\Security\JwtService;
use App\Security\RefreshTokenException;
use App\Security\RefreshTokenService;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class AuthController extends AbstractController
{
    public function __construct(
        private readonly UserRepository $users,
        private readonly CampaignRepository $campaigns,
        private readonly CampaignMembershipRepository $memberships,
        private readonly UserPasswordHasherInterface $passwordHasher,
        private readonly JwtService $jwt,
        private readonly RefreshTokenService $refreshTokens,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/auth/register', name: 'api_auth_register', methods: ['POST'])]
    public function register(Request $request): JsonResponse
    {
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

        $this->entityManager->persist($user);
        $this->entityManager->flush();

        return $this->tokenResponse($user, Response::HTTP_CREATED);
    }

    #[Route('/api/auth/login', name: 'api_auth_login', methods: ['POST'])]
    public function login(Request $request): JsonResponse
    {
        $payload = $this->payload($request);
        $email = trim((string) ($payload['email'] ?? ''));
        $password = (string) ($payload['password'] ?? '');

        $user = $this->users->findOneByEmail($email);
        if (null === $user || !$this->passwordHasher->isPasswordValid($user, $password)) {
            return new JsonResponse([
                'error' => 'Identifiants invalides.',
            ], Response::HTTP_UNAUTHORIZED);
        }

        return $this->tokenResponse($user);
    }

    #[Route('/api/auth/refresh', name: 'api_auth_refresh', methods: ['POST'])]
    public function refresh(Request $request): JsonResponse
    {
        $payload = $this->payload($request);
        $refreshToken = (string) ($payload['refresh_token'] ?? '');

        try {
            $rotated = $this->refreshTokens->rotate($refreshToken);
        } catch (RefreshTokenException $exception) {
            return new JsonResponse([
                'error' => 'Session expirée.',
                'detail' => $exception->getMessage(),
            ], Response::HTTP_UNAUTHORIZED);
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
        $refreshToken = isset($body['refresh_token']) ? (string) $body['refresh_token'] : null;

        $this->refreshTokens->revoke($sessionId, $refreshToken);
        $this->entityManager->flush();

        return new JsonResponse(['ok' => true]);
    }

    #[Route('/api/me', name: 'api_me', methods: ['GET'])]
    public function me(#[CurrentUser] User $user): JsonResponse
    {
        return new JsonResponse($this->userPayload($user));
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
        return new JsonResponse([
            'token' => $this->jwt->issue($user, $sessionId),
            'expires_in' => $this->jwt->getTtl(),
            'refresh_token' => $refreshToken,
            'refresh_expires_in' => RefreshTokenService::TTL,
            'user' => $this->userPayload($user),
        ], $status);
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
            ];
        }

        return [
            'id' => $user->getId(),
            'email' => $user->getEmail(),
            'display_name' => $user->getDisplayName(),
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
