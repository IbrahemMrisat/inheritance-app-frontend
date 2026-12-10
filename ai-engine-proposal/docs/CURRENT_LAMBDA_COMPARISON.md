# Current Lambda (`InheritanceCalculator`) vs. the new engine

The Lambda in use today does **not** call OpenAI or any AI service. It is a rule-based
engine (`engine.mjs`, about 800 lines, citing Qadri Pasha arts. 582–647) behind an S3-saving
handler (`index.mjs`). So the change is one rule engine for another, not "AI → no AI".

## Measured on the 46 benchmark cases

| Engine | Cases matching the expected result |
|---|---|
| Current `engine.mjs` | **31 / 46** |
| New engine (`src/`) | **46 / 46** |

Caveat: 37 of the 46 expected results are hand-computed and still need review by a scholar
(see `benchmark/cases.json`, field `verification`). The defects below are not matters of
opinion: each one can be checked by hand.

## Defects found in the current engine

| # | Defect | Example (benchmark id) | Current output | Correct (Hanafi) |
|---|---|---|---|---|
| 1 | **The grandfather is always removed**, even when there is no father. The `del('pat_grandfather', …)` line has no `if (has('father'))` guard. | Husband + mother + grandfather (C06) | husband 1/2, mother 1/2, grandfather 0 ("blocked by father") | 1/2, 1/3, 1/6 |
| 2 | Same bug: the grandfather never excludes siblings, because he is already deleted. | Grandfather + full brother (I07) | brother takes all | grandfather takes all (Abu Hanifa) |
| 3 | Same bug, Akdariyya form. | Husband + mother + grandfather + full sister (C05) | husband 3/8, mother 1/4, sister 3/8 | 1/2, 1/3, 1/6, sister excluded |
| 4 | Two grandmothers each get 1/6 instead of **sharing** one sixth. Shares then exceed the estate. | Two grandmothers + son (I16) | 1/6 + 1/6, son 2/3 | 1/12 + 1/12, son 5/6 |
| 5 | Distant kindred (ذوو الأرحام) are not supported, and their share goes to the public treasury. In the Hanafi school they come before the treasury. | Husband + daughter's son (C10); maternal uncle alone (C12) | 50% / 100% to bayt al-mal | daughter's son 1/2; uncle all |
| 6 | Ambiguous words are silently guessed: أخ → full brother, أخت → full sister, جدة → paternal grandmother, عم → full uncle, حفيد → son's son. | Daughter + «أخ» (N01) | daughter 1/2, full brother 1/2 | ask: a maternal brother would give a different result |
| 7 | **Unknown relations are silently dropped** if at least one other heir is recognised. | «ابن ابن الابن» + daughter (U01) | daughter 1 (great-grandson ignored) | flag as unsupported |
| 8 | Notes are only read for the money amount; homicide, difference of religion, an unborn child, a missing person and the like are ignored. | Notes «الابن قتل والده» (N03–N05) | normal result, no warning | result marked as provisional, with a warning |
| 9 | Impossible input is accepted: 5 wives; a husband and a wife together. | V01, V02 | computed normally | rejected as invalid |
| 10 | The Umariyya check refuses the case if **any** sibling is present; a single sibling does not change the mother's share. | wife + mother + father + 1 brother | not treated as Umariyya | Umariyya (mother 1/3 of the remainder) |
| 11 | Floating-point percentages; the last heir is forced to make the total 100%. | — | can hide errors such as defect 4 | exact fractions, checked to sum to 1 |

A **school-variant difference, not a defect**: a wife (or husband) alone. The current engine
gives 1/4 and sends 3/4 to the treasury, which is the classical rule. The new engine applies the
later Hanafi fatwa (radd to the spouse when no other heir exists) and marks the result
"review recommended". To switch, set `spouseRaddWhenAlone: false` in `DEFAULT_OPTIONS`
(`src/engine/faraid.js`).

## Response compatibility

What the frontend reads, and what each Lambda returns:

| Field | Frontend expects | Current Lambda | New Lambda |
|---|---|---|---|
| top level | `{ caseId, saved, result }` (NewCase.tsx) | the result itself, with no `caseId`/`result` | both: result fields at the top level **and** `caseId`, `saved`, `result` |
| `shares[].percent` | string or number | number | string with `%` |
| `amounts` | array `[{relation, value, currency}]` | object `{son: 1000, _currency}` (never shown by the page) | array, plus `perHead` for groups |
| warnings | — | none | put at the top of `basis`, and in full in `analysis.flags` |

The S3 bucket, key layout (`users/{sub}/cases/{caseId}.json`), CORS headers, JWT `sub` user
id and the 400 responses are unchanged. The S3 record now also holds `caseId`, `title`,
`notes`, `createdAt`, `input` and `result` (the `CaseRecord` shape in CaseDetail.tsx),
alongside the old top-level fields, so a reader of the old layout keeps working.

## Security notes on the existing handler (kept, not changed)

- `extractUserId` decodes the JWT **without checking its signature**. This is only safe if
  API Gateway runs a Cognito or JWT authorizer on this route. Otherwise anyone can write to any
  user's S3 folder. The new handler first uses the authorizer's verified claims when they are present.
- `Access-Control-Allow-Origin: *` is kept. Restrict it to the app's domain when convenient.
- The new handler restricts `caseId` to safe characters before using it in an S3 key.
