<?php

declare(strict_types=1);

namespace App\Controller;

use App\GameSystem\GameSystemRegistry;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class GameSystemController extends AbstractController
{
    public function __construct(private readonly GameSystemRegistry $systems)
    {
    }

    #[Route('/api/game-systems', name: 'api_game_systems', methods: ['GET'])]
    public function index(): JsonResponse
    {
        return $this->json(array_values(array_map(
            static fn ($system) => $system->toArray(),
            $this->systems->all()
        )));
    }

    #[Route('/api/game-systems/{id}', name: 'api_game_system', methods: ['GET'], requirements: ['id' => '[a-z0-9_-]+'])]
    public function show(string $id): JsonResponse
    {
        if (!$this->systems->has($id)) {
            throw new NotFoundHttpException(sprintf('Système de jeu introuvable : « %s ».', $id));
        }

        return $this->json($this->systems->get($id)->toArray());
    }
}
