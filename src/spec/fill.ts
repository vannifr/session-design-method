import type { Data } from '../core/types';

function pick(schema: Data): Data {
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.enum)) return schema.enum[0];
  const t = Array.isArray(schema.type) ? schema.type.find((x: Data) => x !== 'null') || 'null' : schema.type;
  if (t === 'object' || schema.properties) return {};
  if (t === 'array') return [];
  if (t === 'string') return '';
  if (t === 'number' || t === 'integer') return schema.minimum !== undefined ? schema.minimum : 0;
  if (t === 'boolean') return false;
  return null;
}

export function fill(schema: Data, value: Data): Data {
  if (!schema || typeof schema !== 'object') return value;
  const t = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (value === undefined) value = pick(schema);
  if (value && typeof value === 'object' && !Array.isArray(value) && (schema.properties || schema.required)) {
    const out: Data = { ...value };
    const props = schema.properties || {};
    for (const k of schema.required || []) out[k] = fill(props[k] || {}, out[k]);
    for (const k of Object.keys(out)) if (props[k] && out[k] !== undefined) out[k] = fill(props[k], out[k]);
    return out;
  }
  if (Array.isArray(value) && (t.includes('array') || schema.items)) {
    const items = schema.items || {};
    const out = value.map((v: Data) => fill(items, v));
    while (schema.minItems !== undefined && out.length < schema.minItems) out.push(fill(items, undefined));
    return out;
  }
  return value;
}
