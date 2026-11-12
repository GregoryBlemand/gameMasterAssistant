<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use App\Entity\Campaign;
use App\Entity\CampaignScopedInterface;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Events;

/**
 * Rafraîchit `updated_at` de la campagne dès qu'un de ses enfants (personnage,
 * PNJ, scène, quête, note) est créé, modifié ou supprimé.
 *
 * L'événement `onFlush` intervient avant le calcul final des écritures : le
 * changement de `updated_at` est donc intégré au même flush, sans second
 * `flush()` ni risque de récursion. Une campagne elle-même créée ou supprimée
 * est ignorée (son horodatage est déjà à jour ou sa suppression est en cours).
 */
#[AsDoctrineListener(event: Events::onFlush)]
final class CampaignTouchSubscriber
{
    public function onFlush(OnFlushEventArgs $args): void
    {
        $entityManager = $args->getObjectManager();
        $unitOfWork = $entityManager->getUnitOfWork();

        $insertions = $unitOfWork->getScheduledEntityInsertions();
        $deletions = $unitOfWork->getScheduledEntityDeletions();
        $scheduled = array_merge(
            $insertions,
            $unitOfWork->getScheduledEntityUpdates(),
            $deletions
        );

        $campaigns = [];
        foreach ($scheduled as $entity) {
            if (!$entity instanceof CampaignScopedInterface) {
                continue;
            }

            $campaign = $entity->getCampaign();
            if (!$campaign instanceof Campaign) {
                continue;
            }

            if (!\in_array($campaign, $insertions, true) && !\in_array($campaign, $deletions, true)) {
                $campaigns[spl_object_id($campaign)] = $campaign;
            }
        }

        if ([] === $campaigns) {
            return;
        }

        $metadata = $entityManager->getClassMetadata(Campaign::class);
        foreach ($campaigns as $campaign) {
            if (!$entityManager->contains($campaign)) {
                continue;
            }

            $campaign->touch();
            $unitOfWork->recomputeSingleEntityChangeSet($metadata, $campaign);
        }
    }
}
