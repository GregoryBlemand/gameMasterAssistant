<?php

declare(strict_types=1);

namespace App\Controller;

use App\Repository\SceneRepository;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

#[AsController]
final class SceneOrderController extends AbstractController
{
    public function __construct(
        private readonly SceneRepository $scenes,
        private readonly EntityManagerInterface $entityManager,
    ) {
    }

    #[Route('/api/scenes/reorder', name: 'api_scenes_reorder', methods: ['POST'], priority: 10)]
    public function __invoke(Request $request): JsonResponse
    {
        $payload = json_decode($request->getContent(), true);
        $order = \is_array($payload) ? ($payload['order'] ?? null) : null;

        if (!\is_array($order)) {
            return new JsonResponse(['error' => 'Liste d’identifiants attendue'], JsonResponse::HTTP_BAD_REQUEST);
        }

        $touchedCampaigns = [];
        foreach (array_values($order) as $index => $sceneId) {
            $scene = $this->scenes->find((int) $sceneId);
            if (null === $scene) {
                continue;
            }

            $campaign = $scene->getCampaign();
            if (null === $campaign) {
                continue;
            }

            $this->denyAccessUnlessGranted('CAMPAIGN_EDIT', $campaign);

            $scene->setOrderIndex($index);

            if (!isset($touchedCampaigns[spl_object_id($campaign)])) {
                $campaign->touch();
                $touchedCampaigns[spl_object_id($campaign)] = true;
            }
        }

        $this->entityManager->flush();

        return new JsonResponse(['ok' => true]);
    }
}
