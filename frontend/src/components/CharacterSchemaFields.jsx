/**
 * Rendu générique des champs décrits par `character_schema`.
 *
 * Types gérés : `integer`, `text`, `select`, `multi_select`, `boolean` et
 * `collection`. Les champs sont regroupés par `group` ; les bornes peuvent
 * être fixes (`min`, `max`) ou calculées (`max_formula`, ex. `costaud + malin`).
 */

const FIELD_IDS = {
  heart_current: 'cat-heart',
  friendship_current: 'cat-friendship'
};

export function schemaFieldId(key, prefix = 'cat') {
  return FIELD_IDS[key] || `${prefix}-${key}`;
}

/**
 * Évalue une formule arithmétique simple (`10 + 5 * ceil(body / 2)`) avec les
 * valeurs du formulaire. Les fonctions autorisées sont ceil, floor, round et abs.
 */
export function evaluateFormula(formula, values = {}) {
  const tokens = String(formula).match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[()+\-*/]/g) || [];
  let index = 0;

  const parseExpression = () => {
    let value = parseTerm();
    while (tokens[index] === '+' || tokens[index] === '-') {
      const operator = tokens[index++];
      const right = parseTerm();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  };

  const parseTerm = () => {
    let value = parseFactor();
    while (tokens[index] === '*' || tokens[index] === '/') {
      const operator = tokens[index++];
      const right = parseFactor();
      if (operator === '*') value *= right;
      else value = right === 0 ? 0 : value / right;
    }
    return value;
  };

  const parseFactor = () => {
    const token = tokens[index++];
    if (token === undefined) return 0;
    if (token === '(') {
      const value = parseExpression();
      if (tokens[index] === ')') index += 1;
      return value;
    }
    if (token === '-') return -parseFactor();
    if (token === '+') return parseFactor();
    if (/^\d/.test(token)) return Number(token);
    if (['ceil', 'floor', 'round', 'abs'].includes(token) && tokens[index] === '(') {
      index += 1;
      const value = parseExpression();
      if (tokens[index] === ')') index += 1;
      return Math[token](value);
    }
    const value = Number(values?.[token] ?? 0);
    return Number.isFinite(value) ? value : 0;
  };

  const result = parseExpression();
  return Number.isFinite(result) ? result : 0;
}

export function resolveMax(field, values = {}) {
  if (Number.isFinite(field?.max)) return field.max;
  if (!field?.max_formula) return null;

  return evaluateFormula(field.max_formula, values);
}

export function groupSchemaFields(schema) {
  const groups = [];
  const byName = new Map();

  for (const field of schema || []) {
    const name = field.group || 'Divers';
    if (!byName.has(name)) {
      const group = { name, fields: [] };
      byName.set(name, group);
      groups.push(group);
    }
    byName.get(name).fields.push(field);
  }

  return groups;
}

export function SchemaField({ field, value, liveValues = {}, nested = false, id, onChange, emptyDefault = false }) {
  const baseProps = {
    id,
    name: nested ? undefined : field.key,
    'data-field': nested ? field.key : undefined
  };

  if (field.type === 'multi_select') {
    const selected = new Set(Array.isArray(value) ? value : []);
    return (
      <div className="talent-picker" data-schema-key={field.key} data-talents>
        {(field.options || []).map((option) => (
          <label className="checkbox" key={option}>
            <input type="checkbox" value={option} defaultChecked={selected.has(option)} />
            {option}
          </label>
        ))}
      </div>
    );
  }

  if (field.type === 'boolean') {
    return <input {...baseProps} type="checkbox" defaultChecked={Boolean(value)} hidden />;
  }

  const handleChange = onChange ? (event) => onChange(event.target.value) : undefined;

  if (field.type === 'select') {
    const options = field.options || [];
    return (
      <select {...baseProps} defaultValue={value ?? (emptyDefault ? '' : nested ? options[0] ?? '' : '')} onChange={handleChange}>
        {!nested ? <option value="">— Choisir —</option> : null}
        {options.map((option) => (
          <option key={String(option)} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (field.type === 'integer') {
    const max = resolveMax(field, liveValues);
    return (
      <input
        {...baseProps}
        type="number"
        defaultValue={value ?? (emptyDefault ? '' : field.min ?? 0)}
        min={field.min}
        max={max ?? undefined}
        onChange={handleChange}
      />
    );
  }

  return <input {...baseProps} type="text" defaultValue={value ?? ''} onChange={handleChange} />;
}

export function SchemaCollection({ field, rows = [], onRemove }) {
  return (
    <div className="repeater" data-rep={field.key}>
      {rows.map((row) => (
        <div className="repeater-row" key={row.__key}>
          <div className="rep-grid">
            {(field.fields || []).map((subField) =>
              subField.type === 'boolean' ? (
                <SchemaField
                  key={subField.key}
                  field={subField}
                  value={row[subField.key]}
                  nested
                  id={`${field.key}-${subField.key}-${row.__key}`}
                />
              ) : (
                <div className="field mini" key={subField.key}>
                  <label htmlFor={`${field.key}-${subField.key}-${row.__key}`}>{subField.label}</label>
                  <SchemaField
                    field={subField}
                    value={row[subField.key]}
                    nested
                    id={`${field.key}-${subField.key}-${row.__key}`}
                  />
                </div>
              )
            )}
          </div>
          <button
            className="row-remove"
            type="button"
            data-remove
            title="Supprimer"
            onClick={() => onRemove?.(row.__key)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
