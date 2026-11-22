<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\CampaignStatsController;
use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\Note;
use App\Entity\Npc;
use App\Entity\Quest;
use App\Entity\Scene;
use App\GameSystem\Dnd5eSystem;
use App\GameSystem\GameSystemRegistry;
use App\Repository\CampaignRepository;
use App\Repository\CharacterRepository;
use App\Repository\NoteRepository;
use App\Repository\NpcRepository;
use App\Repository\QuestRepository;
use App\Repository\SceneRepository;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;
use Symfony\Component\Serializer\SerializerInterface;

/**
 * Agrégation du dashboard et des capacités (T-FIX-04 / T-DASH-UT-01).
 */
final class CampaignStatsControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testOverviewPrefersTheActiveSceneAndCountsBothQuestKinds(): void
    {
        $campaign = $this->campaign();
        $active = (new Scene())->setTitle('Combat')->setStatus('active')->setOrderIndex(2);
        $planned = (new Scene())->setTitle('Taverne')->setStatus('planned')->setOrderIndex(1);
        $done = (new Scene())->setTitle('Prologue')->setStatus('done')->setOrderIndex(0);
        $quests = [
            (new Quest())->setTitle('Quête active')->setStatus('active'),
            (new Quest())->setTitle('Quête ouverte')->setStatus('open'),
            (new Quest())->setTitle('Quête fermée')->setStatus('closed'),
        ];
        $lastNote = (new Note())->setTitle('Dernier journal')->setSessionDate('2026-11-20');
        $payload = [];
        $context = [];
        $controller = $this->controller(
            $campaign,
            scenes: [$planned, $active, $done],
            quests: $quests,
            lastNote: $lastNote,
            noteCount: 4,
        );
        $controller->setContainer($this->controllerContainer(serializer: $this->serializerCapturing($payload, $context)));

        $response = $controller->overview(1);

        self::assertSame(200, $response->getStatusCode());
        self::assertSame($active, $payload['currentScene']);
        self::assertSame($quests[0], $payload['activeQuests'][0]);
        self::assertSame($quests[1], $payload['activeQuests'][1]);
        self::assertCount(2, $payload['activeQuests']);
        self::assertSame($lastNote, $payload['lastNote']);
        self::assertSame([
            'characters' => 0,
            'npcs' => 0,
            'scenes' => 3,
            'scenesDone' => 1,
            'quests' => 3,
            'questsActive' => 1,
            'notes' => 4,
        ], $payload['counts']);
        self::assertContains('campaign:read', $context['groups']);
    }

    public function testOverviewFallsBackToTheFirstPlannedScene(): void
    {
        $campaign = $this->campaign();
        $planned = (new Scene())->setTitle('Taverne')->setStatus('planned');
        $other = (new Scene())->setTitle('Forêt')->setStatus('planned');
        $payload = [];
        $controller = $this->controller($campaign, scenes: [$planned, $other]);
        $controller->setContainer($this->controllerContainer(serializer: $this->serializerCapturing($payload)));

        $controller->overview(1);

        self::assertSame($planned, $payload['currentScene']);
        self::assertSame(2, $payload['counts']['scenes']);
    }

    public function testOverviewRequiresAnExistingCampaign(): void
    {
        $campaigns = $this->createStub(CampaignRepository::class);
        $campaigns->method('find')->willReturn(null);
        $controller = $this->controller(campaigns: $campaigns);
        $controller->setContainer($this->controllerContainer());

        $this->expectException(NotFoundHttpException::class);
        $this->expectExceptionMessageIsOrContains('Campagne introuvable');

        $controller->overview(1);
    }

    public function testDeniedUserCannotReadTheOverview(): void
    {
        $controller = $this->controller($this->campaign());
        $controller->setContainer($this->controllerContainer(false));

        $this->expectException(AccessDeniedException::class);

        $controller->overview(1);
    }

    public function testFullReturnsAllCollections(): void
    {
        $campaign = $this->campaign();
        $character = (new Character())->setName('Héros');
        $npc = (new Npc())->setName('PNJ');
        $scene = (new Scene())->setTitle('Scène');
        $quest = (new Quest())->setTitle('Quête');
        $note = (new Note())->setTitle('Note');
        $payload = [];
        $controller = $this->controller(
            $campaign,
            characters: [$character],
            npcs: [$npc],
            scenes: [$scene],
            quests: [$quest],
            notes: [$note],
        );
        $controller->setContainer($this->controllerContainer(serializer: $this->serializerCapturing($payload)));

        $response = $controller->full(1);

        self::assertSame(200, $response->getStatusCode());
        self::assertSame($campaign, $payload['campaign']);
        self::assertSame([$character], $payload['characters']);
        self::assertSame([$npc], $payload['npcs']);
        self::assertSame([$scene], $payload['scenes']);
        self::assertSame([$quest], $payload['quests']);
        self::assertSame([$note], $payload['notes']);
    }

    public function testAbilitiesAreEnrichedWithCharacterAndSystemMetadata(): void
    {
        $campaign = $this->campaign();
        $character = (new Character())->setName('Héros')->setLevel(3)->setColor('#ffffff');
        $character->setFeatures([['name' => 'Second souffle', 'description' => 'Récupérer', 'used' => false]]);
        $character->setSpells([['name' => 'Light', 'level' => 0, 'prepared' => true]]);
        $this->setEntityId($character, 42);
        $controller = $this->controller($campaign, characters: [$character]);
        $controller->setContainer($this->controllerContainer());

        $response = $controller->abilities(1);

        self::assertSame(200, $response->getStatusCode());
        $data = $this->responseData($response);
        self::assertCount(2, $data);
        self::assertSame('feature', $data[0]['kind']);
        self::assertSame('Second souffle', $data[0]['name']);
        self::assertSame('dnd5e', $data[0]['system']);
        self::assertSame(42, $data[0]['character_id']);
        self::assertSame('Héros', $data[0]['character_name']);
        self::assertSame('#ffffff', $data[0]['character_color']);
        self::assertSame(3, $data[0]['level']);
        self::assertSame('spell', $data[1]['kind']);
    }

    private function campaign(): Campaign
    {
        $campaign = (new Campaign())->setTitle('Valmore')->setSystem('dnd5e');
        $this->setEntityId($campaign, 1);

        return $campaign;
    }

    private function controller(
        ?Campaign $campaign = null,
        ?CampaignRepository $campaigns = null,
        array $characters = [],
        array $npcs = [],
        array $scenes = [],
        array $quests = [],
        array $notes = [],
        ?Note $lastNote = null,
        int $noteCount = 0,
    ): CampaignStatsController {
        if (null === $campaigns) {
            $campaigns = $this->createStub(CampaignRepository::class);
            $campaigns->method('find')->willReturn($campaign ?? $this->campaign());
        }

        $characterRepository = $this->createStub(CharacterRepository::class);
        $characterRepository->method('findBy')->willReturn($characters);
        $npcRepository = $this->createStub(NpcRepository::class);
        $npcRepository->method('findBy')->willReturn($npcs);
        $sceneRepository = $this->createStub(SceneRepository::class);
        $sceneRepository->method('findBy')->willReturn($scenes);
        $questRepository = $this->createStub(QuestRepository::class);
        $questRepository->method('findBy')->willReturn($quests);
        $noteRepository = $this->createStub(NoteRepository::class);
        $noteRepository->method('findBy')->willReturn($notes);
        $noteRepository->method('findOneBy')->willReturn($lastNote);
        $noteRepository->method('count')->willReturn($noteCount);

        return new CampaignStatsController(
            $campaigns,
            $characterRepository,
            $npcRepository,
            $sceneRepository,
            $questRepository,
            $noteRepository,
            new GameSystemRegistry([new Dnd5eSystem()]),
        );
    }

    private function serializerCapturing(array &$payload, ?array &$context = null): SerializerInterface
    {
        $serializer = $this->createStub(SerializerInterface::class);
        $serializer->method('serialize')->willReturnCallback(
            function (mixed $data, string $format, array $options = []) use (&$payload, &$context): string {
                $payload = $data;
                $context = $options;

                return '{}';
            }
        );

        return $serializer;
    }
}
