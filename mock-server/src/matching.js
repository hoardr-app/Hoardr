/* eslint-env node */
// Fuzzy title matching: wishlist wants <-> tradeable items, and catalog search.
//
// Trigram similarity, the same idea as Postgres' pg_trgm (which is what the
// real backend should use, with a GIN trigram index): each word is padded
// ("  word ") and cut into 3-character pieces. The score averages
//   - Jaccard similarity (shared / all trigrams), which punishes extra words, and
//   - coverage (shared / the query's trigrams, like pg_trgm's word_similarity),
//     so a short want ("Millennium Falcon") still matches a long listing title
//     ("LEGO Millennium Falcon UCS 75192").
// Titles are compared case-, accent- and punctuation-insensitively.

const MATCH_THRESHOLD = 0.5;
const SEARCH_THRESHOLD = 0.3;

function normalizeTitle(text) {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function trigrams(text) {
  const set = new Set();
  for (const word of normalizeTitle(text).split(' ').filter(Boolean)) {
    const padded = `  ${word} `;
    for (let i = 0; i < padded.length - 2; i++) set.add(padded.slice(i, i + 3));
  }
  return set;
}

// 0..1, rounded to 2 decimals. Asymmetric: `query` is the shorter text the
// user typed (a want, a search), `title` the thing being matched against.
function titleSimilarity(query, title) {
  const a = trigrams(query);
  const b = trigrams(title);
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  const jaccard = shared / (a.size + b.size - shared);
  const coverage = shared / a.size;
  return Math.round(((jaccard + coverage) / 2) * 100) / 100;
}

// How `item` satisfies `want`, or null. Two different catalog entries never
// match (they're known to be different products); otherwise the titles must be
// similar enough.
function matchWant(want, item) {
  if (want.catalogItemId && item.catalogItemId) {
    return want.catalogItemId === item.catalogItemId ? { matchKind: 'catalog', similarity: 1 } : null;
  }
  const similarity = titleSimilarity(want.title, item.title);
  return similarity >= MATCH_THRESHOLD ? { matchKind: 'title', similarity } : null;
}

module.exports = { MATCH_THRESHOLD, SEARCH_THRESHOLD, normalizeTitle, titleSimilarity, matchWant };
