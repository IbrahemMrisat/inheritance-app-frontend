// Minimal JSON-schema checker for the subset our prompts use (object, array,
// string, integer, boolean, enum, required, additionalProperties:false).
// Providers' structured-output modes are not equally strict, so every reply is
// re-checked here before anything downstream trusts it.

export function checkSchema(value, schema, path = '$') {
  const errs = [];
  const t = schema.type;
  if (schema.enum && !schema.enum.includes(value)) errs.push(`${path}: ${JSON.stringify(value)} not in enum`);
  if (t === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return [`${path}: expected object`];
    for (const k of schema.required ?? []) if (!(k in value)) errs.push(`${path}.${k}: missing`);
    for (const [k, v] of Object.entries(value)) {
      if (schema.properties?.[k]) errs.push(...checkSchema(v, schema.properties[k], `${path}.${k}`));
      else if (schema.additionalProperties === false) errs.push(`${path}.${k}: unexpected property`);
    }
  } else if (t === 'array') {
    if (!Array.isArray(value)) return [`${path}: expected array`];
    value.forEach((v, i) => errs.push(...checkSchema(v, schema.items, `${path}[${i}]`)));
  } else if (t === 'string' && typeof value !== 'string') errs.push(`${path}: expected string`);
  else if (t === 'integer' && !Number.isInteger(value)) errs.push(`${path}: expected integer`);
  else if (t === 'boolean' && typeof value !== 'boolean') errs.push(`${path}: expected boolean`);
  return errs;
}
