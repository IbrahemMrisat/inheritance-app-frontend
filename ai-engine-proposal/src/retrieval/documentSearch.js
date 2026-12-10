// Lexical (BM25) search over Arabic reference chunks.
//
// Role: an AUTHORING tool for building data/rule-anchors.json (a reviewer
// searches "العمريتان", reads the hits, and anchors the right article to the
// rule), plus a fallback the explanation step may consult when a rule has no
// anchor yet. Its hits are never presented as authoritative citations.
//
// Why lexical and not embeddings first: the corpus is two books (hundreds of
// pages, not millions), the vocabulary is technical and stable (عصبة، حجب،
// عول), and BM25 over normalized Arabic with light stemming is transparent and
// testable. Embeddings can be added later for paraphrased user questions.

import { normalizeArabic } from '../engine/relations.js';

const STOP = new Set(['في', 'من', 'علي', 'الي', 'عن', 'او', 'و', 'ما', 'لا', 'ان', 'اذا', 'هو', 'هي', 'مع', 'ذلك', 'التي', 'الذي', 'كل', 'بعد', 'قبل']);

// very light Arabic stemming: strip common prefixes/suffixes, keep >= 3 letters
function stem(w) {
  let s = w;
  for (const p of ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و', 'ف', 'ب']) if (s.startsWith(p) && s.length - p.length >= 3) { s = s.slice(p.length); break; }
  for (const x of ['ات', 'ون', 'ين', 'ان', 'ها', 'هم', 'ه', 'ي']) if (s.endsWith(x) && s.length - x.length >= 3) { s = s.slice(0, -x.length); break; }
  return s;
}

export function tokenize(text) {
  return normalizeArabic(text).split(/[^ء-يa-z0-9]+/i).filter(w => w && !STOP.has(w)).map(stem);
}

export function buildBM25(chunks, { k1 = 1.5, b = 0.75 } = {}) {
  const docs = chunks.map(c => tokenize(`${c.heading ?? ''} ${c.text}`));
  const df = new Map();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const avg = docs.reduce((a, d) => a + d.length, 0) / Math.max(docs.length, 1);
  const N = docs.length;
  return {
    search(query, { topK = 5, filter } = {}) {
      const q = tokenize(query);
      const scored = docs.map((d, i) => {
        if (filter && !filter(chunks[i])) return null;
        const tf = new Map();
        for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
        let s = 0;
        for (const t of q) {
          const f = tf.get(t); if (!f) continue;
          const idf = Math.log(1 + (N - df.get(t) + 0.5) / (df.get(t) + 0.5));
          s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / avg));
        }
        return s > 0 ? { chunk: chunks[i], score: s } : null;
      }).filter(Boolean);
      return scored.sort((a, b) => b.score - a.score).slice(0, topK);
    },
  };
}
