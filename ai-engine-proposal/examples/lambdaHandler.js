// Engine-only handler for POST /case/new (no AI, no API keys, no network calls).
//
// Drop this logic into your existing Lambda in place of the OpenAI Assistants call.
// Keep your existing code for auth (Cognito user id) and for saving to S3.
// The response keeps the shape the current frontend expects:
//   { caseId, saved, result: { shares:[{relation,fraction,percent}], basis, calculation_details } }
// plus `result.analysis` (status, flags, rules, asl/awl/radd...), which the old frontend simply ignores.

import { randomUUID } from 'node:crypto';
import { analyzeCase } from '../src/caseService.js';

export const handler = async (event) => {
  let body;
  try { body = JSON.parse(event.body ?? '{}'); } catch { return json(400, { error: 'invalid JSON' }); }
  if (!Array.isArray(body.heirs) || body.heirs.length === 0) return json(400, { error: 'heirs is required' });

  const result = await analyzeCase(
    { heirs: body.heirs, notes: body.notes ?? '' },
    { env: { ...process.env, AI_PROVIDER: 'none' } }, // force engine-only
  );

  const caseId = randomUUID();
  // TODO: keep your existing S3 save here, e.g. putObject(`${userId}/${caseId}.json`,
  //       { caseId, title: body.title, notes: body.notes, createdAt: new Date().toISOString(), input: { heirs: body.heirs }, result })
  const saved = false;

  return json(200, { caseId, saved, result });
};

const json = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
