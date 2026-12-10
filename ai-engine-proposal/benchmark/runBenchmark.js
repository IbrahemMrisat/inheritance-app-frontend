#!/usr/bin/env node
// Benchmark harness: identical cases + identical prompt for every candidate.
//
//   node benchmark/runBenchmark.js --engine-only
//   node benchmark/runBenchmark.js --dry-run                       # mock providers, no keys, no cost
//   node benchmark/runBenchmark.js --targets anthropic:claude-opus-5-5,gemini:gemini-3.1-pro --repeats 3
//   node benchmark/runBenchmark.js --targets legacy:openai:gpt-5-mini     # existing-implementation baseline
//   node benchmark/runBenchmark.js --targets hybrid:anthropic:claude-haiku-5-5  # full pipeline (engine + AI)
//
// Target kinds:
//   <provider>:<model>          LLM alone, blind 14-step analysis (src/ai/prompts/inheritanceAnalysis.js)
//   legacy:<provider>:<model>   your current Assistants instructions (paste into benchmark/legacy-prompt.txt)
//   hybrid:<provider>:<model>   caseService pipeline: engine computes, model explains (+ review if complex)
//
// Never run free-tier targets on real user cases: this dataset is synthetic.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { runDeterministic } from '../src/engine/pipeline.js';
import { resolveRelation } from '../src/engine/relations.js';
import { generateJSON } from '../src/ai/aiService.js';
import { inheritanceAnalysisPrompt, analysisSchema } from '../src/ai/prompts/inheritanceAnalysis.js';
import { analyzeCase } from '../src/caseService.js';
import { createMockProvider } from '../src/ai/providers/mockProvider.js';
import { scoreCase, summarize } from './score.js';
import { engineAnswer, llmAnswer } from './adapters.js';

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => a.startsWith('--') ? [a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true] : null).filter(Boolean));
const { cases } = JSON.parse(readFileSync(new URL('./cases.json', import.meta.url)));
const selected = cases.filter(c => !args.tiers || args.tiers.split(',').includes(c.tier));
const repeats = Number(args.repeats ?? 1);
const delayMs = Number(args['delay-ms'] ?? 0);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// ---------- legacy prompt (existing implementation baseline) ----------
const LEGACY_FILE = new URL('./legacy-prompt.txt', import.meta.url);
const legacySchema = {
  type: 'object', additionalProperties: false, required: ['shares', 'basis', 'calculation_details'],
  properties: {
    shares: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['relation', 'fraction', 'percent'], properties: { relation: { type: 'string' }, fraction: { type: 'string' }, percent: { type: 'string' } } } },
    basis: { type: 'string' }, calculation_details: { type: 'string' },
  },
};
const legacyPrompt = {
  name: 'legacy',
  build({ heirs, notes }) {
    if (!existsSync(LEGACY_FILE)) throw new Error('benchmark/legacy-prompt.txt missing: paste the current OpenAI Assistant instructions there');
    return { system: readFileSync(LEGACY_FILE, 'utf8'), user: JSON.stringify({ heirs, notes: notes ?? '' }), schema: legacySchema, schemaName: 'legacy_result' };
  },
};
function legacyAnswer(d) {
  // legacy output has free-text relations and per-relation fractions; map back to ids
  const shares = {};
  for (const s of d.shares ?? []) {
    const r = resolveRelation(String(s.relation).replace(/\(\d+\)|×\s*\d+|\d+/g, '').trim());
    if (r.status === 'resolved') shares[r.id] = s.fraction;
  }
  return { status: (d.shares ?? []).length ? 'ok' : 'needs_review', shares, excluded: [], flags: [] };
}

// ---------- dry-run responder: engine-derived answers with injected errors ----------
function dryResponder(errorRate) {
  let seed = 42; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return ({ user }) => {
    const c = selected.find(x => inheritanceAnalysisPrompt.build(x.input).user === user);
    const out = c ? runDeterministic(c.input) : { status: 'invalid', heirs: [] };
    const decision = { ok: 'answered', ok_with_review: 'answered', needs_clarification: 'needs_clarification', needs_review: 'needs_review', unsupported: 'unsupported', invalid: 'invalid' }[out.status] ?? 'needs_review';
    const heirs = (out.heirs ?? []).map(h => ({ input_relation: h.label, heir_id: h.id, count: h.count, excluded: h.status === 'excluded', excluded_by: [], share_basis: 'fard', class_share: h.share ?? '0', legal_basis_ar: '' }));
    if (heirs.length && rnd() < errorRate) heirs[0].class_share = '1/7';
    return { family_structure_ar: '', missing_information_ar: [], steps: Object.fromEntries(Object.keys(analysisSchema.properties.steps.properties).map(k => [k, ''])), heirs, awl: { applied: !!out.awl, from_base: out.awl?.from ?? '', to_base: out.awl?.to ?? '' }, radd: { applied: !!out.radd, includes_spouse: !!out.radd?.toSpouse }, flags: (out.flags ?? []).map(f => f.code).filter(code => analysisSchema.properties.flags.items.enum.includes(code)), decision, decision_reason_ar: '' };
  };
}

async function runTarget(target) {
  const parts = target.split(':');
  const kind = parts[0] === 'legacy' || parts[0] === 'hybrid' ? parts.shift() : 'llm';
  const [provider, ...rest] = parts;
  const model = rest.join(':');
  const rows = [];
  for (const c of selected) {
    const runs = [];
    for (let k = 0; k < repeats; k++) {
      const t0 = Date.now();
      try {
        if (kind === 'hybrid') {
          const env = { ...process.env, AI_PROVIDER: provider, AI_MODEL: model, AI_INDEPENDENT_REVIEW: args.review ?? 'complex' };
          const out = await analyzeCase(c.input, { env });
          const a = out.analysis;
          runs.push({ answer: engineAnswer({ status: a.status, heirs: a.heirs, flags: a.flags, awl: a.awl }), latencyMs: Date.now() - t0, usage: sumUsage(a.aiUsage), costUsd: a.aiCostUsd, explanationSource: a.explanation?.source ?? null, review: a.independentReview?.status ?? null });
        } else {
          const r = await generateJSON({ provider, model, prompt: kind === 'legacy' ? legacyPrompt : inheritanceAnalysisPrompt, input: c.input, effort: args.effort ?? 'high' });
          runs.push({ answer: kind === 'legacy' ? legacyAnswer(r.data) : llmAnswer(r.data), latencyMs: r.latencyMs, usage: r.usage, costUsd: r.costUsd, retries: r.attempts.length - 1 });
        }
      } catch (err) {
        runs.push({ answer: { status: 'error', shares: {}, excluded: [], flags: [] }, error: `${err.kind ?? 'error'}: ${err.message}`.slice(0, 300), latencyMs: Date.now() - t0, usage: sumUsage(err.attempts?.map(a => ({ usage: a.usage })) ?? []), costUsd: null, jsonFailure: err.kind === 'invalid_json' || err.kind === 'schema' });
      }
      if (delayMs) await sleep(delayMs);
    }
    const scores = runs.map(r => scoreCase(c, r.answer));
    const sigs = new Set(runs.map(r => JSON.stringify([r.answer.status, Object.entries(r.answer.shares).sort()])));
    rows.push({ id: c.id, tier: c.tier, score: scores[0], correctRuns: scores.filter(s => s.correct).length, runs: runs.length, consistent: sigs.size === 1, runsDetail: runs });
    process.stderr.write(`${target} ${c.id} ${scores.map(s => (s.correct ? '✓' : '✗')).join('')}\n`);
  }
  return { target, kind, provider, model, rows };
}

function sumUsage(list) {
  const u = { inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0 };
  for (const x of list ?? []) for (const k of Object.keys(u)) u[k] += x.usage?.[k] ?? 0;
  return u;
}

function aggregate(t) {
  const allRuns = t.rows.flatMap(r => r.runsDetail);
  const firstScores = t.rows.map(r => ({ ...r.score }));
  const s = summarize(firstScores);
  const lat = allRuns.map(r => r.latencyMs).sort((a, b) => a - b);
  const pct = (p) => lat[Math.min(lat.length - 1, Math.floor(p * lat.length))] ?? null;
  const costs = allRuns.map(r => r.costUsd);
  const priced = costs.every(c => c != null);
  const tok = sumUsage(allRuns);
  return {
    target: t.target,
    accuracy: s.overall.correct / s.overall.n,
    passAllRuns: t.rows.filter(r => r.correctRuns === r.runs).length / t.rows.length,
    byTier: s.byTier,
    failureTypes: s.failureTypes,
    consistency: t.rows.filter(r => r.consistent).length / t.rows.length,
    jsonFailureRate: allRuns.filter(r => r.jsonFailure).length / allRuns.length,
    errorRate: allRuns.filter(r => r.error).length / allRuns.length,
    latencyMs: { p50: pct(0.5), p90: pct(0.9) },
    tokensPerCase: { input: Math.round((tok.inputTokens + tok.cachedInputTokens + tok.cacheWriteTokens) / allRuns.length), cachedInput: Math.round(tok.cachedInputTokens / allRuns.length), output: Math.round(tok.outputTokens / allRuns.length) },
    costPerCaseUsd: priced ? costs.reduce((a, b) => a + b, 0) / allRuns.length : null,
  };
}

function markdown(aggs) {
  const L = ['| Target | Accuracy | All-runs pass | Simple | Intermediate | Complex | Insufficient | Consistency | JSON fail | p50 ms | p90 ms | In tok | Out tok | $/case |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  const tier = (a, t) => (a.byTier[t] ? `${a.byTier[t].correct}/${a.byTier[t].n}` : '—');
  for (const a of aggs) L.push(`| ${a.target} | ${(a.accuracy * 100).toFixed(1)}% | ${(a.passAllRuns * 100).toFixed(1)}% | ${tier(a, 'simple')} | ${tier(a, 'intermediate')} | ${tier(a, 'complex')} | ${tier(a, 'insufficient')} | ${(a.consistency * 100).toFixed(0)}% | ${(a.jsonFailureRate * 100).toFixed(1)}% | ${a.latencyMs.p50} | ${a.latencyMs.p90} | ${a.tokensPerCase.input} | ${a.tokensPerCase.output} | ${a.costPerCaseUsd == null ? 'unpriced' : a.costPerCaseUsd.toFixed(5)} |`);
  L.push('', '**Failure types**', '');
  for (const a of aggs) L.push(`- ${a.target}: ${Object.entries(a.failureTypes).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`);
  return L.join('\n');
}

async function main() {
  if (args['engine-only']) {
    const scores = selected.map(c => scoreCase(c, engineAnswer(runDeterministic(c.input))));
    const s = summarize(scores);
    console.log(JSON.stringify(s, null, 2));
    for (const x of scores.filter(x => !x.correct)) console.log('FAIL', x.id, JSON.stringify(x.failures));
    process.exit(s.overall.correct === s.overall.n ? 0 : 1);
  }
  let targets = (args.targets ?? '').split(',').filter(Boolean);
  if (args['dry-run']) {
    const results = [];
    for (const [name, rate] of [['mock-perfect', 0.0], ['mock-30pct-errors', 0.3]]) {
      results.push(await runTargetWith(name, createMockProvider({ responder: dryResponder(rate) })));
    }
    return finish(results);
  }
  if (!targets.length) { console.error('Pass --engine-only, --dry-run, or --targets provider:model[,…]'); process.exit(2); }
  const results = [];
  for (const t of targets) results.push(await runTarget(t));
  finish(results);
}

async function runTargetWith(name, provider) {
  const rows = [];
  for (const c of selected) {
    const runs = [];
    for (let k = 0; k < repeats; k++) {
      const { system, user, schema } = inheritanceAnalysisPrompt.build(c.input);
      const out = await provider.generateJSON({ model: name, system, user, schema });
      runs.push({ answer: llmAnswer(JSON.parse(out.rawText)), latencyMs: out.latencyMs, usage: out.usage, costUsd: 0 });
    }
    const scores = runs.map(r => scoreCase(c, r.answer));
    rows.push({ id: c.id, tier: c.tier, score: scores[0], correctRuns: scores.filter(s => s.correct).length, runs: runs.length, consistent: true, runsDetail: runs });
  }
  return { target: name, rows };
}

function finish(results) {
  const aggs = results.map(aggregate);
  const dir = new URL('./results/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  writeFileSync(new URL(`run-${stamp}.json`, dir), JSON.stringify({ args, aggs, results }, null, 1));
  const md = markdown(aggs);
  writeFileSync(new URL(`run-${stamp}.md`, dir), md);
  console.log(md);
}

main().catch(e => { console.error(e); process.exit(1); });
