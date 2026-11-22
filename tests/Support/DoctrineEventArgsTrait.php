<?php

declare(strict_types=1);

namespace App\Tests\Support;

use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Event\PreUpdateEventArgs;

/** Événements du cycle de vie Doctrine pour les tests de subscribers. */
trait DoctrineEventArgsTrait
{
    private function persistArgs(object $entity): PrePersistEventArgs
    {
        return new PrePersistEventArgs($entity, $this->createStub(\Doctrine\ORM\EntityManagerInterface::class));
    }

    private function updateArgs(object $entity, array $changeSet): PreUpdateEventArgs
    {
        return new PreUpdateEventArgs(
            $entity,
            $this->createStub(\Doctrine\ORM\EntityManagerInterface::class),
            $changeSet,
        );
    }
}
