<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Character;
use App\Entity\CampaignMembership;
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
use Symfony\Component\Security\Http\Attribute\CurrentUser;

final class CharacterProposalController extends AbstractController
{
    public function __construct(
        private readonly CharacterRepository $characters,
        private readonly UserRepository $users,
        private readonly CampaignMembershipRepository $memberships,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/characters/{id}/propose', name: 'api_character_propose', methods: ['POST'], requirements: ['id' => '\d+'], priority: 10)]
    public function propose(Request $request, int $id): JsonResponse
    {
        $character = $this->findCharacter($id);
        $this->denyAccessUnlessGranted(CharacterVoter::PROPOSE, $character);

        $campaign = $character->getCampaign();
        if (null === $campaign) {
            return new JsonResponse(['error' => 'Personnage sans campagne.'], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        if (null !== $character->getPlayer()) {
            return new JsonResponse([
                'error' => 'Cette fiche est déjà attribuée. Libérez-la avant de la proposer.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $payload = $this->payload($request);
        $userId = $payload['user_id'] ?? $payload['user'] ?? null;
        if (\is_string($userId)) {
            $userId = (int) basename($userId);
        }

        $user = null !== $userId ? $this->users->find((int) $userId) : null;
        if (null === $user) {
            return new JsonResponse(['error' => 'Joueur introuvable.'], Response::HTTP_NOT_FOUND);
        }

        if (CampaignMembership::ROLE_PLAYER !== $this->memberships->roleFor($campaign, $user)) {
            return new JsonResponse([
                'error' => 'Ce joueur n’est pas un joueur de la campagne.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $character->setProposedTo($user);
        $this->entityManager->flush();

        return new JsonResponse($this->summary($character, $user));
    }

    #[Route('/api/characters/{id}/accept', name: 'api_character_accept', methods: ['POST'], requirements: ['id' => '\d+'], priority: 10)]
    public function accept(int $id, #[CurrentUser] User $user): JsonResponse
    {
        $character = $this->findCharacter($id);
        $this->denyAccessUnlessGranted(CharacterVoter::ACCEPT, $character);

        $character->allowPlayerReassignment(true);
        $character->setPlayer($user);
        $character->setProposedTo(null);
        $this->entityManager->flush();

        return new JsonResponse($this->summary($character, $user));
    }

    #[Route('/api/characters/{id}/refuse', name: 'api_character_refuse', methods: ['POST'], requirements: ['id' => '\d+'], priority: 10)]
    public function refuse(int $id, #[CurrentUser] User $user): JsonResponse
    {
        $character = $this->findCharacter($id);
        $this->denyAccessUnlessGranted(CharacterVoter::REFUSE, $character);

        $character->allowPlayerReassignment(true);
        $character->setProposedTo(null);
        $this->entityManager->flush();

        return new JsonResponse($this->summary($character, $user));
    }

    private function findCharacter(int $id): Character
    {
        $character = $this->characters->find($id);
        if (null === $character) {
            throw $this->createNotFoundException('Personnage introuvable.');
        }

        return $character;
    }

    /** @return array<string, mixed> */
    private function summary(Character $character, User $user): array
    {
        return [
            'id' => $character->getId(),
            'name' => $character->getName(),
            'player_id' => $character->getPlayer()?->getId(),
            'proposed_to_id' => $character->getProposedTo()?->getId(),
            'user_id' => $user->getId(),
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
