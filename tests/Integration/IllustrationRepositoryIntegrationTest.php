<?php

declare(strict_types=1);

namespace App\Tests\Integration;

use App\Entity\Campaign;
use App\Entity\Illustration;
use App\Entity\Npc;
use App\Entity\Scene;
use App\Entity\User;
use App\Repository\IllustrationRepository;
use App\Service\IllustrationStorage;
use Doctrine\ORM\EntityManagerInterface;

/** Isolation par campagne et nettoyage disque des illustrations (T-ILL-UT-01). */
final class IllustrationRepositoryIntegrationTest extends DatabaseTestCase
{
    private EntityManagerInterface $manager;
    private IllustrationRepository $illustrations;
    private IllustrationStorage $storage;
    private Campaign $first;
    private Campaign $second;
    private Scene $firstScene;
    private Scene $secondScene;

    protected function setUp(): void
    {
        parent::setUp();

        $manager = self::getContainer()->get('doctrine')->getManager();
        self::assertInstanceOf(EntityManagerInterface::class, $manager);
        $this->manager = $manager;

        $repository = $manager->getRepository(Illustration::class);
        self::assertInstanceOf(IllustrationRepository::class, $repository);
        $this->illustrations = $repository;

        $storage = self::getContainer()->get(IllustrationStorage::class);
        self::assertInstanceOf(IllustrationStorage::class, $storage);
        $this->storage = $storage;

        $owner = (new User())->setEmail('owner-illustration@integration.test')->setDisplayName('MJ');
        $this->manager->persist($owner);

        $this->first = (new Campaign())->setTitle('Illustration A')->setOwner($owner);
        $this->second = (new Campaign())->setTitle('Illustration B')->setOwner($owner);
        $this->manager->persist($this->first);
        $this->manager->persist($this->second);

        $this->firstScene = (new Scene())->setTitle('Scène A')->setCampaign($this->first);
        $this->secondScene = (new Scene())->setTitle('Scène B')->setCampaign($this->second);
        $this->manager->persist($this->firstScene);
        $this->manager->persist($this->secondScene);
        $this->manager->flush();
    }

    public function testSceneAndCampaignQueriesStayIsolated(): void
    {
        $firstIllustration = $this->illustration($this->first, $this->firstScene, 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png');
        $secondIllustration = $this->illustration($this->second, $this->secondScene, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.png');
        $this->manager->flush();

        $firstSceneItems = $this->illustrations->findByScene($this->firstScene->getId());
        $secondSceneItems = $this->illustrations->findByScene($this->secondScene->getId());

        self::assertSame([$firstIllustration], $firstSceneItems);
        self::assertSame([$secondIllustration], $secondSceneItems);
        self::assertSame([$firstIllustration], $this->illustrations->findByCampaign($this->first->getId()));
        self::assertSame([$secondIllustration], $this->illustrations->findByCampaign($this->second->getId()));
    }

    public function testRemovingIllustrationDeletesItsFile(): void
    {
        $illustration = $this->illustration($this->first, $this->firstScene, 'cccccccccccccccccccccccccccccccc.png');
        $path = $this->storage->path($illustration->getFileName());
        file_put_contents($path, 'png');
        $this->manager->flush();
        self::assertFileExists($path);

        $this->manager->remove($illustration);
        $this->manager->flush();

        self::assertFileDoesNotExist($path);
        self::assertSame(0, $this->countRows('illustrations'));
    }

    public function testRemovingSceneCascadesToIllustrationsAndFiles(): void
    {
        $illustration = $this->illustration($this->first, $this->firstScene, 'dddddddddddddddddddddddddddddddd.png');
        $path = $this->storage->path($illustration->getFileName());
        file_put_contents($path, 'png');
        $this->manager->flush();

        $this->manager->remove($this->firstScene);
        $this->manager->flush();

        self::assertSame(0, $this->countRows('illustrations'), 'La cascade doit supprimer la ligne en base.');
        self::assertFileDoesNotExist($path);
    }

    public function testRemovingNpcDetachesIllustrationWithoutDeletingIt(): void
    {
        $npc = (new Npc())->setName('Aldric')->setCampaign($this->first);
        $this->manager->persist($npc);
        $illustration = $this->illustration($this->first, $this->firstScene, 'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.png')
            ->setNpc($npc);
        $path = $this->storage->path($illustration->getFileName());
        file_put_contents($path, 'png');
        $this->manager->flush();

        $this->manager->remove($npc);
        $this->manager->flush();
        self::assertSame(null, $this->connection()->fetchOne(
            'SELECT npc_id FROM illustrations WHERE id = ' . $illustration->getId()
        ), 'npc_id en base');
        $this->manager->clear();

        $reloaded = $this->illustrations->find($illustration->getId());
        self::assertInstanceOf(Illustration::class, $reloaded);
        self::assertNull($reloaded->getNpc());
        self::assertFileExists($path);
        unlink($path);
    }

    private function illustration(Campaign $campaign, Scene $scene, string $fileName): Illustration
    {
        $illustration = (new Illustration())
            ->setCampaign($campaign)
            ->setScene($scene)
            ->setType(Illustration::TYPE_LOCATION)
            ->setCaption('Plan')
            ->setOriginalName('plan.png')
            ->setFileName($fileName)
            ->setMimeType('image/png')
            ->setSize(3)
            ->setWidth(1)
            ->setHeight(1);

        $this->manager->persist($illustration);

        return $illustration;
    }
}
