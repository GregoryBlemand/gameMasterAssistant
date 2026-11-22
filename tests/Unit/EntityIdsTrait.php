<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\BaseEntity;

/**
 * Les identifiants Doctrine n'ont pas de setter : les tests les injectent par réflexion.
 */
trait EntityIdsTrait
{
    private function setEntityId(object $entity, int $id): void
    {
        $property = new \ReflectionProperty(BaseEntity::class, 'id');
        $property->setValue($entity, $id);
    }
}
