<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Event\PreUpdateEventArgs;
use Doctrine\ORM\Events;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;
use Symfony\Component\Security\Core\Exception\AccessDeniedException;

#[AsDoctrineListener(event: Events::prePersist)]
#[AsDoctrineListener(event: Events::preUpdate)]
final class SecurityEntitySubscriber
{
    public function __construct(
        private readonly TokenStorageInterface $tokenStorage,
        private readonly CampaignMembershipRepository $memberships,
    ) {
    }

    public function prePersist(PrePersistEventArgs $args): void
    {
        $entity = $args->getObject();
        $user = $this->tokenStorage->getToken()?->getUser();

        if ($entity instanceof Campaign) {
            if (null === $entity->getOwner() && $user instanceof User) {
                $entity->setOwner($user);
            }

            if (null !== $entity->getOwner()) {
                $args->getObjectManager()->persist(
                    new CampaignMembership($entity, $entity->getOwner(), CampaignMembership::ROLE_GM)
                );
            }

            return;
        }

        if ($entity instanceof Character) {
            $this->guardCharacterCreation($entity, $user);
        }
    }

    public function preUpdate(PreUpdateEventArgs $args): void
    {
        $entity = $args->getObject();
        if (!$entity instanceof Character) {
            return;
        }

        $user = $this->tokenStorage->getToken()?->getUser();
        if (!$user instanceof User) {
            return;
        }

        $campaign = $entity->getCampaign();
        $isOwner = null !== $campaign && $campaign->getOwner()?->getId() === $user->getId();
        if ($isOwner) {
            return;
        }

        if ($entity->isPlayerReassignmentAllowed()) {
            $entity->allowPlayerReassignment(false);

            return;
        }

        if ($entity->getPlayer()?->getId() !== $user->getId()) {
            throw new AccessDeniedException('Vous ne pouvez pas modifier cette fiche.');
        }

        $changeSet = $args->getEntityChangeSet();
        foreach (['campaign', 'player', 'proposedTo'] as $field) {
            if (isset($changeSet[$field])) {
                throw new AccessDeniedException('Vous ne pouvez pas réassigner cette fiche.');
            }
        }

        if (isset($changeSet['notes'])) {
            throw new AccessDeniedException('Les notes du maître de jeu ne sont pas modifiables par les joueurs.');
        }

        foreach (['spells', 'features'] as $field) {
            if (isset($changeSet[$field])) {
                [$before, $after] = $changeSet[$field];
                $this->assertNoAbilityRecharge($before, $after);
            }
        }

        if (isset($changeSet['systemData'])) {
            [$before, $after] = $changeSet['systemData'];
            $oldSpells = \is_array($before) ? ($before['spells'] ?? []) : [];
            $newSpells = \is_array($after) ? ($after['spells'] ?? []) : [];
            $this->assertNoAbilityRecharge($oldSpells, $newSpells);
        }
    }

    /**
     * Un joueur peut marquer un sort ou une capacité comme utilisé, mais seul
     * le maître du jeu peut le recharger (passer l'état de utilisé à disponible).
     */
    private function assertNoAbilityRecharge(mixed $before, mixed $after): void
    {
        if (!\is_array($before) || !\is_array($after)) {
            return;
        }

        $newByName = [];
        foreach ($after as $item) {
            if (\is_array($item)) {
                $newByName[(string) ($item['name'] ?? '')] = $item;
            }
        }

        foreach ($before as $item) {
            if (!\is_array($item) || empty($item['used'])) {
                continue;
            }

            $name = (string) ($item['name'] ?? '');
            if (isset($newByName[$name]) && empty($newByName[$name]['used'])) {
                throw new AccessDeniedException('Seul le maître du jeu peut recharger les sorts et capacités.');
            }
        }
    }

    private function guardCharacterCreation(Character $character, mixed $user): void
    {
        if (!$user instanceof User) {
            return;
        }

        $campaign = $character->getCampaign();
        if (null === $campaign) {
            return;
        }

        if ($campaign->getOwner()?->getId() === $user->getId()) {
            return;
        }

        if (!$this->memberships->hasMembership($campaign, $user)) {
            throw new AccessDeniedException('Vous n’êtes pas membre de cette campagne.');
        }

        $character->setPlayer($user);
        $character->setProposedTo(null);
        // Les notes du MJ ne doivent jamais être renseignées par un joueur.
        $character->setNotes('');
    }
}
