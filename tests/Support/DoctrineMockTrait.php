<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Doctrine\ORM\EntityManagerInterface;

/** Mocks Doctrine partagés : aucun appel base, seulement les attentes de flush. */
trait DoctrineMockTrait
{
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

    private function entityManagerPersisting(?object &$persisted): EntityManagerInterface
    {
        $entityManager = $this->createMock(EntityManagerInterface::class);
        $entityManager->expects($this->once())->method('persist')->willReturnCallback(
            static function (object $entity) use (&$persisted): void {
                $persisted = $entity;
            }
        );
        $entityManager->expects($this->once())->method('flush');

        return $entityManager;
    }
}
