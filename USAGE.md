# Mental Math — Usage Guide

A voice-first mental math trainer built on the Web Speech API.  
No server, no sign-in, no install — just open a browser.

---

## Running locally

You need any static HTTP server.  Pick one you already have:

| Method | Command |
|---|---|
| Python 3 | `python3 -m http.server 8080` |
| Node / npx | `npx serve .` |
| Node / http-server | `npx http-server -p 8080` |
| VS Code | Install the *Live Server* extension, then click **Go Live** |

1. Open a terminal in the `mental-math/` folder.
2. Run your chosen command.
3. Open `http://localhost:8080` (adjust port if needed).

> **Why not just open `index.html` directly?**  
> The app uses ES modules (`type="module"`), which browsers block for
> `file://` URLs.  A local HTTP server fixes this instantly.

---

## Browser requirements

| Feature | Chrome / Edge | Firefox | Safari (iOS 15+) |
|---|---|---|---|
| Text-to-speech | ✅ | ✅ | ✅ |
| Speech recognition | ✅ | ❌ | ✅ |
| Offline (service worker) | ✅ | ✅ | ✅ |

Speech recognition requires the **SpeechRecognition API** (Chrome/Edge on
desktop and iOS Safari 15+).  On unsupported browsers everything works
except voice input — you can still type answers.

---

## Voice interaction walkthrough

1. **Start a session** — tap *Start Session* on the home screen.
2. **Hear the problem** — the app reads the problem aloud automatically
   (unless you tapped the mute button 🔊 in the top-right corner).
3. **Answer by voice** — tap 🎤 (or press **Space**) to start listening.
   Say your answer naturally:
   - Numbers: *"forty-two"*, *"one hundred twenty"*
   - Decimals: *"three point five"*
   - Negative numbers: *"minus six"* or *"negative six"*
   - Filler words like *"um"*, *"uh"*, *"the answer is"* are stripped.
4. **Hear feedback** — the app speaks *"Correct!"* or *"The answer was…"*
   and automatically advances to the next problem after a short pause.
5. **Keyboard shortcut** — press **Enter / Space** to advance manually,
   **H** to show a hint, **R** to replay the question, **M** to mute.

---

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Toggle microphone / advance |
| `Enter` | Submit typed answer / advance |
| `H` | Show / hide hint |
| `R` | Replay problem aloud |
| `M` | Toggle mute |
| `Escape` | Close panel / overlay |

---

## Difficulty levels

| Label | Effective level | Description |
|---|---|---|
| Warm Up | 2 | Small numbers, single operations |
| Practice | 5 | Moderate numbers, mixed operations |
| Challenge | 8 | Larger numbers, harder techniques |
| Adaptive | — | Adjusts automatically based on your last 10 answers |

---

## Technique of the Day

Each calendar day a different mental-math technique is highlighted.  
On the home screen you'll see the day's technique with a short description
and a **Focus** toggle.

- **Toggle ON (default):** roughly half the problems in your session use
  the daily technique, so you get deliberate repetition.
- **Toggle OFF:** session uses the source/difficulty you selected without
  any bias toward the daily technique.

The daily technique also appears as a banner at the top of the session
screen so you always know which method you're practising.

---

## Offline support

After your first visit the app caches all its files via a service worker.
Subsequent visits — including those with no network connection — load
instantly from cache.  To force a fresh download, bump `CACHE_VERSION`
in `sw.js` and reload.

---

## Technique sources

| Source | Author / System | Techniques |
|---|---|---|
| **All** | Mixed | All 15 techniques |
| **Trachtenberg** | Jakow Trachtenberg | Digit-pattern shortcuts for ×2–×12 |
| **Benjamin** | Dr. Arthur Benjamin | Squaring, left-to-right addition, division tricks |

---

## Data & privacy

All progress is stored in your browser's `localStorage` under the key
`mentalmath_progress`.  No data leaves your device.  Clearing site data
in your browser resets your progress.
