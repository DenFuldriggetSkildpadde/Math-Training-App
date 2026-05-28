/**
 * progress.js — XP, level, daily streak, and adaptive difficulty
 *
 * All state lives in localStorage under STORAGE_KEY.
 * Callers read via getProgress() and write via recordAnswer() / resetProgress().
 * No DOM access — pure data module.
 *
 * State shape: ProgressState (see typedef below)
 */

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'mentalmath_progress';

/** XP gained per correct answer = XP_PER_DIFFICULTY × difficulty (1–10). */
const XP_PER_DIFFICULTY = 10;

/**
 * XP needed to reach each level.
 * Index i → level i+1.  e.g. LEVEL_THRESHOLDS[1] = 100 means 100 XP = level 2.
 *
 * Growth after level 3 is roughly exponential (~1.5–1.6× per step).
 */
const LEVEL_THRESHOLDS = [
  0,      // level  1
  100,    // level  2
  250,    // level  3
  500,    // level  4
  900,    // level  5
  1_500,  // level  6
  2_500,  // level  7
  4_000,  // level  8
  6_500,  // level  9
  10_000, // level 10
  15_000, // level 11
  22_000, // level 12  (max)
];

const MAX_LEVEL = LEVEL_THRESHOLDS.length; // 12

/**
 * Title for each level (index 0 = level 1).
 * Themed around the arc from "Novice counting" to "Human Computer".
 */
const LEVEL_TITLES = [
  'Novice',         //  1
  'Apprentice',     //  2
  'Calculator',     //  3
  'Arithmetician',  //  4
  'Mental Athlete', //  5
  'Speed Demon',    //  6
  'Number Ninja',   //  7
  'Prodigy',        //  8
  'Mathemagician',  //  9
  'Human Computer', // 10
  'Lightning Brain',// 11
  'Grand Master',   // 12
];

// ── Adaptive difficulty ───────────────────────────────────────────────────────

const ACCURACY_WINDOW     = 10;   // rolling window size
const ACCURACY_UP_THRESH  = 0.80; // > 80 % accuracy → harder
const ACCURACY_DOWN_THRESH= 0.50; // < 50 % accuracy → easier
const MIN_DIFFICULTY      = 1;
const MAX_DIFFICULTY      = 10;
const DEFAULT_DIFFICULTY  = 3;    // starting difficulty for new users

// ─────────────────────────────────────────────────────────────────────────────
// State shape
// ─────────────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} ProgressState
 * @property {number}      xp                Total XP earned (never decreases)
 * @property {number}      level             Current level (1–MAX_LEVEL)
 * @property {number}      streak            Consecutive days played
 * @property {number}      bestStreak        All-time highest streak
 * @property {number}      totalCorrect      All-time correct answers
 * @property {number}      totalAttempted    All-time answers attempted
 * @property {string|null} lastPlayedDate    'YYYY-MM-DD' of last recorded answer, or null
 * @property {number}      currentDifficulty Adaptive difficulty level (1–10)
 * @property {boolean[]}   recentResults     Sliding window of last ≤ACCURACY_WINDOW answers
 */

/** Returns a zeroed-out state for a brand-new user. */
function defaultState() {
  return {
    xp:                0,
    level:             1,
    streak:            0,
    bestStreak:        0,
    totalCorrect:      0,
    totalAttempted:    0,
    lastPlayedDate:    null,
    currentDifficulty: DEFAULT_DIFFICULTY,
    recentResults:     [],
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Persistence
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Loads and returns state from localStorage.
 * Falls back to defaultState() on missing / corrupt data.
 * Merges with defaults so new fields added in later versions are populated.
 */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

/**
 * Persists state to localStorage.
 * Silently swallows errors (private-browsing quota limits, etc.).
 */
function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* storage unavailable */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// Date utilities
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the local calendar date as 'YYYY-MM-DD'.
 * Uses local time so midnight rollovers match what the user sees on a clock.
 */
function todayString() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}

/**
 * Returns the number of whole calendar days from aStr to bStr.
 * Parses as UTC components to avoid DST ±1-hour edge cases.
 * @param {string} aStr  'YYYY-MM-DD'
 * @param {string} bStr  'YYYY-MM-DD'
 * @returns {number}  positive when bStr is later than aStr
 */
function daysBetween(aStr, bStr) {
  const toUTC = str => {
    const [y, m, d] = str.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUTC(bStr) - toUTC(aStr)) / 86_400_000);
}

// ─────────────────────────────────────────────────────────────────────────────
// Level logic
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns level information for a given XP total.
 *
 * @param {number} xp
 * @returns {{
 *   level:       number,   1-based, capped at MAX_LEVEL
 *   xpForLevel:  number,   XP at which this level started
 *   xpForNext:   number,   XP needed for next level (Infinity at max)
 *   progress:    number,   0–1 fraction through current level (1 at max level)
 * }}
 */
export function getLevelInfo(xp) {
  // Find the highest threshold index whose value is ≤ xp
  let idx = 0;
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_THRESHOLDS[i]) { idx = i; break; }
  }

  const level      = idx + 1;
  const xpForLevel = LEVEL_THRESHOLDS[idx];
  const xpForNext  = level >= MAX_LEVEL ? Infinity : LEVEL_THRESHOLDS[idx + 1];
  const progress   = xpForNext === Infinity
    ? 1
    : (xp - xpForLevel) / (xpForNext - xpForLevel);

  return { level, xpForLevel, xpForNext, progress };
}

/**
 * Returns the display title for a level number (1-based).
 * Clamps to the last title for any level beyond MAX_LEVEL.
 * @param {number} level
 * @returns {string}
 */
export function getLevelTitle(level) {
  const idx = Math.max(0, Math.min(LEVEL_TITLES.length - 1, level - 1));
  return LEVEL_TITLES[idx];
}

// ─────────────────────────────────────────────────────────────────────────────
// Streak logic
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Updates streak and bestStreak in-place based on the calendar gap since
 * the last recorded answer.  Safe to call on every answer — only advances
 * the streak once per calendar day.
 *
 * @param {ProgressState} state  mutated in place
 * @param {string}        today  'YYYY-MM-DD'
 */
function applyStreakUpdate(state, today) {
  if (!state.lastPlayedDate) {
    // First answer ever
    state.streak = 1;
  } else if (state.lastPlayedDate === today) {
    // Already counted today; do nothing
    return;
  } else {
    const gap = daysBetween(state.lastPlayedDate, today);
    // gap === 1 → played yesterday → extend streak
    // gap  > 1 → missed at least one day → reset to 1
    state.streak = gap === 1 ? state.streak + 1 : 1;
  }
  if (state.streak > state.bestStreak) {
    state.bestStreak = state.streak;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Adaptive difficulty
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Pushes one result into the rolling window and adjusts currentDifficulty
 * if the full window has been filled and a threshold has been crossed.
 *
 * The window is cleared after every adjustment so the next evaluation
 * requires a fresh ACCURACY_WINDOW answers — preventing rapid oscillation.
 *
 * @param {ProgressState} state    mutated in place
 * @param {boolean}       correct
 * @returns {'up'|'down'|null}   direction of difficulty change, or null
 */
function applyAdaptiveDifficulty(state, correct) {
  state.recentResults.push(correct);

  if (state.recentResults.length > ACCURACY_WINDOW) {
    state.recentResults.shift();
  }

  // Wait for a full window before evaluating
  if (state.recentResults.length < ACCURACY_WINDOW) return null;

  const hits     = state.recentResults.filter(Boolean).length;
  const accuracy = hits / ACCURACY_WINDOW;

  if (accuracy > ACCURACY_UP_THRESH && state.currentDifficulty < MAX_DIFFICULTY) {
    state.currentDifficulty = Math.min(MAX_DIFFICULTY, state.currentDifficulty + 1);
    state.recentResults = [];
    return 'up';
  }

  if (accuracy < ACCURACY_DOWN_THRESH && state.currentDifficulty > MIN_DIFFICULTY) {
    state.currentDifficulty = Math.max(MIN_DIFFICULTY, state.currentDifficulty - 1);
    state.recentResults = [];
    return 'down';
  }

  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns a deep-enough copy of the current progress state.
 * The recentResults array is cloned so callers cannot mutate stored state.
 * @returns {ProgressState}
 */
export function getProgress() {
  const s = loadState();
  return { ...s, recentResults: [...s.recentResults] };
}

/**
 * Records the outcome of a single answered problem and updates all metrics.
 *
 * XP gained = 10 × difficulty when correct, 0 when wrong.
 * Streak advances at most once per calendar day.
 * Adaptive difficulty adjusts after every full ACCURACY_WINDOW-answer window.
 *
 * @param {boolean} correct    True if the user's answer matched the problem answer.
 * @param {number}  difficulty The problem's difficulty level (1–10).
 * @returns {{
 *   state:             ProgressState,
 *   xpGained:          number,
 *   leveledUp:         boolean,
 *   difficultyChanged: 'up'|'down'|null,
 * }}
 */
export function recordAnswer(correct, difficulty) {
  const state = loadState();
  const today = todayString();

  // ── 1. Streak (advances at most once per calendar day) ────────────────
  applyStreakUpdate(state, today);
  state.lastPlayedDate = today;

  // ── 2. Counters & XP ─────────────────────────────────────────────────
  state.totalAttempted++;
  const xpGained = correct ? XP_PER_DIFFICULTY * Math.round(difficulty) : 0;
  if (correct) {
    state.totalCorrect++;
    state.xp += xpGained;
  }

  // ── 3. Level ──────────────────────────────────────────────────────────
  const oldLevel = state.level;
  state.level    = getLevelInfo(state.xp).level;
  const leveledUp = state.level > oldLevel;

  // ── 4. Adaptive difficulty ────────────────────────────────────────────
  const difficultyChanged = applyAdaptiveDifficulty(state, correct);

  saveState(state);

  return {
    state:             { ...state, recentResults: [...state.recentResults] },
    xpGained,
    leveledUp,
    difficultyChanged,
  };
}

/**
 * Clears all stored progress and returns a fresh default state.
 * @returns {ProgressState}
 */
export function resetProgress() {
  const fresh = defaultState();
  saveState(fresh);
  return { ...fresh };
}

// ─────────────────────────────────────────────────────────────────────────────
// Supplemental helpers (used by app.js for rendering)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the current rolling accuracy as a fraction 0–1, or null if
 * no answers have been recorded in the current window.
 * @returns {number|null}
 */
export function getRollingAccuracy() {
  const { recentResults } = loadState();
  if (recentResults.length === 0) return null;
  return recentResults.filter(Boolean).length / recentResults.length;
}

/**
 * Returns a snapshot of the adaptive difficulty system for UI display
 * (e.g. a progress-to-next-adjustment indicator).
 * @returns {{
 *   currentDifficulty: number,
 *   answersInWindow:   number,
 *   windowSize:        number,
 *   accuracy:          number|null,
 * }}
 */
export function getDifficultyInfo() {
  const { currentDifficulty, recentResults } = loadState();
  return {
    currentDifficulty,
    answersInWindow: recentResults.length,
    windowSize:      ACCURACY_WINDOW,
    accuracy:        recentResults.length > 0
      ? recentResults.filter(Boolean).length / recentResults.length
      : null,
  };
}

/**
 * Replays an array of session results, calling recordAnswer() for each entry.
 * Useful for batch imports or replaying history.
 *
 * @param {Array<{ correct: boolean, difficulty: number }>} results
 * @returns {ProgressState}  Final state after applying all results.
 */
export function recordSession(results) {
  let last;
  for (const { correct, difficulty } of results) {
    last = recordAnswer(correct, difficulty);
  }
  return last?.state ?? getProgress();
}
