<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\Campaign;
use App\Repository\CampaignRepository;
use App\Repository\CharacterRepository;
use App\Repository\NoteRepository;
use App\Repository\NpcRepository;
use App\Repository\QuestRepository;
use App\Repository\SceneRepository;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class CampaignStatsController extends AbstractController
{
    private const SERIALIZATION_GROUPS = [
        'read',
        'campaign:read',
        'character:read',
        'npc:read',
        'scene:read',
        'quest:read',
        'note:read',
    ];

    public function __construct(
        private readonly CampaignRepository $campaigns,
        private readonly CharacterRepository $characters,
        private readonly NpcRepository $npcs,
        private readonly SceneRepository $scenes,
        private readonly QuestRepository $quests,
        private readonly NoteRepository $notes,
    ) {
    }

    #[Route('/api/campaigns/{id}/overview', name: 'api_campaign_overview', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function overview(int $id): JsonResponse
    {
        $campaign = $this->findCampaign($id);
        $characters = $this->characters->findBy(['campaign' => $campaign], ['name' => 'ASC']);
        $npcs = $this->npcs->findBy(['campaign' => $campaign], ['name' => 'ASC']);
        $scenes = $this->scenes->findBy(['campaign' => $campaign], ['orderIndex' => 'ASC', 'id' => 'ASC']);
        $quests = $this->quests->findBy(['campaign' => $campaign], ['id' => 'ASC']);
        $lastNote = $this->notes->findOneBy(['campaign' => $campaign], ['sessionDate' => 'DESC', 'id' => 'DESC']);

        $currentScene = null;
        foreach ($scenes as $scene) {
            if ('active' === $scene->getStatus()) {
                $currentScene = $scene;
                break;
            }
        }
        if (null === $currentScene) {
            foreach ($scenes as $scene) {
                if ('planned' === $scene->getStatus()) {
                    $currentScene = $scene;
                    break;
                }
            }
        }

        $activeQuests = array_values(array_filter(
            $quests,
            static fn ($quest) => \in_array($quest->getStatus(), ['active', 'open'], true)
        ));

        return $this->json([
            'campaign' => $campaign,
            'counts' => [
                'characters' => \count($characters),
                'npcs' => \count($npcs),
                'scenes' => \count($scenes),
                'scenesDone' => \count(array_filter($scenes, static fn ($scene) => 'done' === $scene->getStatus())),
                'quests' => \count($quests),
                'questsActive' => \count(array_filter($quests, static fn ($quest) => 'active' === $quest->getStatus())),
                'notes' => $this->notes->count(['campaign' => $campaign]),
            ],
            'characters' => $characters,
            'currentScene' => $currentScene,
            'activeQuests' => $activeQuests,
            'lastNote' => $lastNote,
        ], 200, [], ['groups' => self::SERIALIZATION_GROUPS]);
    }

    #[Route('/api/campaigns/{id}/full', name: 'api_campaign_full', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function full(int $id): JsonResponse
    {
        $campaign = $this->findCampaign($id);

        return $this->json([
            'campaign' => $campaign,
            'characters' => $this->characters->findBy(['campaign' => $campaign], ['name' => 'ASC']),
            'npcs' => $this->npcs->findBy(['campaign' => $campaign], ['name' => 'ASC']),
            'scenes' => $this->scenes->findBy(['campaign' => $campaign], ['orderIndex' => 'ASC', 'id' => 'ASC']),
            'quests' => $this->quests->findBy(['campaign' => $campaign], ['id' => 'ASC']),
            'notes' => $this->notes->findBy(['campaign' => $campaign], ['id' => 'ASC']),
        ], 200, [], ['groups' => self::SERIALIZATION_GROUPS]);
    }

    #[Route('/api/campaigns/{id}/abilities', name: 'api_campaign_abilities', methods: ['GET'], requirements: ['id' => '\d+'])]
    public function abilities(int $id): JsonResponse
    {
        $campaign = $this->findCampaign($id);
        $characters = $this->characters->findBy(['campaign' => $campaign], ['name' => 'ASC']);
        $abilities = [];

        foreach ($characters as $character) {
            foreach ($character->getFeatures() as $feature) {
                $abilities[] = [
                    'kind' => 'feature',
                    'name' => $feature['name'] ?? '',
                    'description' => $feature['description'] ?? '',
                    'source' => $feature['source'] ?? '',
                    'uses' => $feature['uses'] ?? '',
                    'character_id' => $character->getId(),
                    'character_name' => $character->getName(),
                    'character_color' => $character->getColor(),
                    'level' => $character->getLevel(),
                ];
            }

            foreach ($character->getSpells() as $spell) {
                $abilities[] = [
                    'kind' => 'spell',
                    'name' => $spell['name'] ?? '',
                    'description' => $spell['description'] ?? '',
                    'school' => $spell['school'] ?? '',
                    'spell_level' => $spell['level'] ?? 0,
                    'casting_time' => $spell['casting_time'] ?? '',
                    'range' => $spell['range'] ?? '',
                    'duration' => $spell['duration'] ?? '',
                    'concentration' => (bool) ($spell['concentration'] ?? false),
                    'ritual' => (bool) ($spell['ritual'] ?? false),
                    'prepared' => false !== ($spell['prepared'] ?? true),
                    'character_id' => $character->getId(),
                    'character_name' => $character->getName(),
                    'character_color' => $character->getColor(),
                    'level' => $character->getLevel(),
                ];
            }
        }

        return $this->json($abilities);
    }

    private function findCampaign(int $id): Campaign
    {
        $campaign = $this->campaigns->find($id);
        if (null === $campaign) {
            throw new NotFoundHttpException('Campagne introuvable');
        }

        return $campaign;
    }
}
