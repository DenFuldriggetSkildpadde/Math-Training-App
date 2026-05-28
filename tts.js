/**
 * tts.js — Text-to-speech wrapper (Web Speech API)
 *
 * Wraps SpeechSynthesis so the rest of the app never touches the browser API
 * directly.  All public functions degrade gracefully when the API is absent.
 *
 * Typical call sequence (app.js):
 *   await initTTS();
 *   await speak(formatForSpeech('47 × 8 = ?'));
 */

// ─────────────────────────────────────────────────────────────────────────────
// Module-level state
// ─────────────────────────────────────────────────────────────────────────────

/** @type {SpeechSynthesis|null} */
let synth = null;

/** @type {SpeechSynthesisVoice|null} Best available en-US voice. */
let selectedVoice = null;

// ─────────────────────────────────────────────────────────────────────────────
// Configuration
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULTS = {
  lang:   'en-US',
  rate:   1.0,   // 0.1–10, 1 = normal
  pitch:  1.0,   // 0–2
  volume: 1.0,   // 0–1
};

/**
 * Keywords in a voice's .name that indicate higher synthesis quality.
 * Checked in order; first match wins the bonus.
 */
const QUALITY_KEYWORDS = [
  'natural', 'premium', 'enhanced', 'neural',
  'wavenet', 'studio', 'hd', 'high-quality',
];

/**
 * Known pleasant voices by name fragment, in rough preference order.
 * Covers macOS (Samantha, Ava, Karen), Chrome (Google), Edge/Windows (Aria,
 * Jenny, Zira) and common Linux voices.
 */
const PREFERRED_NAMES = [
  // macOS / iOS
  'samantha', 'ava', 'karen', 'tessa',
  // Chrome
  'google us english', 'google uk english female',
  // Edge Neural / Windows 10+
  'aria', 'jenny', 'guy', 'jane', 'jason',
  // Windows legacy
  'zira', 'david',
];

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialises the TTS module.  Must be called (and awaited) once at app
 * startup before speak() is used.
 *
 * Handles the Chrome quirk where getVoices() returns an empty array until
 * the 'voiceschanged' event fires.
 *
 * @returns {Promise<void>}
 */
export async function initTTS() {
  if (!('speechSynthesis' in window)) return;   // API absent → stay null

  synth = window.speechSynthesis;

  try {
    await loadVoices();                          // wait for voice list
    selectedVoice = selectBestVoice(DEFAULTS.lang);
  } catch {
    // Voice loading timed out or errored — speak() will still work,
    // just without an explicitly chosen voice.
  }
}

/**
 * Returns true when the Web Speech Synthesis API is available.
 * @returns {boolean}
 */
export function isTTSSupported() {
  return synth !== null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Core speak / stop
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Speaks the given text.  Any currently-playing utterance is cancelled first.
 *
 * @param {string}  text
 * @param {Object}  [options]
 * @param {number}  [options.rate]        Speech rate (0.1–10).
 * @param {number}  [options.pitch]       Pitch (0–2).
 * @param {number}  [options.volume]      Volume (0–1).
 * @param {string}  [options.lang]        BCP-47 language tag.
 * @param {number}  [options.voiceIndex]  Index into the getVoices() list;
 *                                        overrides the auto-selected voice.
 * @returns {Promise<void>}  Resolves when speech ends (or immediately if unsupported).
 */
export function speak(text, options = {}) {
  if (!synth) return Promise.resolve();

  stopSpeaking();

  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(text);

    // ── Voice ──────────────────────────────────────────────────────────────
    if (options.voiceIndex !== undefined) {
      const voices = synth.getVoices();
      utterance.voice = voices[options.voiceIndex] ?? selectedVoice;
    } else if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    // ── Parameters ─────────────────────────────────────────────────────────
    utterance.rate   = options.rate   ?? DEFAULTS.rate;
    utterance.pitch  = options.pitch  ?? DEFAULTS.pitch;
    utterance.volume = options.volume ?? DEFAULTS.volume;
    utterance.lang   = options.lang   ?? DEFAULTS.lang;

    // ── Lifecycle events ───────────────────────────────────────────────────
    utterance.onend = () => resolve();

    utterance.onerror = (event) => {
      // 'interrupted' / 'canceled' fire when stopSpeaking() is called
      // mid-utterance — that's expected, not an error from the caller's POV.
      if (event.error === 'interrupted' || event.error === 'canceled') {
        resolve();
      } else {
        reject(new Error(`TTS error: ${event.error}`));
      }
    };

    // Chrome requires a small delay after cancel() before speak() works
    // reliably.  A 0 ms timeout yields to the event loop just enough.
    setTimeout(() => synth.speak(utterance), 0);
  });
}

/**
 * Immediately cancels any in-progress or queued utterance.
 */
export function stopSpeaking() {
  if (synth) synth.cancel();
}

/**
 * Returns true while speech is being synthesised.
 * @returns {boolean}
 */
export function isSpeaking() {
  return synth ? synth.speaking : false;
}

// ─────────────────────────────────────────────────────────────────────────────
// Voice management
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the full list of available synthesis voices.
 * Waits up to 3 s for Chrome's asynchronous voice load before resolving
 * with whatever is available.
 *
 * @returns {Promise<SpeechSynthesisVoice[]>}
 */
export function getVoices() {
  if (!synth) return Promise.resolve([]);

  const immediate = synth.getVoices();
  if (immediate.length > 0) return Promise.resolve(immediate);

  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(synth.getVoices()), 3000);

    synth.addEventListener('voiceschanged', () => {
      clearTimeout(timeout);
      resolve(synth.getVoices());
    }, { once: true });
  });
}

/**
 * Waits for voices to be available (side-effect only).
 * @returns {Promise<void>}
 */
async function loadVoices() {
  await getVoices();
}

/**
 * Returns a UI-friendly list of available voices for a settings screen.
 * @returns {{ index: number, name: string, lang: string, local: boolean }[]}
 */
export function listVoices() {
  if (!synth) return [];
  return synth.getVoices().map((v, i) => ({
    index: i,
    name:  v.name,
    lang:  v.lang,
    local: v.localService,
  }));
}

/**
 * Scores a SpeechSynthesisVoice for naturalness and language match.
 * Higher = better.
 *
 * Scoring breakdown:
 *   +200  exact BCP-47 locale match (e.g. 'en-US' === 'en-US')
 *   +80   language-only match (e.g. 'en-GB' for target 'en-US')
 *   +50   quality keyword in voice name
 *   +30   known-pleasant voice name
 *   +10   locally-stored voice (offline-capable)
 *
 * @param {SpeechSynthesisVoice} voice
 * @param {string}               targetLang  BCP-47, e.g. 'en-US'
 * @returns {number}
 */
function scoreVoice(voice, targetLang) {
  let score = 0;
  const vLang = voice.lang.toLowerCase();
  const vName = voice.name.toLowerCase();
  const tLang = targetLang.toLowerCase();
  const tBase = tLang.split('-')[0];

  // Language match
  if (vLang === tLang) score += 200;
  else if (vLang.startsWith(tBase)) score += 80;

  // Quality keywords (first match wins; avoid double-counting)
  if (QUALITY_KEYWORDS.some(kw => vName.includes(kw))) score += 50;

  // Preferred voice names
  if (PREFERRED_NAMES.some(n => vName.includes(n))) score += 30;

  // Local service → no network dependency
  if (voice.localService) score += 10;

  return score;
}

/**
 * Picks the highest-scoring voice for the given language.
 * Returns null only when no voices are available at all.
 *
 * @param {string} lang  BCP-47, e.g. 'en-US'
 * @returns {SpeechSynthesisVoice|null}
 */
function selectBestVoice(lang) {
  const voices = synth?.getVoices() ?? [];
  if (voices.length === 0) return null;

  let best = voices[0];
  let bestScore = scoreVoice(voices[0], lang);

  for (let i = 1; i < voices.length; i++) {
    const s = scoreVoice(voices[i], lang);
    if (s > bestScore) { best = voices[i]; bestScore = s; }
  }

  return best;
}

// ─────────────────────────────────────────────────────────────────────────────
// Math-aware text formatting
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Converts a maths problem string into a natural, speakable sentence.
 *
 * Transformations applied (in order):
 *   1. Large numbers with digit separators — commas stripped so TTS doesn't
 *      insert pauses mid-number.
 *   2. Unicode superscript ² → " squared"
 *   3. Operation symbols → words (×, ÷, −, +)
 *   4. "= ?" → ", equals what"
 *   5. Trailing whitespace / duplicate spaces collapsed.
 *
 * Examples:
 *   "47 × 8 = ?"       → "47 times 8, equals what"
 *   "253 ÷ 11 = ?"     → "253 divided by 11, equals what"
 *   "35² = ?"          → "35 squared, equals what"
 *   "1,024 − 512 = ?"  → "1024 minus 512, equals what"
 *
 * @param {string} problemText
 * @returns {string}
 */
export function formatForSpeech(problemText) {
  return problemText
    // Remove thousands-separator commas so "1,024" is read as "one thousand twenty-four"
    .replace(/(\d),(\d)/g, '$1$2')
    // Superscript square
    .replace(/²/g, ' squared')
    // Multiplication × (Unicode U+00D7) and plain x used as multiply
    .replace(/\s*[×x]\s*/g, ' times ')
    // Division ÷ (U+00F7)
    .replace(/\s*÷\s*/g, ' divided by ')
    // Unicode minus − (U+2212) — distinguish from hyphen
    .replace(/\s*−\s*/g, ' minus ')
    // ASCII minus / hyphen used as subtraction (only when surrounded by spaces or digits)
    .replace(/(\d)\s*-\s*(\d)/g, '$1 minus $2')
    // Addition
    .replace(/\s*\+\s*/g, ' plus ')
    // "= ?" → spoken question
    .replace(/\s*=\s*\?/g, ', equals what')
    // Collapse any double spaces introduced by the replacements above
    .replace(/\s{2,}/g, ' ')
    .trim();
}
