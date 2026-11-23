<?php

declare(strict_types=1);

namespace App\Command;

use App\Entity\Campaign;
use App\Entity\CampaignInvitation;
use App\Entity\CampaignMembership;
use App\Entity\Character;
use App\Entity\Illustration;
use App\Entity\Note;
use App\Entity\Npc;
use App\Entity\Quest;
use App\Entity\Scene;
use App\Entity\User;
use App\Repository\CampaignRepository;
use App\Repository\UserRepository;
use Doctrine\DBAL\Platforms\SQLitePlatform;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\Console\Style\SymfonyStyle;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

#[AsCommand(
    name: 'app:seed',
    description: 'Charge les campagnes d’exemple (D&D 5e, Donjons & Chatons et Cyberpunk RED).'
)]
final class SeedCommand extends Command
{
    private const DEMO_PASSWORD = 'motdepasse';
    private const PROD_OWNER_EMAIL_ENV = 'SEED_OWNER_EMAIL';

    public function __construct(
        private readonly EntityManagerInterface $entityManager,
        private readonly CampaignRepository $campaigns,
        private readonly UserRepository $users,
        private readonly UserPasswordHasherInterface $passwordHasher,
    ) {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('force', null, InputOption::VALUE_NONE, 'Supprime les données existantes avant de recharger les exemples.');
        $this->addOption('cats', null, InputOption::VALUE_NONE, 'Charge les exemples Donjons & Chatons (campagne libre et boîte de découverte).');
        $this->addOption('cats-box', null, InputOption::VALUE_NONE, 'Charge uniquement la boîte de découverte Donjons & Chatons.');
        $this->addOption('dnd', null, InputOption::VALUE_NONE, 'Charge uniquement l’exemple D&D 5e.');
        $this->addOption('cyberpunk', null, InputOption::VALUE_NONE, 'Charge uniquement l’exemple Cyberpunk RED.');
        $this->addOption('prod', null, InputOption::VALUE_NONE, 'Mode production : aucun compte de démonstration n’est créé ; un propriétaire existant est requis.');
        $this->addOption('owner', null, InputOption::VALUE_REQUIRED, 'Email du propriétaire existant à utiliser en mode --prod (défaut : SEED_OWNER_EMAIL).');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $io = new SymfonyStyle($input, $output);
        $isCats = (bool) $input->getOption('cats');
        $isCatsBox = (bool) $input->getOption('cats-box');
        $isDnd = (bool) $input->getOption('dnd');
        $isCyberpunk = (bool) $input->getOption('cyberpunk');
        $force = (bool) $input->getOption('force');
        $isProd = (bool) $input->getOption('prod');
        $ownerOption = $input->getOption('owner');

        if ((int) $isCats + (int) $isCatsBox + (int) $isDnd + (int) $isCyberpunk > 1) {
            $io->error('Les options --cats, --cats-box, --dnd et --cyberpunk sont incompatibles : choisissez un seul chargement ou aucune pour tout charger.');

            return Command::FAILURE;
        }

        if ($isProd && $force) {
            $io->error('Les options --prod et --force sont incompatibles : le seed de production ne supprime jamais de données existantes.');

            return Command::FAILURE;
        }

        if ($isProd) {
            $ownerEmail = \is_string($ownerOption) && '' !== $ownerOption
                ? $ownerOption
                : (string) ($_SERVER[self::PROD_OWNER_EMAIL_ENV] ?? $_ENV[self::PROD_OWNER_EMAIL_ENV] ?? getenv(self::PROD_OWNER_EMAIL_ENV) ?? '');

            if (false === filter_var($ownerEmail, \FILTER_VALIDATE_EMAIL)) {
                $io->error(sprintf(
                    'Le mode --prod exige un propriétaire existant : utilisez --owner=email ou définissez %s.',
                    self::PROD_OWNER_EMAIL_ENV
                ));

                return Command::FAILURE;
            }

            $owner = $this->users->findOneByEmail($ownerEmail);
            if (null === $owner) {
                $io->error(sprintf('Aucun compte ne correspond à %s. Créez-le avant de lancer le seed de production.', $ownerEmail));

                return Command::FAILURE;
            }
            if (!$owner->isEmailVerified()) {
                $io->error(sprintf('Le compte %s doit avoir son email vérifié avant de recevoir les campagnes de production.', $ownerEmail));

                return Command::FAILURE;
            }

            $accounts = ['mj' => $owner, 'pj' => null];
        } else {
            $accounts = $this->ensureDemoAccounts();
        }

        $files = match (true) {
            $isCats => ['seed-cats.json', 'seed-cats-box.json'],
            $isCatsBox => ['seed-cats-box.json'],
            $isDnd => ['seed.json'],
            $isCyberpunk => ['seed-cyberpunk.json'],
            default => ['seed.json', 'seed-cats.json', 'seed-cats-box.json', 'seed-cyberpunk.json'],
        };

        $seeds = [];
        $skipped = [];

        foreach ($files as $file) {
            $path = \dirname(__DIR__, 2) . '/data/' . $file;
            $data = json_decode((string) file_get_contents($path), true, 512, \JSON_THROW_ON_ERROR);
            $title = $data['campaign']['title'] ?? 'Campagne sans titre';

            if (!$force && null !== $this->campaigns->findOneBy(['title' => $title])) {
                $skipped[] = $title;
                continue;
            }

            $seeds[] = ['title' => $title, 'data' => $data];
        }

        if ([] === $seeds) {
            $io->note(sprintf(
                'Les campagnes d’exemple sont déjà présentes : %s (utilisez --force pour recharger).',
                implode(', ', $skipped)
            ));
            if (!$isProd) {
                $io->writeln('Comptes de démonstration : mj@exemple.test et pj@exemple.test (mot de passe : motdepasse).');
            }

            return Command::SUCCESS;
        }

        if ($force) {
            // SQLite n'applique pas les clés étrangères par défaut : on purge
            // explicitement les dépendances avant les campagnes pour éviter
            // les lignes orphelines et les collisions de réinsertion.
            $this->entityManager->getConnection()
                ->executeStatement('DELETE FROM scenes_npcs');

            foreach ([
                CampaignInvitation::class,
                CampaignMembership::class,
                Character::class,
                Illustration::class,
                Npc::class,
                Scene::class,
                Quest::class,
                Note::class,
            ] as $entityClass) {
                $this->entityManager->createQuery(sprintf('DELETE FROM %s', $entityClass))->execute();
            }

            foreach ($this->campaigns->findAll() as $campaign) {
                $this->entityManager->remove($campaign);
            }
            $this->entityManager->flush();

            $connection = $this->entityManager->getConnection();
            if ($connection->getDatabasePlatform() instanceof SQLitePlatform) {
                $connection->executeStatement('DELETE FROM sqlite_sequence');
            }
        }

        $this->entityManager->wrapInTransaction(function () use ($seeds, $accounts): void {
            foreach ($seeds as $seed) {
                $this->createCampaign($seed['data'], $accounts['mj'], $accounts['pj']);
            }
        });

        if ([] !== $skipped) {
            $io->note(sprintf('Campagnes déjà présentes et conservées : %s.', implode(', ', $skipped)));
        }

        $io->success(sprintf(
            'Données d’exemple chargées : %s.',
            implode(', ', array_column($seeds, 'title'))
        ));
        if ($isProd) {
            $io->writeln(sprintf('Propriétaire des campagnes : %s. Aucun compte de démonstration créé.', $owner->getEmail()));
        } else {
            $io->writeln('Comptes de démonstration : mj@exemple.test et pj@exemple.test (mot de passe : motdepasse).');
        }

        return Command::SUCCESS;
    }

    /** @return array{mj: User, pj: User} */
    private function ensureDemoAccounts(): array
    {
        $mj = $this->users->findOneByEmail('mj@exemple.test');
        if (null === $mj) {
            $mj = new User();
            $mj->setEmail('mj@exemple.test');
            $mj->setDisplayName('Maître de jeu');
            $mj->setPassword($this->passwordHasher->hashPassword($mj, self::DEMO_PASSWORD));
            $this->entityManager->persist($mj);
        }
        if (!$mj->isEmailVerified()) {
            $mj->markEmailVerified();
        }

        $pj = $this->users->findOneByEmail('pj@exemple.test');
        if (null === $pj) {
            $pj = new User();
            $pj->setEmail('pj@exemple.test');
            $pj->setDisplayName('Joueuse de démonstration');
            $pj->setPassword($this->passwordHasher->hashPassword($pj, self::DEMO_PASSWORD));
            $this->entityManager->persist($pj);
        }
        if (!$pj->isEmailVerified()) {
            $pj->markEmailVerified();
        }

        $this->entityManager->flush();

        return ['mj' => $mj, 'pj' => $pj];
    }

    /** @param array<string, mixed> $data */
    private function createCampaign(array $data, User $owner, ?User $player = null): void
    {
        $campaign = new Campaign();
        $campaign->setTitle($data['campaign']['title'] ?? 'Campagne sans titre');
        $campaign->setDescription($data['campaign']['description'] ?? '');
        $campaign->setSetting($data['campaign']['setting'] ?? '');
        $campaign->setLevelRange($data['campaign']['level_range'] ?? '');
        $campaign->setStatus($data['campaign']['status'] ?? 'active');
        $campaign->setSystem($data['campaign']['system'] ?? 'dnd5e');
        $campaign->setOwner($owner);
        $this->entityManager->persist($campaign);

        if (null !== $player) {
            $playerMembership = new CampaignMembership($campaign, $player, CampaignMembership::ROLE_PLAYER);
            $this->entityManager->persist($playerMembership);
        }

        $assignedName = $data['assigned_character']
            ?? ('cats' === $campaign->getSystem() ? 'Moustache de Ronceval' : 'Elara Vent-d\'Argent');

        /** @var array<string, Npc> $npcsByName */
        $npcsByName = [];

        foreach ($data['characters'] ?? [] as $row) {
            $character = new Character();
            $character->setCampaign($campaign);
            $this->hydrateCharacter($character, $row);
            if (null !== $player && ($row['name'] ?? '') === $assignedName) {
                $character->setPlayer($player);
            }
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
            $npc->setMaxHp(isset($row['max_hp']) ? (int) $row['max_hp'] : null);
            $npc->setCurrentHp(isset($row['current_hp']) ? (int) $row['current_hp'] : null);
            $npc->setAbilities($row['abilities'] ?? []);
            $npc->setResistances($row['resistances'] ?? []);
            $npc->setImmunities($row['immunities'] ?? []);
            // Clé absente des seeds historiques : reste un tableau vide, jamais obligatoire.
            $npc->setSystemData(\is_array($row['system_data'] ?? null) ? $row['system_data'] : []);
            $npc->setArmorClass(isset($row['armor_class']) ? (int) $row['armor_class'] : null);
            $npc->setInitiativeBonus(isset($row['initiative_bonus']) ? (int) $row['initiative_bonus'] : null);
            $this->entityManager->persist($npc);
            $npcsByName[$npc->getName()] = $npc;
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

            // Les scènes peuvent référencer des PNJ par nom ; un même PNJ
            // peut être assigné à plusieurs scènes.
            foreach ($row['npcs'] ?? [] as $npcName) {
                if (isset($npcsByName[$npcName])) {
                    $scene->addNpc($npcsByName[$npcName]);
                }
            }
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
        $character->setSystemData(is_array($row['system_data'] ?? null) ? $row['system_data'] : []);
    }
}
