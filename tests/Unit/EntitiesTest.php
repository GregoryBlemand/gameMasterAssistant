<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Entity\Campaign;
use App\Entity\CampaignInvitation;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\Npc;
use App\Entity\Note;
use App\Entity\Quest;
use App\Entity\Scene;
use App\Entity\User;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Validator\Validation;

/**
 * Valeurs par défaut, normalisations et invariants métier des entités (T-FIX-03 / T-DATA-UT-01).
 */
final class EntitiesTest extends TestCase
{
    use EntityIdsTrait;

    public function testBaseEntityTimestampsAndTouch(): void
    {
        $entity = new Character();
        $created = $entity->getCreatedAt();
        $updated = $entity->getUpdatedAt();

        self::assertInstanceOf(\DateTimeImmutable::class, $created);
        self::assertInstanceOf(\DateTimeImmutable::class, $updated);
        self::assertNull($entity->getId());

        $entity->touch();
        self::assertGreaterThanOrEqual($updated, $entity->getUpdatedAt());
        self::assertSame($created, $entity->getCreatedAt());

        $entity->onPreUpdate();
        self::assertGreaterThanOrEqual($updated, $entity->getUpdatedAt());
        $entity->onPrePersist();
        self::assertSame($created, $entity->getCreatedAt());
    }

    public function testCampaignDefaultsAndNormalizations(): void
    {
        $campaign = new Campaign();

        self::assertSame('', $campaign->getTitle());
        self::assertSame('active', $campaign->getStatus());
        self::assertSame('dnd5e', $campaign->getSystem());
        self::assertNull($campaign->getOwner());
        self::assertCount(0, $campaign->getCharacters());

        self::assertSame('', $campaign->setDescription(null)->getDescription());
        self::assertSame('', $campaign->setSetting(null)->getSetting());
        self::assertSame('', $campaign->setLevelRange(null)->getLevelRange());
        self::assertSame('active', $campaign->setStatus(null)->getStatus());
        self::assertSame('', $campaign->setStatus('')->getStatus());
        self::assertSame('dnd5e', $campaign->setSystem(null)->getSystem());
        self::assertSame('dnd5e', $campaign->setSystem('')->getSystem());
        self::assertSame('dnd5e', $campaign->setSystem('0')->getSystem());
        self::assertSame('cats', $campaign->setSystem('cats')->getSystem());
    }

    public function testCampaignCollectionsAreInitialized(): void
    {
        $campaign = new Campaign();

        self::assertCount(0, $campaign->getNpcs());
        self::assertCount(0, $campaign->getScenes());
        self::assertCount(0, $campaign->getQuests());
        self::assertCount(0, $campaign->getNotes());
        self::assertCount(0, $campaign->getMemberships());
        self::assertCount(0, $campaign->getInvitations());
    }

    public function testCharacterClampsNumericValues(): void
    {
        $character = new Character();

        self::assertSame(1, $character->setLevel(-5)->getLevel());
        self::assertSame(1, $character->setLevel(null)->getLevel());
        self::assertSame(0, $character->setXp(-10)->getXp());
        self::assertSame(0, $character->setMaxHp(-2)->getMaxHp());
        self::assertSame(0, $character->setTempHp(-3)->getTempHp());
        self::assertSame(0, $character->setHitDiceUsed(-1)->getHitDiceUsed());
    }

    public function testCharacterMaxHpSynchronizesCurrentHpUntilItIsTouched(): void
    {
        $character = new Character();

        self::assertSame(10, $character->getMaxHp());
        self::assertSame(10, $character->getCurrentHp());

        $character->setMaxHp(25);
        self::assertSame(25, $character->getCurrentHp());

        $character->setCurrentHp(7);
        $character->setMaxHp(30);
        self::assertSame(7, $character->getCurrentHp(), 'Les PV courants modifiés ne sont pas écrasés.');

        $character->initCurrentHp();
        self::assertSame(7, $character->getCurrentHp());
    }

    public function testCharacterStringAndArrayNormalizations(): void
    {
        $character = new Character();

        self::assertSame('', $character->setRace(null)->getRace());
        self::assertSame('', $character->setPlayerNotes(null)->getPlayerNotes());
        self::assertSame('#c9a227', $character->setColor(null)->getColor());
        self::assertSame('#c9a227', $character->setColor('')->getColor());
        self::assertSame('#ffffff', $character->setColor('#ffffff')->getColor());

        self::assertSame(['a', 'b'], $character->setFeatures([2 => 'a', 5 => 'b'])->getFeatures());
        self::assertSame([], $character->setSpells(null)->getSpells());
        self::assertSame([2 => 'x'], $character->setSkillProfs([2 => 'x'])->getSkillProfs());
    }

    public function testCharacterSystemAndReassignmentFlag(): void
    {
        $character = new Character();
        self::assertSame('dnd5e', $character->getSystem());
        self::assertSame([], $character->getSystemData());

        $character->setCampaign((new Campaign())->setSystem('cyberpunk'));
        self::assertSame('cyberpunk', $character->getSystem());
        self::assertSame([], $character->setSystemData(null)->getSystemData());

        self::assertFalse($character->isPlayerReassignmentAllowed());
        $character->allowPlayerReassignment();
        self::assertTrue($character->isPlayerReassignmentAllowed());
        $character->allowPlayerReassignment(false);
        self::assertFalse($character->isPlayerReassignmentAllowed());
    }

    public function testNpcNormalizesTagsWithoutDeduplication(): void
    {
        $npc = new Npc();

        self::assertSame('neutre', $npc->getAttitude());
        self::assertSame('neutre', $npc->setAttitude(null)->getAttitude());
        self::assertSame('', $npc->setAttitude('')->getAttitude());
        self::assertSame('', $npc->setRole(null)->getRole());

        self::assertSame(['feu', 'feu'], $npc->setResistances([' feu ', '', null, 'feu', 42])->getResistances());
        self::assertSame(['glace'], $npc->setImmunities([0 => ' glace '])->getImmunities());
        self::assertSame(['a', 'b'], $npc->setAbilities([3 => 'a', 8 => 'b'])->getAbilities());
    }

    public function testNpcHpValidation(): void
    {
        $validator = Validation::createValidatorBuilder()->enableAttributeMapping()->getValidator();
        $npc = (new Npc())->setName('Loup')->setMaxHp(5)->setCurrentHp(8);

        $violations = $validator->validate($npc);
        $messages = [];
        foreach ($violations as $violation) {
            $messages[$violation->getPropertyPath()] = (string) $violation->getMessage();
        }

        self::assertSame(
            'Les points de vie courants ne peuvent pas dépasser les points de vie maximum.',
            $messages['current_hp'] ?? null
        );

        self::assertCount(0, $validator->validate((new Npc())->setName('Ombre')));
    }

    public function testNpcSheetFieldsStayOptional(): void
    {
        $validator = Validation::createValidatorBuilder()->enableAttributeMapping()->getValidator();
        $npc = (new Npc())->setName('Aubergiste');

        self::assertCount(0, $validator->validate($npc), 'Le nom reste le seul champ obligatoire.');
        self::assertSame([], $npc->getSystemData());
        self::assertNull($npc->getArmorClass());
        self::assertNull($npc->getInitiativeBonus());
        self::assertSame('dnd5e', $npc->getSystem());

        $npc->setCampaign((new Campaign())->setSystem('cyberpunk'))
            ->setSystemData(['body' => 7, 'role' => 'Solo'])
            ->setArmorClass(12)
            ->setInitiativeBonus(3);

        self::assertSame('cyberpunk', $npc->getSystem());
        self::assertSame(['body' => 7, 'role' => 'Solo'], $npc->getSystemData());
        self::assertSame(12, $npc->getArmorClass());
        self::assertSame(3, $npc->getInitiativeBonus());
        self::assertSame([], $npc->setSystemData(null)->getSystemData());
        self::assertCount(0, $validator->validate($npc));
    }

    public function testNpcAndSceneRelationshipsStayInSync(): void
    {
        $campaign = new Campaign();
        $npc = (new Npc())->setName('Chat')->setCampaign($campaign);
        $scene = (new Scene())->setTitle('Taverne')->setCampaign($campaign);

        $scene->addNpc($npc);
        self::assertTrue($scene->hasNpc($npc));
        self::assertTrue($npc->getScenes()->contains($scene));
        self::assertSame([$this->idOrZero($npc)], $scene->getNpcIds());

        $scene->addNpc($npc);
        self::assertCount(1, $scene->getNpcs(), 'L’ajout est idempotent.');

        $scene->removeNpc($npc);
        self::assertFalse($scene->hasNpc($npc));
        self::assertFalse($npc->getScenes()->contains($scene));
    }

    public function testSceneRejectsNpcsFromAnotherCampaign(): void
    {
        $campaign = (new Campaign())->setOwner(new User());
        $this->setEntityId($campaign, 1);
        $other = (new Campaign())->setOwner(new User());
        $this->setEntityId($other, 2);

        $npc = (new Npc())->setName('Étranger')->setCampaign($other);
        $scene = (new Scene())->setTitle('Scène')->setCampaign($campaign);
        $scene->addNpc($npc);

        $violations = Validation::createValidatorBuilder()->enableAttributeMapping()->getValidator()->validate($scene);
        $found = false;
        foreach ($violations as $violation) {
            if ('npcs' === $violation->getPropertyPath()) {
                $found = true;
                self::assertSame(
                    'Le PNJ « Étranger » n’appartient pas à la même campagne que la scène.',
                    (string) $violation->getMessage()
                );
            }
        }
        self::assertTrue($found);
    }

    public function testQuestAndNoteNormalizations(): void
    {
        $quest = new Quest();
        self::assertSame('open', $quest->getStatus());
        self::assertSame('', $quest->setDescription(null)->getDescription());
        self::assertSame('', $quest->setReward(null)->getReward());
        self::assertSame('closed', $quest->setStatus('closed')->getStatus());

        $note = new Note();
        self::assertSame('', $note->getSessionDate());
        self::assertSame('', $note->setContent(null)->getContent());
        self::assertSame('', $note->setSessionDate(null)->getSessionDate());
    }

    public function testMembershipRoles(): void
    {
        $campaign = new Campaign();
        $user = new User();
        $gm = new CampaignMembership($campaign, $user, CampaignMembership::ROLE_GM);
        $player = new CampaignMembership($campaign, $user);

        self::assertSame('gm', CampaignMembership::ROLE_GM);
        self::assertSame('player', CampaignMembership::ROLE_PLAYER);
        self::assertTrue($gm->isGameMaster());
        self::assertFalse($player->isGameMaster());
        self::assertSame($campaign, $player->getCampaign());
        self::assertSame($user, $player->getUser());
        self::assertInstanceOf(\DateTimeImmutable::class, $player->getJoinedAt());
    }

    public function testInvitationLifecycle(): void
    {
        $invitation = new CampaignInvitation(new Campaign(), new User(), 0);
        self::assertGreaterThan(new \DateTimeImmutable('+23 hours'), $invitation->getExpiresAt());
        self::assertSame('', $invitation->getToken());
        self::assertSame(1, $invitation->getMaxUses());
        self::assertSame(0, $invitation->getUsedCount());
        self::assertTrue($invitation->isValid());
        self::assertNull($invitation->getInvalidReason());

        $invitation->incrementUsedCount();
        self::assertSame('exhausted', $invitation->getInvalidReason());
        self::assertFalse($invitation->isValid());

        $unlimited = (new CampaignInvitation())->setMaxUses(null);
        $unlimited->incrementUsedCount()->incrementUsedCount();
        self::assertNull($unlimited->getInvalidReason());

        $expired = (new CampaignInvitation())->setExpiresAt(new \DateTimeImmutable('-1 day'));
        self::assertSame('expired', $expired->getInvalidReason());

        $revoked = (new CampaignInvitation())->setExpiresAt(new \DateTimeImmutable('-1 day'))->revoke();
        self::assertSame('revoked', $revoked->getInvalidReason(), 'La révocation est prioritaire sur l’expiration.');
    }

    private function idOrZero(object $entity): int
    {
        return $entity->getId() ?? 0;
    }
}
