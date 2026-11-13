<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\CampaignMembership;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use App\Repository\CharacterRepository;
use App\Repository\UserRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class CampaignMembersController extends AbstractController
{
    public function __construct(
        private readonly CampaignRepository $campaigns,
        private readonly CampaignMembershipRepository $memberships,
        private readonly UserRepository $users,
        private readonly CharacterRepository $characters,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/campaigns/{id}/members', name: 'api_campaign_members', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function list(int $id): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_MANAGE_MEMBERS', $campaign);

        $members = [];
        $owner = $campaign->getOwner();
        if (null !== $owner) {
            $members[$owner->getId()] = $this->memberSummary($owner->getId(), $owner->getDisplayName(), $owner->getEmail(), CampaignMembership::ROLE_GM, true);
        }

        foreach ($this->memberships->findByCampaign($campaign) as $membership) {
            $user = $membership->getUser();
            if (null === $user || isset($members[$user->getId()])) {
                continue;
            }

            $members[$user->getId()] = $this->memberSummary($user->getId(), $user->getDisplayName(), $user->getEmail(), $membership->getRole(), false);
        }

        return new JsonResponse(array_values($members));
    }

    #[Route('/api/campaigns/{id}/members/{userId}', name: 'api_campaign_member_update', methods: ['PATCH'], requirements: ['id' => '\d+', 'userId' => '\d+'])]
    public function updateRole(Request $request, int $id, int $userId): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_MANAGE_MEMBERS', $campaign);

        if ($campaign->getOwner()?->getId() === $userId) {
            return new JsonResponse([
                'error' => 'Le propriétaire de la campagne ne peut pas changer de rôle.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $user = $this->users->find($userId);
        $membership = null !== $user ? $this->memberships->findFor($campaign, $user) : null;
        if (null === $user || null === $membership) {
            return $this->notFound('Membre introuvable.');
        }

        $payload = $this->payload($request);
        $role = $payload['role'] ?? null;
        if (!\is_string($role) || !\in_array($role, [CampaignMembership::ROLE_GM, CampaignMembership::ROLE_PLAYER], true)) {
            return new JsonResponse([
                'error' => 'Le rôle doit valoir « gm » ou « player ».',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $membership->setRole($role);
        $this->entityManager->flush();

        return new JsonResponse($this->memberSummary($user->getId(), $user->getDisplayName(), $user->getEmail(), $membership->getRole(), false));
    }

    #[Route('/api/campaigns/{id}/members/{userId}', name: 'api_campaign_member_remove', methods: ['DELETE'], requirements: ['id' => '\d+', 'userId' => '\d+'])]
    public function remove(int $id, int $userId): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return $this->notFound('Campagne introuvable.');
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_MANAGE_MEMBERS', $campaign);

        if ($campaign->getOwner()?->getId() === $userId) {
            return new JsonResponse([
                'error' => 'Le propriétaire de la campagne ne peut pas être retiré.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $user = $this->users->find($userId);
        $membership = null !== $user ? $this->memberships->findFor($campaign, $user) : null;
        if (null === $user || null === $membership) {
            return $this->notFound('Membre introuvable.');
        }

        // Les fiches et propositions du joueur retiré redeviennent libres.
        foreach ($this->characters->findBy(['campaign' => $campaign, 'player' => $user]) as $character) {
            $character->allowPlayerReassignment(true);
            $character->setPlayer(null);
        }
        foreach ($this->characters->findBy(['campaign' => $campaign, 'proposedTo' => $user]) as $character) {
            $character->allowPlayerReassignment(true);
            $character->setProposedTo(null);
        }

        $this->entityManager->remove($membership);
        $this->entityManager->flush();

        return new JsonResponse(null, Response::HTTP_NO_CONTENT);
    }

    /** @return array<string, mixed> */
    private function memberSummary(int $id, string $displayName, string $email, string $role, bool $isOwner): array
    {
        return [
            'id' => $id,
            'display_name' => $displayName,
            'email' => $email,
            'role' => $role,
            'is_owner' => $isOwner,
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

    private function notFound(string $message): JsonResponse
    {
        return new JsonResponse(['error' => $message], Response::HTTP_NOT_FOUND);
    }
}
