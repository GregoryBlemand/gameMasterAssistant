<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\User;
use App\Repository\CampaignMembershipRepository;
use App\Security\Voter\CampaignVoter;
use App\Security\Voter\CharacterVoter;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Security\Core\Authentication\Token\TokenInterface;
use Symfony\Component\Security\Core\Authorization\Voter\Voter;

/**
 * Matrice de droits des voters (T-FIX-03 / T-AUTHZ-UT-01).
 */
final class VotersTest extends TestCase
{
    use EntityIdsTrait;

    public function testCampaignOwnerHasEveryRight(): void
    {
        $owner = $this->user(1);
        $campaign = (new Campaign())->setOwner($owner);
        $memberships = $this->memberships(null, false);
        $voter = new CampaignVoter($memberships);

        foreach ([
            CampaignVoter::VIEW,
            CampaignVoter::EDIT,
            CampaignVoter::DELETE,
            CampaignVoter::INVITE,
            CampaignVoter::MANAGE_MEMBERS,
            CampaignVoter::VIEW_MEMBERS,
        ] as $attribute) {
            self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($this->token($owner), $campaign, [$attribute]), $attribute);
        }
    }

    public function testCoGameMasterCannotDeleteOrManageMembers(): void
    {
        $user = $this->user(2);
        $campaign = (new Campaign())->setOwner($this->user(1));
        $memberships = $this->memberships(CampaignMembership::ROLE_GM, true);
        $voter = new CampaignVoter($memberships);
        $token = $this->token($user);

        foreach ([CampaignVoter::VIEW, CampaignVoter::EDIT, CampaignVoter::INVITE, CampaignVoter::VIEW_MEMBERS] as $attribute) {
            self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($token, $campaign, [$attribute]), $attribute);
        }
        foreach ([CampaignVoter::DELETE, CampaignVoter::MANAGE_MEMBERS] as $attribute) {
            self::assertSame(Voter::ACCESS_DENIED, $voter->vote($token, $campaign, [$attribute]), $attribute);
        }
    }

    public function testSimplePlayerCanOnlyViewTheCampaign(): void
    {
        $user = $this->user(3);
        $campaign = (new Campaign())->setOwner($this->user(1));
        $voter = new CampaignVoter($this->memberships(CampaignMembership::ROLE_PLAYER, false));
        $token = $this->token($user);

        self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($token, $campaign, [CampaignVoter::VIEW]));
        foreach ([CampaignVoter::EDIT, CampaignVoter::DELETE, CampaignVoter::INVITE, CampaignVoter::MANAGE_MEMBERS, CampaignVoter::VIEW_MEMBERS] as $attribute) {
            self::assertSame(Voter::ACCESS_DENIED, $voter->vote($token, $campaign, [$attribute]), $attribute);
        }
    }

    public function testNonMemberAndAnonymousAreDeniedAndUnsupportedAttributesAbstain(): void
    {
        $user = $this->user(4);
        $campaign = (new Campaign())->setOwner($this->user(1));
        $voter = new CampaignVoter($this->memberships(null, false));

        self::assertSame(Voter::ACCESS_DENIED, $voter->vote($this->token($user), $campaign, [CampaignVoter::VIEW]));
        self::assertSame(Voter::ACCESS_DENIED, $voter->vote($this->token(null), $campaign, [CampaignVoter::VIEW]));
        self::assertSame(Voter::ACCESS_ABSTAIN, $voter->vote($this->token($user), $campaign, ['UNKNOWN']));
        self::assertSame(Voter::ACCESS_ABSTAIN, $voter->vote($this->token($user), new Character(), [CampaignVoter::VIEW]));
    }

    public function testGameMasterHasAllCharacterRightsExceptPlayerNotesWrite(): void
    {
        $gm = $this->user(10);
        $campaign = (new Campaign())->setOwner($this->user(11));
        $character = (new Character())->setCampaign($campaign)->setPlayer($this->user(12));
        $memberships = $this->memberships(CampaignMembership::ROLE_GM, true);
        $voter = new CharacterVoter($memberships);
        $token = $this->token($gm);

        foreach ([
            CharacterVoter::VIEW, CharacterVoter::EDIT, CharacterVoter::DELETE,
            CharacterVoter::PROPOSE, CharacterVoter::ASSIGN, CharacterVoter::GM_NOTES,
            CharacterVoter::PLAYER_NOTES,
        ] as $attribute) {
            self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($token, $character, [$attribute]), $attribute);
        }
        foreach ([CharacterVoter::PLAYER_NOTES_WRITE, CharacterVoter::ACCEPT, CharacterVoter::REFUSE] as $attribute) {
            self::assertSame(Voter::ACCESS_DENIED, $voter->vote($token, $character, [$attribute]), $attribute);
        }
    }

    public function testPlayerCanEditOwnSheetAndPlayerNotesOnly(): void
    {
        $player = $this->user(20);
        $campaign = (new Campaign())->setOwner($this->user(10));
        $character = (new Character())->setCampaign($campaign)->setPlayer($player);
        $voter = new CharacterVoter($this->memberships(CampaignMembership::ROLE_PLAYER, false));
        $token = $this->token($player);

        foreach ([CharacterVoter::VIEW, CharacterVoter::EDIT, CharacterVoter::PLAYER_NOTES, CharacterVoter::PLAYER_NOTES_WRITE] as $attribute) {
            self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($token, $character, [$attribute]), $attribute);
        }
        foreach ([CharacterVoter::DELETE, CharacterVoter::PROPOSE, CharacterVoter::ASSIGN, CharacterVoter::GM_NOTES, CharacterVoter::ACCEPT, CharacterVoter::REFUSE] as $attribute) {
            self::assertSame(Voter::ACCESS_DENIED, $voter->vote($token, $character, [$attribute]), $attribute);
        }
    }

    public function testProposedPlayerCanViewAcceptAndRefuseButNotEdit(): void
    {
        $candidate = $this->user(30);
        $campaign = (new Campaign())->setOwner($this->user(10));
        $character = (new Character())->setCampaign($campaign)->setProposedTo($candidate);
        $voter = new CharacterVoter($this->memberships(null, false));
        $token = $this->token($candidate);

        foreach ([CharacterVoter::VIEW, CharacterVoter::ACCEPT, CharacterVoter::REFUSE] as $attribute) {
            self::assertSame(Voter::ACCESS_GRANTED, $voter->vote($token, $character, [$attribute]), $attribute);
        }
        self::assertSame(Voter::ACCESS_DENIED, $voter->vote($token, $character, [CharacterVoter::EDIT]));
    }

    public function testOutsiderAnonymousAndUnsupportedSubject(): void
    {
        $character = (new Character())->setCampaign(new Campaign());
        $voter = new CharacterVoter($this->memberships(null, false));

        self::assertSame(Voter::ACCESS_DENIED, $voter->vote($this->token($this->user(40)), $character, [CharacterVoter::VIEW]));
        self::assertSame(Voter::ACCESS_DENIED, $voter->vote($this->token(null), $character, [CharacterVoter::VIEW]));
        self::assertSame(Voter::ACCESS_ABSTAIN, $voter->vote($this->token($this->user(40)), $character, ['UNKNOWN']));
        self::assertSame(Voter::ACCESS_ABSTAIN, $voter->vote($this->token($this->user(40)), new Campaign(), [CharacterVoter::VIEW]));
    }

    private function user(int $id): User
    {
        $user = new User();
        $this->setEntityId($user, $id);

        return $user;
    }

    private function token(?User $user): TokenInterface
    {
        $token = $this->createStub(TokenInterface::class);
        $token->method('getUser')->willReturn($user);

        return $token;
    }

    private function memberships(?string $role, bool $isGameMaster): CampaignMembershipRepository
    {
        $memberships = $this->createStub(CampaignMembershipRepository::class);
        $memberships->method('roleFor')->willReturn($role);
        $memberships->method('isGameMaster')->willReturn($isGameMaster);

        return $memberships;
    }
}
