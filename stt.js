/**
 * stt.js — Speech recognition wrapper (Web Speech API)
 *
 * Wraps SpeechRecognition / webkitSpeechRecognition.  Runs in continuous mode
 * so the app can keep the microphone open across multiple answers without the
 * latency of restarting recognition on every question.
 *
 * Voice-first call flow (app.js):
 *   initSTT();
 *   startListening(onResult, onError);
 *   // …user speaks answer…
 *   // onResult receives a cleaned transcript; call parseNumberFromSpeech() on it
 *   stopListening();
 *
 * Graceful degradation:
 *   isSTTSupported() → false when the API is absent.
 *   app.js should then show the typed-answer <input> instead of the mic button.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Module-level state
// ─────────────────────────────────────────────────────────────────────────────

/** @type {SpeechRecognition|null} */
let recognition = null;

/** True while the recognition session is open. */
let listening = false;

/**
 * When true, handleEnd() will restart the session automatically.
 * Set to false by stopListening() so the restart loop exits cleanly.
 */
let shouldRestart = false;

/**
 * Set to true for errors that mean recognition cannot continue
 * (e.g. microphone denied).  Prevents the restart loop from hammering
 * a broken session.
 */
let hasUnrecoverableError = false;

/** @type {((transcript: string) => void)|null} */
let onResultCb = null;

/** @type {((error: Error) => void)|null} */
let onErrorCb = null;

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

/** Error codes that make further recognition attempts futile. */
const UNRECOVERABLE = new Set([
  'not-allowed',         // microphone permission denied
  'service-not-allowed', // browser policy blocks the service
  'audio-capture',       // no microphone found / capture failed
]);

/** Human-readable messages for each W3C error code. */
const ERROR_MESSAGES = {
  'no-speech':           'No speech was detected — please try again.',
  'audio-capture':       'Microphone not available. Check your audio settings.',
  'not-allowed':         'Microphone access denied. Allow it in your browser settings, then reload.',
  'network':             'Network error during recognition. Check your connection.',
  'aborted':             'Recognition was cancelled.',
  'bad-grammar':         'The speech grammar could not be loaded.',
  'language-not-supported': 'This language is not supported by your browser.',
  'service-not-allowed': 'Speech recognition is blocked by browser policy.',
};

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Creates and configures the SpeechRecognition instance.
 * Call once at app startup; safe to call when the API is absent.
 */
export function initSTT() {
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) return; // API absent — recognition stays null

  recognition = new Ctor();
  recognition.lang            = 'en-US';
  recognition.continuous      = true;   // keep open across answers
  recognition.interimResults  = false;  // only deliver final results
  recognition.maxAlternatives = 5;      // more alternatives → better number detection

  recognition.onresult = handleResult;
  recognition.onerror  = handleError;
  recognition.onend    = handleEnd;
}

/**
 * Returns true when the Web Speech Recognition API is available.
 * When false, app.js should render the typed-input fallback.
 * @returns {boolean}
 */
export function isSTTSupported() {
  return recognition !== null;
}

/**
 * Returns true while a recognition session is open.
 * @returns {boolean}
 */
export function isListening() {
  return listening;
}

// ─────────────────────────────────────────────────────────────────────────────
// Start / stop
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Opens a continuous recognition session.
 *
 * The session stays open until stopListening() is called.  Every time the
 * user finishes a spoken phrase, onResult is called with the cleaned,
 * lowercase transcript.  Use parseNumberFromSpeech() to convert it to a
 * number.
 *
 * If the API is unavailable, onError is called immediately with an
 * explanatory Error so the UI can show the typed-input fallback.
 *
 * @param {(transcript: string) => void} onResult
 * @param {(error: Error) => void}       [onError]
 */
export function startListening(onResult, onError) {
  if (!recognition) {
    onError?.(new Error(
      'Speech recognition is not supported in this browser. ' +
      'Please type your answer instead.'
    ));
    return;
  }

  // Clear any previous session cleanly
  if (listening) stopListening();

  onResultCb             = onResult;
  onErrorCb              = onError ?? null;
  shouldRestart          = true;
  hasUnrecoverableError  = false;
  listening              = true;

  try {
    recognition.start();
  } catch (e) {
    // InvalidStateError fires if recognition is somehow already active
    if (e.name !== 'InvalidStateError') throw e;
  }
}

/**
 * Closes the recognition session and clears callbacks.
 * Safe to call when not listening.
 */
export function stopListening() {
  shouldRestart = false;
  if (!listening) return;
  listening  = false;
  onResultCb = null;
  onErrorCb  = null;
  try { recognition?.stop(); } catch { /* already stopped */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// Internal event handlers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fires when recognition produces a final result.
 * Iterates over every new final result in the event batch, picks the
 * highest-confidence alternative, cleans it, and dispatches to onResultCb.
 *
 * @param {SpeechRecognitionEvent} event
 */
function handleResult(event) {
  for (let i = event.resultIndex; i < event.results.length; i++) {
    const result = event.results[i];
    if (!result.isFinal) continue;

    // Find the alternative with the highest confidence score
    let best = result[0];
    for (let j = 1; j < result.length; j++) {
      if ((result[j].confidence ?? 0) > (best.confidence ?? 0)) {
        best = result[j];
      }
    }

    const cleaned = cleanTranscript(best.transcript);
    if (cleaned) onResultCb?.(cleaned);
  }
}

/**
 * Fires on a recognition error.
 * 'no-speech' and 'aborted' are considered non-errors:
 *   – 'no-speech' means silence; the session restarts automatically.
 *   – 'aborted' fires when we call stop() ourselves.
 * All other codes are dispatched to onErrorCb.
 *
 * @param {SpeechRecognitionErrorEvent} event
 */
function handleError(event) {
  listening = false;

  if (UNRECOVERABLE.has(event.error)) {
    hasUnrecoverableError = true;
    shouldRestart         = false;
  }

  // These two codes are routine operational states, not errors worth surfacing
  if (event.error === 'no-speech' || event.error === 'aborted') return;

  const message = ERROR_MESSAGES[event.error] ?? `Speech recognition error: ${event.error}`;
  onErrorCb?.(new Error(message));
}

/**
 * Fires when the session closes (after every result, error, or manual stop).
 * Restarts the session automatically unless stopListening() was called or
 * an unrecoverable error occurred.
 *
 * The 100 ms delay prevents a tight restart loop on browsers that close the
 * session immediately after opening it (an edge case on some mobile builds).
 */
function handleEnd() {
  listening = false;

  if (!shouldRestart || hasUnrecoverableError) return;

  setTimeout(() => {
    if (!shouldRestart || listening) return;
    try {
      recognition.start();
      listening = true;
    } catch {
      // If restart fails, leave shouldRestart=true so next handleEnd attempt retries
    }
  }, 100);
}

// ─────────────────────────────────────────────────────────────────────────────
// Transcript cleaning
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Strips filler words and answer-prefixes from a raw STT transcript.
 * Returns a trimmed, lower-cased string ready for parseNumberFromSpeech().
 *
 * Removed patterns:
 *   – Verbal fillers:   "um", "uh", "er", "ah", "like", "so", "well"
 *   – Answer phrases:   "the answer is", "i think it's", "it's", etc.
 *   – Punctuation noise: commas, periods injected by some STT engines
 *
 * @param {string} text
 * @returns {string}
 */
function cleanTranscript(text) {
  return text
    .toLowerCase()
    // Answer-introduction phrases (strip first so fillers inside them go too)
    .replace(/\b(the answer is|my answer is|i think (the answer is|it'?s?)?|the result is|that('?s| is)|it'?s?)\b/g, '')
    // Verbal fillers
    .replace(/\b(um+|uh+|er+|ah+|hmm+|like|you know|so|well|i mean|actually|basically)\b/g, '')
    // Punctuation inserted by some STT engines
    .replace(/[.,!?]/g, '')
    // Collapse repeated whitespace
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// Number parsing
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts a speech transcript to a number.
 *
 * Handles:
 *   "42"               → 42      (digit string, direct parse)
 *   "forty two"        → 42      (word form)
 *   "negative twelve"  → −12     (negative prefix)
 *   "minus eighty"     → −80     (negative prefix)
 *   "three hundred"    → 300
 *   "one thousand two hundred fifty six" → 1256
 *   "twelve hundred"   → 1200    (common spoken form)
 *   "4 hundred"        → 400     (mixed digit + word)
 *   "oh"               → 0       (spoken zero)
 *
 * Returns NaN when the transcript cannot be interpreted as a number.
 *
 * @param {string} transcript  Raw or already-cleaned transcript string.
 * @returns {number}
 */
export function parseNumberFromSpeech(transcript) {
  const cleaned = cleanTranscript(transcript);
  if (!cleaned) return NaN;

  // ── Negative prefix ────────────────────────────────────────────────────
  const negPattern = /^(minus|negative)\s+(.+)$/i;
  const negMatch   = negPattern.exec(cleaned);
  const isNegative = !!negMatch;
  const core       = negMatch ? negMatch[2].trim() : cleaned;

  // ── "point" decimal separator ("three point five" → 3.5) ──────────────
  const pointMatch = /^(.*?)\bpoint\b(.*)$/i.exec(core);
  if (pointMatch) {
    const leftStr  = pointMatch[1].trim();
    const rightStr = pointMatch[2].trim();
    const intStr   = leftStr.replace(/,/g, '');
    const intPart  = leftStr === ''                           ? 0
                   : !isNaN(Number(intStr)) && intStr !== '' ? Number(intStr)
                   : wordsToNumber(leftStr);
    const fracPart = parseDecimalWords(rightStr);
    if (!isNaN(intPart) && !isNaN(fracPart)) {
      const result = intPart + fracPart;
      return isNegative ? -result : result;
    }
  }

  // ── 1. Direct numeric string ("42", "3.14", "1024") ───────────────────
  // Remove commas used as thousands separators first
  const digitStr = core.replace(/,/g, '');
  const direct   = Number(digitStr);
  if (!isNaN(direct) && digitStr.trim() !== '') {
    return isNegative ? -direct : direct;
  }

  // ── 2. English word form ("forty two", "three hundred") ───────────────
  const fromWords = wordsToNumber(core);
  if (!isNaN(fromWords)) return isNegative ? -fromWords : fromWords;

  return NaN;
}

// ─────────────────────────────────────────────────────────────────────────────
// Decimal word parser (used by parseNumberFromSpeech for "N point M" forms)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts the spoken portion after "point" into a fractional value in [0, 1).
 *
 * English speakers say decimals two ways:
 *   Digit-by-digit  "five two"   → 0.52   (most common)
 *   As a number     "fifty-two"  → 0.52
 *   Single digit    "five"       → 0.5
 *   With oh/zero    "oh three"   → 0.03
 *
 * @param {string} text  Everything spoken after "point"
 * @returns {number}     Value in [0, 1), or NaN on parse failure
 */
function parseDecimalWords(text) {
  if (!text || !text.trim()) return 0;

  const tokens = text.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return 0;

  // Can every token be resolved to a single digit 0–9?
  const singleDigits = tokens.map(tok => {
    if (/^\d$/.test(tok)) return parseInt(tok, 10);   // '5' → 5
    const v = WORD_VALUES[tok];
    return (v !== undefined && v >= 0 && v <= 9) ? v : null;  // 'five' → 5
  });

  if (singleDigits.every(v => v !== null)) {
    // Digit-by-digit: "five two" → "0.52"
    return parseFloat('0.' + singleDigits.map(String).join(''));
  }

  // Treat the whole fragment as a number word ("fifty two" → 52 → 0.52)
  const num = wordsToNumber(text.trim());
  if (!isNaN(num) && num >= 0) {
    const magnitude = String(Math.round(num)).length;
    return num / Math.pow(10, magnitude);
  }

  return NaN;
}

// ─────────────────────────────────────────────────────────────────────────────
// English word → integer parser
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Maps number words to their integer values.
 * Includes common spoken variants: "oh" for 0, "a" for 1, "couple" for 2.
 */
const WORD_VALUES = {
  // zero variants
  zero: 0, oh: 0, nought: 0, naught: 0,
  // ones
  one: 1, a: 1, two: 2, couple: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9,
  // teens
  ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  // tens
  twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/**
 * Converts an English number phrase to a non-negative integer.
 *
 * Supports:
 *   – Ones / teens / tens
 *   – Hundreds:   "three hundred", "a hundred", "twelve hundred"
 *   – Thousands:  "one thousand", "four thousand two hundred ten"
 *   – Millions:   "two million five hundred thousand"
 *   – Mixed digit + word tokens: "4 hundred", "3 thousand"
 *   – Hyphenated tens: "twenty-two"
 *   – Connectives: "and", "a" stripped automatically
 *
 * Returns NaN when any unrecognised token is encountered.
 *
 * Algorithm:
 *   Maintains two accumulators:
 *     `current`  – the value being assembled for the current "chunk"
 *                  (less than 1 000 at any given time once magnitudes are applied)
 *     `total`    – sum of fully processed higher-magnitude chunks
 *   When a magnitude word ("hundred", "thousand", "million") is encountered,
 *   `current` is multiplied / absorbed into `total` accordingly.
 *
 * @param {string} phrase
 * @returns {number}
 */
function wordsToNumber(phrase) {
  // ── Normalise ────────────────────────────────────────────────────────────
  const tokens = phrase
    .toLowerCase()
    .replace(/-/g, ' ')                           // "twenty-two" → "twenty two"
    .replace(/\b(and)\b/g, ' ')                   // "three hundred and four"
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return NaN;

  let total   = 0;
  let current = 0;
  let valid   = true;

  for (const token of tokens) {
    // ── Digit token ("4", "12", "300") ──────────────────────────────────
    if (/^\d+$/.test(token)) {
      current += parseInt(token, 10);
      continue;
    }

    // ── Word tokens ──────────────────────────────────────────────────────
    if (Object.prototype.hasOwnProperty.call(WORD_VALUES, token)) {
      current += WORD_VALUES[token];
      continue;
    }

    switch (token) {
      case 'hundred':
        // "three hundred" → 3 × 100 = 300
        // "a hundred" / bare "hundred" → current is 0 → treat as 1 × 100
        current = (current === 0 ? 1 : current) * 100;
        break;

      case 'thousand':
        // Absorb current into total scaled by 1 000
        // e.g. "three thousand" → current=3 → total += 3000; current = 0
        total  += (current === 0 ? 1 : current) * 1_000;
        current = 0;
        break;

      case 'million':
        total  += (current === 0 ? 1 : current) * 1_000_000;
        current = 0;
        break;

      default:
        valid = false;
        break;
    }

    if (!valid) break;
  }

  return valid ? total + current : NaN;
}

/*
 * ── Parser trace examples ────────────────────────────────────────────────────
 *
 * "forty two"
 *   forty → current=40 | two → current=42 | result: 0+42 = 42 ✓
 *
 * "three hundred forty two"
 *   three → current=3 | hundred → current=300 | forty → current=340
 *   two   → current=342 | result: 0+342 = 342 ✓
 *
 * "twelve hundred"
 *   twelve → current=12 | hundred → current=1200 | result: 1200 ✓
 *
 * "one thousand two hundred fifty six"
 *   one      → current=1   | thousand → total=1000, current=0
 *   two      → current=2   | hundred  → current=200
 *   fifty    → current=250 | six      → current=256
 *   result: 1000+256 = 1256 ✓
 *
 * "three hundred thousand"
 *   three → current=3 | hundred → current=300
 *   thousand → total=300000, current=0 | result: 300000 ✓
 *
 * "4 hundred twenty" (mixed digit + word)
 *   4 → current=4 | hundred → current=400 | twenty → current=420
 *   result: 420 ✓
 * ────────────────────────────────────────────────────────────────────────── */
