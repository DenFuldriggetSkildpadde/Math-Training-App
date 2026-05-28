# Mental Math — Architecture

A single-page mental math practice app built with plain HTML, CSS, and vanilla JavaScript (ES modules, no build step required).

---

## File layout

```
mental-math/
├── index.html        HTML shell — screens, buttons, ARIA landmarks
├── style.css         All visual design; dark theme with CSS custom properties
├── app.js            Entry point; screen state machine and UI wiring
├── problems.js       Problem generation and answer validation
├── tts.js            Text-to-speech wrapper (Web Speech API)
├── stt.js            Speech recognition wrapper (Web Speech API)
├── progress.js       XP / level / streak tracking; persisted to localStorage
└── explanations.js   Static mental math technique content
```

---

## Module responsibilities

### `index.html`
Defines four screens inside a single `#app` container. Only the `.active` screen is displayed (toggled by `app.js`). All interactive elements carry stable `id` attributes so `app.js` can find them without traversing the DOM tree.

Screens:
- **home** — category + difficulty picker
- **session** — problem display, answer input, hint/speak/listen controls
- **summary** — session stats after finishing
- **techniques** — expandable cards for each mental math strategy

### `style.css`
Dark-theme design built with CSS custom properties (`--color-*`, `--radius-*`). No external fonts or icon libraries. Responsive up to the 480 px container max-width. Screen transitions use `display: flex` toggled by `.active`; entrance uses a short `fade-in` keyframe.

### `app.js`
Orchestrator only — no business logic. Imports from all other modules and wires them together:

1. Calls `initTTS()` / `initSTT()` on load.
2. Manages the screen state machine (`showScreen(name)`).
3. Starts a `SessionState` object when the user picks a category.
4. Delegates problem generation to `problems.js`, answer recording to `progress.js`, speech I/O to `tts.js` / `stt.js`, and technique copy to `explanations.js`.
5. Rebuilds the header progress UI after every answer via `refreshProgressUI()`.

### `problems.js`
Pure functions, no DOM access.

- `generateProblem(type, difficulty)` — returns a `Problem` object `{ question, answer, type, difficulty, hint, technique }`.  Pass `type = 'mixed'` to pick randomly.
- `checkAnswer(problem, userAnswer)` — returns boolean; handles string input and floating-point rounding.
- `getHint(problem)` — returns the hint embedded at generation time.
- `getProblemTypes()` / `getDifficultyLevels()` — utility lists for UI builders.

Number ranges are defined in the `RANGES` constant, keyed by `[type][difficulty]`. Division problems always produce integer quotients (quotient and divisor are picked first; the dividend is derived).

### `tts.js`
Wraps `window.speechSynthesis`:

- `initTTS()` — async; waits for voices to load (Chrome fires them asynchronously).
- `speak(text, options)` — cancels any in-progress utterance, returns a Promise that resolves when done.
- `stopSpeaking()` — immediate cancel.
- `formatForSpeech(text)` — converts maths symbols to spoken words before passing to the API.
- `isTTSSupported()` — capability check; used to hide the speak button when unavailable.

### `stt.js`
Wraps `window.SpeechRecognition` / `window.webkitSpeechRecognition`:

- `initSTT()` — sets recognition options; attaches internal event handlers.
- `startListening()` — returns a Promise that resolves with the raw transcript string.
- `stopListening()` — aborts early; the promise still resolves with whatever was captured.
- `parseNumberFromSpeech(transcript)` — converts spoken text ("forty seven") or digit strings ("47") to a number. Returns `NaN` on failure.
- `isSTTSupported()` — capability check; used to hide the mic button when unavailable.

### `progress.js`
State lives in `localStorage` under the key `mentalmath_progress`. All reads go through `loadState()` (which returns a safe default on missing/corrupt data); all writes go through `saveState()`.

- `recordAnswer(correct, difficulty)` — increments counters, awards XP, updates streak, detects level-ups.
- `getProgress()` — returns a copy of the current state.
- `getLevelInfo(xp)` — derives `{ level, xpForLevel, xpForNext, progress }` from the `LEVEL_THRESHOLDS` array.
- `getLevelTitle(level)` — human-readable label (Beginner → Master).
- `resetProgress()` — wipes localStorage and returns a fresh default state.

XP per correct answer: easy = 5, medium = 10, hard = 20. Streaks break on a wrong answer.

### `explanations.js`
Static content only — no DOM access, no side effects.

- `TECHNIQUES` — map of all technique objects, each with `{ key, title, types, summary, body, examples }`.
- `getTechnique(key)` — single lookup.
- `getTechniquesForType(type)` — filters by applicable problem type.
- `getTechniqueSummary(key)` — one-sentence form used in post-answer feedback.
- `getTechniquesByCategory()` — ordered category groups for the Techniques screen.

---

## Data flow (session lifecycle)

```
user picks category + difficulty
        │
        ▼
  app.js: startSession()
        │  generates first problem via problems.js
        ▼
  session screen rendered
        │
        │◄── user types or speaks an answer
        │         stt.js → parseNumberFromSpeech()
        ▼
  app.js: handleSubmit()
        ├── problems.js: checkAnswer()
        ├── progress.js: recordAnswer()  → updates localStorage
        └── app.js: showFeedback()
                    refreshProgressUI()
                    explanations.js: getTechniqueSummary()
        │
        │◄── user taps Next
        ▼
  nextProblem()  (loops) or endSession() → summary screen
```

---

## Browser requirements

- ES modules (`<script type="module">`) — all modern browsers, no IE.
- `SpeechSynthesis` — all modern browsers except Firefox on Android.
- `SpeechRecognition` — Chrome/Edge; Firefox and Safari have partial support. The app degrades gracefully when unavailable (buttons hidden by `hideUnsupportedButtons()`).
- `localStorage` — universally available.

No build step, no bundler, no dependencies. Open `index.html` directly in a browser or serve with any static file server.
