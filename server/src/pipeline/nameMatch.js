'use strict';

/**
 * Fuzzy, script-aware contact name matching.
 *
 * Problem: STT may give "रमेश", "Ramesh ji", "Rames", "Ramesh bhaiya"
 * while the khata stores "Ramesh Kumar". This module:
 *   1. strips honorifics (ji, bhai, bhaiya, sahab, seth, …)
 *   2. transliterates Devanagari → Latin
 *   3. builds a phonetic key (sh/s, v/w, z/j, aa/a, ee/i …)
 *   4. scores with Jaro-Winkler on full name, first token, and phonetic key
 *
 * It does NOT touch the database — the backend passes in the contacts list.
 *
 *   matchName('रमेश जी', [{ id: 'c1', name: 'Ramesh Kumar' }])
 *   -> { status: 'strong', match: { id: 'c1', name: 'Ramesh Kumar', score: 0.93 }, candidates: [...] }
 */

const HONORIFICS = new Set([
  'ji', 'jee', 'bhai', 'bhaiya', 'bhaiyya', 'bhaisahab', 'sahab', 'saheb', 'sahib', 'saab',
  'seth', 'sethji', 'shri', 'shree', 'sri', 'mr', 'mrs', 'ms', 'miss', 'madam', 'didi',
  'bhabhi', 'behen', 'bahen', 'aunty', 'uncle', 'chacha', 'chachi', 'mama', 'mami', 'babu',
  'जी', 'भाई', 'भैया', 'भइया', 'साहब', 'साब', 'सेठ', 'श्री', 'दीदी', 'भाभी', 'बहन', 'चाचा',
]);

// Case-marker words that LLM/STT sometimes leave attached to names.
const TRAILING_PARTICLES = new Set(['ko', 'ne', 'ka', 'ke', 'ki', 'se', 'को', 'ने', 'का', 'के', 'की', 'से']);

// ---------------------------------------------------------------------------
// Devanagari → Latin (simple deterministic transliteration, good enough for matching)
// ---------------------------------------------------------------------------

const DEV_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};
const DEV_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
};
const DEV_MATRAS = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
};
const VIRAMA = '्';
const NUKTA = '़';

function transliterate(text) {
  const chars = Array.from(String(text || '').normalize('NFD'));
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    if (chars[i + 1] === NUKTA) { c = (c + NUKTA).normalize('NFC'); i++; }
    if (DEV_CONSONANTS[c] !== undefined) {
      out += DEV_CONSONANTS[c];
      const next = chars[i + 1];
      if (next === VIRAMA) { i++; continue; }
      if (DEV_MATRAS[next] !== undefined) { out += DEV_MATRAS[next]; i++; continue; }
      // inherent schwa — dropped at word end (schwa deletion)
      const atWordEnd = !next || !/[ऀ-ॿ]/.test(next) || next === 'ं' || next === 'ँ' || next === 'ः';
      if (!atWordEnd || next === 'ं' || next === 'ँ') out += 'a';
    } else if (DEV_VOWELS[c] !== undefined) {
      out += DEV_VOWELS[c];
    } else if (c === 'ं' || c === 'ँ') {
      out += 'n';
    } else if (c === 'ः') {
      out += 'h';
    } else if (DEV_MATRAS[c] !== undefined) {
      out += DEV_MATRAS[c];
    } else {
      out += c;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

/** Lowercase, transliterate, strip honorifics/particles and punctuation. */
function normalizeName(name) {
  if (!name) return '';
  const tokens = String(name)
    .normalize('NFC')
    .split(/[\s,.'"()\-_/]+/)
    .filter(Boolean)
    .filter((t) => !HONORIFICS.has(t.toLowerCase()) && !HONORIFICS.has(t));
  while (tokens.length > 1 && TRAILING_PARTICLES.has(tokens[tokens.length - 1].toLowerCase())) tokens.pop();
  return tokens
    .map((t) => (/[ऀ-ॿ]/.test(t) ? transliterate(t) : t))
    .map((t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''))
    .filter((t) => t && !HONORIFICS.has(t))
    .join(' ');
}

/** Phonetic key tolerant to common Hinglish spelling variation. */
function phoneticKey(name) {
  return normalizeName(name)
    .split(' ')
    .map((w) =>
      w
        .replace(/ph/g, 'f')
        .replace(/w/g, 'v')
        .replace(/z/g, 'j')
        .replace(/q/g, 'k')
        .replace(/ck/g, 'k')
        .replace(/c(?!h)/g, 'k')
        .replace(/sh/g, 's')
        .replace(/([bcdgjkpt])h/g, '$1')   // aspirates: bh→b, dh→d, th→t, kh→k …
        .replace(/ee|ii|ie/g, 'i')
        .replace(/oo|ou/g, 'u')
        .replace(/aa/g, 'a')
        .replace(/y$/g, 'i')
        .replace(/(.)\1+/g, '$1')
        .replace(/a$/, ''))                 // Ramesha → Ramesh, Sharma ~ Sharm
    .join(' ');
}

// ---------------------------------------------------------------------------
// Jaro-Winkler similarity
// ---------------------------------------------------------------------------

function jaroWinkler(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const matchDist = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array(a.length).fill(false);
  const bMatches = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - matchDist);
    const hi = Math.min(i + matchDist + 1, b.length);
    for (let j = lo; j < hi; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

/** Similarity of a spoken name to one contact name/alias (0..1). */
function scoreName(spoken, stored) {
  const sN = normalizeName(spoken);
  const tN = normalizeName(stored);
  if (!sN || !tN) return 0;
  if (sN === tN) return 1;

  const sP = phoneticKey(spoken);
  const tP = phoneticKey(stored);
  if (sP === tP) return 0.97;

  const full = jaroWinkler(sN, tN);
  const phon = jaroWinkler(sP, tP) * 0.98;

  // Token-level: spoken "Ramesh" vs stored "Ramesh Kumar" / "Gupta ji" vs "Raj Gupta"
  const sTok = sP.split(' ');
  const tTok = tP.split(' ');
  let tokenBest = 0;
  for (const st of sTok) {
    for (const tt of tTok) tokenBest = Math.max(tokenBest, jaroWinkler(st, tt));
  }
  // single spoken token matching one token of a multi-word contact: strong but not perfect
  const partial = sTok.length < tTok.length ? tokenBest * 0.94 : tokenBest * 0.9;

  return Math.min(1, Math.max(full, phon, partial));
}

/**
 * Match a spoken name against contacts.
 *
 * @param {string} spokenName
 * @param {Array<{id:string, name:string, aliases?:string[], phone?:string, type?:string}>} contacts
 * @param {{ strong?: number, weak?: number, ambiguityGap?: number, limit?: number }} [opts]
 * @returns {{
 *   status: 'exact'|'strong'|'weak'|'ambiguous'|'none'|'empty',
 *   match: null | { id, name, score, type? },
 *   candidates: Array<{ id, name, score, type? }>,
 *   query: string, normalized: string
 * }}
 */
function matchName(spokenName, contacts = [], opts = {}) {
  const strong = opts.strong ?? 0.9;
  const weak = opts.weak ?? 0.78;
  const gap = opts.ambiguityGap ?? 0.04;
  const limit = opts.limit ?? 3;

  const normalized = normalizeName(spokenName);
  const base = { query: spokenName || '', normalized, match: null, candidates: [] };
  if (!normalized) return { ...base, status: 'empty' };
  if (!Array.isArray(contacts) || !contacts.length) return { ...base, status: 'none' };

  const scored = contacts
    .map((c) => {
      const names = [c.name, ...(c.aliases || [])].filter(Boolean);
      const score = Math.max(...names.map((n) => scoreName(spokenName, n)));
      return { id: c.id ?? c._id, name: c.name, type: c.type, phone: c.phone, score: Math.round(score * 1000) / 1000 };
    })
    .sort((a, b) => b.score - a.score);

  const candidates = scored.filter((c) => c.score >= weak).slice(0, limit);
  const top = scored[0];
  const second = scored[1];

  if (!top || top.score < weak) return { ...base, status: 'none', candidates: scored.slice(0, limit).filter((c) => c.score >= 0.6) };

  // Two contacts both plausible and close together → ask the user
  if (second && second.score >= weak && top.score - second.score < gap) {
    return { ...base, status: 'ambiguous', candidates };
  }

  let status = 'weak';
  if (top.score === 1) status = 'exact';
  else if (top.score >= strong) status = 'strong';

  return { ...base, status, match: top, candidates };
}

module.exports = {
  matchName,
  scoreName,
  normalizeName,
  phoneticKey,
  transliterate,
  jaroWinkler,
};
