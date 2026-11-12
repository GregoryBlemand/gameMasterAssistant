export function abilityMod(score) {
  return Math.floor((Number(score) - 10) / 2);
}

export function fmtMod(value) {
  const n = Number(value) || 0;
  return n >= 0 ? `+${n}` : `${n}`;
}

export function proficiencyBonus(level) {
  return 2 + Math.floor((Math.max(1, Number(level) || 1) - 1) / 4);
}

export function initials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDate(value) {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
}

export function hpPercent(current, max) {
  const m = Number(max) || 0;
  if (m <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((Number(current) / m) * 100)));
}

export function hpClass(current, max) {
  const pct = hpPercent(current, max);
  if (pct <= 25) return 'low';
  if (pct <= 50) return 'warn';
  return '';
}

export function readForm(form) {
  const data = {};
  const formData = new FormData(form);
  for (const key of new Set(formData.keys())) {
    const values = formData.getAll(key);
    data[key] = values.length > 1 ? values : values[0];
  }
  return data;
}
