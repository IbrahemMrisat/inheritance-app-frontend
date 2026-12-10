// Estate amount from the free-text notes, split by the engine's exact shares.
//
// Accepted: "250000 NIS", "NIS 250,000", "٢٥٠٠٠٠ ريال", or notes that contain
// exactly one number and nothing that looks like a second number.
// Money is split in integer cents from the exact fractions; rounding cents go
// to the last row so the rows always add up to the estate.

const CURRENCIES = 'ريال|درهم|دينار|جنيه|شيكل|شيقل|دولار|يورو|ليرة|SAR|AED|KWD|EGP|USD|EUR|NIS|ILS|GBP|TRY|MAD|LYD|TND|QAR|BHD|OMR|JOD';
const NUM = '\\d[\\d,،٬]*(?:[.٫]\\d+)?';

const toLatinDigits = s => s
  .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0));

export function parseEstate(notes) {
  if (!notes) return null;
  const text = toLatinDigits(notes);
  let m = text.match(new RegExp(`(${NUM})\\s*(${CURRENCIES})`, 'i'));
  let num, currency;
  if (m) { num = m[1]; currency = m[2]; }
  else if ((m = text.match(new RegExp(`(${CURRENCIES})\\s*(${NUM})`, 'i')))) { num = m[2]; currency = m[1]; }
  else {
    const all = text.match(new RegExp(NUM, 'g')) ?? [];
    if (all.length !== 1) return null;          // "3 أبناء و 200000" is ambiguous: no amounts
    num = all[0]; currency = null;
  }
  const amount = Number(num.replace(/[,،٬]/g, '').replace('٫', '.'));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency: currency ? currency.toUpperCase() : null };
}

const parseFraction = s => {
  const [n, d = '1'] = String(s).split('/');
  return [BigInt(n), BigInt(d)];
};

/** @returns {Array<{relation,value,currency,perHead?}>|null} */
export function estateAmounts(notes, analysis) {
  if (!analysis || !['ok', 'ok_with_review'].includes(analysis.status)) return null;
  const estate = parseEstate(notes);
  if (!estate) return null;

  const cents = BigInt(Math.round(estate.amount * 100));
  const rows = [];
  for (const h of analysis.heirs ?? []) {
    if (h.status !== 'inherits' || !h.share) continue;
    rows.push({ relation: h.count > 1 ? `${h.label} (${h.count})` : h.label, frac: parseFraction(h.share), count: h.count });
  }
  if (analysis.baytAlMal && analysis.baytAlMal !== '0') rows.push({ relation: 'بيت المال', frac: parseFraction(analysis.baytAlMal), count: 1 });
  if (!rows.length) return null;

  let allocated = 0n;
  return rows.map((r, i) => {
    const c = i === rows.length - 1 ? cents - allocated : (cents * r.frac[0]) / r.frac[1];
    allocated += c;
    const out = { relation: r.relation, value: Number(c) / 100, currency: estate.currency ?? undefined };
    if (r.count > 1) out.perHead = Number(c / BigInt(r.count)) / 100;
    return out;
  });
}
