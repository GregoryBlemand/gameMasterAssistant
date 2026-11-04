import { Router } from 'express';
import {
  db,
  mapRow,
  mapRows,
  stringifyJSON,
  touchCampaign,
  getCampaignOrThrow,
  now
} from './db.js';

export const api = Router();

const JSON_FIELDS = [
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
];

const RESOURCES = {
  campaigns: {
    table: 'campaigns',
    scoped: false,
    orderBy: 'title COLLATE NOCASE ASC',
    required: ['title'],
    fields: ['title', 'description', 'setting', 'level_range', 'status']
  },
  characters: {
    table: 'characters',
    scoped: true,
    orderBy: 'name COLLATE NOCASE ASC',
    required: ['name'],
    json: JSON_FIELDS,
    fields: [
      'name', 'player_name', 'race', 'class', 'subclass', 'level', 'background',
      'alignment', 'xp', 'armor_class', 'speed', 'max_hp', 'current_hp', 'temp_hp',
      'hit_dice_max', 'hit_dice_used', 'initiative_bonus', 'str', 'dex', 'con',
      'int', 'wis', 'cha', 'spellcasting_ability', 'saving_throw_profs',
      'skill_profs', 'attacks', 'features', 'spells', 'spell_slots', 'equipment',
      'currencies', 'conditions', 'death_saves', 'appearance', 'personality',
      'ideals', 'bonds', 'flaws', 'backstory', 'notes', 'color'
    ]
  },
  npcs: {
    table: 'npcs',
    scoped: true,
    orderBy: 'name COLLATE NOCASE ASC',
    required: ['name'],
    fields: ['name', 'role', 'description', 'secret', 'attitude', 'location']
  },
  scenes: {
    table: 'scenes',
    scoped: true,
    orderBy: 'order_index ASC, id ASC',
    required: ['title'],
    fields: ['title', 'summary', 'content', 'status', 'location', 'order_index']
  },
  quests: {
    table: 'quests',
    scoped: true,
    orderBy:
      "CASE status WHEN 'active' THEN 0 WHEN 'open' THEN 1 WHEN 'done' THEN 2 ELSE 3 END, id ASC",
    required: ['title'],
    fields: ['title', 'description', 'status', 'reward', 'notes']
  },
  notes: {
    table: 'session_notes',
    scoped: true,
    orderBy: "COALESCE(session_date,'') DESC, id DESC",
    required: ['title'],
    fields: ['title', 'content', 'session_date']
  }
};

function validationError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function pickFields(config, body) {
  const row = {};
  for (const field of config.fields) {
    if (body[field] === undefined) continue;
    row[field] = config.json?.includes(field) ? stringifyJSON(body[field]) : body[field];
  }
  return row;
}

function insertRow(config, body, campaignId) {
  for (const field of config.required) {
    if (!body[field] || String(body[field]).trim() === '') {
      throw validationError(`Le champ « ${field} » est obligatoire.`);
    }
  }
  const row = pickFields(config, body);
  if (config.scoped) row.campaign_id = campaignId;

  if (config.table === 'characters') {
    if (row.current_hp === undefined && row.max_hp !== undefined) row.current_hp = row.max_hp;
  }

  const keys = Object.keys(row);
  if (!keys.length) throw validationError('Aucune donnée fournie.');
  const sql = `INSERT INTO ${config.table} (${keys.join(', ')}) VALUES (${keys
    .map((k) => `@${k}`)
    .join(', ')})`;
  const info = db.prepare(sql).run(row);
  const created = db.prepare(`SELECT * FROM ${config.table} WHERE id = ?`).get(info.lastInsertRowid);
  if (config.scoped) touchCampaign(campaignId);
  return mapRow(config.table, created);
}

function updateRow(config, row, body) {
  const patch = pickFields(config, body);
  const keys = Object.keys(patch);
  if (!keys.length) return mapRow(config.table, row);

  const sql = `UPDATE ${config.table} SET ${keys.map((k) => `${k} = @${k}`).join(', ')} WHERE id = @id`;
  db.prepare(sql).run({ ...patch, id: row.id });

  if (config.table === 'campaigns') {
    db.prepare('UPDATE campaigns SET updated_at = ? WHERE id = ?').run(now(), row.id);
  } else if (config.scoped) {
    touchCampaign(row.campaign_id);
  }

  return mapRow(config.table, db.prepare(`SELECT * FROM ${config.table} WHERE id = ?`).get(row.id));
}

function registerResource(name, config) {
  const base = config.scoped ? `/campaigns/:cid/${name}` : `/${name}`;

  api.get(base, (req, res) => {
    if (config.scoped) getCampaignOrThrow(req.params.cid);
    const rows = config.scoped
      ? db.prepare(`SELECT * FROM ${config.table} WHERE campaign_id = ? ORDER BY ${config.orderBy}`).all(req.params.cid)
      : db.prepare(`SELECT * FROM ${config.table} ORDER BY ${config.orderBy}`).all();
    res.json(mapRows(config.table, rows));
  });

  api.post(base, (req, res, next) => {
    try {
      if (config.scoped) getCampaignOrThrow(req.params.cid);
      const created = insertRow(config, req.body || {}, req.params.cid);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });
}

// ---- Campagnes -------------------------------------------------------------

registerResource('campaigns', RESOURCES.campaigns);

api.get('/campaigns/:id', (req, res) => {
  const campaign = getCampaignOrThrow(req.params.id);
  res.json(mapRow('campaigns', campaign));
});

api.patch('/campaigns/:id', (req, res, next) => {
  try {
    const campaign = getCampaignOrThrow(req.params.id);
    res.json(updateRow(RESOURCES.campaigns, campaign, req.body || {}));
  } catch (err) {
    next(err);
  }
});

api.delete('/campaigns/:id', (req, res) => {
  getCampaignOrThrow(req.params.id);
  db.prepare('DELETE FROM campaigns WHERE id = ?').run(req.params.id);
  res.status(204).end();
});

api.get('/campaigns/:id/full', (req, res) => {
  const campaign = getCampaignOrThrow(req.params.id);
  const id = req.params.id;
  res.json({
    campaign: mapRow('campaigns', campaign),
    characters: mapRows('characters', db.prepare('SELECT * FROM characters WHERE campaign_id = ? ORDER BY name').all(id)),
    npcs: mapRows('npcs', db.prepare('SELECT * FROM npcs WHERE campaign_id = ? ORDER BY name').all(id)),
    scenes: mapRows('scenes', db.prepare('SELECT * FROM scenes WHERE campaign_id = ? ORDER BY order_index, id').all(id)),
    quests: mapRows('quests', db.prepare('SELECT * FROM quests WHERE campaign_id = ? ORDER BY id').all(id)),
    notes: mapRows('session_notes', db.prepare('SELECT * FROM session_notes WHERE campaign_id = ? ORDER BY id').all(id))
  });
});

api.get('/campaigns/:id/overview', (req, res) => {
  const campaign = getCampaignOrThrow(req.params.id);
  const id = req.params.id;
  const characters = mapRows('characters', db.prepare('SELECT * FROM characters WHERE campaign_id = ? ORDER BY name').all(id));
  const scenes = mapRows('scenes', db.prepare('SELECT * FROM scenes WHERE campaign_id = ? ORDER BY order_index, id').all(id));
  const quests = mapRows('quests', db.prepare('SELECT * FROM quests WHERE campaign_id = ? ORDER BY id').all(id));
  const npcs = mapRows('npcs', db.prepare('SELECT * FROM npcs WHERE campaign_id = ? ORDER BY name').all(id));
  const notes = mapRows('session_notes', db.prepare('SELECT * FROM session_notes WHERE campaign_id = ? ORDER BY id DESC LIMIT 1').all(id));

  res.json({
    campaign: mapRow('campaigns', campaign),
    counts: {
      characters: characters.length,
      npcs: npcs.length,
      scenes: scenes.length,
      scenesDone: scenes.filter((s) => s.status === 'done').length,
      quests: quests.length,
      questsActive: quests.filter((q) => q.status === 'active').length,
      notes: db.prepare('SELECT COUNT(*) AS c FROM session_notes WHERE campaign_id = ?').get(id).c
    },
    characters,
    currentScene: scenes.find((s) => s.status === 'active') || scenes.find((s) => s.status === 'planned') || null,
    activeQuests: quests.filter((q) => q.status === 'active' || q.status === 'open'),
    lastNote: notes[0] || null
  });
});

api.get('/campaigns/:id/abilities', (req, res) => {
  getCampaignOrThrow(req.params.id);
  const characters = mapRows('characters', db.prepare('SELECT * FROM characters WHERE campaign_id = ? ORDER BY name').all(req.params.id));
  const abilities = [];

  for (const character of characters) {
    for (const feature of character.features || []) {
      abilities.push({
        kind: 'feature',
        name: feature.name,
        description: feature.description || '',
        source: feature.source || '',
        uses: feature.uses || '',
        character_id: character.id,
        character_name: character.name,
        character_color: character.color,
        level: character.level
      });
    }
    for (const spell of character.spells || []) {
      abilities.push({
        kind: 'spell',
        name: spell.name,
        description: spell.description || '',
        school: spell.school || '',
        spell_level: spell.level ?? 0,
        casting_time: spell.casting_time || '',
        range: spell.range || '',
        duration: spell.duration || '',
        concentration: !!spell.concentration,
        ritual: !!spell.ritual,
        prepared: spell.prepared !== false,
        character_id: character.id,
        character_name: character.name,
        character_color: character.color,
        level: character.level
      });
    }
  }

  res.json(abilities);
});

// ---- Ressources rattachées à une campagne ---------------------------------

for (const name of ['characters', 'npcs', 'scenes', 'quests', 'notes']) {
  registerResource(name, RESOURCES[name]);
}

// ---- Mise à jour / suppression unitaire -----------------------------------

const SINGULAR = {
  characters: 'characters',
  npcs: 'npcs',
  scenes: 'scenes',
  quests: 'quests',
  notes: 'session_notes'
};

for (const [name, table] of Object.entries(SINGULAR)) {
  const config = RESOURCES[name];

  api.get(`/${name}/:id`, (req, res) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Ressource introuvable' });
    res.json(mapRow(table, row));
  });

  api.patch(`/${name}/:id`, (req, res, next) => {
    try {
      const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
      if (!row) return res.status(404).json({ error: 'Ressource introuvable' });
      res.json(updateRow(config, row, req.body || {}));
    } catch (err) {
      next(err);
    }
  });

  api.delete(`/${name}/:id`, (req, res) => {
    const row = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Ressource introuvable' });
    db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(req.params.id);
    touchCampaign(row.campaign_id);
    res.status(204).end();
  });
}

api.post('/scenes/reorder', (req, res) => {
  const { order } = req.body || {};
  if (!Array.isArray(order)) return res.status(400).json({ error: 'Liste d’identifiants attendue' });
  const update = db.prepare('UPDATE scenes SET order_index = ? WHERE id = ?');
  db.transaction(() => {
    order.forEach((id, index) => update.run(index, id));
  })();
  res.json({ ok: true });
});

api.get('/health', (_req, res) => res.json({ ok: true, time: new Date().toISOString() }));

api.use((err, _req, res, _next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err.message || 'Erreur interne' });
});
