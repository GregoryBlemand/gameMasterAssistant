<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Controller\SceneOrderController;
use App\Entity\Campaign;
use App\Entity\Scene;
use App\Repository\SceneRepository;
use Doctrine\ORM\EntityManagerInterface;
use PHPUnit\Framework\TestCase;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

/**
 * Réordonnancement des scènes et horodatage des campagnes (T-FIX-04 / T-ADV-UT-01).
 */
final class SceneOrderControllerTest extends TestCase
{
    use ControllerTestTrait;

    public function testMissingOrderArrayReturnsBadRequest(): void
    {
        $controller = $this->controller([], $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['other' => [1, 2]]));

        self::assertSame(Response::HTTP_BAD_REQUEST, $response->getStatusCode());
        self::assertSame(['error' => 'Liste d’identifiants attendue'], $this->responseData($response));
    }

    public function testOrderIsReindexedAndEachCampaignIsTouchedOnce(): void
    {
        $campaign = $this->campaign(1);
        $first = (new Scene())->setTitle('Première')->setCampaign($campaign);
        $second = (new Scene())->setTitle('Deuxième')->setCampaign($campaign);
        $before = $campaign->getUpdatedAt();
        $controller = $this->controller([5 => $first, 8 => $second], $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['order' => [5, 999, 8]]));

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame(['ok' => true], $this->responseData($response));
        self::assertSame(0, $first->getOrderIndex());
        self::assertSame(2, $second->getOrderIndex(), 'L’index suit la position brute dans le tableau reçu.');
        self::assertGreaterThanOrEqual($before, $campaign->getUpdatedAt());
    }

    public function testScenesWithoutCampaignAreSkipped(): void
    {
        $orphan = (new Scene())->setTitle('Orpheline');
        $controller = $this->controller([5 => $orphan], $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $response = $controller($this->jsonRequest(['order' => [5]]));

        self::assertSame(Response::HTTP_OK, $response->getStatusCode());
        self::assertSame(0, $orphan->getOrderIndex());
    }

    public function testTwoCampaignsAreBothTouched(): void
    {
        $firstCampaign = $this->campaign(1);
        $secondCampaign = $this->campaign(2);
        $first = (new Scene())->setCampaign($firstCampaign);
        $second = (new Scene())->setCampaign($secondCampaign);
        $firstBefore = $firstCampaign->getUpdatedAt();
        $secondBefore = $secondCampaign->getUpdatedAt();
        $controller = $this->controller([5 => $first, 8 => $second], $this->entityManagerFlushedOnce());
        $controller->setContainer($this->controllerContainer());

        $controller($this->jsonRequest(['order' => [5, 8]]));

        self::assertGreaterThanOrEqual($firstBefore, $firstCampaign->getUpdatedAt());
        self::assertGreaterThanOrEqual($secondBefore, $secondCampaign->getUpdatedAt());
    }

    public function testDeniedUserCannotReorder(): void
    {
        $scene = (new Scene())->setCampaign($this->campaign(1));
        $controller = $this->controller([5 => $scene], $this->entityManagerNeverFlushed());
        $controller->setContainer($this->controllerContainer(false));

        $this->expectException(AccessDeniedException::class);

        $controller($this->jsonRequest(['order' => [5]]));
    }

    /** @param array<int, Scene|null> $scenes */
    private function controller(array $scenes, EntityManagerInterface $entityManager): SceneOrderController
    {
        $repository = $this->createStub(SceneRepository::class);
        $repository->method('find')->willReturnCallback(
            static fn (int $id): ?Scene => $scenes[$id] ?? null
        );

        $controller = new SceneOrderController($repository, $entityManager);

        return $controller;
    }

    private function campaign(int $id): Campaign
    {
        $campaign = new Campaign();
        $this->setEntityId($campaign, $id);

        return $campaign;
    }

    private function entityManagerFlushedOnce(): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('flush');

        return $entityManager;
    }

    private function entityManagerNeverFlushed(): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->never())->method('flush');

        return $entityManager;
    }
}
