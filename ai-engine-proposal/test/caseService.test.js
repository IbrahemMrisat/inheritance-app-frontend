import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCase } from '../src/caseService.js';
import { registerProvider } from '../src/ai/aiService.js';
import { createMockProvider } from '../src/ai/providers/mockProvider.js';

const emptyIndex = { chunks: [], anchors: {}, byId: new Map() };
const minimal = { heirs: [{ relation: 'زوجة', count: 1 }, { relation: 'بنت', count: 2 }, { relation: 'أب', count: 1 }, { relation: 'أم', count: 1 }] }; // al-Minbariyya

function analysisReply(shares, decision = 'answered') {
  return {
    family_structure_ar: '', missing_information_ar: [],
    steps: { impediments: '', exclusion: '', fixed_shares: '', awl: '', residuary: '', radd: '', dhawu_al_arham: '', bayt_al_mal: '', special_cases: '' },
    heirs: Object.entries(shares).map(([id, s]) => ({ input_relation: id, heir_id: id, count: 1, excluded: s === '0', excluded_by: [], share_basis: 'fard', class_share: s, legal_basis_ar: '' })),
    awl: { applied: true, from_base: '24', to_base: '27' }, radd: { applied: false, includes_spouse: false }, flags: [], decision, decision_reason_ar: '',
  };
}

test('AI_PROVIDER=none: engine-only answer in the legacy response shape', async () => {
  const out = await analyzeCase(minimal, { env: { AI_PROVIDER: 'none' }, index: emptyIndex });
  assert.equal(out.analysis.status, 'ok');
  assert.deepEqual(out.shares.map(s => s.fraction), ['1/9', '16/27', '4/27', '4/27']);
  assert.equal(out.analysis.explanation.source, 'engine_trace');
  assert.equal(out.analysis.aiUsage.length, 0);
  assert.ok(out.calculation_details.includes('تعول'));
});

test('explanation that invents a fraction is rejected and replaced by the engine trace', async () => {
  registerProvider('mockexp', createMockProvider({ responder: ({ system }) => system.includes('تشرح') ? { summary_ar: 'للزوجة ١/٥ من التركة', steps: [{ rule_id: 'AWL', text_ar: 'عالت' }], caveats_ar: [] } : analysisReply({ wife: '1/9', daughter: '16/27', father: '4/27', mother: '4/27' }) }));
  const out = await analyzeCase(minimal, { env: { AI_PROVIDER: 'mockexp', AI_MODEL: 'm1', AI_INDEPENDENT_REVIEW: 'never' }, index: emptyIndex });
  assert.equal(out.analysis.explanation.source, 'engine_trace'); // 1/5 (in Arabic digits) appears nowhere in this case -> rejected
  assert.equal(out.analysis.status, 'ok');
});

test('valid explanation is used; blind reviewer that disagrees raises a review flag', async () => {
  registerProvider('mockexp2', createMockProvider({ responder: () => ({ summary_ar: 'تعول المسألة إلى 27 فللزوجة 1/9', steps: [{ rule_id: 'AWL', text_ar: 'عالت من 24 إلى 27' }], caveats_ar: [] }) }));
  registerProvider('mockrev', createMockProvider({ responder: () => analysisReply({ wife: '1/8', daughter: '2/3', father: '1/6', mother: '1/6' }) }));
  const env = { AI_EXPLAIN_COMPLEX_PROVIDER: 'mockexp2', AI_EXPLAIN_COMPLEX_MODEL: 'cheap', AI_INDEPENDENT_REVIEW_PROVIDER: 'mockrev', AI_INDEPENDENT_REVIEW_MODEL: 'strong', AI_INDEPENDENT_REVIEW: 'complex' };
  const out = await analyzeCase(minimal, { env, index: emptyIndex });
  assert.equal(out.analysis.explanation.source, 'llm');
  assert.equal(out.analysis.routing.complexity, 'complex');
  assert.equal(out.analysis.independentReview.status, 'disagrees');
  assert.ok(out.analysis.flags.some(f => f.code === 'INDEPENDENT_REVIEW_DISAGREES'));
  assert.equal(out.analysis.status, 'ok_with_review');
  // the engine's numbers are untouched by the reviewer
  assert.deepEqual(out.shares.map(s => s.fraction), ['1/9', '16/27', '4/27', '4/27']);
});

test('a model is never used to review its own explanation', async () => {
  registerProvider('same', createMockProvider({ responder: () => ({ summary_ar: 'ok', steps: [], caveats_ar: [] }) }));
  const env = { AI_PROVIDER: 'same', AI_MODEL: 'x', AI_INDEPENDENT_REVIEW: 'always' };
  const out = await analyzeCase(minimal, { env, index: emptyIndex });
  assert.equal(out.analysis.independentReview.status, 'skipped');
});

test('unknown relation goes to the classifier, and the interpretation is flagged to the user', async () => {
  registerProvider('cls', createMockProvider({ responder: ({ system }) => system.includes('canonical heir identifiers') ? { items: [{ row: 1, heir_id: 'full_brother', candidates: [], confidence: 'high' }] } : { summary_ar: '', steps: [], caveats_ar: [] } }));
  const out = await analyzeCase({ heirs: [{ relation: 'بنت', count: 1 }, { relation: 'شقيق المتوفى', count: 1 }] }, { env: { AI_PROVIDER: 'cls', AI_MODEL: 'c', AI_INDEPENDENT_REVIEW: 'never' }, index: emptyIndex });
  assert.equal(out.analysis.status, 'ok_with_review');
  assert.ok(out.analysis.flags.some(f => f.code === 'RELATION_INTERPRETED_BY_AI'));
  assert.deepEqual(out.analysis.heirs.map(h => [h.id, h.share]), [['daughter', '1/2'], ['full_brother', '1/2']]);
});

test('ambiguous relation that changes the outcome asks the user instead of guessing', async () => {
  const out = await analyzeCase({ heirs: [{ relation: 'أخ', count: 1 }, { relation: 'بنت', count: 1 }] }, { env: { AI_PROVIDER: 'none' }, index: emptyIndex });
  assert.equal(out.analysis.status, 'needs_clarification');
  assert.equal(out.shares.length, 0);
  assert.equal(out.analysis.alternatives.length, 3);
});

test('rule-anchored retrieval returns only verified anchors and reports the rest as missing', async () => {
  const index = { chunks: [{ chunkId: 'a#art1', doc: 'a1150n.pdf', page: 210, article: 1, text: 'نص المادة' }], anchors: { AWL: [{ chunkId: 'a#art1', verifiedBy: 'reviewer' }], FARD_WIFE: [{ chunkId: 'a#art1' }] }, byId: null };
  index.byId = new Map(index.chunks.map(c => [c.chunkId, c]));
  const out = await analyzeCase(minimal, { env: { AI_PROVIDER: 'none' }, index });
  assert.deepEqual(out.analysis.citations.verified, [{ ruleId: 'AWL', doc: 'a1150n.pdf', page: 210, article: 1 }]);
  assert.ok(out.analysis.citations.unanchored.some(u => u.ruleId === 'FARD_WIFE')); // unverified anchor is not cited
});
