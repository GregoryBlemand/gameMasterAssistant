<?php

declare(strict_types=1);

namespace App\Tests\Integration;

/** Idempotence réelle du seed sur une base SQLite dédiée (T-FIX-05). */
final class SeedCommandIdempotenceTest extends DatabaseTestCase
{
    private const TABLES = [
        'campaigns', 'characters', 'npcs', 'scenes', 'quests',
        'session_notes', 'campaign_memberships', 'users',
    ];

    public function testSecondRunSkipsExistingCampaignsWithoutChangingCounts(): void
    {
        $first = $this->command('app:seed');
        $counts = $this->counts();
        $sequences = $this->sequences();
        $titles = $this->campaignTitles();

        self::assertStringContainsString('Données d’exemple chargées', $first);
        self::assertCount(4, $titles);
        self::assertSame(2, $this->demoUserCount());

        $second = $this->command('app:seed');

        self::assertStringContainsString('Les campagnes d’exemple sont déjà présentes', $second);
        self::assertStringNotContainsString('Données d’exemple chargées', $second);
        self::assertSame($counts, $this->counts());
        self::assertSame($sequences, $this->sequences());
        self::assertSame($titles, $this->campaignTitles());
        self::assertSame(2, $this->demoUserCount());
    }

    public function testForceRebuildsBaselineAndResetsSqliteSequence(): void
    {
        $this->command('app:seed');
        $this->connection()->executeStatement(
            'INSERT INTO campaigns (created_at, updated_at, title, description, setting, level_range, status, system) '
            . 'VALUES (CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, :title, :description, :setting, :level, :status, :system)',
            [
                'title' => 'Campagne surnuméraire',
                'description' => '',
                'setting' => '',
                'level' => '',
                'status' => 'active',
                'system' => 'dnd5e',
            ]
        );
        self::assertSame(5, $this->countRows('campaigns'));

        $output = $this->command('app:seed', ['--force' => true]);

        self::assertStringContainsString('Données d’exemple chargées', $output);
        self::assertSame(4, $this->countRows('campaigns'));
        self::assertSame([], $this->connection()->fetchFirstColumn(
            "SELECT title FROM campaigns WHERE title = 'Campagne surnuméraire'"
        ));
        self::assertSame(4, (int) $this->connection()->fetchOne('SELECT MAX(id) FROM campaigns'));
        self::assertSame(2, $this->demoUserCount());
    }

    public function testPartialSelectionKeepsTheOtherCampaigns(): void
    {
        $this->command('app:seed');
        $before = $this->campaignTitles();
        $this->connection()->executeStatement(
            'DELETE FROM campaigns WHERE title = ?',
            ['Sur les toits de Ronceval']
        );

        $output = $this->command('app:seed', ['--cats' => true]);

        self::assertStringContainsString('Campagnes déjà présentes et conservées', $output);
        self::assertSame($before, $this->campaignTitles());
        self::assertSame([
            'La Boîte de découverte',
            'Les Ombres de Valmore',
            'Nuit rouge à Night City',
            'Sur les toits de Ronceval',
        ], $this->campaignTitles());
    }

    /** @return array<string, int> */
    private function counts(): array
    {
        $counts = [];
        foreach (self::TABLES as $table) {
            $counts[$table] = $this->countRows($table);
        }

        return $counts;
    }

    /** @return array<string, int> */
    private function sequences(): array
    {
        return $this->connection()->fetchAllKeyValue('SELECT name, seq FROM sqlite_sequence');
    }

    /** @return list<string> */
    private function campaignTitles(): array
    {
        $titles = $this->connection()->fetchFirstColumn('SELECT title FROM campaigns ORDER BY title');
        sort($titles);

        return $titles;
    }

    private function demoUserCount(): int
    {
        return (int) $this->connection()->fetchOne(
            "SELECT COUNT(*) FROM users WHERE email IN ('mj@exemple.test', 'pj@exemple.test')"
        );
    }
}
