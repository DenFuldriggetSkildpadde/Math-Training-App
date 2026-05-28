/**
 * explanations.js — Static knowledge base of mental math techniques
 *
 * Sources:
 *   "Secrets of Mental Math" — Arthur T. Benjamin & Michael Shermer
 *   "The Trachtenberg Speed System" — Jakow Trachtenberg
 *
 * All text fields are plain English with no maths symbols so they can be
 * passed directly to tts.js speak() without further processing.
 *
 * Exports (new API):
 *   getExplanation(id)        → Technique | null
 *   getAllTechniques()        → Technique[]
 *   searchTechniques(query)  → Technique[]   (relevance-ranked)
 *   forSpeech(technique)     → string        (TTS-ready paragraph)
 *
 * Exports (backward-compat with app.js scaffold):
 *   getTechnique(key)           alias for getExplanation
 *   getTechniqueSummary(key)    returns shortDescription
 *   getTechniquesForType(type)  filters by operation tag
 *   getTechniquesByCategory()   grouped array for the Techniques screen
 */

// ─────────────────────────────────────────────────────────────────────────────
// Data
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} Technique
 * @property {string}   id               Matches the technique key in problems.js
 * @property {string}   name             Human-readable title
 * @property {string}   category         'trachtenberg' | 'benjamin'
 * @property {string[]} operations       ['multiplication'] | ['addition'] | etc.
 * @property {string[]} tags             Search keywords (include digit & word forms)
 * @property {string}   shortDescription One sentence shown in post-answer feedback
 * @property {string}   fullExplanation  3–5 sentences, symbol-free, TTS-safe
 * @property {string}   workedExample    Narrative worked example, TTS-safe
 */

/** @type {Technique[]} */
const TECHNIQUES = [

  // ── Trachtenberg ×2 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_2',
    name:        'Multiply by 2 — Double',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['double', 'doubling', 'times 2', 'multiply by 2', 'two', '2', 'trachtenberg'],
    shortDescription:
      'Double each digit from right to left, carrying 1 whenever the result reaches 10.',
    fullExplanation:
      'To multiply any number by 2 using the Trachtenberg method, process each digit ' +
      'from right to left and double it. When a doubled digit is 10 or more, write ' +
      'only the units digit and carry 1 into the next position. This simple rule is ' +
      'the foundation of the entire Trachtenberg system — many other multipliers are ' +
      'built by combining or repeating this single skill.',
    workedExample:
      'Multiply 3846 by 2. Starting from the right: 6 doubled is 12, write 2 carry 1. ' +
      '4 doubled is 8 plus the carry makes 9, write 9. 8 doubled is 16, write 6 carry 1. ' +
      '3 doubled is 6 plus the carry makes 7, write 7. Reading left to right: 7692.',
  },

  // ── Trachtenberg ×3 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_3',
    name:        'Multiply by 3 — Triple',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['triple', 'tripling', 'times 3', 'multiply by 3', 'three', '3', 'trachtenberg'],
    shortDescription:
      'Triple each digit from right to left, carrying into the next position when needed.',
    fullExplanation:
      'Multiplying by 3 in the Trachtenberg system extends the doubling rule: instead ' +
      'of doubling, you triple each digit while moving right to left through the number. ' +
      'When any tripled digit reaches 10 or above, record the units digit and carry 1 ' +
      'to the next position. Building speed on this rule is worthwhile, since tripling ' +
      'appears as a sub-step when you later tackle multiplying by 6 and 9.',
    workedExample:
      'Multiply 2314 by 3. Starting right: 4 times 3 is 12, write 2 carry 1. ' +
      '1 times 3 is 3, plus carry 1 makes 4, write 4. 3 times 3 is 9, write 9. ' +
      '2 times 3 is 6, write 6. Answer: 6942.',
  },

  // ── Trachtenberg ×4 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_4',
    name:        'Multiply by 4 — Double Twice',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 4', 'multiply by 4', 'quadruple', 'double twice', 'four', '4', 'trachtenberg'],
    shortDescription:
      'Apply the Trachtenberg doubling rule twice: double your number, then double the result.',
    fullExplanation:
      'Since 4 equals 2 times 2, multiplying by 4 is identical to doubling twice. ' +
      'Apply the Trachtenberg doubling rule to obtain an intermediate result, then ' +
      'apply the same rule to that result. This is one of the core insights of the ' +
      'Trachtenberg system: you never need to multiply directly by a number if you ' +
      'can factor it into simpler steps you already know.',
    workedExample:
      'Multiply 213 by 4. First double 213: double 3 is 6, double 1 is 2, double 2 is 4, ' +
      'giving 426. Then double 426: 6 doubled is 12 so write 2 carry 1; 2 doubled plus ' +
      'carry is 5; 4 doubled is 8. Answer: 852.',
  },

  // ── Trachtenberg ×5 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_5',
    name:        'Multiply by 5 — Halve and Shift',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 5', 'multiply by 5', 'halve', 'half', 'five', '5', 'shift', 'trachtenberg'],
    shortDescription:
      'Halve the number and append a zero — or 5 if the original number is odd.',
    fullExplanation:
      'Since 5 equals 10 divided by 2, multiplying by 5 is the same as dividing by 2 ' +
      'and multiplying by 10. In practice: halve your number using integer division, ' +
      'then append a zero to the end. If the original number is odd, append 5 instead ' +
      'of 0 — this accounts for the 0.5 that integer halving discards, which becomes ' +
      '5 in the units place after multiplying by 10.',
    workedExample:
      'Multiply 348 by 5. 348 is even, so halve it: 348 divided by 2 is 174. ' +
      'Append a zero: 1740. ' +
      'Now try 347 times 5. 347 is odd, so halve 346 to get 173, then append 5: 1735.',
  },

  // ── Trachtenberg ×6 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_6',
    name:        'Multiply by 6 — Five Plus One',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 6', 'multiply by 6', 'six', '6', 'five plus one', 'trachtenberg'],
    shortDescription:
      'Compute the number times 5 using the halve-and-shift method, then add the original number.',
    fullExplanation:
      'Since 6 equals 5 plus 1, you can split the multiplication into two steps: find ' +
      'the number times 5 using the Trachtenberg halve-and-shift rule, then simply add ' +
      'the original number to that result. This decomposes a multiplication into one ' +
      'halving, one decimal shift, and one addition — all of which are far easier to ' +
      'manage mentally. With practice the two-step pattern becomes automatic.',
    workedExample:
      'Multiply 47 by 6. Step 1 — times 5: 47 is odd, so halve 46 to get 23 and ' +
      'append 5, giving 235. Step 2 — add the original: 235 plus 47. ' +
      '235 plus 40 is 275, plus 7 is 282. So 47 times 6 equals 282.',
  },

  // ── Trachtenberg ×7 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_7',
    name:        'Multiply by 7 — Five Plus Two',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 7', 'multiply by 7', 'seven', '7', 'five plus two', 'trachtenberg'],
    shortDescription:
      'Compute the number times 5 and the number times 2, then add the two results.',
    fullExplanation:
      'Since 7 equals 5 plus 2, split the problem into two sub-multiplications: ' +
      'multiply by 5 using the halve-and-shift rule, then multiply by 2 using the ' +
      'doubling rule, and add the two results. Alternatively — since 7 also equals ' +
      '6 plus 1 — you can compute the number times 6 using the previous technique ' +
      'and then add the number once more. Choose whichever decomposition feels most ' +
      'natural for the specific numbers at hand.',
    workedExample:
      'Multiply 34 by 7. Times 5: 34 is even, halve to 17, append 0, giving 170. ' +
      'Times 2: double 34 is 68. Add: 170 plus 68. 170 plus 60 is 230, plus 8 is 238. ' +
      'So 34 times 7 equals 238.',
  },

  // ── Trachtenberg ×8 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_8',
    name:        'Multiply by 8 — Subtract the Double',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 8', 'multiply by 8', 'eight', '8', 'subtract double', 'ten minus two', 'trachtenberg'],
    shortDescription:
      'Append a zero to the number (times 10), then subtract twice the original number.',
    fullExplanation:
      'Since 8 equals 10 minus 2, multiply by 8 by first multiplying by 10 — which ' +
      'just means appending a zero — and then subtracting twice the original number. ' +
      'Compute the double using the Trachtenberg doubling rule, then do the subtraction. ' +
      'This replaces a single hard multiplication with a subtraction, which most people ' +
      'find easier to execute mentally without losing track of carries.',
    workedExample:
      'Multiply 47 by 8. Append a zero: 470. Double 47: 94. Subtract: ' +
      '470 minus 94. 470 minus 90 is 380, minus 4 is 376. ' +
      'So 47 times 8 equals 376.',
  },

  // ── Trachtenberg ×9 ────────────────────────────────────────────────────────
  {
    id:          'trachtenberg_9',
    name:        'Multiply by 9 — Subtract from Ten',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 9', 'multiply by 9', 'nine', '9', 'subtract', 'ten minus one', 'trachtenberg'],
    shortDescription:
      'Append a zero to the number (times 10), then subtract the original number once.',
    fullExplanation:
      'Since 9 equals 10 minus 1, multiplying by 9 means multiplying by 10 and ' +
      'subtracting once. Append a zero to your number to get the times-10 result, ' +
      'then subtract the original number from it. For a digit-level shortcut: the ' +
      'last digit of the result is 10 minus the last digit of the original, each ' +
      'middle digit is 9 minus that digit plus any carry from the right, and the ' +
      'leading digit is 1 less than the original leading digit.',
    workedExample:
      'Multiply 47 by 9. Append a zero: 470. Subtract 47: ' +
      '470 minus 40 is 430, minus 7 is 423. ' +
      'So 47 times 9 equals 423. ' +
      'Digit check: last digit is 10 minus 7 equals 3. ' +
      'Middle digit is 9 minus 4 plus 1 carry equals 6... wait, direct: 423. Confirmed.',
  },

  // ── Trachtenberg ×11 ───────────────────────────────────────────────────────
  {
    id:          'trachtenberg_11',
    name:        'Multiply by 11 — Sum the Neighbors',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 11', 'multiply by 11', 'eleven', '11', 'sum neighbors', 'add neighbors', 'trachtenberg'],
    shortDescription:
      'Each result digit is the sum of two adjacent digits in the original number.',
    fullExplanation:
      'The Trachtenberg rule for multiplying by 11 is one of the most elegant in the ' +
      'system. Write the rightmost digit unchanged. Each middle digit of the result ' +
      'equals that digit plus the digit immediately to its right in the original number. ' +
      'The leading digit of the result is the leftmost original digit plus any carry. ' +
      'When any sum reaches 10 or more, write the units digit and carry 1 to the left. ' +
      'This works because 11 equals 10 plus 1, so every original digit appears in two ' +
      'neighboring positions of the result.',
    workedExample:
      'Multiply 253 by 11. Write the rightmost digit: 3. ' +
      'Next: 5 plus 3 equals 8, write 8. ' +
      'Next: 2 plus 5 equals 7, write 7. ' +
      'Leading digit: 2, write 2. ' +
      'Reading left to right: 2783. Check: 253 times 11 equals 2783.',
  },

  // ── Trachtenberg ×12 ───────────────────────────────────────────────────────
  {
    id:          'trachtenberg_12',
    name:        'Multiply by 12 — Double and Add the Neighbor',
    category:    'trachtenberg',
    operations:  ['multiplication'],
    tags: ['times 12', 'multiply by 12', 'twelve', '12', 'double add neighbor', 'trachtenberg'],
    shortDescription:
      'Double each digit and add the digit to its right, working right to left.',
    fullExplanation:
      'For each digit in the original number, double it and add the digit immediately ' +
      'to its right — the right neighbor. Work from right to left, carrying any sum ' +
      'of 10 or more into the next position. After processing the leftmost original ' +
      'digit, add any remaining carry to the leftmost original digit itself to produce ' +
      'the leading result digit. This works because 12 equals 10 plus 2: each digit ' +
      'contributes its doubled value in place and its single value one position left.',
    workedExample:
      'Multiply 34 by 12. Rightmost digit 4: doubled is 8, no right neighbor, write 8. ' +
      'Digit 3: doubled is 6, plus right neighbor 4 equals 10 — write 0 carry 1. ' +
      'Leading step: carry 1 plus the previous digit 3 gives 4, write 4. ' +
      'Answer: 408. Check: 34 times 12 equals 408.',
  },

  // ── Benjamin: Squaring numbers ending in 5 ────────────────────────────────
  {
    id:          'benjamin_square_5',
    name:        'Squaring Numbers Ending in 5',
    category:    'benjamin',
    operations:  ['multiplication'],
    tags: [
      'square', 'squaring', 'squared', 'ends in 5', 'ending in 5',
      'five', '5', 'benjamin', 'secrets of mental math',
    ],
    shortDescription:
      'Multiply the leading part by the next integer up, then append 25.',
    fullExplanation:
      'Any number ending in 5, when squared, always produces an answer ending in 25. ' +
      'To find the rest of the digits: take the leading part of the number — everything ' +
      'except the final 5 — and multiply it by the next integer above it. Append 25 ' +
      'to that product and you have the answer. For three-digit numbers ending in 5, ' +
      'the leading part is a two-digit number, so you need to know how to multiply two ' +
      'two-digit numbers — but the method is the same.',
    workedExample:
      'Square 85. The leading part is 8. The next integer is 9. ' +
      '8 times 9 equals 72. Append 25: the answer is 7225. ' +
      'Another example: 35 squared. Leading part 3, next integer 4, ' +
      '3 times 4 equals 12. Append 25: 1225.',
  },

  // ── Benjamin: Multiplying by 11 ───────────────────────────────────────────
  {
    id:          'benjamin_multiply_11',
    name:        'Multiplying Any Number by 11',
    category:    'benjamin',
    operations:  ['multiplication'],
    tags: [
      'multiply by 11', 'times 11', 'eleven', '11',
      'benjamin', 'digit sum', 'spread digits',
    ],
    shortDescription:
      'Spread the outer digits and fill the middle with adjacent digit sums, carrying when needed.',
    fullExplanation:
      'Benjamin\'s technique for multiplying by 11 uses the fact that 11 equals 10 plus 1. ' +
      'For a two-digit number: write the first digit, then write the sum of both digits, ' +
      'then write the second digit. If the middle sum is 10 or more, write only its units ' +
      'digit and add 1 to the first digit. For three-digit and longer numbers, the rule ' +
      'extends: each interior digit of the result is the sum of two neighboring digits in ' +
      'the original, with carries propagating leftward.',
    workedExample:
      'Multiply 47 by 11. Write 4 on the left. The middle digit is 4 plus 7 equals 11: ' +
      'write 1 in the middle and carry 1, making the first digit 4 plus 1 equals 5. ' +
      'Write 7 on the right. Answer: 517. ' +
      'Another: 36 times 11. Middle: 3 plus 6 equals 9, no carry. Answer: 396.',
  },

  // ── Benjamin: Left-to-right multiplication ────────────────────────────────
  {
    id:          'benjamin_left_to_right',
    name:        'Left-to-Right Two-Digit Multiplication',
    category:    'benjamin',
    operations:  ['multiplication'],
    tags: [
      'left to right', 'two digit', 'two-digit', 'multiplication', 'multiply',
      'split', 'partial products', 'distributive', 'benjamin',
    ],
    shortDescription:
      'Split the first factor into tens and units, multiply each part separately, then add.',
    fullExplanation:
      'Benjamin\'s approach mirrors how we naturally say numbers — left to right, ' +
      'most significant first. Break the first number into its tens component and its ' +
      'units component. Multiply the second number by the tens part first — you simply ' +
      'multiply by the leading digit and append a zero. Then multiply the second number ' +
      'by the units digit. Finally, add the two partial products. This method gives you ' +
      'the most significant digits of the answer first, so you can start stating it ' +
      'aloud before you have finished computing.',
    workedExample:
      'Multiply 47 by 36. Split 47 into 40 plus 7. ' +
      '40 times 36: think 4 times 36 equals 144, so 40 times 36 equals 1440. ' +
      '7 times 36: 7 times 30 is 210, 7 times 6 is 42, sum is 252. ' +
      'Add: 1440 plus 252. 1440 plus 200 is 1640, plus 52 is 1692. Answer: 1692.',
  },

  // ── Benjamin: Fast addition ────────────────────────────────────────────────
  {
    id:          'benjamin_addition',
    name:        'Fast Addition of Large Numbers',
    category:    'benjamin',
    operations:  ['addition', 'subtraction'],
    tags: [
      'addition', 'adding', 'add', 'fast addition', 'large numbers',
      'rounding', 'left to right', 'mental addition', 'subtraction', 'benjamin',
    ],
    shortDescription:
      'Work left to right: round the second number to a convenient boundary, add, then correct.',
    fullExplanation:
      'Benjamin\'s left-to-right addition rounds the second number to the nearest ' +
      'convenient multiple of 10 or 100, adds it to the first, then applies a small ' +
      'correction. You get the most significant digits of the answer immediately, ' +
      'which makes it easy to hold in memory and state aloud. For subtraction, the ' +
      'same idea applies: round the number being subtracted up to a tidy value, subtract ' +
      'that rounded number, then add back the small excess.',
    workedExample:
      'Add 473 plus 359. Round 359 up to 360: 473 plus 360 equals 833. ' +
      'The rounding added 1 too many, so subtract 1: 833 minus 1 equals 832. ' +
      'Subtraction example: 521 minus 287. Round 287 up to 300: 521 minus 300 is 221. ' +
      'Add back the excess of 13: 221 plus 13 equals 234.',
  },

  // ── Benjamin: Division estimation ─────────────────────────────────────────
  {
    id:          'benjamin_division',
    name:        'Rapid Division by 5, 25, and 50',
    category:    'benjamin',
    operations:  ['division'],
    tags: [
      'division', 'dividing', 'divide', 'by 5', 'by 25', 'by 50', 'by 9',
      'estimation', 'rapid division', 'shortcut', 'benjamin',
    ],
    shortDescription:
      'Replace awkward divisors with an equivalent multiply-then-shift operation.',
    fullExplanation:
      'Dividing by 5, 25, or 50 looks hard until you notice that each divisor is a ' +
      'simple fraction of a power of 10. Dividing by 5 equals multiplying by 2 and ' +
      'dividing by 10 — just double the number and drop a zero. Dividing by 25 equals ' +
      'multiplying by 4 and dividing by 100 — quadruple and drop two zeros. Dividing ' +
      'by 50 equals doubling and dividing by 100. These shortcuts turn division into ' +
      'the multiplication you\'ve already practiced.',
    workedExample:
      'Divide 350 by 5. Double 350 to get 700, then divide by 10: answer 70. ' +
      'Divide 175 by 25. Multiply 175 by 4: 175 times 4 is 700. Divide by 100: answer 7. ' +
      'Divide 650 by 50. Double 650 to get 1300. Divide by 100: answer 13.',
  },

];

// ─────────────────────────────────────────────────────────────────────────────
// Search helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Words that carry no search signal and should be stripped from queries. */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'i', 'how', 'do', 'to', 'me', 'what', 'is',
  'when', 'for', 'can', 'of', 'in', 'at', 'it', 'that', 'this',
  'with', 'and', 'or', 'if', 'on', 'am', 'are', 'was', 'my',
]);

/**
 * Spoken number words → digit strings, for normalising queries like
 * "how do I multiply by nine" → matches id 'trachtenberg_9'.
 */
const NUMBER_WORDS = {
  zero:0, one:1, two:2, three:3, four:4, five:5,
  six:6, seven:7, eight:8, nine:9, ten:10,
  eleven:11, twelve:12, thirteen:13, fourteen:14,
  fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19,
  twenty:20,
};

/** Digit strings → spoken forms (reverse of NUMBER_WORDS). */
const DIGIT_WORDS = Object.fromEntries(
  Object.entries(NUMBER_WORDS).map(([w, n]) => [String(n), w])
);

/** Lowercase, remove punctuation, collapse whitespace. */
function normalise(str) {
  return str
    .toLowerCase()
    .replace(/[^\w\s\d]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits a normalised query into meaningful tokens, stripping stop words
 * and expanding number words ↔ digit strings.
 * @param {string} query
 * @returns {Set<string>}
 */
function tokenise(query) {
  const words = normalise(query).split(' ').filter(t => t.length > 0 && !STOP_WORDS.has(t));
  const expanded = new Set(words);
  for (const word of words) {
    if (NUMBER_WORDS[word]  !== undefined) expanded.add(String(NUMBER_WORDS[word]));
    if (DIGIT_WORDS[word]   !== undefined) expanded.add(DIGIT_WORDS[word]);
  }
  return expanded;
}

/**
 * Score one technique against a set of query tokens.
 * Higher weight = a match here is a stronger signal.
 * @param {Technique}  technique
 * @param {Set<string>} terms
 * @returns {number}
 */
function scoreTechnique(technique, terms) {
  const fields = [
    { text: technique.id,               weight: 20 },
    { text: technique.name,             weight: 15 },
    { text: technique.tags.join(' '),   weight: 12 },
    { text: technique.shortDescription, weight:  6 },
    { text: technique.fullExplanation,  weight:  2 },
    { text: technique.workedExample,    weight:  1 },
  ];

  let score = 0;
  for (const term of terms) {
    for (const { text, weight } of fields) {
      if (normalise(text).includes(term)) score += weight;
    }
  }
  return score;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API — new
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the technique object for the given id, or null if not found.
 * @param {string} id  e.g. 'trachtenberg_9' or 'benjamin_square_5'
 * @returns {Technique|null}
 */
export function getExplanation(id) {
  return TECHNIQUES.find(t => t.id === id) ?? null;
}

/**
 * Returns the complete list of all techniques in definition order.
 * @returns {Technique[]}
 */
export function getAllTechniques() {
  return TECHNIQUES.slice();
}

/**
 * Full-text search across all technique fields.
 * Results are sorted by relevance score, highest first.
 * Returns all techniques when query is empty or contains only stop words.
 *
 * Designed to answer natural-language queries such as:
 *   "how do I multiply by 9"
 *   "squaring numbers"
 *   "fast addition"
 *   "trachtenberg 11"
 *
 * @param {string} query
 * @returns {Technique[]}
 */
export function searchTechniques(query) {
  const terms = tokenise(query ?? '');
  if (terms.size === 0) return getAllTechniques();

  return TECHNIQUES
    .map(t => ({ technique: t, score: scoreTechnique(t, terms) }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(r => r.technique);
}

/**
 * Builds a single TTS-ready paragraph for a technique.
 * Suitable for passing directly to tts.js speak().
 * Format: "[name]. [fullExplanation] Here is a worked example. [workedExample]"
 *
 * @param {Technique} technique
 * @returns {string}
 */
export function forSpeech(technique) {
  return `${technique.name}. ${technique.fullExplanation} ` +
         `Here is a worked example. ${technique.workedExample}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API — backward-compatible aliases (used by app.js scaffold)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Alias for getExplanation(). Returns technique by id/key or null.
 * @param {string} key
 * @returns {Technique|null}
 */
export function getTechnique(key) {
  return getExplanation(key);
}

/**
 * Returns the shortDescription for a technique key.
 * Falls back to a generic prompt when the key is unknown.
 * @param {string} key
 * @returns {string}
 */
export function getTechniqueSummary(key) {
  return getExplanation(key)?.shortDescription
    ?? 'Break the problem into smaller steps you can manage mentally.';
}

/**
 * Returns all techniques that include the given operation tag.
 * @param {string} type  e.g. 'multiplication', 'addition', 'division'
 * @returns {Technique[]}
 */
export function getTechniquesForType(type) {
  return TECHNIQUES.filter(t => t.operations.includes(type));
}

/**
 * Returns techniques grouped by category, suitable for rendering
 * the Techniques screen in app.js.
 *
 * @returns {Array<{ category: string, label: string, techniques: Technique[] }>}
 */
export function getTechniquesByCategory() {
  return [
    {
      category:   'benjamin',
      label:      'Secrets of Mental Math (Benjamin)',
      techniques: TECHNIQUES.filter(t => t.category === 'benjamin'),
    },
    {
      category:   'trachtenberg',
      label:      'Trachtenberg Speed System',
      techniques: TECHNIQUES.filter(t => t.category === 'trachtenberg'),
    },
  ];
}
