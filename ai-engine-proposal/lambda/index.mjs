/**
 * AWS Lambda handler: Islamic inheritance calculator (engine only, no AI).
 *
 * Drop-in replacement for the existing `InheritanceCalculator` function.
 * Kept from the original handler: request body, CORS headers, the JWT `sub`
 * user id, the S3 bucket and key layout, and the 400 responses.
 *
 * Changed:
 *  - the calculation runs in ../src (exact fractions, 46 regression cases,
 *    flags ambiguous or unsupported input instead of guessing).
 *  - no API keys, no network calls other than S3.
 *  - the response carries the result fields at the top level (as before)
 *    AND as { caseId, saved, result }, which is what NewCase.tsx reads.
 *  - `amounts` is an array of { relation, value, currency }, the shape that
 *    CaseDetail.tsx renders (the old engine returned an object, which the
 *    page never displayed).
 *
 * Request body:  { caseId?, title?, heirs: [{ relation, count }], notes? }
 * Header:        Authorization: Bearer <JWT>   (sub → userId)
 * S3 key:        users/{userId}/cases/{caseId}.json   in  inheritance-app-cases
 */

import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { analyzeCase } from './src/caseService.js';
import { estateAmounts } from './estate.mjs';

const S3 = new S3Client({});
const BUCKET = process.env.CASES_BUCKET || 'inheritance-app-cases';
const ENGINE_ONLY = { ...process.env, AI_PROVIDER: 'none' };

const CORS_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'POST,OPTIONS',
};

function response(statusCode, body) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) };
}

/**
 * userId from the JWT `sub` claim.
 * The signature is NOT checked here; this is only safe if API Gateway's
 * Cognito/JWT authorizer validates the token before the request reaches us.
 * If an authorizer ran, its verified claims are preferred.
 */
function extractUserId(event) {
  const claims = event.requestContext?.authorizer?.claims            // REST API + Cognito
    ?? event.requestContext?.authorizer?.jwt?.claims;                // HTTP API + JWT
  if (claims?.sub) return claims.sub;

  const headers = event.headers || {};
  const auth = headers.Authorization || headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return 'anonymous';
  try {
    const payload = auth.slice(7).split('.')[1];
    if (!payload) return 'anonymous';
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    return decoded.sub || decoded.userId || decoded.user_id || 'anonymous';
  } catch {
    return 'anonymous';
  }
}

// caseId and userId become part of an S3 key: keep them to safe characters.
const safeKeyPart = s => String(s).replace(/[^A-Za-z0-9_\-.:@]/g, '_').slice(0, 128);

async function saveToS3(userId, caseId, record) {
  const key = `users/${safeKeyPart(userId)}/cases/${caseId}.json`;
  try {
    await S3.send(new PutObjectCommand({
      Bucket: BUCKET, Key: key, Body: JSON.stringify(record, null, 2), ContentType: 'application/json',
    }));
    console.log(`S3 saved: ${key}`);
    return true;
  } catch (err) {
    console.error(`S3 save failed [${key}]:`, err.message);
    return false;
  }
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS' || event.requestContext?.http?.method === 'OPTIONS') {
    return response(200, {});
  }

  let body;
  try {
    const raw = event.body
      ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf-8') : event.body)
      : '{}';
    body = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return response(400, { error: 'Invalid JSON body', error_ar: 'صيغة JSON غير صالحة في الطلب' });
  }

  const { caseId, title, heirs } = body ?? {};
  const notes = typeof body?.notes === 'string' ? body.notes : '';

  if (!Array.isArray(heirs) || heirs.length === 0) {
    return response(400, {
      error: 'Missing or empty "heirs" array',
      error_ar: 'حقل "heirs" مفقود أو فارغ',
      example: { heirs: [{ relation: 'زوجة', count: 1 }, { relation: 'ابن', count: 2 }], notes: '300000 SAR' },
    });
  }
  for (const h of heirs) {
    if (!h || typeof h.relation !== 'string' || !h.relation.trim()) {
      return response(400, { error: 'Each heir must have a "relation" string', error_ar: 'كل وارث يجب أن يحتوي على حقل "relation" نصي' });
    }
  }

  let result;
  try {
    result = await analyzeCase({ heirs, notes }, { env: ENGINE_ONLY });
  } catch (err) {
    console.error('Engine error:', err);
    return response(500, { error: 'Calculation error', error_ar: 'خطأ في حساب المواريث' });
  }

  const amounts = estateAmounts(notes, result.analysis);
  if (amounts) result.amounts = amounts;

  const userId = extractUserId(event);
  // The frontend does not send a caseId; Date.now() alone can collide and overwrite a saved case.
  const resolvedCaseId = caseId ? safeKeyPart(caseId) : `case_${Date.now()}_${randomUUID().slice(0, 8)}`;
  const record = {
    ...result,                                   // old layout: result fields at the top level
    caseId: resolvedCaseId,
    title: typeof title === 'string' ? title : undefined,
    notes,
    createdAt: new Date().toISOString(),
    input: { heirs },
    result,                                      // CaseRecord layout used by CaseDetail.tsx
  };
  const saved = await saveToS3(userId, resolvedCaseId, record);

  return response(200, { ...result, caseId: resolvedCaseId, saved, result });
};
