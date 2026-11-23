<?php

declare(strict_types=1);

namespace App\EventListener;

use App\Entity\Illustration;
use App\Service\IllustrationStorage;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\PostRemoveEventArgs;
use Doctrine\ORM\Events;

/**
 * Supprime les fichiers après flush, y compris pour les suppressions en
 * cascade d'une campagne ou d'une scène. Le différé évite de toucher au disque
 * si la transaction est annulée avant postFlush.
 */
#[AsDoctrineListener(event: Events::postRemove)]
#[AsDoctrineListener(event: Events::postFlush)]
#[AsDoctrineListener(event: Events::onClear)]
final class IllustrationFileSubscriber
{
    /** @var list<string> */
    private array $pending = [];

    public function __construct(private readonly IllustrationStorage $storage)
    {
    }

    public function postRemove(PostRemoveEventArgs $args): void
    {
        $entity = $args->getObject();
        if (!$entity instanceof Illustration) {
            return;
        }

        $fileName = $entity->getFileName();
        if ('' !== $fileName) {
            $this->pending[] = $fileName;
        }
    }

    public function postFlush(): void
    {
        $files = array_values(array_unique($this->pending));
        $this->pending = [];

        foreach ($files as $file) {
            try {
                $this->storage->delete($file);
            } catch (\Throwable) {
                // Un fichier déjà absent ne doit pas faire échouer une
                // suppression en cascade réussie en base.
            }
        }
    }

    public function onClear(): void
    {
        $this->pending = [];
    }
}
