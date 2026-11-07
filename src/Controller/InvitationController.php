<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\CampaignInvitation;
use App\Entity\CampaignMembership;
use App\Entity\User;
use App\Repository\CampaignInvitationRepository;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class InvitationController extends AbstractController
{
    public function __construct(
        private readonly CampaignRepository $campaigns,
        private readonly CampaignInvitationRepository $invitations,
        private readonly CampaignMembershipRepository $memberships,
        private readonly EntityManagerInterface $entityManager,
        #[Autowire('%env(APP_URL)%')]
        private readonly string $appUrl,
    ) {
    }

    #[Route('/api/campaigns/{id}/invitations', name: 'api_invitations_create', methods: ['POST'], requirements: ['id' => '\d+'])]
    public function create(Request $request, int $id): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_INVITE', $campaign);

        $payload = $this->payload($request);
        $maxUses = array_key_exists('max_uses', $payload) ? $payload['max_uses'] : 1;
        if (null !== $maxUses) {
            $maxUses = max(1, (int) $maxUses);
        }
        $expiresInDays = max(1, (int) ($payload['expires_in_days'] ?? 7));

        $invitation = new CampaignInvitation($campaign, $this->getUser(), $expiresInDays);
        $invitation->setToken(bin2hex(random_bytes(32)));
        $invitation->setMaxUses($maxUses);

        $this->entityManager->persist($invitation);
        $this->entityManager->flush();

        return new JsonResponse($this->toArray($invitation), Response::HTTP_CREATED);
    }

    #[Route('/api/campaigns/{id}/invitations', name: 'api_invitations_list', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function list(int $id): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_INVITE', $campaign);

        return new JsonResponse(array_map(
            fn (CampaignInvitation $invitation): array => $this->toArray($invitation),
            $this->invitations->findByCampaign($campaign)
        ));
    }

    #[Route('/api/campaigns/{id}/invitations/{invitationId}', name: 'api_invitations_revoke', methods: ['DELETE'], requirements: ['id' => '\d+', 'invitationId' => '\d+'])]
    public function revoke(int $id, int $invitationId): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_INVITE', $campaign);

        $invitation = $this->invitations->find($invitationId);
        if (null === $invitation || $invitation->getCampaign()?->getId() !== $campaign->getId()) {
            return $this->notFound('Invitation introuvable.');
        }

        $invitation->revoke();
        $this->entityManager->flush();

        return new JsonResponse(null, Response::HTTP_NO_CONTENT);
    }

    #[Route('/api/invitations/{token}', name: 'api_invitations_show', methods: ['GET'])]
    public function show(string $token): JsonResponse
    {
        $invitation = $this->invitations->findOneByToken($token);
        if (null === $invitation) {
            return $this->notFound('Invitation introuvable.');
        }

        $campaign = $invitation->getCampaign();
        $reason = $invitation->getInvalidReason();

        return new JsonResponse([
            'valid' => null === $reason,
            'reason' => $reason,
            'campaign' => null === $campaign ? null : [
                'id' => $campaign->getId(),
                'title' => $campaign->getTitle(),
                'system' => $campaign->getSystem(),
            ],
            'gm' => [
                'display_name' => $campaign?->getOwner()?->getDisplayName() ?? 'Maître de jeu',
            ],
            'expires_at' => $invitation->getExpiresAt()->format(\DateTimeInterface::ATOM),
        ]);
    }

    #[Route('/api/invitations/{token}/accept', name: 'api_invitations_accept', methods: ['POST'])]
    public function accept(string $token, #[CurrentUser] User $user): JsonResponse
    {
        $invitation = $this->invitations->findOneByToken($token);
        if (null === $invitation) {
            return $this->notFound('Invitation introuvable.');
        }

        $campaign = $invitation->getCampaign();
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        if ($campaign->getOwner()?->getId() === $user->getId()) {
            return new JsonResponse([
                'campaign' => ['id' => $campaign->getId(), 'title' => $campaign->getTitle()],
                'role' => 'gm',
            ]);
        }

        // Idempotent : un membre déjà inscrit peut rouvrir le lien sans consommer d’usage.
        $membership = $this->memberships->findFor($campaign, $user);
        if (null === $membership) {
            $reason = $invitation->getInvalidReason();
            if (null !== $reason) {
                return new JsonResponse([
                    'error' => $this->reasonMessage($reason),
                    'reason' => $reason,
                ], Response::HTTP_GONE);
            }

            $membership = new CampaignMembership($campaign, $user, CampaignMembership::ROLE_PLAYER);
            $this->entityManager->persist($membership);
            $invitation->incrementUsedCount();
            $this->entityManager->flush();
        }

        return new JsonResponse([
            'campaign' => ['id' => $campaign->getId(), 'title' => $campaign->getTitle()],
            'role' => $membership->getRole(),
        ]);
    }

    /** @return array<string, mixed> */
    private function toArray(CampaignInvitation $invitation): array
    {
        return [
            'id' => $invitation->getId(),
            'token' => $invitation->getToken(),
            'url' => rtrim($this->appUrl, '/') . '/#/invite/' . $invitation->getToken(),
            'max_uses' => $invitation->getMaxUses(),
            'used_count' => $invitation->getUsedCount(),
            'expires_at' => $invitation->getExpiresAt()->format(\DateTimeInterface::ATOM),
            'revoked_at' => $invitation->getRevokedAt()?->format(\DateTimeInterface::ATOM),
            'created_at' => $invitation->getCreatedAt()->format(\DateTimeInterface::ATOM),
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

    private function reasonMessage(string $reason): string
    {
        return match ($reason) {
            'expired' => 'Cette invitation a expiré.',
            'revoked' => 'Cette invitation a été révoquée.',
            'exhausted' => 'Cette invitation a atteint son nombre maximum d’utilisations.',
            default => 'Cette invitation n’est plus valide.',
        };
    }

    private function notFound(string $message): JsonResponse
    {
        return new JsonResponse(['error' => $message], Response::HTTP_NOT_FOUND);
    }
}
