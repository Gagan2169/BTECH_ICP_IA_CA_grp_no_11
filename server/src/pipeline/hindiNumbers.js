'use strict';

/**
 * Deterministic amount parser for Hindi / Hinglish / English transcripts.
 *
 * Handles:
 *   - digits:        500, 2,500, ₹500, rs.500, 500/-, २५००
 *   - suffixes:      2.5k, 10k, 1.2L, 1.5 lakh, 2 hazaar
 *   - Hindi words:   sau, do sau, pachees sau, do hazaar paanch sau
 *   - fractions:     dedh (1.5), dhai (2.5), sava (+¼), saade (+½), paune (−¼)
 *   - Devanagari:    डेढ़ सौ, ढाई हज़ार, साढ़े तीन सौ, पाँच सौ रुपये
 *   - English words: five hundred, two thousand five hundred
 *
 * No LLM involved — same input always gives the same output.
 *
 * Main exports:
 *   parseHindiNumber(phrase)  -> number | null   (parse one amount phrase)
 *   extractAmounts(text)      -> { amount, candidates, ambiguous }
 */

// ---------------------------------------------------------------------------
// Vocabulary
// ---------------------------------------------------------------------------

// 1–99, romanized (common spelling) + Devanagari. Variants are handled by
// romanKey() normalisation plus the extra aliases below.
const HINDI_1_99 = [
  [1, 'ek', 'एक'], [2, 'do', 'दो'], [3, 'teen', 'तीन'], [4, 'char', 'चार'],
  [5, 'paanch', 'पांच'], [6, 'chhah', 'छह'], [7, 'saat', 'सात'], [8, 'aath', 'आठ'],
  [9, 'nau', 'नौ'], [10, 'das', 'दस'], [11, 'gyarah', 'ग्यारह'], [12, 'barah', 'बारह'],
  [13, 'terah', 'तेरह'], [14, 'chaudah', 'चौदह'], [15, 'pandrah', 'पंद्रह'],
  [16, 'solah', 'सोलह'], [17, 'satrah', 'सत्रह'], [18, 'atharah', 'अठारह'],
  [19, 'unnis', 'उन्नीस'], [20, 'bees', 'बीस'], [21, 'ikkis', 'इक्कीस'],
  [22, 'bais', 'बाईस'], [23, 'teis', 'तेईस'], [24, 'chaubis', 'चौबीस'],
  [25, 'pachchis', 'पच्चीस'], [26, 'chhabbis', 'छब्बीस'], [27, 'sattais', 'सत्ताईस'],
  [28, 'atthais', 'अट्ठाईस'], [29, 'untees', 'उनतीस'], [30, 'tees', 'तीस'],
  [31, 'iktees', 'इकतीस'], [32, 'battees', 'बत्तीस'], [33, 'taintees', 'तैंतीस'],
  [34, 'chauntees', 'चौंतीस'], [35, 'paintees', 'पैंतीस'], [36, 'chhattees', 'छत्तीस'],
  [37, 'saintees', 'सैंतीस'], [38, 'adtees', 'अड़तीस'], [39, 'untalees', 'उनतालीस'],
  [40, 'chalees', 'चालीस'], [41, 'iktalees', 'इकतालीस'], [42, 'bayalees', 'बयालीस'],
  [43, 'taitalees', 'तैंतालीस'], [44, 'chavalees', 'चवालीस'], [45, 'paintalees', 'पैंतालीस'],
  [46, 'chhiyalees', 'छियालीस'], [47, 'saintalees', 'सैंतालीस'], [48, 'adtalees', 'अड़तालीस'],
  [49, 'unchaas', 'उनचास'], [50, 'pachaas', 'पचास'], [51, 'ikyavan', 'इक्यावन'],
  [52, 'baavan', 'बावन'], [53, 'tirpan', 'तिरपन'], [54, 'chauvan', 'चौवन'],
  [55, 'pachpan', 'पचपन'], [56, 'chhappan', 'छप्पन'], [57, 'sattavan', 'सत्तावन'],
  [58, 'atthavan', 'अट्ठावन'], [59, 'unsath', 'उनसठ'], [60, 'saath', 'साठ'],
  [61, 'iksath', 'इकसठ'], [62, 'baasath', 'बासठ'], [63, 'tirsath', 'तिरसठ'],
  [64, 'chaunsath', 'चौंसठ'], [65, 'painsath', 'पैंसठ'], [66, 'chhiyasath', 'छियासठ'],
  [67, 'sadsath', 'सड़सठ'], [68, 'adsath', 'अड़सठ'], [69, 'unhattar', 'उनहत्तर'],
  [70, 'sattar', 'सत्तर'], [71, 'ikhattar', 'इकहत्तर'], [72, 'bahattar', 'बहत्तर'],
  [73, 'tihattar', 'तिहत्तर'], [74, 'chauhattar', 'चौहत्तर'], [75, 'pachhattar', 'पचहत्तर'],
  [76, 'chhihattar', 'छिहत्तर'], [77, 'satattar', 'सतहत्तर'], [78, 'athhattar', 'अठहत्तर'],
  [79, 'unaasi', 'उन्यासी'], [80, 'assi', 'अस्सी'], [81, 'ikyaasi', 'इक्यासी'],
  [82, 'bayaasi', 'बयासी'], [83, 'tiraasi', 'तिरासी'], [84, 'chauraasi', 'चौरासी'],
  [85, 'pachaasi', 'पचासी'], [86, 'chhiyaasi', 'छियासी'], [87, 'sataasi', 'सतासी'],
  [88, 'athaasi', 'अट्ठासी'], [89, 'navaasi', 'नवासी'], [90, 'nabbe', 'नब्बे'],
  [91, 'ikyaanve', 'इक्यानवे'], [92, 'baanve', 'बानवे'], [93, 'tiraanve', 'तिरानवे'],
  [94, 'chauraanve', 'चौरानवे'], [95, 'pachaanve', 'पचानवे'], [96, 'chhiyaanve', 'छियानवे'],
  [97, 'sattaanve', 'सत्तानवे'], [98, 'atthaanve', 'अट्ठानवे'], [99, 'ninyaanve', 'निन्यानवे'],
];

// Extra spellings Whisper / users commonly produce.
const EXTRA_UNITS = {
  chaar: 4, panch: 5, paach: 5, chhe: 6, che: 6, chah: 6, chha: 6, chheh: 6,
  'छः': 6, 'छे': 6, 'छै': 6, sat: 7, nao: 9, dus: 10, gyara: 11, bara: 12, tera: 13,
  chauda: 14, pandra: 15, sola: 16, satra: 17, athara: 18, unnees: 19, bis: 20,
  pachis: 25, pachees: 25, pacchis: 25, chabbis: 26, tis: 30, chalis: 40, chaalis: 40,
  pachas: 50, pachaas: 50, saath: 60, sath: 60, sattar: 70, assi: 80, nabe: 90, nabbe: 90,
  'पाँच': 5, 'पाच': 5, 'पंदरह': 15, 'पच्चिस': 25, 'चालिस': 40, 'पचहत्तर': 75,
  // English
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

// "Direct fractions": standalone values.
const FRACTION_VALUES = {
  dedh: 1.5, dhed: 1.5, derh: 1.5, dhedh: 1.5, 'डेढ': 1.5,
  dhai: 2.5, dhaai: 2.5, adhai: 2.5, 'ढाई': 2.5, 'अढ़ाई': 2.5, 'अढाई': 2.5,
};

// Modifiers that act on the next number: sava 3 = 3.25, saade 3 = 3.5, paune 3 = 2.75
const MODIFIERS = {
  sava: 0.25, savaa: 0.25, sawa: 0.25, 'सवा': 0.25,
  saade: 0.5, saadhe: 0.5, sade: 0.5, sadhe: 0.5, saare: 0.5, 'साढे': 0.5,
  paune: -0.25, pone: -0.25, paone: -0.25, 'पौने': -0.25,
};
// When a modifier is directly followed by a multiplier ("sava sau", "paune sau").
const MODIFIER_ALONE = { 0.25: 1.25, '-0.25': 0.75 };

// Multipliers. type 'hundred' combines inside a group; 'big' closes a group.
const MULTIPLIERS = {
  sau: [100, 'hundred'], so: [100, 'hundred'], sow: [100, 'hundred'], 'सौ': [100, 'hundred'],
  hundred: [100, 'hundred'],
  hajar: [1000, 'big'], hazar: [1000, 'big'], hazaar: [1000, 'big'], hajaar: [1000, 'big'],
  'हजार': [1000, 'big'], thousand: [1000, 'big'], k: [1000, 'big'],
  lakh: [100000, 'big'], lac: [100000, 'big'], lak: [100000, 'big'], lakhs: [100000, 'big'],
  l: [100000, 'big'], 'लाख': [100000, 'big'],
  crore: [10000000, 'big'], karod: [10000000, 'big'], karor: [10000000, 'big'],
  cr: [10000000, 'big'], 'करोड': [10000000, 'big'], million: [1000000, 'big'],
};
// Multipliers that only count right after a digit ("2.5 k", "1.2 l"), never alone.
const DIGIT_ONLY_MULTIPLIERS = new Set(['k', 'l', 'cr', 'so', 'sow']);

const CURRENCY_WORDS = [
  'rupaye', 'rupaiye', 'rupay', 'rupaya', 'rupiya', 'rupiye', 'rupees', 'rupee', 'rupe',
  'rs', 'inr', '₹', 'rupaye', 'bucks',
  'रुपये', 'रुपए', 'रूपये', 'रूपए', 'रुपया', 'रुपैया', 'रु', 'रू',
];
// Weaker signals that the number is money ("500 ka maal", "pachaas diye").
const CONTEXT_WORDS = [
  'ka', 'ke', 'ki', 'diye', 'diya', 'di', 'liye', 'liya', 'li', 'jama', 'udhaar', 'udhar',
  'baki', 'baaki', 'bakaya', 'dena', 'lena', 'wapas', 'vapas', 'paid', 'credit', 'debit',
  'का', 'के', 'की', 'दिए', 'दिये', 'दिया', 'लिए', 'लिये', 'लिया', 'जमा', 'उधार', 'बाकी',
];
// Quantity / time words — a number followed by these is NOT an amount.
const UNIT_WORDS = [
  'kilo', 'kg', 'kgs', 'gram', 'gm', 'gms', 'litre', 'liter', 'ltr', 'packet', 'packets',
  'dozen', 'darjan', 'piece', 'pieces', 'pc', 'pcs', 'peti', 'bori', 'katta', 'bottle',
  'baje', 'tarikh', 'tareekh', 'date', 'din', 'mahine', 'mahina', 'saal', 'minute', 'ghante',
  'baar', 'number', 'no', 'percent', 'pratishat', 'kilometre', 'km', 'meter', 'metre',
  'किलो', 'ग्राम', 'लीटर', 'पैकेट', 'दर्जन', 'बजे', 'तारीख', 'दिन', 'महीने', 'साल', 'बार',
];

// ---------------------------------------------------------------------------
// Normalisation helpers
// ---------------------------------------------------------------------------

const DEVANAGARI_DIGITS = '०१२३४५६७८९';

/** Normalise a Devanagari word: drop nukta, chandrabindu → anusvara. */
function devKey(word) {
  return word.normalize('NFC').replace(/़/g, '').replace(/ँ/g, 'ं');
}

/**
 * Fuzzy key for romanized Hindi: "hazaar" == "hajar" == "hazar",
 * "pachchees" == "pachis". Keeps 'h' so "saat"(7) ≠ "saath"(60).
 */
function romanKey(word) {
  return word
    .toLowerCase()
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/(.)\1+/g, '$1');
}

function isDevanagari(word) {
  return /[ऀ-ॿ]/.test(word);
}

function keyOf(word) {
  return isDevanagari(word) ? devKey(word) : romanKey(word);
}

// Build lookup tables keyed by normalised form.
const UNIT_TABLE = new Map();
const FRACTION_TABLE = new Map();
const MODIFIER_TABLE = new Map();
const MULT_TABLE = new Map();
const CURRENCY_SET = new Set();
const CONTEXT_SET = new Set();
const UNIT_WORD_SET = new Set();

for (const [n, roman, dev] of HINDI_1_99) {
  UNIT_TABLE.set(keyOf(roman), n);
  UNIT_TABLE.set(keyOf(dev), n);
}
for (const [w, n] of Object.entries(EXTRA_UNITS)) UNIT_TABLE.set(keyOf(w), n);
for (const [w, n] of Object.entries(FRACTION_VALUES)) FRACTION_TABLE.set(keyOf(w), n);
for (const [w, n] of Object.entries(MODIFIERS)) MODIFIER_TABLE.set(keyOf(w), n);
for (const [w, v] of Object.entries(MULTIPLIERS)) MULT_TABLE.set(keyOf(w), { word: w, value: v[0], type: v[1] });
for (const w of CURRENCY_WORDS) CURRENCY_SET.add(keyOf(w));
for (const w of CONTEXT_WORDS) CONTEXT_SET.add(keyOf(w));
for (const w of UNIT_WORDS) UNIT_WORD_SET.add(keyOf(w));

// ---------------------------------------------------------------------------
// Tokeniser
// ---------------------------------------------------------------------------

/**
 * Pre-normalise text: Devanagari digits → ASCII, strip thousand separators,
 * split glued forms like "₹500", "500rs", "2.5k", "rs.500", "500/-".
 */
function preNormalize(text) {
  let s = String(text || '').normalize('NFC');
  s = s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  s = s.replace(/(\d),(?=\d)/g, '$1');            // 2,500 / 1,20,000 → 2500 / 120000
  s = s.replace(/\/-/g, ' ');                       // 500/- → 500
  s = s.replace(/₹/g, ' ₹ ');
  s = s.replace(/(\d)([a-zA-Zऀ-ॿ])/g, '$1 $2'); // 2.5k → 2.5 k, 500rs → 500 rs
  s = s.replace(/([a-zA-Zऀ-ॿ])(\d)/g, '$1 $2'); // rs500 → rs 500
  return s;
}

/**
 * Tokenise into [{ raw, key, kind, value, start, end }].
 * kind: digit | unit | fraction | modifier | mult | currency | context | unitword | word
 */
function tokenize(text) {
  const s = preNormalize(text);
  const re = /\d+(?:\.\d+)?|₹|[\p{L}\p{M}]+/gu;
  const tokens = [];
  let m;
  while ((m = re.exec(s)) !== null) {
    const raw = m[0];
    const tok = { raw, start: m.index, end: m.index + raw.length };
    if (/^\d/.test(raw)) {
      tok.kind = 'digit';
      tok.value = parseFloat(raw);
      tok.digits = raw.replace('.', '').length;
    } else {
      const key = keyOf(raw);
      tok.key = key;
      if (FRACTION_TABLE.has(key)) { tok.kind = 'fraction'; tok.value = FRACTION_TABLE.get(key); }
      else if (MODIFIER_TABLE.has(key)) { tok.kind = 'modifier'; tok.value = MODIFIER_TABLE.get(key); }
      else if (MULT_TABLE.has(key)) { tok.kind = 'mult'; tok.mult = MULT_TABLE.get(key); }
      else if (UNIT_TABLE.has(key)) { tok.kind = 'unit'; tok.value = UNIT_TABLE.get(key); }
      else if (CURRENCY_SET.has(key)) tok.kind = 'currency';
      else if (UNIT_WORD_SET.has(key)) tok.kind = 'unitword';
      else if (CONTEXT_SET.has(key)) tok.kind = 'context';
      else tok.kind = 'word';
    }
    tokens.push(tok);
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Group evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate a contiguous run of number tokens.
 * Returns { value, hasMultiplier, hasDigit, wordOnly } or null if invalid.
 */
function evaluateGroup(group) {
  let total = 0;
  let current = 0;
  let pendingModifier = null;
  let hasMultiplier = false;
  let hasDigit = false;
  let lastWasNumber = false;

  for (const tok of group) {
    if (tok.kind === 'digit' || tok.kind === 'unit' || tok.kind === 'fraction') {
      if (tok.kind === 'digit') hasDigit = true;
      let n = tok.value;
      if (pendingModifier !== null) {
        n += pendingModifier;
        pendingModifier = null;
      }
      // "bees paanch" style juxtaposition: tens + unit (twenty five, "ninety nine")
      if (lastWasNumber && current > 0 && current % 10 === 0 && current < 100 && n < 10) {
        current += n;
      } else if (lastWasNumber && current > 0) {
        // two plain numbers back to back ("500 200") — not one amount
        return null;
      } else {
        current += n;
      }
      lastWasNumber = true;
    } else if (tok.kind === 'modifier') {
      if (pendingModifier !== null) return null;
      pendingModifier = tok.value;
      lastWasNumber = false;
    } else if (tok.kind === 'mult') {
      hasMultiplier = true;
      const { value, type } = tok.mult;
      let base = current;
      if (base === 0) {
        if (pendingModifier !== null) {
          base = MODIFIER_ALONE[String(pendingModifier)];
          if (base === undefined) return null; // "saade sau" is not valid
          pendingModifier = null;
        } else {
          base = 1; // "sau" alone = 100, "hazaar" = 1000
        }
      }
      if (type === 'hundred') {
        current = base * value;
      } else {
        total += base * value;
        current = 0;
      }
      lastWasNumber = false;
    }
  }
  if (pendingModifier !== null) return null; // dangling "saade"
  const value = Math.round((total + current) * 100) / 100;
  if (!Number.isFinite(value) || value <= 0) return null;
  return { value, hasMultiplier, hasDigit, wordOnly: !hasDigit };
}

function isNumberish(tok, prev) {
  if (!tok) return false;
  if (['digit', 'unit', 'fraction', 'modifier'].includes(tok.kind)) return true;
  if (tok.kind === 'mult') {
    // k / l / cr only count right after a digit
    if (DIGIT_ONLY_MULTIPLIERS.has(tok.mult.word)) return !!prev && prev.kind === 'digit';
    return true;
  }
  return false;
}

/** Split a run if it contains two independent amounts ("500 200"). */
function splitRuns(tokens) {
  const runs = [];
  let run = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = run.length ? run[run.length - 1] : null;
    if (isNumberish(tok, prev)) {
      // a digit right after a completed digit/multiplier starts a new amount,
      // except "2 hazaar 500" style (big multiplier then smaller number).
      if (prev && tok.kind === 'digit' && prev.kind === 'digit') {
        runs.push(run);
        run = [];
      }
      run.push(tok);
    } else {
      if (run.length) runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse a single amount phrase. Lenient: does not require currency context.
 *   parseHindiNumber('dedh sau')        -> 150
 *   parseHindiNumber('saade teen sau')  -> 350
 *   parseHindiNumber('2.5k')            -> 2500
 *   parseHindiNumber('ढाई हज़ार')         -> 2500
 * Returns null if nothing parseable.
 */
function parseHindiNumber(phrase) {
  if (phrase === null || phrase === undefined) return null;
  if (typeof phrase === 'number') return Number.isFinite(phrase) && phrase > 0 ? phrase : null;
  const tokens = tokenize(phrase).filter((t) => t.kind !== 'currency' && t.kind !== 'context');
  const runs = splitRuns(tokens);
  if (!runs.length) return null;
  // pick the longest run (the phrase should contain just one amount)
  const best = runs.sort((a, b) => b.length - a.length)[0];
  const res = evaluateGroup(best);
  return res ? res.value : null;
}

/**
 * Scan a full transcript and pick the most likely money amount.
 *
 * A candidate is accepted when:
 *   - it contains digits (and is not a phone number / quantity), or
 *   - it contains a multiplier (sau, hazaar, lakh…), or
 *   - it is followed/preceded by a currency word (rupaye, rs, ₹), or
 *   - it is ≥ 10 and followed by a context word (ka, diye, jama…).
 * This keeps "de do", "ke saath", "ek kilo" from being read as amounts.
 *
 * @returns {{ amount: number|null, ambiguous: boolean,
 *             candidates: Array<{value:number,text:string,score:number,start:number,end:number}> }}
 */
function extractAmounts(text) {
  const tokens = tokenize(text);
  const normalized = preNormalize(text);
  const candidates = [];

  const runs = splitRuns(tokens);
  for (const run of runs) {
    const res = evaluateGroup(run);
    if (!res) continue;
    const first = run[0];
    const last = run[run.length - 1];
    const idxFirst = tokens.indexOf(first);
    const idxLast = tokens.indexOf(last);
    const next = tokens[idxLast + 1];
    const next2 = tokens[idxLast + 2];
    const prev = tokens[idxFirst - 1];

    // phone numbers / ids
    if (run.length === 1 && first.kind === 'digit' && first.digits >= 9) continue;
    // quantities: "2 kilo", "5 baje"
    if (next && next.kind === 'unitword') continue;

    const currencyAfter = next && next.kind === 'currency';
    const currencyBefore = prev && prev.kind === 'currency';
    const contextAfter = (next && next.kind === 'context') || (next2 && next2.kind === 'context' && currencyAfter);

    let accept = false;
    let score = 0;
    if (currencyAfter || currencyBefore) { accept = true; score += 3; }
    if (res.hasMultiplier) { accept = true; score += 1; }
    if (res.hasDigit) { accept = true; score += 1; }
    if (contextAfter) { score += 1; if (res.value >= 10) accept = true; }
    if (!accept) continue;

    candidates.push({
      value: res.value,
      text: normalized.slice(first.start, last.end),
      score,
      start: first.start,
      end: last.end,
    });
  }

  if (!candidates.length) return { amount: null, ambiguous: false, candidates };

  const sorted = [...candidates].sort((a, b) => b.score - a.score || b.value - a.value);
  const top = sorted[0];
  const distinctTop = new Set(sorted.filter((c) => c.score === top.score).map((c) => c.value));
  return {
    amount: top.value,
    ambiguous: distinctTop.size > 1,
    candidates,
  };
}

module.exports = {
  parseHindiNumber,
  extractAmounts,
  tokenize,
  preNormalize,
  romanKey,
  devKey,
};
