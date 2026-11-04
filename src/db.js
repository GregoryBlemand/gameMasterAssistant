import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(path.join(dataDir, 'gamemaster.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    setting TEXT DEFAULT '',
    level_range TEXT DEFAULT '',
    status TEXT DEFAULT 'active',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    player_name TEXT DEFAULT '',
    race TEXT DEFAULT '',
    class TEXT DEFAULT '',
    subclass TEXT DEFAULT '',
    level INTEGER DEFAULT 1,
    background TEXT DEFAULT '',
    alignment TEXT DEFAULT '',
    xp INTEGER DEFAULT 0,
    armor_class INTEGER DEFAULT 10,
    speed INTEGER DEFAULT 30,
    max_hp INTEGER DEFAULT 10,
    current_hp INTEGER DEFAULT 10,
    temp_hp INTEGER DEFAULT 0,
    hit_dice_max TEXT DEFAULT '1d8',
    hit_dice_used INTEGER DEFAULT 0,
    initiative_bonus INTEGER DEFAULT 0,
    str INTEGER DEFAULT 10,
    dex INTEGER DEFAULT 10,
    con INTEGER DEFAULT 10,
    int INTEGER DEFAULT 10,
    wis INTEGER DEFAULT 10,
    cha INTEGER DEFAULT 10,
    spellcasting_ability TEXT DEFAULT '',
    saving_throw_profs TEXT DEFAULT '[]',
    skill_profs TEXT DEFAULT '{}',
    attacks TEXT DEFAULT '[]',
    features TEXT DEFAULT '[]',
    spells TEXT DEFAULT '[]',
    spell_slots TEXT DEFAULT '{}',
    equipment TEXT DEFAULT '[]',
    currencies TEXT DEFAULT '{}',
    conditions TEXT DEFAULT '[]',
    death_saves TEXT DEFAULT '{}',
    appearance TEXT DEFAULT '',
    personality TEXT DEFAULT '',
    ideals TEXT DEFAULT '',
    bonds TEXT DEFAULT '',
    flaws TEXT DEFAULT '',
    backstory TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    color TEXT DEFAULT '#c9a227',
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS npcs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    role TEXT DEFAULT '',
    description TEXT DEFAULT '',
    secret TEXT DEFAULT '',
    attitude TEXT DEFAULT 'neutre',
    location TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    summary TEXT DEFAULT '',
    content TEXT DEFAULT '',
    status TEXT DEFAULT 'planned',
    location TEXT DEFAULT '',
    order_index INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS quests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT DEFAULT '',
    status TEXT DEFAULT 'open',
    reward TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS session_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    session_date TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_characters_campaign ON characters(campaign_id);
  CREATE INDEX IF NOT EXISTS idx_npcs_campaign ON npcs(campaign_id);
  CREATE INDEX IF NOT EXISTS idx_scenes_campaign ON scenes(campaign_id);
  CREATE INDEX IF NOT EXISTS idx_quests_campaign ON quests(campaign_id);
  CREATE INDEX IF NOT EXISTS idx_notes_campaign ON session_notes(campaign_id);
`);

export const JSON_COLUMNS = {
  characters: [
    'saving_throw_profs',
    'skill_profs',
    'attacks',
    'features',
    'spells',
    'spell_slots',
    'equipment',
    'currencies',
    'conditions',
    'death_saves'
  ]
};

export function parseJSON(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function stringifyJSON(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

export function mapRow(table, row) {
  if (!row) return null;
  const out = { ...row };
  for (const col of JSON_COLUMNS[table] || []) {
    if (col in out) out[col] = parseJSON(out[col], Array.isArray(out[col]) ? [] : {});
  }
  return out;
}

export function mapRows(table, rows) {
  return rows.map((r) => mapRow(table, r));
}

export function now() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function touchCampaign(campaignId) {
  db.prepare('UPDATE campaigns SET updated_at = ? WHERE id = ?').run(now(), campaignId);
}

export function getCampaignOrThrow(id) {
  const row = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id);
  if (!row) {
    const err = new Error('Campagne introuvable');
    err.status = 404;
    throw err;
  }
  return row;
}
