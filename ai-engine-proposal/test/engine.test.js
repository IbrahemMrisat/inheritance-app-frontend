import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runDeterministic } from '../src/engine/pipeline.js';
import { calculate } from '../src/engine/faraid.js';
import { validateResult } from '../src/engine/validate.js';
import { scoreCase } from '../benchmark/score.js';
import { engineAnswer } from '../benchmark/adapters.js';

const { cases } = JSON.parse(readFileSync(new URL('../benchmark/cases.json', import.meta.url)));

for (const c of cases) {
  test(`${c.id} ${c.title_ar}`, () => {
    const out = runDeterministic(c.input);
    const s = scoreCase(c, engineAnswer(out));
    assert.deepEqual(s.failures, [], JSON.stringify({ status: out.status, heirs: out.heirs?.map(h => [h.id, h.share]), flags: out.flags?.map(f => f.code) }));
    if (out.heirs?.length) assert.ok(out.validation.ok, out.validation.problems.join('; '));
  });
}

test('every result passes independent validation on a brute-force sweep', () => {
  const ids = ['husband', 'wife', 'father', 'mother', 'grandfather', 'grandmother_paternal', 'grandmother_maternal', 'son', 'daughter', 'sons_son', 'sons_daughter',
    'full_brother', 'full_sister', 'paternal_brother', 'paternal_sister', 'maternal_brother', 'maternal_sister', 'full_nephew', 'full_uncle', 'paternal_cousin', 'daughters_son'];
  let n = 0;
  // deterministic pseudo-random combinations
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
  for (let i = 0; i < 20000; i++) {
    const heirs = [];
    for (const id of ids) if (rnd() < 0.18) heirs.push({ id, count: ['husband', 'father', 'mother', 'grandfather', 'grandmother_paternal', 'grandmother_maternal'].includes(id) ? 1 : 1 + Math.floor(rnd() * 3) });
    if (heirs.some(h => h.id === 'husband') && heirs.some(h => h.id === 'wife')) continue;
    const r = calculate(heirs);
    if (r.status === 'invalid') continue;
    const v = validateResult(r, heirs);
    assert.ok(v.ok, `${JSON.stringify(heirs)} -> ${v.problems.join('; ')}`);
    n++;
  }
  assert.ok(n > 10000);
});
