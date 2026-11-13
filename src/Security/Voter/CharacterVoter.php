<?php

declare(strict_types=1);

namespace App\Security\Voter;

use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

final class CharacterVoter extends Voter
{
    public const VIEW = 'CHARACTER_VIEW';
    public const EDIT = 'CHARACTER_EDIT';
    public const DELETE = 'CHARACTER_DELETE';
    public const PROPOSE = 'CHARACTER_PROPOSE';
    public const ASSIGN = 'CHARACTER_ASSIGN';
    public const ACCEPT = 'CHARACTER_ACCEPT';
    public const REFUSE = 'CHARACTER_REFUSE';
    public const GM_NOTES = 'CHARACTER_GM_NOTES';
    public const PLAYER_NOTES = 'CHARACTER_PLAYER_NOTES';
    public const PLAYER_NOTES_WRITE = 'CHARACTER_PLAYER_NOTES_WRITE';

    public function __construct(private readonly CampaignMembershipRepository $memberships)
    {
    }

    protected function supports(string $attribute, mixed $subject): bool
    {
        return $subject instanceof Character
            && \in_array($attribute, [self::VIEW, self::EDIT, self::DELETE, self::PROPOSE, self::ASSIGN, self::ACCEPT, self::REFUSE, self::GM_NOTES, self::PLAYER_NOTES, self::PLAYER_NOTES_WRITE], true);
    }

    protected function voteOnAttribute(string $attribute, mixed $subject, TokenInterface $token): bool
    {
        $user = $token->getUser();
        if (!$user instanceof User) {
            return false;
        }

        /** @var Character $character */
        $character = $subject;
        $campaign = $character->getCampaign();
        $isGm = null !== $campaign && $this->memberships->isGameMaster($campaign, $user);
        $isPlayer = $character->getPlayer()?->getId() === $user->getId();
        $isProposedTo = $character->getProposedTo()?->getId() === $user->getId();

        return match ($attribute) {
            self::VIEW => $isGm || $isPlayer || $isProposedTo,
            self::EDIT => $isGm || $isPlayer,
            // Les notes de campagne sont réservées au maître du jeu.
            self::GM_NOTES => $isGm,
            // Les notes du joueur sont lisibles par le MJ et le joueur,
            // mais seul le joueur propriétaire peut les modifier.
            self::PLAYER_NOTES => $isGm || $isPlayer,
            self::PLAYER_NOTES_WRITE => $isPlayer,
            self::DELETE, self::PROPOSE, self::ASSIGN => $isGm,
            self::ACCEPT, self::REFUSE => $isProposedTo,
            default => false,
        };
    }
}
