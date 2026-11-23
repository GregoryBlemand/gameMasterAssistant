<?php

declare(strict_types=1);

namespace App\EventSubscriber;

use ApiPlatform\Validator\Exception\ValidationException;
use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\Npc;
use App\GameSystem\GameSystemRegistry;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\PrePersistEventArgs;
use Doctrine\ORM\Event\PreUpdateEventArgs;
use Doctrine\ORM\Events;
use Symfony\Component\Validator\ConstraintViolation;
use Symfony\Component\Validator\ConstraintViolationList;

/**
 * Valide le système de jeu d’une campagne et les données système des personnages
 * et PNJ avant leur enregistrement, et verrouille le système dès qu'une fiche
 * (personnage ou PNJ avec données système) existe.
 */
#[AsDoctrineListener(event: Events::prePersist)]
#[AsDoctrineListener(event: Events::preUpdate)]
final class GameSystemValidationSubscriber
{
    public function __construct(private readonly GameSystemRegistry $systems)
    {
    }

    public function prePersist(PrePersistEventArgs $args): void
    {
        $entity = $args->getObject();

        if ($entity instanceof Campaign) {
            $this->validateCampaign($entity);
        } elseif ($entity instanceof Character) {
            $this->validateCharacter($entity);
        } elseif ($entity instanceof Npc) {
            $this->validateNpc($entity);
        }
    }

    public function preUpdate(PreUpdateEventArgs $args): void
    {
        $entity = $args->getObject();

        if ($entity instanceof Campaign) {
            $this->validateCampaign($entity, $args);
        } elseif ($entity instanceof Character) {
            $this->validateCharacter($entity);
        } elseif ($entity instanceof Npc) {
            $this->validateNpc($entity);
        }
    }

    private function validateCampaign(Campaign $campaign, ?PreUpdateEventArgs $args = null): void
    {
        $errors = [];

        if (!$this->systems->has($campaign->getSystem())) {
            $errors[] = sprintf(
                'Système de jeu inconnu : « %s ». Systèmes disponibles : %s.',
                $campaign->getSystem(),
                implode(', ', $this->systems->ids())
            );
        }

        if (null !== $args && $args->hasChangedField('system')) {
            $oldSystem = (string) $args->getOldValue('system');
            $newSystem = (string) $args->getNewValue('system');

            if ($oldSystem !== $newSystem) {
                $characters = $campaign->getCharacters()->count();
                if ($characters > 0) {
                    $errors[] = sprintf(
                        'Le système de jeu ne peut plus être modifié : %d personnage(s) existent déjà dans cette campagne.',
                        $characters
                    );
                }

                $npcsWithData = 0;
                foreach ($campaign->getNpcs() as $npc) {
                    if ([] !== $npc->getSystemData()) {
                        ++$npcsWithData;
                    }
                }
                if ($npcsWithData > 0) {
                    $errors[] = sprintf(
                        'Le système de jeu ne peut plus être modifié : %d PNJ ont des données système dans cette campagne.',
                        $npcsWithData
                    );
                }
            }
        }

        $this->throwIfErrors($errors, $campaign, 'system');
    }

    private function validateCharacter(Character $character): void
    {
        $campaign = $character->getCampaign();

        if (null === $campaign) {
            $this->throwIfErrors(
                ['Le personnage doit être rattaché à une campagne.'],
                $character,
                'campaign'
            );

            return;
        }

        $systemId = $campaign->getSystem();
        if (!$this->systems->has($systemId)) {
            $this->throwIfErrors(
                [sprintf('Système de jeu inconnu : « %s ».', $systemId)],
                $character,
                'system_data'
            );

            return;
        }

        $errors = $this->systems->get($systemId)->validateCharacterData($character->getSystemData());
        $this->throwIfErrors($errors, $character, 'system_data');
    }

    private function validateNpc(Npc $npc): void
    {
        $campaign = $npc->getCampaign();

        if (null === $campaign) {
            $this->throwIfErrors(
                ['Le PNJ doit être rattaché à une campagne.'],
                $npc,
                'campaign'
            );

            return;
        }

        $systemId = $campaign->getSystem();
        if (!$this->systems->has($systemId)) {
            $this->throwIfErrors(
                [sprintf('Système de jeu inconnu : « %s ».', $systemId)],
                $npc,
                'system_data'
            );

            return;
        }

        // Un PNJ peut ne renseigner qu'une partie de la fiche : les valeurs par
        // défaut du personnage ne doivent jamais être injectées ici.
        $errors = $this->systems->get($systemId)->validatePartialData($npc->getSystemData());
        $this->throwIfErrors($errors, $npc, 'system_data');
    }

    /** @param list<string> $errors */
    private function throwIfErrors(array $errors, object $entity, string $propertyPath): void
    {
        if ([] === $errors) {
            return;
        }

        $violations = new ConstraintViolationList();
        foreach ($errors as $error) {
            $violations->add(new ConstraintViolation(
                $error,
                $error,
                [],
                $entity,
                $propertyPath,
                null
            ));
        }

        throw new ValidationException($violations);
    }
}
