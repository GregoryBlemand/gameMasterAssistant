<?php

declare(strict_types=1);

namespace App\Command;

use App\Entity\Campaign;
use App\Entity\Character;
use App\Entity\Note;
use App\Entity\Npc;
use App\Entity\Quest;
use App\Entity\Scene;
use App\Repository\CampaignRepository;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;

#[AsCommand(
    name: 'app:seed',
    description: 'Charge la campagne d’exemple « Les Ombres de Valmore » si la base est vide.'
)]
final class SeedCommand extends Command
{
    public function __construct(
        private readonly EntityManagerInterface $entityManager,
        private readonly CampaignRepository $campaigns,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('force', null, InputOption::VALUE_NONE, 'Supprime les données existantes avant de recharger l’exemple.');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);

        if ($this->campaigns->count([]) > 0 && !$input->getOption('force')) {
            $io->note('La base contient déjà des campagnes : aucun seed nécessaire.');

            return Command::SUCCESS;
        }

        if ($input->getOption('force')) {
            foreach ($this->campaigns->findAll() as $campaign) {
                $this->entityManager->remove($campaign);
            }
            $this->entityManager->flush();

            $connection = $this->entityManager->getConnection();
            if ($connection->getDatabasePlatform() instanceof SQLitePlatform) {
                $connection->executeStatement('DELETE FROM sqlite_sequence');
            }
        }

        $path = \dirname(__DIR__, 2) . '/data/seed.json';
        $data = json_decode((string) file_get_contents($path), true, 512, \JSON_THROW_ON_ERROR);

        $this->entityManager->wrapInTransaction(function () use ($data): void {
            $campaign = new Campaign();
            $campaign->setTitle($data['campaign']['title'] ?? 'Campagne sans titre');
            $campaign->setDescription($data['campaign']['description'] ?? '');
            $campaign->setSetting($data['campaign']['setting'] ?? '');
            $campaign->setLevelRange($data['campaign']['level_range'] ?? '');
            $campaign->setStatus($data['campaign']['status'] ?? 'active');
            $this->entityManager->persist($campaign);

            foreach ($data['characters'] ?? [] as $row) {
                $character = new Character();
                $character->setCampaign($campaign);
                $this->hydrateCharacter($character, $row);
                $this->entityManager->persist($character);
            }

            foreach ($data['npcs'] ?? [] as $row) {
                $npc = new Npc();
                $npc->setCampaign($campaign);
                $npc->setName($row['name'] ?? 'PNJ sans nom');
                $npc->setRole($row['role'] ?? '');
                $npc->setDescription($row['description'] ?? '');
                $npc->setSecret($row['secret'] ?? '');
                $npc->setAttitude($row['attitude'] ?? 'neutre');
                $npc->setLocation($row['location'] ?? '');
                $this->entityManager->persist($npc);
            }

            foreach ($data['scenes'] ?? [] as $row) {
                $scene = new Scene();
                $scene->setCampaign($campaign);
                $scene->setTitle($row['title'] ?? 'Scène sans titre');
                $scene->setSummary($row['summary'] ?? '');
                $scene->setContent($row['content'] ?? '');
                $scene->setStatus($row['status'] ?? 'planned');
                $scene->setLocation($row['location'] ?? '');
                $scene->setOrderIndex((int) ($row['order_index'] ?? 0));
                $this->entityManager->persist($scene);
            }

            foreach ($data['quests'] ?? [] as $row) {
                $quest = new Quest();
                $quest->setCampaign($campaign);
                $quest->setTitle($row['title'] ?? 'Quête sans titre');
                $quest->setDescription($row['description'] ?? '');
                $quest->setStatus($row['status'] ?? 'open');
                $quest->setReward($row['reward'] ?? '');
                $quest->setNotes($row['notes'] ?? '');
                $this->entityManager->persist($quest);
            }

            foreach ($data['notes'] ?? [] as $row) {
                $note = new Note();
                $note->setCampaign($campaign);
                $note->setTitle($row['title'] ?? 'Note sans titre');
                $note->setContent($row['content'] ?? '');
                $note->setSessionDate($row['session_date'] ?? '');
                $this->entityManager->persist($note);
            }
        });

        $io->success('Données d’exemple chargées : campagne, personnages, PNJ, scènes, quêtes et notes.');

        return Command::SUCCESS;
    }

    /** @param array<string, mixed> $row */
    private function hydrateCharacter(Character $character, array $row): void
    {
        $character->setName($row['name'] ?? 'Personnage sans nom');
        $character->setPlayerName($row['player_name'] ?? '');
        $character->setRace($row['race'] ?? '');
        $character->setClass($row['class'] ?? '');
        $character->setSubclass($row['subclass'] ?? '');
        $character->setLevel((int) ($row['level'] ?? 1));
        $character->setBackground($row['background'] ?? '');
        $character->setAlignment($row['alignment'] ?? '');
        $character->setXp((int) ($row['xp'] ?? 0));
        $character->setArmorClass((int) ($row['armor_class'] ?? 10));
        $character->setSpeed((int) ($row['speed'] ?? 30));
        $character->setMaxHp((int) ($row['max_hp'] ?? 10));
        $character->setCurrentHp((int) ($row['current_hp'] ?? $row['max_hp'] ?? 10));
        $character->setTempHp((int) ($row['temp_hp'] ?? 0));
        $character->setHitDiceMax($row['hit_dice_max'] ?? '1d8');
        $character->setHitDiceUsed((int) ($row['hit_dice_used'] ?? 0));
        $character->setInitiativeBonus((int) ($row['initiative_bonus'] ?? 0));
        $character->setStr((int) ($row['str'] ?? 10));
        $character->setDex((int) ($row['dex'] ?? 10));
        $character->setCon((int) ($row['con'] ?? 10));
        $character->setInt((int) ($row['int'] ?? 10));
        $character->setWis((int) ($row['wis'] ?? 10));
        $character->setCha((int) ($row['cha'] ?? 10));
        $character->setSpellcastingAbility($row['spellcasting_ability'] ?? '');
        $character->setSavingThrowProfs($row['saving_throw_profs'] ?? []);
        $character->setSkillProfs($row['skill_profs'] ?? []);
        $character->setAttacks($row['attacks'] ?? []);
        $character->setFeatures($row['features'] ?? []);
        $character->setSpells($row['spells'] ?? []);
        $character->setSpellSlots($row['spell_slots'] ?? []);
        $character->setEquipment($row['equipment'] ?? []);
        $character->setCurrencies($row['currencies'] ?? []);
        $character->setConditions($row['conditions'] ?? []);
        $character->setDeathSaves($row['death_saves'] ?? []);
        $character->setAppearance($row['appearance'] ?? '');
        $character->setPersonality($row['personality'] ?? '');
        $character->setIdeals($row['ideals'] ?? '');
        $character->setBonds($row['bonds'] ?? '');
        $character->setFlaws($row['flaws'] ?? '');
        $character->setBackstory($row['backstory'] ?? '');
        $character->setNotes($row['notes'] ?? '');
        $character->setColor($row['color'] ?? '#c9a227');
    }
}
