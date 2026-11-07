<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\CampaignMembership;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CampaignRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class CampaignMembersController extends AbstractController
{
    public function __construct(
        private readonly CampaignRepository $campaigns,
        private readonly CampaignMembershipRepository $memberships,
    ) {
    }

    #[Route('/api/campaigns/{id}/members', name: 'api_campaign_members', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function __invoke(int $id): JsonResponse
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            return new JsonResponse(['error' => 'Campagne introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $this->denyAccessUnlessGranted('CAMPAIGN_MANAGE_MEMBERS', $campaign);

        $members = [];
        $owner = $campaign->getOwner();
        if (null !== $owner) {
            $members[$owner->getId()] = [
                'id' => $owner->getId(),
                'display_name' => $owner->getDisplayName(),
                'email' => $owner->getEmail(),
                'role' => CampaignMembership::ROLE_GM,
            ];
        }

        foreach ($this->memberships->findByCampaign($campaign) as $membership) {
            $user = $membership->getUser();
            if (null === $user || isset($members[$user->getId()])) {
                continue;
            }

            $members[$user->getId()] = [
                'id' => $user->getId(),
                'display_name' => $user->getDisplayName(),
                'email' => $user->getEmail(),
                'role' => $membership->getRole(),
            ];
        }

        return new JsonResponse(array_values($members));
    }
}
