// Rule-anchored retrieval.
//
// Production retrieval does NOT search by text similarity. The engine reports
// which rule IDs fired; this index returns the reference passages a human
// reviewer has anchored to those rule IDs (doc + page + article). A rule with no
// verified anchor yields an explicit "no reference" result, never a guess.
//
// Files (produced by scripts/ingest_pdf.py and a one-off mapping session):
//   data/reference-chunks.json  [{ chunkId, doc, page, article, heading, text }]
//   data/rule-anchors.json      { RULE_ID: [{ chunkId, verifiedBy, verifiedAt }] }

import { readFileSync, existsSync } from 'node:fs';
import { RULES } from '../engine/rules.js';

const DATA = new URL('../../data/', import.meta.url);

function load(name, fallback) {
  const u = new URL(name, DATA);
  return existsSync(u) ? JSON.parse(readFileSync(u, 'utf8')) : fallback;
}

export function loadIndex() {
  const chunks = load('reference-chunks.json', []);
  const anchors = load('rule-anchors.json', {});
  const byId = new Map(chunks.map(c => [c.chunkId, c]));
  return { chunks, anchors, byId };
}

/**
 * @returns {{ passages: Array, missing: string[] }}
 *   passages: [{ ruleId, doc, page, article, text }]
 *   missing:  rule IDs with no verified anchor (must be surfaced as uncertainty)
 */
export function passagesForRules(ruleIds, index = loadIndex(), { maxPerRule = 2, maxChars = 1200 } = {}) {
  const passages = [];
  const missing = [];
  for (const ruleId of ruleIds) {
    const list = (index.anchors[ruleId] ?? []).filter(a => a.verifiedBy).slice(0, maxPerRule);
    if (!list.length) { missing.push(ruleId); continue; }
    for (const a of list) {
      const c = index.byId.get(a.chunkId);
      if (c) passages.push({ ruleId, doc: c.doc, page: c.page, article: c.article ?? null, text: c.text.slice(0, maxChars) });
      else missing.push(ruleId);
    }
  }
  return { passages, missing: [...new Set(missing)] };
}

/** Citation list for the frontend: only verified anchors, otherwise the rule's own textual basis. */
export function citations(ruleIds, index = loadIndex()) {
  const { passages, missing } = passagesForRules(ruleIds, index);
  return {
    verified: passages.map(p => ({ ruleId: p.ruleId, doc: p.doc, page: p.page, article: p.article })),
    unanchored: missing.map(id => ({ ruleId: id, title_ar: RULES[id]?.title_ar, basis_ar: RULES[id]?.basis, note_ar: 'لم يُربط بعد بصفحة محققة من المرجع' })),
  };
}
