# Inheritance AI engine — proposal and working prototype

This is a **drop-in module for the backend**, not frontend code. It sits here only
because the backend repository was not accessible in the session that produced it.
Read `docs/AI_ARCHITECTURE_REPORT.md` first.

```
src/
  engine/            deterministic Hanafi faraid engine (authoritative for every share)
    faraid.js        exclusion → fixed shares → awl → residue → radd → dhawu al-arham → bayt al-mal
    rules.js         rule catalog: Arabic title, textual basis, reference anchors (pages to be mapped)
    relations.js     Arabic relation normalizer + notes screening (impediments, pregnancy, ...)
    pipeline.js      ambiguity enumeration: answer if all readings agree, otherwise ask
    validate.js      independent invariants + blind LLM-vs-engine comparison
    fraction.js      exact BigInt fractions
  ai/
    aiService.js     provider-independent entry point (config-driven)
    modelRouter.js   deterministic complexity scoring + per-task model selection
    providers/       anthropic, gemini, openai (Responses API), openrouter, mock
    prompts/         inheritanceAnalysis (blind 14-step), inheritanceExplanation, relationClassification
    explanationCheck.js  rejects explanations that state fractions the engine did not produce
    pricing.js       per-model prices (verified / unverified marked)
  retrieval/
    referenceIndex.js    rule-anchored retrieval (rule ID → verified page/article)
    documentSearch.js    Arabic BM25, for building the anchors and as a fallback
  caseService.js     the orchestrator; returns the current frontend's response shape + `analysis`
benchmark/
  cases.json         46 regression cases (simple → complex, insufficient info, unsupported, invalid)
  runBenchmark.js    identical cases + identical prompt for every provider/model
scripts/ingest_pdf.py  PDF → article-level chunks with page numbers
test/                54 tests (engine, pipeline, routing, guards)
```

## Run

```bash
npm install
npm test                                   # 54 tests, no network
node benchmark/runBenchmark.js --engine-only
node benchmark/runBenchmark.js --dry-run   # calibrates the harness with mock models
cp .env.example .env                       # then add the keys you have
node --env-file=.env benchmark/runBenchmark.js --targets anthropic:claude-haiku-5-5,anthropic:claude-sonnet-5-5,anthropic:claude-opus-5-5 --repeats 3
node --env-file=.env benchmark/runBenchmark.js --targets legacy:openai:<your-current-model>   # baseline; paste the Assistant instructions into benchmark/legacy-prompt.txt first
```

Results are written to `benchmark/results/run-<timestamp>.{json,md}`.

## Engine-only mode (no AI, no API keys)

`AI_PROVIDER=none` uses only `src/engine`, `src/retrieval` and `src/caseService.js`:
no API keys, no network calls, and none of the AI npm packages are needed (they
are loaded only when AI is turned on). The explanation is built from the
engine's own rule trace, in Arabic. See `examples/lambdaHandler.js` for a
ready handler for `POST /case/new`; keep your existing auth and S3 code.

## Using it from the existing Lambda

```js
import { analyzeCase } from './ai-engine/src/caseService.js';
const out = await analyzeCase({ heirs: body.heirs, notes: body.notes });
// out.shares / out.basis / out.calculation_details  -> what CaseDetail.tsx renders today
// out.analysis                                      -> status, flags, assumptions, citations, explanation, review
```

## Replacing the current AWS Lambda (`lambda/`)

`lambda/` is a drop-in replacement for the existing `InheritanceCalculator` Lambda: same
request body, S3 bucket and key layout, CORS headers and JWT user id, with the new engine
and no AI (no API keys, no network calls other than S3). See
`docs/CURRENT_LAMBDA_COMPARISON.md` for what changes and why (the current engine
matches 31/46 benchmark cases; this one matches 46/46).

```bash
sh lambda/build.sh          # → lambda/inheritance-lambda.zip (engine + handler, no AI code)
```

Deploy (run it yourself; it replaces the live function's code):

```bash
aws lambda update-function-code --function-name InheritanceCalculator --zip-file fileb://lambda/inheritance-lambda.zip
```

- Runtime: Node.js 20 or newer. Handler: `index.handler` (unchanged).
- `@aws-sdk/client-s3` comes from the Lambda runtime; nothing to install.
- Optional env var `CASES_BUCKET` (default `inheritance-app-cases`).
- To roll back, re-upload your previous zip with the same command.
