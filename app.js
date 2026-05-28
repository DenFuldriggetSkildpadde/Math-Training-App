/**
 * app.js — Main entry point and UI orchestrator
 *
 * Coordinates all modules.  No business logic lives here — this file only
 * wires up DOM event listeners and calls into the purpose-built modules.
 *
 * Screen state machine:
 *
 *   home ──[start]──► session ──[end / all answered]──► summary
 *    ▲                                                       │
 *    └─────────────────[home button]────────────────────────┘
 *    │
 *    └──[techniques]──► techniques ──[back]──► home
 */

import { generateProblem, checkAnswer, getHint } from './problems.js';
import { initTTS, speak, stopSpeaking, formatForSpeech, isTTSSupported } from './tts.js';
import { initSTT, startListening, stopListening, parseNumberFromSpeech, isSTTSupported } from './stt.js';
import { getProgress, recordAnswer, getLevelInfo, getLevelTitle, getRollingAccuracy } from './progress.js';
import {
  getExplanation,
  getTechniquesByCategory,
  searchTechniques,
  forSpeech,
} from './explanations.js';

// ─────────────────────────────────────────────────────────────────────────────
// Technique of the Day — ordered cycle of all 15 technique keys
// ─────────────────────────────────────────────────────────────────────────────

const ALL_TECHNIQUE_KEYS = [
  'benjamin_square_5', 'benjamin_multiply_11', 'benjamin_left_to_right',
  'benjamin_addition', 'benjamin_division',
  'trachtenberg_2', 'trachtenberg_3', 'trachtenberg_4', 'trachtenberg_5',
  'trachtenberg_6', 'trachtenberg_7', 'trachtenberg_8', 'trachtenberg_9',
  'trachtenberg_11', 'trachtenberg_12',
];

// ─────────────────────────────────────────────────────────────────────────────
// App-level state
// ─────────────────────────────────────────────────────────────────────────────

/** True while the speech synthesis API is actively speaking. */
let ttsActive = false;

/** Whether voice is globally muted.  Persisted in localStorage. */
let muted = false;

/** Selected problem source on the home screen.  '' = all. */
let selectedSource = '';

/** Selected difficulty preset ('2' | '5' | '8' | 'adaptive'). */
let selectedDiffPreset = '5';

/** Timer ID for the auto-advance countdown after feedback. */
let autoAdvanceTimer = null;

/** Technique key for today's featured technique. */
let dailyTechniqueKey = '';

/**
 * @typedef {Object} SessionState
 * @property {string}      source         '' | 'trachtenberg' | 'benjamin'
 * @property {string}      diffPreset     '2' | '5' | '8' | 'adaptive'
 * @property {boolean}     focusTotd      Bias 50% of problems toward the daily technique
 * @property {Object|null} currentProblem
 * @property {number}      correct
 * @property {number}      attempted
 * @property {number}      xpEarned
 * @property {number}      startTime
 * @property {boolean}     awaitingNext
 */

/** @type {SessionState|null} */
let session = null;

// ─────────────────────────────────────────────────────────────────────────────
// Initialisation
// ─────────────────────────────────────────────────────────────────────────────

async function init() {
  // Restore mute preference
  muted = localStorage.getItem('mentalmath_muted') === 'true';
  updateMuteUI();

  // Compute & display today's technique before any awaits
  dailyTechniqueKey = getDailyTechniqueKey();
  populateTotdCard();

  // Speech APIs (TTS must finish initialising before we can detect voices)
  await initTTS();
  initSTT();

  // Hide buttons for unavailable APIs
  if (!isTTSSupported()) {
    ['btn-speak-problem', 'btn-speak-problem-2', 'btn-mute', 'btn-how-speak']
      .forEach(id => { document.getElementById(id).hidden = true; });
  }
  if (!isSTTSupported()) {
    document.getElementById('btn-listen').hidden = true;
  }

  // Register service worker for offline support
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(err =>
      console.warn('SW registration failed:', err)
    );
  }

  bindHomeScreen();
  bindSessionScreen();
  bindSummaryScreen();
  bindTechniquesScreen();
  bindGlobalKeys();

  refreshProgressUI();
  showScreen('home');
}

// ─────────────────────────────────────────────────────────────────────────────
// Screen management
// ─────────────────────────────────────────────────────────────────────────────

function showScreen(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
}

// ─────────────────────────────────────────────────────────────────────────────
// Error toast
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Shows a dismissible error toast.
 * Automatically hides after autoDismissMs (pass 0 to keep it open).
 * @param {string} message
 * @param {number} [autoDismissMs=7000]
 */
function showError(message, autoDismissMs = 7000) {
  const toast = document.getElementById('error-toast');
  document.getElementById('error-message').textContent = message;
  toast.hidden = false;
  if (autoDismissMs > 0) {
    setTimeout(hideError, autoDismissMs);
  }
}

function hideError() {
  document.getElementById('error-toast').hidden = true;
}

// ─────────────────────────────────────────────────────────────────────────────
// Screen-reader live announcements
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Sends a polite announcement to the hidden aria-live region.
 * Clears first so the same message re-triggers if needed.
 */
function announceToSR(message) {
  const el = document.getElementById('sr-announce');
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = message; });
}

// ─────────────────────────────────────────────────────────────────────────────
// Mute
// ─────────────────────────────────────────────────────────────────────────────

function toggleMute() {
  muted = !muted;
  localStorage.setItem('mentalmath_muted', String(muted));
  updateMuteUI();
  if (muted) stopSpeaking();
}

function updateMuteUI() {
  const btn = document.getElementById('btn-mute');
  btn.textContent = muted ? '🔇' : '🔊';
  btn.setAttribute('aria-label',   muted ? 'Unmute voice' : 'Mute voice');
  btn.setAttribute('aria-pressed', String(muted));
  btn.classList.toggle('muted', muted);
}

// ─────────────────────────────────────────────────────────────────────────────
// Technique of the Day
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns the technique key for today, based on a deterministic day-of-year
 * calculation.  The same technique is returned for the entire calendar day.
 */
function getDailyTechniqueKey() {
  const d = new Date();
  const dayOfYear = Math.floor(
    (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
     Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000
  );
  return ALL_TECHNIQUE_KEYS[dayOfYear % ALL_TECHNIQUE_KEYS.length];
}

/** Populates the Technique of the Day card on the home screen. */
function populateTotdCard() {
  const tech = getExplanation(dailyTechniqueKey);
  if (!tech) return;
  document.getElementById('totd-name').textContent = tech.name;
  document.getElementById('totd-desc').textContent = tech.shortDescription;
}

// ─────────────────────────────────────────────────────────────────────────────
// Home screen
// ─────────────────────────────────────────────────────────────────────────────

function bindHomeScreen() {
  // Source tabs
  document.querySelectorAll('.source-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.source-tab').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      selectedSource = btn.dataset.source;
    });
  });

  // Difficulty pills
  document.querySelectorAll('.diff-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedDiffPreset = btn.dataset.diff;
    });
  });

  document.getElementById('btn-start').addEventListener('click', () =>
    startSession(selectedSource, selectedDiffPreset)
  );

  document.getElementById('btn-view-techniques').addEventListener('click', () => {
    document.getElementById('techniques-search-input').value = '';
    renderTechniques('');
    showScreen('techniques');
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Session
// ─────────────────────────────────────────────────────────────────────────────

/** Returns the numeric difficulty to use for the next problem. */
function getSessionDifficulty() {
  if (!session) return 5;
  if (session.diffPreset === 'adaptive') return getProgress().currentDifficulty;
  return parseInt(session.diffPreset, 10);
}

function startSession(source, diffPreset) {
  clearTimeout(autoAdvanceTimer);
  stopSpeaking();
  stopListening();
  setListeningUI(false);

  const focusTotd = document.getElementById('totd-toggle')?.checked ?? false;

  session = {
    source,
    diffPreset,
    focusTotd,
    currentProblem: null,
    correct:        0,
    attempted:      0,
    xpEarned:       0,
    startTime:      Date.now(),
    awaitingNext:   false,
  };

  // Reset leftover UI from previous session
  document.getElementById('how-panel').hidden    = true;
  document.getElementById('hint-box').hidden     = true;
  document.getElementById('feedback-area').hidden = true;
  document.getElementById('btn-how').setAttribute('aria-expanded', 'false');

  // TotD banner in session screen
  const banner    = document.getElementById('totd-session-banner');
  const techLabel = document.getElementById('totd-banner-name');
  const tech      = getExplanation(dailyTechniqueKey);
  if (banner) {
    if (focusTotd && tech) {
      if (techLabel) techLabel.textContent = tech.name;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  showScreen('session');
  nextProblem();
}

async function nextProblem() {
  if (!session) return;
  clearTimeout(autoAdvanceTimer);

  const diff = getSessionDifficulty();

  // Bias toward Technique of the Day: 50% of problems come from it when enabled,
  // but only if the daily technique is compatible with the selected source filter.
  let techniqueKey = session.source || undefined;
  if (session.focusTotd && dailyTechniqueKey) {
    const compatible =
      !session.source ||
      (session.source === 'trachtenberg' && dailyTechniqueKey.startsWith('trachtenberg_')) ||
      (session.source === 'benjamin'     && dailyTechniqueKey.startsWith('benjamin_'));
    if (compatible && Math.random() < 0.5) techniqueKey = dailyTechniqueKey;
  }

  let problem;
  try {
    problem = generateProblem(diff, techniqueKey);
  } catch (err) {
    console.error('Problem generation failed:', err);
    showError('Could not generate a problem — try a different source or difficulty.');
    return;
  }

  session.currentProblem = problem;
  session.awaitingNext   = false;

  // ── Update UI ──────────────────────────────────────────────────────────
  const techData = getExplanation(problem.technique);
  document.getElementById('technique-badge').textContent  = techData?.name ?? problem.technique;
  document.getElementById('difficulty-badge').textContent = `Diff ${diff}`;
  document.getElementById('problem-text').textContent     = problem.question;

  document.getElementById('feedback-area').hidden = true;
  document.getElementById('hint-box').hidden      = true;
  document.getElementById('how-panel').hidden     = true;
  document.getElementById('btn-how').setAttribute('aria-expanded', 'false');

  const input = document.getElementById('answer-input');
  input.value    = '';
  input.disabled = false;
  document.getElementById('btn-submit').disabled = false;
  input.focus();

  // ── Speak problem, then start listening ───────────────────────────────
  await safeSpeak('Get ready. ' + formatForSpeech(problem.question));

  // Guard: session may have changed while TTS was playing
  if (session?.currentProblem === problem && !session.awaitingNext && isSTTSupported()) {
    startListening(handleSpeechResult, handleSTTError);
    setListeningUI(true);
  }
}

/**
 * Speaks text if TTS is available and unmuted.
 * Always stops STT first; the caller is responsible for restarting it.
 */
async function safeSpeak(text) {
  if (muted || !isTTSSupported()) return;

  stopListening();
  setListeningUI(false);
  ttsActive = true;

  try {
    await speak(text);
  } catch {
    // Errors handled inside tts.js; nothing useful to surface here
  } finally {
    ttsActive = false;
  }
}

function setListeningUI(active) {
  document.getElementById('listening-indicator').hidden = !active;
  const btn = document.getElementById('btn-listen');
  btn.classList.toggle('listening', active);
  btn.setAttribute('aria-label',   active ? 'Stop listening' : 'Speak your answer');
  btn.setAttribute('aria-pressed', String(active));
}

/**
 * Surfaces actionable STT errors to the user via the error toast.
 * Routine operational states (no-speech, aborted) are swallowed in stt.js
 * before they ever reach this callback.
 */
function handleSTTError(err) {
  setListeningUI(false);
  const msg = err.message;
  if (msg.includes('denied') || msg.includes('not-allowed') || msg.includes('Microphone access denied')) {
    showError(
      'Microphone access denied. ' +
      'Open your browser settings, allow the microphone, then reload the page.',
      0  // keep open — user needs to act
    );
  } else if (msg.includes('Microphone not available') || msg.includes('audio-capture')) {
    showError('No microphone detected. Check your audio settings.', 6000);
  } else if (msg.includes('blocked by browser policy') || msg.includes('service-not-allowed')) {
    showError('Speech recognition is blocked by your browser or system policy.', 0);
  }
  console.warn('STT error:', msg);
}

/**
 * Called by the continuous STT loop for every final transcript.
 * Fills the answer input and auto-submits after a brief display delay.
 */
function handleSpeechResult(transcript) {
  if (!session || session.awaitingNext || ttsActive) return;

  const number = parseNumberFromSpeech(transcript);
  const input  = document.getElementById('answer-input');

  if (!isNaN(number)) {
    input.value = String(number);
  } else if (transcript.trim()) {
    input.value = transcript.trim();
  } else {
    return;
  }

  // Brief pause lets the user see their transcribed answer before it submits
  setTimeout(() => {
    if (session && !session.awaitingNext) handleSubmit();
  }, 500);
}

function bindSessionScreen() {
  document.getElementById('btn-submit').addEventListener('click', handleSubmit);

  document.getElementById('answer-input').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    if (session?.awaitingNext) nextProblem();
    else                       handleSubmit();
  });

  document.getElementById('btn-next').addEventListener('click', nextProblem);

  // Mic button: toggle listening on/off
  document.getElementById('btn-listen').addEventListener('click', () => {
    if (ttsActive) return;
    if (document.getElementById('btn-listen').classList.contains('listening')) {
      stopListening();
      setListeningUI(false);
    } else {
      startListening(handleSpeechResult, handleSTTError);
      setListeningUI(true);
    }
  });

  document.getElementById('btn-hint').addEventListener('click', showHint);
  document.getElementById('btn-speak-problem').addEventListener('click', replayProblem);
  document.getElementById('btn-speak-problem-2').addEventListener('click', replayProblem);

  document.getElementById('btn-how').addEventListener('click', () => {
    const panel = document.getElementById('how-panel');
    if (panel.hidden) showHowPanel();
    else closeHowPanel();
  });

  document.getElementById('btn-how-close').addEventListener('click', closeHowPanel);

  document.getElementById('btn-how-speak').addEventListener('click', () => {
    if (!session?.currentProblem) return;
    const tech = getExplanation(session.currentProblem.technique);
    if (tech) safeSpeak(forSpeech(tech));
  });

  document.getElementById('btn-end-session').addEventListener('click', endSession);
}

function handleSubmit() {
  if (!session || session.awaitingNext) return;

  stopListening();
  setListeningUI(false);

  const input = document.getElementById('answer-input');
  const raw   = input.value.trim();
  if (!raw) { input.focus(); return; }

  input.disabled = true;
  document.getElementById('btn-submit').disabled = true;

  const problem = session.currentProblem;
  const correct = checkAnswer(problem, raw);

  session.attempted++;
  if (correct) session.correct++;

  const { xpGained, leveledUp, state: newState } = recordAnswer(correct, problem.difficulty);
  session.xpEarned += xpGained;

  refreshProgressUI(xpGained, leveledUp);
  renderAccuracyDots(newState.recentResults);
  showFeedback(correct, problem, xpGained);
}

function showFeedback(correct, problem, xpGained) {
  session.awaitingNext = true;

  const icon = document.getElementById('feedback-icon');
  const text = document.getElementById('feedback-text');
  const sub  = document.getElementById('feedback-sub');

  if (correct) {
    icon.textContent = '✓';
    icon.className   = 'feedback-icon-correct';
    text.textContent = 'Correct!';
    text.className   = 'correct';
    sub.textContent  = xpGained > 0 ? `+${xpGained} XP` : '';
    announceToSR(`Correct! ${xpGained > 0 ? `Plus ${xpGained} XP.` : ''}`);
  } else {
    icon.textContent = '✗';
    icon.className   = 'feedback-icon-wrong';
    text.textContent = `Not quite — the answer was ${problem.answer}`;
    text.className   = 'incorrect';
    const techData  = getExplanation(problem.technique);
    sub.textContent = techData?.shortDescription ?? getHint(problem);
    announceToSR(`Incorrect. The answer was ${problem.answer}.`);
  }

  document.getElementById('feedback-area').hidden = false;
  document.getElementById('btn-next').focus();

  const speech = correct
    ? 'Correct!'
    : `Not quite. The answer was ${problem.answer}. ${getHint(problem)}`;
  safeSpeak(speech).then(scheduleAutoAdvance);
}

function scheduleAutoAdvance() {
  clearTimeout(autoAdvanceTimer);
  autoAdvanceTimer = setTimeout(() => {
    if (session?.awaitingNext) nextProblem();
  }, 2000);
}

function showHint() {
  if (!session?.currentProblem) return;
  const hint = getHint(session.currentProblem);
  document.getElementById('hint-text').textContent = hint;
  document.getElementById('hint-box').hidden = false;
  announceToSR('Hint: ' + hint);
}

function showHowPanel() {
  if (!session?.currentProblem) return;
  const tech = getExplanation(session.currentProblem.technique);
  if (!tech) return;
  document.getElementById('how-title').textContent       = tech.name;
  document.getElementById('how-explanation').textContent = tech.fullExplanation;
  document.getElementById('how-example').textContent     = '📝 ' + tech.workedExample;
  document.getElementById('how-panel').hidden            = false;
  document.getElementById('btn-how').setAttribute('aria-expanded', 'true');
}

function closeHowPanel() {
  document.getElementById('how-panel').hidden = true;
  document.getElementById('btn-how').setAttribute('aria-expanded', 'false');
}

async function replayProblem() {
  if (!session?.currentProblem || ttsActive) return;
  await safeSpeak(formatForSpeech(session.currentProblem.question));
  if (session && !session.awaitingNext && isSTTSupported()) {
    startListening(handleSpeechResult, handleSTTError);
    setListeningUI(true);
  }
}

function endSession() {
  clearTimeout(autoAdvanceTimer);
  stopSpeaking();
  stopListening();
  setListeningUI(false);
  showSummary();
}

// ─────────────────────────────────────────────────────────────────────────────
// Summary screen
// ─────────────────────────────────────────────────────────────────────────────

function showSummary() {
  const elapsed = Math.round((Date.now() - session.startTime) / 1000);
  const mins    = Math.floor(elapsed / 60);
  const secs    = elapsed % 60;
  const timeStr = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;

  const accuracy = session.attempted > 0
    ? Math.round((session.correct / session.attempted) * 100)
    : 0;

  document.getElementById('stat-correct').textContent  = session.correct;
  document.getElementById('stat-total').textContent    = session.attempted;
  document.getElementById('stat-accuracy').textContent = session.attempted > 0 ? `${accuracy}%` : '—';
  document.getElementById('stat-xp').textContent       = `+${session.xpEarned}`;
  document.getElementById('stat-time').textContent     = timeStr;
  document.getElementById('stat-streak').textContent   = getProgress().streak;

  showScreen('summary');
  safeSpeak(`Session complete. You got ${session.correct} out of ${session.attempted} correct.`);
  announceToSR(
    `Session complete. ${session.correct} of ${session.attempted} correct, ${accuracy}% accuracy.`
  );
}

function bindSummaryScreen() {
  document.getElementById('btn-home').addEventListener('click', () => {
    showScreen('home');
    refreshProgressUI();
  });
  document.getElementById('btn-retry').addEventListener('click', () => {
    if (session) startSession(session.source, session.diffPreset);
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Techniques screen
// ─────────────────────────────────────────────────────────────────────────────

function bindTechniquesScreen() {
  document.getElementById('btn-back-from-techniques').addEventListener('click', () =>
    showScreen('home')
  );

  let searchTimer;
  document.getElementById('techniques-search-input').addEventListener('input', e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => renderTechniques(e.target.value.trim()), 220);
  });
}

function renderTechniques(query = '') {
  const container = document.getElementById('techniques-content');
  container.innerHTML = '';

  if (query) {
    const results = searchTechniques(query);
    if (results.length === 0) {
      const p = Object.assign(document.createElement('p'), {
        className:   'no-results',
        textContent: 'No techniques matched. Try different keywords.',
      });
      container.appendChild(p);
    } else {
      results.forEach(tech => container.appendChild(buildTechniqueCard(tech)));
    }
  } else {
    getTechniquesByCategory().forEach(({ label, techniques }) => {
      const h3 = Object.assign(document.createElement('h3'), {
        className:   'technique-group-label',
        textContent: label,
      });
      container.appendChild(h3);
      techniques.forEach(tech => container.appendChild(buildTechniqueCard(tech)));
    });
  }
}

function buildTechniqueCard(tech) {
  const details = document.createElement('details');
  details.className = 'technique-card';

  const summary = Object.assign(document.createElement('summary'), {
    textContent: tech.name,
  });
  details.appendChild(summary);

  const body = Object.assign(document.createElement('div'), { className: 'technique-body' });

  body.appendChild(
    Object.assign(document.createElement('p'), { textContent: tech.shortDescription })
  );
  body.appendChild(
    Object.assign(document.createElement('p'), {
      className:   'technique-example',
      textContent: '📝 ' + tech.workedExample,
    })
  );

  if (isTTSSupported()) {
    const speakBtn = document.createElement('button');
    speakBtn.className   = 'btn-speak-technique';
    speakBtn.textContent = '🔉 Hear explanation';
    speakBtn.setAttribute('aria-label', `Hear explanation for ${tech.name}`);
    speakBtn.addEventListener('click', e => { e.stopPropagation(); safeSpeak(forSpeech(tech)); });
    body.appendChild(speakBtn);
  }

  details.appendChild(body);
  return details;
}

// ─────────────────────────────────────────────────────────────────────────────
// Progress UI
// ─────────────────────────────────────────────────────────────────────────────

function refreshProgressUI(xpGained = 0, leveledUp = false) {
  const prog  = getProgress();
  const info  = getLevelInfo(prog.xp);
  const title = getLevelTitle(info.level);

  // Header badges
  document.getElementById('level-num').textContent        = info.level;
  document.getElementById('level-title-text').textContent = title;
  document.getElementById('streak-value').textContent     = prog.streak;

  // XP bar
  const pct = Math.round(info.progress * 100);
  document.getElementById('xp-bar').style.width = `${pct}%`;
  document.getElementById('xp-bar-container').setAttribute('aria-valuenow', pct);
  document.getElementById('xp-bar-container').setAttribute(
    'aria-label', `XP progress: ${pct}% of current level`
  );

  const xpInLevel = prog.xp - info.xpForLevel;
  const xpNeeded  = info.xpForNext === Infinity ? '∞' : (info.xpForNext - info.xpForLevel);
  document.getElementById('xp-label').textContent = `${xpInLevel} / ${xpNeeded} XP`;

  // Home quick stats
  document.getElementById('qs-level').textContent  = info.level;
  document.getElementById('qs-streak').textContent = prog.streak;
  document.getElementById('qs-total').textContent  = prog.totalAttempted;
  const acc = getRollingAccuracy();
  document.getElementById('qs-accuracy').textContent =
    acc !== null ? `${Math.round(acc * 100)}%` : '—';

  // Animations and level-up overlay
  if (xpGained > 0) animateXPGain(xpGained);
  if (leveledUp)    setTimeout(() => showLevelUpOverlay(info.level, title), 300);
}

function animateXPGain(amount) {
  const float = Object.assign(document.createElement('span'), {
    className:   'xp-float',
    textContent: `+${amount} XP`,
  });
  document.getElementById('xp-section').appendChild(float);
  float.addEventListener('animationend', () => float.remove(), { once: true });
}

function renderAccuracyDots(recentResults) {
  const container = document.getElementById('accuracy-dots');
  container.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const dot = document.createElement('span');
    dot.className = 'accuracy-dot';
    dot.setAttribute('aria-hidden', 'true');
    dot.classList.add(
      i < recentResults.length ? (recentResults[i] ? 'correct' : 'wrong') : 'empty'
    );
    container.appendChild(dot);
  }
  if (recentResults.length > 0) {
    const c = recentResults.filter(Boolean).length;
    container.setAttribute(
      'aria-label',
      `Last ${recentResults.length} answers: ${c} correct, ${recentResults.length - c} wrong`
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Level-up overlay
// ─────────────────────────────────────────────────────────────────────────────

function showLevelUpOverlay(level, title) {
  document.getElementById('levelup-level').textContent = `Level ${level}`;
  document.getElementById('levelup-rank').textContent  = title;
  document.getElementById('levelup-overlay').hidden    = false;
  document.getElementById('btn-levelup-close').focus();
  safeSpeak(`Level up! You are now level ${level}: ${title}.`);
  announceToSR(`Level up! You reached level ${level}, ${title}.`);
}

// ─────────────────────────────────────────────────────────────────────────────
// Global keyboard shortcuts
// ─────────────────────────────────────────────────────────────────────────────

function bindGlobalKeys() {
  document.getElementById('btn-levelup-close').addEventListener('click', () => {
    document.getElementById('levelup-overlay').hidden = true;
  });
  document.getElementById('btn-mute').addEventListener('click', toggleMute);
  document.getElementById('btn-error-close').addEventListener('click', hideError);

  document.addEventListener('keydown', e => {
    // Let normal interactive elements handle their own keys
    if (e.target.matches('button, input, textarea, select, [contenteditable]')) return;

    switch (e.key) {
      case 'm': case 'M':
        toggleMute();
        break;

      case 'h': case 'H':
        if (session && !session.awaitingNext) showHint();
        break;

      case 'r': case 'R':
        if (session) replayProblem();
        break;

      case 'Escape': {
        const toast   = document.getElementById('error-toast');
        const overlay = document.getElementById('levelup-overlay');
        const panel   = document.getElementById('how-panel');
        const hint    = document.getElementById('hint-box');
        if (!toast.hidden)        hideError();
        else if (!overlay.hidden) overlay.hidden = true;
        else if (!panel.hidden)   closeHowPanel();
        else if (!hint.hidden)    hint.hidden = true;
        break;
      }

      case ' ':
        e.preventDefault();
        if (session?.awaitingNext) nextProblem();
        else if (session && isSTTSupported()) document.getElementById('btn-listen').click();
        break;

      case 'Enter':
        if (session?.awaitingNext) nextProblem();
        break;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Bootstrap
// ─────────────────────────────────────────────────────────────────────────────

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
