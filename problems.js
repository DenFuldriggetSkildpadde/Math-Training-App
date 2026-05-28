/**
 * problems.js — Mental math problem generation
 *
 * Two source books:
 *   1. "Secrets of Mental Math" – Arthur T. Benjamin & Michael Shermer
 *   2. "The Trachtenberg Speed System of Basic Mathematics" – Jakow Trachtenberg
 *
 * Each problem: { question, answer, technique, difficulty, hint }
 * Main export:  generateProblem(difficulty, techniqueKey?)  — difficulty 1–10
 *
 * Technique structure:
 *   Each technique provides 5 generator variants (one per difficulty tier).
 *   Tier 0 = diff 1–2 (easiest), tier 4 = diff 9–10 (hardest).
 */

// ─────────────────────────────────────────────────────────────────────────────
// Utilities
// ─────────────────────────────────────────────────────────────────────────────

/** Random integer in [min, max] inclusive. */
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Random element from an array. */
function pick(arr) {
  return arr[randInt(0, arr.length - 1)];
}

/**
 * Maps difficulty 1–10 → tier index 0–4 (two difficulty levels per tier).
 * Used to select among 5 problem variants within a technique.
 *
 *   d 1,2 → tier 0   d 3,4 → tier 1   d 5,6 → tier 2
 *   d 7,8 → tier 3   d 9,10 → tier 4
 */
function tier(d) {
  return Math.min(4, Math.floor((d - 1) / 2));
}

// ─────────────────────────────────────────────────────────────────────────────
// ── ARTHUR BENJAMIN: "Secrets of Mental Math" ────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────

// ── 1. Squaring numbers ending in 5 ──────────────────────────────────────────
//
// Formula: (10a + 5)² = a(a+1) × 100 + 25
// Example: 35² → a=3, 3×4=12, answer = 1225
//
// 5 types by range of the leading digit(s) 'a':
//   tier 0: a ∈ [1,4]   → 15², 25², 35², 45²
//   tier 1: a ∈ [5,9]   → 55², 65², 75², 85², 95²
//   tier 2: a ∈ [10,19] → 105² … 195²
//   tier 3: a ∈ [20,49] → 205² … 495²
//   tier 4: a ∈ [50,99] → 505² … 995²

function genBenjaminSquare5(difficulty) {
  const ranges = [[1, 4], [5, 9], [10, 19], [20, 49], [50, 99]];
  const [lo, hi] = ranges[tier(difficulty)];
  const a = randInt(lo, hi);
  const n = a * 10 + 5;
  const answer = a * (a + 1) * 100 + 25;
  return {
    question: `${n}² = ?`,
    answer,
    technique: 'benjamin_square_5',
    difficulty,
    hint: `Multiply the leading part by the next integer, then append 25: ${a} × ${a + 1} = ${a * (a + 1)}, so the answer is ${a * (a + 1)}25`,
  };
}

// ── 2. Multiplying by 11 ──────────────────────────────────────────────────────
//
// Rule: slide the outer digits apart; fill the middle with each adjacent digit sum.
// Carry left when any sum ≥ 10.
//
// Examples:
//   47 × 11  → 4__(4+7)__7 = 517
//   76 × 11  → 7__(7+6)__6 → 7__(13)__6 → (7+1)__3__6 = 836
//   253 × 11 → 2__(2+5)__(5+3)__3 = 2783
//
// 5 types:
//   tier 0: one-digit × 11
//   tier 1: two-digit × 11, digit sum ≤ 9 (no carry)
//   tier 2: two-digit × 11, digit sum > 9 (carry needed)
//   tier 3: three-digit × 11
//   tier 4: four-digit × 11

function genBenjaminMultiply11(difficulty) {
  const t = tier(difficulty);
  let n, hint;

  if (t === 0) {
    n = randInt(1, 9);
    hint = `Single digit × 11: just write the digit twice → ${n}${n}`;
  } else if (t === 1) {
    // Ensure digit sum ≤ 9
    const a = randInt(1, 4);
    const b = randInt(0, 9 - a);
    n = a * 10 + b;
    hint = `Spread the digits, insert their sum: ${a} _ ${b} → fill with ${a}+${b}=${a + b} → ${a}${a + b}${b}`;
  } else if (t === 2) {
    // Ensure digit sum > 9 (carry needed)
    const a = randInt(1, 9);
    const b = randInt(Math.max(1, 10 - a), 9);
    n = a * 10 + b;
    const s = a + b;
    hint = `Digit sum ${a}+${b}=${s} — insert units digit ${s % 10} and carry 1 to the left: ${a + 1}${s % 10}${b}`;
  } else if (t === 3) {
    n = randInt(100, 999);
    const a = Math.floor(n / 100);
    const b = Math.floor((n % 100) / 10);
    const c = n % 10;
    hint = `Write ${a}, then ${a}+${b}=${a + b}, then ${b}+${c}=${b + c}, then ${c}; carry 1s leftward when any sum ≥ 10`;
  } else {
    n = randInt(1000, 9999);
    hint = `Sum each adjacent digit pair from right to left, inserting the units digit and carrying left when the sum ≥ 10`;
  }

  return {
    question: `${n} × 11 = ?`,
    answer: n * 11,
    technique: 'benjamin_multiply_11',
    difficulty,
    hint,
  };
}

// ── 3. Left-to-right two-digit multiplication ─────────────────────────────────
//
// Method (Benjamin): expand the first number into (tens) + (units), multiply
// each part by the second number, add the partial products.
// e.g. 47 × 36 = (40 × 36) + (7 × 36) = 1440 + 252 = 1692
//
// 5 types by number size / format:
//   tier 0: two-digit × single digit    (e.g. 34 × 7)
//   tier 1: teen × two-digit            (e.g. 13 × 24)
//   tier 2: two-digit × two-digit, both ∈ [20,49]
//   tier 3: two-digit × two-digit, both ∈ [40,79]
//   tier 4: two-digit × two-digit, both ∈ [70,99]

function genBenjaminLeftToRight(difficulty) {
  const t = tier(difficulty);
  let a, b, hint;

  if (t === 0) {
    a = randInt(12, 99);
    b = randInt(2, 9);
    const aT = Math.floor(a / 10) * 10;
    const aU = a % 10;
    hint = `(${aT} + ${aU}) × ${b} = ${aT * b} + ${aU * b} = ${a * b}`;
  } else if (t === 1) {
    a = randInt(11, 19);
    b = randInt(11, 99);
    hint = `(10 + ${a - 10}) × ${b} = ${10 * b} + ${(a - 10) * b} = ${a * b}`;
  } else if (t === 2) {
    a = randInt(20, 49);
    b = randInt(20, 49);
    const aT = Math.floor(a / 10) * 10;
    hint = `(${aT} + ${a % 10}) × ${b} = ${aT * b} + ${(a % 10) * b} = ${a * b}`;
  } else if (t === 3) {
    a = randInt(40, 79);
    b = randInt(40, 79);
    const aT = Math.floor(a / 10) * 10;
    hint = `Split left number: (${aT} × ${b}) + (${a % 10} × ${b}) = ${aT * b} + ${(a % 10) * b}`;
  } else {
    a = randInt(70, 99);
    b = randInt(70, 99);
    // Near-100 method: a = 100 − da, b = 100 − db → ab = (a−db)×100 + da×db
    const da = 100 - a;
    const db = 100 - b;
    hint = `Near-100 trick: ${a} = 100−${da}, ${b} = 100−${db}. Answer = (${a}−${db})×100 + ${da}×${db} = ${(a - db) * 100} + ${da * db}`;
  }

  return {
    question: `${a} × ${b} = ?`,
    answer: a * b,
    technique: 'benjamin_left_to_right',
    difficulty,
    hint,
  };
}

// ── 4. Adding and subtracting large numbers mentally ──────────────────────────
//
// Benjamin's method: work left to right, round to the nearest convenient
// boundary, add/subtract, then apply the adjustment.
//
// 5 types:
//   tier 0: two-digit + two-digit
//   tier 1: three-digit + three-digit (smaller operands, ≤ 499)
//   tier 2: three-digit + three-digit (larger operands, up to 999)
//   tier 3: four-digit + four-digit
//   tier 4: three-digit − three-digit (subtraction via rounding up)

function genBenjaminAddSub(difficulty) {
  const t = tier(difficulty);
  let a, b, op, answer, hint;

  if (t === 0) {
    a = randInt(11, 99);
    b = randInt(11, 99);
    op = '+';
    answer = a + b;
    const bR = Math.round(b / 10) * 10;
    const adj = b - bR;
    const sign = adj >= 0 ? '+' : '−';
    hint = `Round ${b} → ${bR}: ${a} + ${bR} = ${a + bR}, then ${sign} ${Math.abs(adj)} = ${answer}`;
  } else if (t === 1) {
    a = randInt(100, 499);
    b = randInt(100, 499);
    op = '+';
    answer = a + b;
    hint = `Left to right — hundreds: ${Math.floor(a / 100)}+${Math.floor(b / 100)}=${Math.floor(a / 100) + Math.floor(b / 100)}, then tens, then units`;
  } else if (t === 2) {
    a = randInt(200, 899);
    b = randInt(100, 900 - a + 100); // keep answer ≤ ~1800
    op = '+';
    answer = a + b;
    const bH = Math.round(b / 100) * 100;
    const adj2 = b - bH;
    const sign2 = adj2 >= 0 ? '+' : '−';
    hint = `Round ${b} → ${bH}: ${a} + ${bH} = ${a + bH}, then ${sign2} ${Math.abs(adj2)}`;
  } else if (t === 3) {
    a = randInt(1000, 8999);
    b = randInt(1000, 9999 - a + 1000);
    op = '+';
    answer = a + b;
    hint = `Accumulate left to right: add thousands, then hundreds, then tens, then units`;
  } else {
    // Subtraction: complement / round-up method
    a = randInt(300, 999);
    b = randInt(100, a - 50);
    op = '−';
    answer = a - b;
    // Round b up to the next hundred
    const bUp = Math.ceil(b / 100) * 100;
    const excess = bUp - b;
    hint = `Subtract ${bUp} (round up): ${a} − ${bUp} = ${a - bUp}, then add back ${excess} → ${answer}`;
  }

  return {
    question: `${a} ${op} ${b} = ?`,
    answer,
    technique: 'benjamin_addition',
    difficulty,
    hint,
  };
}

// ── 5. Rapid division ──────────────────────────────────────────────────────────
//
// Benjamin shortcut for dividing by awkward-looking but structurally simple divisors.
// Each tier uses a different divisor with its own trick:
//
//   tier 0: ÷ 5  → double the dividend, then ÷ 10  (n/5 = 2n/10)
//   tier 1: ÷ 25 → multiply by 4, then ÷ 100      (n/25 = 4n/100)
//   tier 2: ÷ 50 → double the dividend, then ÷ 100 (n/50 = 2n/100)
//   tier 3: ÷ 11 → look for alternating digit pattern; or estimate via ÷10
//   tier 4: ÷ 9  → use 9n = 10n − n; check digit sum divisibility

function genBenjaminDivision(difficulty) {
  const t = tier(difficulty);
  let dividend, divisor, answer, hint;

  if (t === 0) {
    divisor = 5;
    answer  = randInt(4, 80);
    dividend = answer * divisor;
    hint = `÷5 trick: double it and shift decimal → ${dividend} × 2 = ${dividend * 2}, ÷10 = ${answer}`;
  } else if (t === 1) {
    divisor = 25;
    answer  = randInt(2, 40);
    dividend = answer * divisor;
    hint = `÷25 trick: × 4 then ÷100 → ${dividend} × 4 = ${dividend * 4}, ÷100 = ${answer}`;
  } else if (t === 2) {
    divisor = 50;
    answer  = randInt(2, 40);
    dividend = answer * divisor;
    hint = `÷50 trick: × 2 then ÷100 → ${dividend} × 2 = ${dividend * 2}, ÷100 = ${answer}`;
  } else if (t === 3) {
    divisor = 11;
    answer  = randInt(5, 99);
    dividend = answer * divisor;
    // Check for the 1/11 repeating pattern hint
    hint = `÷11: roughly ÷10 = ${(dividend / 10).toFixed(1)}, then subtract about 1/10 of that. Or: 1÷11 ≈ 0.0909…`;
  } else {
    divisor = 9;
    answer  = randInt(5, 111);
    dividend = answer * divisor;
    hint = `÷9 trick: 9n = 10n−n, so n÷9 means find n where 10n−n = ${dividend}. Or estimate: ${dividend}÷10 ≈ ${(dividend / 10).toFixed(1)}, adjust up slightly`;
  }

  return {
    question: `${dividend} ÷ ${divisor} = ?`,
    answer,
    technique: 'benjamin_division',
    difficulty,
    hint,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ── TRACHTENBERG SPEED SYSTEM ─────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
//
// For each multiplier m ∈ {2, 3, 4, 5, 6, 7, 8, 9, 11, 12}:
//   5 types by number of digits in the multiplicand:
//   tier 0: 2-digit, tier 1: 3-digit, tier 2: 4-digit,
//   tier 3: 5-digit, tier 4: 6-digit

const DIGIT_RANGES = [
  [10,     99],     // 2 digits
  [100,    999],    // 3 digits
  [1000,   9999],   // 4 digits
  [10000,  99999],  // 5 digits
  [100000, 999999], // 6 digits
];

/**
 * Digit-level rule for each multiplier.
 * Rules work right to left; "neighbor" = digit immediately to the right.
 * "half" means floor(digit / 2).
 */
const TRACHTENBERG_RULES = {
  2:  `Double each digit from right to left, carrying into the next position.`,
  3:  `Multiply each digit by 3 from right to left, carry as needed.`,
  4:  `Double each digit twice (apply the ×2 rule twice), or multiply each digit by 4 directly.`,
  5:  `Half + shift: halve each digit (drop fractions). If the right neighbor is odd, add 5. Append 0 or 5 at the end based on whether the original number is even or odd.`,
  6:  `For each digit d with right neighbor r: result = d + half(r). If r is odd, add 5.`,
  7:  `For each digit d with right neighbor r: result = 2d + half(r). If r is odd, add 5.`,
  8:  `Shortcut: 8n = 10n − 2n. Write n×10 (append 0), subtract n×2.`,
  9:  `Last digit: (10 − d). Every other digit: (9 − d) + carry. First position: add carry to 0. Equivalent to 10n − n.`,
  11: `For each digit d with right neighbor r: result digit = d + r. Carry left when sum ≥ 10.`,
  12: `For each digit d with right neighbor r: result digit = 2d + r. Carry left when sum ≥ 10.`,
};

/** One-line mnemonic shown as the hint in each Trachtenberg problem. */
const TRACHTENBERG_HINTS = {
  2:  `Double each digit right to left.`,
  3:  `Triple each digit right to left.`,
  4:  `Double twice (or ×4 each digit) right to left.`,
  5:  `Halve each digit; add 5 if the right neighbor is odd. Last digit: 5 if number is odd, 0 if even.`,
  6:  `Each digit: add to half its right neighbor (+5 if right neighbor is odd).`,
  7:  `Each digit: double it, add half its right neighbor (+5 if right neighbor is odd).`,
  8:  `Shortcut: 8n = 10n − 2n (append zero, subtract the double).`,
  9:  `Last digit: 10−d. Others: 9−d, plus carry. Or: 10n − n.`,
  11: `Each digit: add it to its right neighbor. Carry left when sum ≥ 10.`,
  12: `Each digit: double it and add its right neighbor. Carry left when needed.`,
};

/**
 * Builds a Trachtenberg generator function for a given multiplier.
 * Returns a function (difficulty) → Problem.
 */
function makeTrachtenbergGen(multiplier) {
  return function genTrachtenberg(difficulty) {
    const [lo, hi] = DIGIT_RANGES[tier(difficulty)];
    const n = randInt(lo, hi);
    return {
      question:  `${n} × ${multiplier} = ?`,
      answer:    n * multiplier,
      technique: `trachtenberg_${multiplier}`,
      difficulty,
      hint:      TRACHTENBERG_HINTS[multiplier],
    };
  };
}

// Build one generator per multiplier
const trachtenbergGens = {};
[2, 3, 4, 5, 6, 7, 8, 9, 11, 12].forEach(m => {
  trachtenbergGens[m] = makeTrachtenbergGen(m);
});

// ─────────────────────────────────────────────────────────────────────────────
// Technique registry
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} TechniqueEntry
 * @property {string}   key    - Unique technique identifier
 * @property {string}   label  - Human-readable name
 * @property {string}   source - 'benjamin' | 'trachtenberg'
 * @property {Function} gen    - (difficulty: number) => Problem
 */

/** @type {TechniqueEntry[]} */
const TECHNIQUE_REGISTRY = [
  // ── Arthur Benjamin ────────────────────────────────────────────────────
  { key: 'benjamin_square_5',      label: 'Square numbers ending in 5',    source: 'benjamin',      gen: genBenjaminSquare5      },
  { key: 'benjamin_multiply_11',   label: 'Multiply by 11',                source: 'benjamin',      gen: genBenjaminMultiply11   },
  { key: 'benjamin_left_to_right', label: 'Left-to-right multiplication',  source: 'benjamin',      gen: genBenjaminLeftToRight  },
  { key: 'benjamin_addition',      label: 'Add & subtract large numbers',  source: 'benjamin',      gen: genBenjaminAddSub       },
  { key: 'benjamin_division',      label: 'Rapid division',                source: 'benjamin',      gen: genBenjaminDivision     },
  // ── Trachtenberg ──────────────────────────────────────────────────────
  { key: 'trachtenberg_2',  label: 'Trachtenberg × 2',  source: 'trachtenberg', gen: trachtenbergGens[2]  },
  { key: 'trachtenberg_3',  label: 'Trachtenberg × 3',  source: 'trachtenberg', gen: trachtenbergGens[3]  },
  { key: 'trachtenberg_4',  label: 'Trachtenberg × 4',  source: 'trachtenberg', gen: trachtenbergGens[4]  },
  { key: 'trachtenberg_5',  label: 'Trachtenberg × 5',  source: 'trachtenberg', gen: trachtenbergGens[5]  },
  { key: 'trachtenberg_6',  label: 'Trachtenberg × 6',  source: 'trachtenberg', gen: trachtenbergGens[6]  },
  { key: 'trachtenberg_7',  label: 'Trachtenberg × 7',  source: 'trachtenberg', gen: trachtenbergGens[7]  },
  { key: 'trachtenberg_8',  label: 'Trachtenberg × 8',  source: 'trachtenberg', gen: trachtenbergGens[8]  },
  { key: 'trachtenberg_9',  label: 'Trachtenberg × 9',  source: 'trachtenberg', gen: trachtenbergGens[9]  },
  { key: 'trachtenberg_11', label: 'Trachtenberg × 11', source: 'trachtenberg', gen: trachtenbergGens[11] },
  { key: 'trachtenberg_12', label: 'Trachtenberg × 12', source: 'trachtenberg', gen: trachtenbergGens[12] },
];

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} Problem
 * @property {string} question   - Display string, e.g. "47 × 36 = ?"
 * @property {number} answer     - Correct integer answer
 * @property {string} technique  - Technique key (matches TECHNIQUE_REGISTRY and explanations.js)
 * @property {number} difficulty - 1–10, as passed to generateProblem
 * @property {string} hint       - One-sentence strategy hint (does not reveal the answer)
 */

/**
 * Generates a random problem at the given difficulty level.
 *
 * @param {number}  difficulty    1–10. Clamped and rounded internally.
 * @param {string}  [techniqueKey] If provided, restricts generation to that one technique.
 *                                 Pass 'benjamin' or 'trachtenberg' to restrict by source.
 * @returns {Problem}
 */
export function generateProblem(difficulty = 5, techniqueKey) {
  const d = Math.max(1, Math.min(10, Math.round(difficulty)));

  let pool;
  if (!techniqueKey) {
    pool = TECHNIQUE_REGISTRY;
  } else if (techniqueKey === 'benjamin' || techniqueKey === 'trachtenberg') {
    pool = TECHNIQUE_REGISTRY.filter(t => t.source === techniqueKey);
  } else {
    pool = TECHNIQUE_REGISTRY.filter(t => t.key === techniqueKey);
  }

  if (pool.length === 0) throw new Error(`Unknown technique key: "${techniqueKey}"`);
  return pick(pool).gen(d);
}

/**
 * Checks whether a user-supplied answer is correct.
 * Accepts strings (from input fields) and numbers.
 * Rounds to the nearest integer before comparing so near-answers from
 * estimation exercises are accepted.
 *
 * @param {Problem}        problem
 * @param {number|string}  userAnswer
 * @returns {boolean}
 */
export function checkAnswer(problem, userAnswer) {
  const n = typeof userAnswer === 'string' ? parseFloat(userAnswer) : userAnswer;
  if (!Number.isFinite(n)) return false;
  return Math.round(n) === problem.answer;
}

/**
 * Returns the hint embedded in a problem object.
 * @param {Problem} problem
 * @returns {string}
 */
export function getHint(problem) {
  return problem.hint;
}

/**
 * Returns every technique entry in the registry (key, label, source).
 * Useful for building category selectors in the UI.
 * @returns {{ key: string, label: string, source: string }[]}
 */
export function getProblemTypes() {
  return TECHNIQUE_REGISTRY.map(({ key, label, source }) => ({ key, label, source }));
}

/**
 * Returns all difficulty levels as an array of integers.
 * @returns {number[]}
 */
export function getDifficultyLevels() {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
}

/**
 * Returns all technique entries grouped by source book.
 * @returns {{ benjamin: TechniqueEntry[], trachtenberg: TechniqueEntry[] }}
 */
export function getTechniquesBySource() {
  return {
    benjamin:     TECHNIQUE_REGISTRY.filter(t => t.source === 'benjamin'),
    trachtenberg: TECHNIQUE_REGISTRY.filter(t => t.source === 'trachtenberg'),
  };
}

/**
 * Returns the full rule description for a Trachtenberg multiplier.
 * Used by the Techniques screen to display detailed explanations.
 * @param {number} multiplier  2–12 (not 10)
 * @returns {string|null}
 */
export function getTrachtenbergRule(multiplier) {
  return TRACHTENBERG_RULES[multiplier] ?? null;
}
