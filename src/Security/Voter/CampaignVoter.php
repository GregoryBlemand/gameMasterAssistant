<?php

declare(strict_types=1);

namespace App\Security\Voter;

use App\Entity\Campaign;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

final class CampaignVoter extends Voter
{
    public const VIEW = 'CAMPAIGN_VIEW';
    public const EDIT = 'CAMPAIGN_EDIT';
    public const DELETE = 'CAMPAIGN_DELETE';
    public const INVITE = 'CAMPAIGN_INVITE';
    public const MANAGE_MEMBERS = 'CAMPAIGN_MANAGE_MEMBERS';
    public const VIEW_MEMBERS = 'CAMPAIGN_VIEW_MEMBERS';

    public function __construct(private readonly CampaignMembershipRepository $memberships)
    {
    }

    protected function supports(string $attribute, mixed $subject): bool
    {
        return $subject instanceof Campaign
            && \in_array($attribute, [self::VIEW, self::EDIT, self::DELETE, self::INVITE, self::MANAGE_MEMBERS, self::VIEW_MEMBERS], true);
    }

    protected function voteOnAttribute(string $attribute, mixed $subject, TokenInterface $token): bool
    {
        $user = $token->getUser();
        if (!$user instanceof User) {
            return false;
        }

        /** @var Campaign $campaign */
        $campaign = $subject;

        if ($campaign->getOwner()?->getId() === $user->getId()) {
            return true;
        }

        if (self::VIEW === $attribute) {
            return null !== $this->memberships->roleFor($campaign, $user);
        }

        // Un co-MJ (membre avec le rôle `gm`) gère le contenu de la campagne,
        // mais seul le propriétaire peut la supprimer ou gérer les membres.
        if (\in_array($attribute, [self::EDIT, self::INVITE, self::VIEW_MEMBERS], true)) {
            return $this->memberships->isGameMaster($campaign, $user);
        }

        return false;
    }
}
