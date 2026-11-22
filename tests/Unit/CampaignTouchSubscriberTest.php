<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\Note;
use App\Entity\Quest;
use App\EventSubscriber\CampaignTouchSubscriber;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Mapping\ClassMetadata;
use Doctrine\ORM\UnitOfWork;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires du rafraîchissement de `updated_at` (T-FIX-03 / T-DATA-UT-02).
 */
final class CampaignTouchSubscriberTest extends TestCase
{
    public function testOneChildTouchesItsCampaignAndRecomputesTheChangeSet(): void
    {
        $campaign = new Campaign();
        $before = $campaign->getUpdatedAt();
        $character = (new Character())->setCampaign($campaign);
        $unitOfWork = $this->unitOfWork([$character], [], [], $campaign);

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, true));

        self::assertGreaterThanOrEqual($before, $campaign->getUpdatedAt());
    }

    public function testSeveralChildrenOfTheSameCampaignOnlyTouchItOnce(): void
    {
        $campaign = new Campaign();
        $unitOfWork = $this->unitOfWork(
            [(new Character())->setCampaign($campaign), (new Note())->setCampaign($campaign)],
            [(new Quest())->setCampaign($campaign)],
            [],
            $campaign
        );

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, true));

        $this->addToAssertionCount(1);
    }

    public function testTwoDifferentCampaignsAreBothTouched(): void
    {
        $first = new Campaign();
        $second = new Campaign();
        $unitOfWork = $this->unitOfWork(
            [(new Character())->setCampaign($first), (new Note())->setCampaign($second)],
            [],
            [],
            $first,
            $second
        );

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, true));

        $this->addToAssertionCount(1);
    }

    public function testCampaignBeingInsertedOrDeletedIsSkipped(): void
    {
        $campaign = new Campaign();
        $child = (new Character())->setCampaign($campaign);
        $unitOfWork = $this->unitOfWork([$campaign, $child], [], [$campaign]);

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, true));

        $this->addToAssertionCount(1);
    }

    public function testUnmanagedCampaignIsSkipped(): void
    {
        $campaign = new Campaign();
        $unitOfWork = $this->unitOfWork([(new Character())->setCampaign($campaign)], [], []);

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, false));

        $this->addToAssertionCount(1);
    }

    public function testUnscopedAndCampaignLessEntitiesAreIgnored(): void
    {
        $unitOfWork = $this->unitOfWork([new Campaign(), new Character(), new \stdClass()], [], []);

        (new CampaignTouchSubscriber())->onFlush($this->args($unitOfWork, true));

        $this->addToAssertionCount(1);
    }

    /**
     * @param list<object> $insertions
     * @param list<object> $updates
     * @param list<object> $deletions
     * @param Campaign ...$touched Campagnes dont le changeSet doit être recalculé
     */
    private function unitOfWork(
        array $insertions,
        array $updates,
        array $deletions,
        Campaign ...$touched
    ): UnitOfWork {
        $unitOfWork = $this->getMockBuilder(UnitOfWork::class)
            ->disableOriginalConstructor()
            ->onlyMethods([
                'getScheduledEntityInsertions',
                'getScheduledEntityUpdates',
                'getScheduledEntityDeletions',
                'recomputeSingleEntityChangeSet',
            ])
            ->getMock();
        $unitOfWork->expects($this->atLeastOnce())->method('getScheduledEntityInsertions')->willReturn($insertions);
        $unitOfWork->method('getScheduledEntityUpdates')->willReturn($updates);
        $unitOfWork->method('getScheduledEntityDeletions')->willReturn($deletions);

        $unitOfWork->expects($this->exactly(\count($touched)))
            ->method('recomputeSingleEntityChangeSet')
            ->with($this->isInstanceOf(ClassMetadata::class), $this->isInstanceOf(Campaign::class));

        return $unitOfWork;
    }

    private function args(UnitOfWork $unitOfWork, bool $contains): OnFlushEventArgs
    {
        $entityManager = $this->createStub(EntityManagerInterface::class);
        $entityManager->method('getUnitOfWork')->willReturn($unitOfWork);
        $entityManager->method('getClassMetadata')->willReturn(new ClassMetadata(Campaign::class));
        $entityManager->method('contains')->willReturn($contains);

        return new OnFlushEventArgs($entityManager);
    }
}
