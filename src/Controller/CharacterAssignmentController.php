<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Repository\CharacterRepository;
use App\Repository\UserRepository;
use App\Security\Voter\CharacterVoter;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Attribution ou libération d'une fiche par le MJ (ou un co-MJ).
 *
 * Contrairement à la proposition, l'assignation est immédiate : le joueur
 * n'a rien à accepter. `user_id: null` libère la fiche.
 */
final class CharacterAssignmentController extends AbstractController
{
    public function __construct(
        private readonly CharacterRepository $characters,
        private readonly UserRepository $users,
        private readonly CampaignMembershipRepository $memberships,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/characters/{id}/assign', name: 'api_character_assign', methods: ['POST'], requirements: ['id' => '\d+'], priority: 10)]
    public function __invoke(Request $request, int $id): JsonResponse
    {
        $character = $this->characters->find($id);
        if (null === $character) {
            return new JsonResponse(['error' => 'Personnage introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $this->denyAccessUnlessGranted(CharacterVoter::ASSIGN, $character);

        $campaign = $character->getCampaign();
        if (null === $campaign) {
            return new JsonResponse(['error' => 'Personnage sans campagne.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $payload = $this->payload($request);
        if (!\array_key_exists('user_id', $payload) && !\array_key_exists('user', $payload)) {
            return new JsonResponse(['error' => 'Le champ user_id est requis.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $userId = $payload['user_id'] ?? $payload['user'] ?? null;
        if (\is_string($userId)) {
            $userId = '' === $userId ? null : (int) basename($userId);
        }

        if (null === $userId) {
            $character->allowPlayerReassignment(true);
            $character->setPlayer(null);
            $character->setProposedTo(null);
            $this->entityManager->flush();

            return new JsonResponse($this->summary($character));
        }

        $user = $this->users->find((int) $userId);
        if (null === $user) {
            return new JsonResponse(['error' => 'Joueur introuvable.'], Response::HTTP_NOT_FOUND);
        }

        if (!$this->memberships->hasMembership($campaign, $user)) {
            return new JsonResponse([
                'error' => 'Ce joueur n’est pas membre de la campagne.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $character->allowPlayerReassignment(true);
        $character->setPlayer($user);
        $character->setProposedTo(null);
        $this->entityManager->flush();

        return new JsonResponse($this->summary($character));
    }

    /** @return array<string, mixed> */
    private function summary(Character $character): array
    {
        return [
            'id' => $character->getId(),
            'name' => $character->getName(),
            'player_id' => $character->getPlayer()?->getId(),
            'player_display_name' => $character->getPlayerDisplayName(),
            'proposed_to_id' => $character->getProposedTo()?->getId(),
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
}
