![HR60 — One Minute. One Heart. One Metric.](assets/hr60-banner-clean.png)

# 1-Minute Recovery

Desktop app (Electron) for the **DEV Presage SmartSpectra SDK Challenge — Round Two**.

The webcam reads your pulse during moderate-to-vigorous exercise (for example, 2 minutes of indoor rowing, treadmill, or indoor bike) and keeps measuring for 60 seconds after you stop. At the end, the app shows the heart-rate drop in the first minute, next to the educational reference from the Memento Mori episode about heart-rate recovery.

> **Information/education only.** This is not a diagnosis or medical advice. Interpret the result with your cardiologist and never change or stop medication on your own.

## How it was built

This app was built by **two AIs and one person**: Eduardo Farias, with the help of the AI assistants Bossa (Muse) and a second AI agent.

The knowledge behind it did not come from the AIs — it came from Eduardo's lived experience: he had a heart attack, has 3 stents, and now runs marathons. It was that knowledge, acquired long before AI, that gave rise to the tool: a way to monitor ourselves with what we have closest to us — the camera of the computer or the phone we already carry with us.

The AIs were the tools. The idea, the story, and the real test are human.

## What it does

1. **Consent** — explains camera use, local processing, no recording/storage, and no diagnosis. The camera only turns on after you accept. Here you also choose your **profile** (sedentary / cardiac patient / athlete), stored only on this computer: it only changes the text and the suggested exercise pace — never thresholds or personalized medical advice.
2. **Exercise** — live pulse (large number), HRV (RMSSD), curve chart, and timer, during moderate-to-vigorous exercise.
3. **Recovery** — 60-second countdown, with the pulse continuing to be measured.
4. **Result (HR60 Recovery Performance Card)** — peak pulse, pulse at 60 s, and the drop in the 1st minute **in bpm and in % of peak pulse** (drop ÷ peak × 100, only the arithmetic description of what was measured, not a health score), comparison bars, consistency journey (no clinical classification or competition), local evolution chart (`localStorage`, real tests only, with a **Clear history** button), the study reference (a drop ≤ 12 bpm associated with double the risk of death), and the safety warning.
5. **Upload recorded video** — an alternative to live mode, for those who train without a computer nearby (see the section below).

## Upload recorded video

Record your workout on your phone (rowing, treadmill, or indoor bike) and analyze it later on your PC:

1. **Record:** film your face during moderate-to-vigorous effort and keep filming for 1 minute standing still, facing the camera, after stopping. The video needs at least 60 seconds of recovery.
2. **Accept consent** on the home screen and choose **"I accept — upload recorded video"**.
3. **Choose the video** (mp4, mov, webm, mkv — or use the sample video included in `videosTeste/exemplo-recuperacao-63s.mp4`, marking `00:00 → 01:02`).
4. **Mark the recovery window:** set **Recovery start** (when you stopped the effort) and **Recovery end** (at least 60 s later).
5. **Analyze:** tap **"Analyze selected recovery"**. The app extracts the selected clip and measures the pulse with the SmartSpectra SDK, showing the result (peak, pulse at 60 s, drop in bpm and in %).

**How it works under the hood:** when `ffmpeg` and `ffprobe` are available on the system, the main process (`scripts/analyze-file.js`) automatically detects the phone's rotation (`90°`/`270°`), frames the video in `640×640` with margin (avoiding framing errors in face close-ups and indoor rowing), and sends RGBA frames at an exact pace of **30.00 fps** via `process.hrtime.bigint()` with Unix epoch timestamps in microseconds directly to the SmartSpectra SDK (`useCustomInput()` + `sendFrame()`, `cardioMetrics`), supporting `.mp4`, `.mov` (H.264/HEVC), `.webm`, and `.mkv`. Then, `src/recovery-rppg.js` combines the `arterialPressureTrace` and the reliable `pulseRate` anchors from SmartSpectra with POS/CHROM chromatic extraction (immune to lighting flicker and to the 1 Hz H.264 keyframe pulse) and sub-harmonic-aware symmetric spectral tracking (`f/2`), automatically removing initial slowdown seconds and final seconds when touching the phone to end the recording. If `ffmpeg` is not installed, the app automatically uses the `<canvas>.captureStream(30)` fallback in the renderer.

**Honest limit and quality gate:** the SmartSpectra SDK needs to confirm a valid face in the video, and the signal needs to reach a minimum signal-to-noise ratio and physiological consistency. If the video has intense specular reflection from sweat/direct light, strong lamp flicker, or excessive movement, the app **refuses to show a result** instead of presenting wrong numbers. The video stays only on this computer and is not sent anywhere.

**Medical clearance only:** every exercise here requires validation by a medical professional — see the warning on the exercise screen and in the FAQ.

## Requirements

- Node.js 20 LTS (or higher)
- `ffmpeg` and `ffprobe` in the `PATH` (recommended for video upload in any format/rotation; e.g.: `winget install Gyan.FFmpeg` on Windows, `brew install ffmpeg` on macOS, `apt install ffmpeg` on Linux)
- A SmartSpectra API key (see below) — **not needed to test in SIMULATION mode**
- Webcam (only for live mode)

## Installation

```bash
npm install
```

This downloads the `@smartspectra/node-sdk` SDK and the native runtimes (a few hundred MB, that's normal).

## Getting the API key

1. Create an account at <https://physiology.presagetech.com>
2. Challenge code (2 free months of SmartSpectra Premium, redeem by **2027-01-04**): `PRESAGEDEV26`
3. Copy the example file and fill in the key:

```bash
cp .env.example .env
# edit .env: SMARTSPECTRA_API_KEY=...
```

The key lives in `.env`, is read by the main process, and is **never** embedded in the code or sent to the repository (`.gitignore` covers `.env`).

## Run

```bash
npm start        # same as npm run dev
```

- **With a key in `.env`:** real mode, with the camera.
- **Without a key, or with `DEMO_MODE=1` in `.env`:** **SIMULATION** mode — a plausible pulse curve (rises during exercise, falls during recovery) to test the full flow and record the demo video. The interface always shows the `SIMULAÇÃO` badge.

There is no toggle button in the interface: the mode is decided by `.env`, so the demonstration is unambiguous. To record the demo video, leave `DEMO_MODE=1`.

## Smoke test (no window, no key, no camera)

```bash
npm run smoke
```

It checks the simulated curve, the syntax of the files, the scripts, and the generation of the renderer bundle.

## Consent and data handling (for the DEV submission)

- **What is collected:** webcam images (live mode) or the recorded video the user chooses to upload (upload mode), processed locally by the SmartSpectra SDK to extract pulse, arterial trace, and HRV. No video or image is recorded, sent, or stored. The uploaded video stays only on this computer as a temporary local URL and is discarded when leaving the screen.
- **Local storage only:** the chosen profile (`recuperacao:perfil`) and the numeric summary of completed real tests (`recuperacao:historico`: peak, pulse at 60 s, drop, and date, for the evolution chart) are stored exclusively in this computer's `localStorage` — they are never sent to external servers and can be deleted at any time with the **Clear history** button.
- **Consent:** the camera or video analysis only starts after the user explicitly accepts on the consent screen. You can stop at any time.
- **Purpose:** only to show heart-rate recovery as educational information.
- **What it does NOT do:** it does not diagnose, treat, or make health decisions, and does not monitor anyone without consent.
- **Safety:** the result must be interpreted with a cardiologist; never change or stop medication on your own.

## Next steps (after the challenge)

1. **Import the workout from the watch** (Garmin, Coros, Amazfit/Zepp) and compare the watch pulse with the camera pulse.
2. **Connect the watch live**, with the user's authorization, one connection per brand.
3. **Compare camera and watch** side by side.
4. **History and evolution** of the measurements.
5. **Summary for the cardiologist** (Medicine 3.0).
6. **Web version** — the app running in the browser, without installing anything, hosted for free (GitHub Pages, Netlify, or Vercel), adapted to Presage's browser SDK, with the API key protected by a server, never exposed in the browser. This is after the challenge — the desktop version remains the main one for the submission.

## Challenge deadline

Submissions until **December 27, 2026, 11:59 PM PST** (December 28, 04:59 AM BRT). Winners announced on January 14, 2027.

## Structure

```
main.js                 main process (window, IPC, key from .env)
preload.js              SDK bridge + own bridge (contextBridge)
index.html / styles.css interface in pt-BR
src/renderer.js         flow logic, UI, and live SDK integration
src/recovery-rppg.js    SmartSpectra + POS/CHROM spectral fusion (pure JS)
src/demo-pulse.js       pulse simulator (SIMULATION mode)
scripts/analyze-file.js native ffmpeg + SmartSpectra useCustomInput() pipeline
scripts/smoke-test.js   headless smoke test
```

## License

MIT
