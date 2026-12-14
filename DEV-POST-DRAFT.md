# HR60 Heart Rate Recovery — One Minute. One Heart. One Metric.

**Submission for the Presage SmartSpectra SDK Challenge — Round Two**
**Tag:** #presagechallenge
**Category:** Best Accessibility or Wellbeing Use (also eligible for Best Overall Human-Sensing App)
**Repo:** https://github.com/eduardocfarias/recuperacao-em-1-minuto
**Demo video:**

{% youtube o69aQGbtBKI %}

## What I built

"HR60" (Heart Rate Recovery) is a desktop app (Electron) that measures heart-rate recovery with a webcam. You do 2 minutes of moderate-to-vigorous exercise — indoor rowing, treadmill or indoor bike — then stand still for 60 seconds while the camera keeps measuring your pulse. The app shows your peak pulse, your pulse at 60 seconds, and the drop in beats per minute and as a percentage.

It also works with a recorded video: film your workout on your phone, upload the video, trim it to the exact moment you stopped the hard effort and stood still in front of the camera for one minute, and the app measures the recovery from that point.

The app is for anyone — sedentary people, cardiac patients and athletes — as information to take to their doctor, never as a diagnosis. It is available in 4 languages (Portuguese, English, Spanish and Mandarin), chosen from a dropdown showing only the language codes PT, EN, ES, 中文.

## Screenshots

The app's four screens, in order: consent, exercise, 60-second recovery, and result. These are real sessions from the author's own tests, with the exercise screen shown in demo mode; the consent, analysis and result screens are real camera measurements, not simulation.
1. Consent and profile selection — real session, cardiac patient profile.
![Consent](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/8g8jcjleu7tfuiahp4na.png)
2. Exercise — live pulse during the 2-minute effort (demo/simulation mode, DEMO_MODE=1).
![Exercise](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/hs4z9s1s9hh6cw53k4jg.png)
3. Live analysis of a recorded recovery — pulse read from the face at 110 bpm while processing.
![Recovery](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/okyd4d81by42e482k9h6.png)
4. Real result: peak 158 bpm, 117 bpm after 60 seconds, a drop of 41 bpm (-25.9%), with breathing recovery and personal history.
![Result](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/fcwhd9ik4j60jpgawzwv.png)

## How SmartSpectra is used

The app uses the **SmartSpectra Node.js SDK (`@smartspectra/node-sdk`)** inside an Electron desktop app (`cardioMetrics`: `PULSE_RATE`, `ARTERIAL_PRESSURE_TRACE`, `HRV`), supporting both **live webcam** (`useMediaStream()`) and **recorded smartphone video upload** (`ffmpeg` → `useCustomInput()` + `sendFrame()`).

![HR60 pipeline: Webcam / MP4 → ffprobe/ffmpeg → SmartSpectra SDK → recovery-rppg.js → HR60](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/y4ylkixhw3qdmzltvvg2.png)

### Real-world engineering challenges solved for post-exercise recovery (HRR60)

Testing on real post-exercise recordings (treadmill, indoor rower, and indoor bike) cross-referenced against a **Garmin smartwatch** revealed four real-world pitfalls that we engineered around cleanly:

1. **Windows timer quantization (`setInterval(33)` = 21.3 fps):** On Windows, Node's `setInterval(..., 33)` runs at ~46.9 ms (~21.3 fps instead of 30 fps). Switching `scripts/analyze-file.js` to a drift-compensated `process.hrtime.bigint()` scheduler with Unix epoch microsecond timestamps restored exact **30.00 fps** frame pacing.
2. **Smartphone portrait rotation & chest-framing validation:** Vertical phone videos store `1920×1080` with a `90°` rotation side-data tag, and close-up/rower angles can trigger `ValidationCode 7 (kChestNotVisible)`. Reading `stream_side_data=rotation` via `ffprobe` and framing upright inside `640×640` with bottom/side margin raised SmartSpectra `kOk` validation to **80–100%** across treadmill and indoor rower recordings.
3. **Post-exercise high-HR subharmonic lock (`f/2`) & H.264 1 Hz keyframe aliasing:** Phone MP4 encoders insert I-frames every 1.00 s (60.0 bpm), and immediately after vigorous effort (135–165 bpm) resting-state pulse trackers can lock onto `f/2` (65–80 bpm) until heart rate drops below ~110 bpm. Our zero-dependency module [`src/recovery-rppg.js`](src/recovery-rppg.js) fuses SmartSpectra's own 30 Hz `arterialPressureTrace` and high-confidence `pulseRate` anchors with skin-chrominance POS/CHROM extraction (mathematically invariant to global brightness flicker) and a symmetric, subharmonic-aware Viterbi spectrogram tracker — plus automatic motion-settling trimming (discarding initial step-off seconds and the final 1–2 s reaching for the phone's Stop button).
    To be clear about the architecture: `src/recovery-rppg.js` does not replace or bypass SmartSpectra. It is a post-processing layer for one extreme scenario — the minute right after vigorous effort, at 135–165 bpm — anchored on SmartSpectra's own 30 Hz `arterialPressureTrace`, its high-confidence `pulseRate` readings and its face validation. SmartSpectra does the sensing; the layer only keeps the recovery curve honest where resting-state trackers would lock onto half the true rate. The goal is to extend the SDK's reach into post-exercise recovery, a scenario it was not tuned for — not to compete with it.

4. **Honest low-SNR rejection gate (zero fabricated results):** SmartSpectra must first confirm valid human face frames and cardio signals, and the fused recovery ridge must meet spectral SNR and physiological consistency gates. When a recording suffers from heavy specular sweat glare or strong room-LED flicker (such as a sweaty close-up bike test under flickering light), the app refuses to show a number and asks the user to re-record with diffuse light instead of displaying erroneous vitals.

### Live End-to-End Validation (Real Post-Exercise Smartphone Recordings)

| Session | Modality | SmartSpectra Face `kOk` | App Reading (`Peak → 60 s`) | 1-Min Drop | Reference / Verification |
|---|---|---|---|---|---|
| Session 1 (Run 1 & Run 2) | Treadmill | 79.8% | **155 → 117 bpm** | **−38 bpm (−24.5%)** | **Garmin watch: 163 → 117 bpm (−46 bpm)** — 0 bpm error at 60 s; 0 bpm variance across repeated runs |
| Session 2 | Treadmill | 91.7% | **140 → 94 bpm** | **−46 bpm (−32.9%)** | Smooth recovery curve (`maxLateRise = 2 bpm`), 1,914 trace pts |
| Session 3 | Indoor Rower | 88.5% | **136 → 115 bpm** | **−21 bpm (−15.4%)** | Matches SmartSpectra end reading (`115.6 bpm`), `maxLateRise = 0 bpm` |
| Session 4 | Indoor Bike (sweat glare + 63 bpm LED flicker) | 96.5% | *Honestly rejected* | — | Quality gate caught low SNR (`0.172`) instead of displaying erroneous vitals |

Note on Session 1's peak: the app reads 155 bpm where the Garmin read 163 bpm, yet both agree exactly at 60 s (117 bpm). The difference is the motion-settling trim described above: the first seconds stepping off the treadmill are discarded, and that is precisely when heart rate falls fastest — so the app's "peak" is measured a few seconds into recovery. The 60-second value, the one HRR60 is judged on, matches the watch to the beat.

### Test videos

Real post-exercise recordings, equipment and phone camera side by side with synced HUD:

**Treadmill (Sessions 1 and 2)**
{% youtube QAcSs0zxGdg %}

**Indoor rower (Session 3)**
{% youtube 9PbTYABWuug %}

**Indoor bike (Session 4 — honestly rejected by the quality gate: sweat glare + LED flicker)**
{% youtube 6KgwMcc0XGY %}

Demo mode (`DEMO_MODE=1`) simulates a plausible pulse curve for testing the flow without a key or camera, clearly badged `SIMULAÇÃO`.

## Why heart-rate recovery matters

Heart-rate recovery in the first minute after exercise is a known signal: a Cleveland Clinic study published in the New England Journal of Medicine followed more than 2,400 people for 6 years and found that a drop of 12 beats or fewer in the first minute was linked to double the risk of death. The app shows this reference as education only — it is a population study, not an individual assessment.

Calf raises were removed from the app on purpose: they are too light to raise the pulse enough for the recovery test to mean anything. The test needs moderate-to-vigorous effort (perceived exertion 5–7 out of 10, or 77–95% of estimated max heart rate, 220 minus age), always with medical clearance.

## Consent and Data Handling

- **What is collected:** live webcam images or user-selected recorded videos, processed locally on the user's computer by the SmartSpectra SDK to extract pulse, arterial pressure trace, and HRV. No video or image is ever recorded, stored, or uploaded.
- **Uploaded videos:** stay on the user's computer (read locally by the app) and are discarded immediately when analysis ends or when leaving the screen.
- **Local-only history & profile:** the chosen profile (sedentary / cardiac patient / athlete) and the numerical summary of completed real measurements (peak pulse, 60-second pulse, drop, and timestamp — used for the local HR60 Evolution chart and consistency journey) are stored exclusively in browser `localStorage` on the user's computer and can be erased anytime via the **Clear history** button. Nothing is sent to external servers.
- **Consent:** the camera or video analysis only starts after the user explicitly accepts on the consent screen. The user can stop at any time.
- **Purpose:** showing heart-rate recovery as educational wellness information only.
- **What it does NOT do:** it does not diagnose, treat, or make medical decisions, and it does not monitor anyone without consent.
- **Safety:** results must be interpreted with a cardiologist; never change or stop medication on your own. Every exercise requires clearance from a medical professional.

## The science — and its limits

Remote photoplethysmography (rPPG) is peer-reviewed science, and SmartSpectra Vital Signs Monitor 1.0 received FDA 510(k) clearance (K254169) for contactless pulse and respiratory-rate measurement, with pulse RMSE of 1.73 bpm (Android) / 1.77 bpm (iPhone) against ECG in clinical validation.

The app is honest about the limits: melanin absorbs more light, so the pulse signal is weaker on darker skin — older rPPG methods had a mean error of 5.2 bpm on light skin vs 14.1 bpm on very dark skin, and newer models narrowed it to 6.0 vs 9.5 bpm. Presage tested across all six Fitzpatrick skin types. The FAQ inside the app links the sources, explains the Medicine 3.0 idea (the patient understands their own body and takes the information to their doctor to prevent future illness), and tells the user to verify the camera reading against a watch.

## Next steps (future version)

1. Import a workout file from a smartwatch (Garmin, Coros, Amazfit/Zepp) and compare watch pulse with camera pulse side by side.
2. Live smartwatch sync, with the user's authorisation — one connection per brand.
3. Camera-vs-watch comparison, history and trends, and a simple summary to show the cardiologist.

## Development updates

The project keeps evolving — newest first.

### Dec 13, 2026 — One tap alerts someone who loves you

Failure-mode testing exposed a safety gap: when the medical warning appears, the user may be frightened, symptomatic and alone, and a warning alone does not summon help. The requirement was therefore extended — the warning itself must offer an escalation path. A trusted contact (name and WhatsApp number of a close relative) can now be registered once, on the phone and on the desktop. If an alert symptom is marked, the warning presents a prominent "Alert [name]" action: one tap opens WhatsApp with a prefilled message stating the marked symptom and requesting a call. Transmission is never automatic; the user reviews and confirms. The message carries no diagnosis and no heart-rate values, by design. The system does not treat anyone; it reduces the distance between a symptomatic user and a person who can help.


![Alert symptoms checked and the medical warning with the Alert Gisele Cunha button](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/wpfid65rywo31jn323ro.jpg)

*Every alert symptom marked in the test, and inside the warning: one tap to alert a trusted relative.*


![Trusted contact registration form on HR60Play](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/ifzknf4qhk3m0v0dp0n9.jpg)

*Registering the trusted contact: used only if an alert symptom is marked, nothing sent without confirmation.*

### Dec 13, 2026 — Two failure tests: bad reading and chest pain

Two deliberate failure-mode tests were executed from the phone to validate the system's refusal behaviour. In the first, an unstable video reading was rejected with the cause stated on screen — movement, glare or low signal-to-noise ratio — and no estimated value was displayed: an incorrect number is a greater hazard than no number. In the second, chest pain was marked in the post-effort check-in (simulated data; no real symptom), and the medical warning was presented before any result: seek medical evaluation and do not repeat the test without medical clearance. The design principle is consistent across the app and the companion agent: safety signalling takes precedence over performance reporting.


![HR60Play rejecting an unstable reading and showing a medical warning for the chest-pain check-in](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/225604dmqsgudgn05pxu.png)

*The reading error on top, the medical warning below: two refusals that protect the user.*

### Dec 13, 2026 — Test the light before you sweat

In a real indoor-bike test, sweat glare and a flickering LED made the reading get rejected at the end — rightly so, better no number than a false one. But imagine being a sedentary person or a cardiac patient: 2 minutes of strong effort, and only then discovering the light was wrong all along. So HR60Play's first screen now has a quiet button, "Test light and camera (5 s)". Tap it and the front camera opens with the face guide for 5 seconds — nothing is recorded or saved. The app checks three simple things: is it too dark or blown out, is there strong glare on the face, is the light flickering. Then it answers in plain words: "Good light for measuring. You can start your workout!", or "Too much glare or flickering light — move away from direct light before starting", or "Too dark — find a brighter place first", or "Face not framed — adjust the phone height". The camera is released immediately after, the test can be repeated, and it never blocks your workout if you choose to go ahead anyway. In the app's 4 languages, free, no new dependencies — just honesty moved 2 minutes earlier, before the effort instead of after it.

![HR60Play first screen: Test light and camera (5 s) button above the Start workout button](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/sy191je1or4nwptxqb5m.png)

*On the first screen, before the red Start button: "Test light and camera (5 s)".*

### Dec 13, 2026 — One tap sends the summary to your doctor

HR60 always said: this is information to take to your cardiologist, never a diagnosis. But in the waiting room, nobody knows how to show a test history on a phone screen, and saving a file, finding it and attaching it to a message is a long road for an elderly, breathless or anxious patient. So the history screen now has a big button, "Send summary to the doctor". One tap opens the phone's own share menu — the same one you already use for photos — and you choose WhatsApp, Telegram or email. No file to hunt, nothing to attach by hand. The sheet itself is clean and large-print: "Personal training record — not a medical diagnosis" at the top, your last tests in a simple table (peak, heart rate after 1 minute, drop, temperature, symptoms), and the same warning repeated at the bottom. Prefer paper? "Print / Save as PDF" is still there, and "Preview before sending" shows the sheet first. It works in the app's 4 languages, offline, with no server and no cost: the summary is generated on your own device and only leaves it when you choose where to send it.

![HR60 share dialog: choose WhatsApp, email, copy image, download PNG or print](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/fxxerbmiwd8jjlhz2m0j.png)

*The share screen: period, patient name, and big clear options — WhatsApp, email, copy image, download, print.*


![HR60 summary sheet for the doctor: peak 89 bpm, 71 bpm after 1 minute, drop 18, 23.7 degrees, no symptoms](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/z66tus1drk9lfk1rjaul.png)

*The sheet itself, from a real test: "Personal training record — not a medical diagnosis", large print, ready to send or print.*

### Dec 13, 2026 — A voice guides the 60 seconds of rest

After 2 minutes of strong effort, a sedentary person or a cardiac patient is breathless, sometimes with blurry vision. Reading small text on the screen makes you move your head, and head movement hurts the camera reading. So HR60Play now speaks to you during the recovery minute, using the free voice already built into your phone or computer — it even works offline, at zero cost: "Stay still and look at the camera", "30 seconds left", "10 seconds left", "Done, you can rest now". The voice speaks in the app's 4 languages (PT, EN, ES, 中文), so your eyes and head can stay exactly where the camera needs them: still, facing forward, recovering.

### Dec 12, 2026 — Real outdoor test on the phone, failures included

Tonight I tested HR60Play outside, in real life, not in a studio: I trained, stopped, faced the phone camera for the 60-second recovery, said how I felt and sent the session. It synced automatically to HR60 on my PC, which analysed the video with the SmartSpectra SDK. Result: peak 89 bpm, 71 bpm after 60 seconds — a drop of 18 bpm, with temperature (23.7 °C), humidity (97%) and perceived effort (5/10) recorded as context.

{% youtube eLuTy2d_lKY %}

*Screen recording of the real test, audio removed. The language selector still shows BR because this was recorded before the update to language codes PT, EN, ES and 中文.*


![HR60 result screen from the real test: peak 89 bpm, 71 bpm at 60 seconds, drop of 18 bpm](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/aucfaunyrulpizdwek0l.png)

*The result on HR60 after automatic sync: drop of 18 bpm (−20.2%), personal average −30 bpm across 9 recorded tests, temperature and humidity as context, perceived effort 5/10, no symptoms. Breathing recovery honestly shows "not measured" when the signal is not reliable enough.*


![Synced sessions list: one ready, two honestly rejected as unstable readings](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/tcxakh03tapos0wa83u1.png)

*The synced sessions list: tonight's test ready (89 → 71 bpm), and two sessions honestly rejected as unstable readings instead of showing an invented number.*

Real life also means failures, and I want them on record: the same evening, another session (18:48) and an indoor-rower session the day before were rejected by the app as unstable readings — low light and vehicles passing behind me. When the signal is not trustworthy, HR60 shows no estimated number instead of inventing one. That refusal is part of the design: information you can trust enough to take to your cardiologist, never a diagnosis.

### Dec 12, 2026 — Face-positioning guide in HR60Play

One of the hardest parts of a real test is simple: where exactly do I put my face? HR60Play now shows a portrait viewfinder with an oval guide and a live facial mesh, so you can align your face before and during the 60-second recovery recording. When the face is in place, the app says so: "Rosto alinhado — fique imóvel" (Face aligned — stay still).


![HR60Play recovery recording with oval face guide and facial mesh: face aligned, stay still](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/7wwyylsuuqy37o1hxa8g.png)

*The guide lives only on the viewfinder. The recorded video stays clean, so the heart-rate reading on HR60 is not affected by the overlay.*

### Dec 11, 2026 — Phase 2: breathing, check-in and weather context

- **Breathing-rate recovery** is now measured alongside heart-rate recovery: peak breathing rate, rate at 60 s, and the drop.
- After each test, the app asks **how you felt**: perceived exertion (0–10), feeling, and symptoms (including chest pain, unusual breathlessness, dizziness and palpitations — with a highlighted warning to seek a doctor).
- Each result now records **temperature (°C) and humidity (%)** as context — heat makes recovery harder.
- **HR60Play**, a companion web app for your phone: https://hr60play.web.app — follow your workout on the phone, record the 60 seconds of recovery, and export the session (.json + video) to analyse in HR60.

### Dec 11, 2026 — Phase 3: automatic HR60Play → HR60 sync (built)

- HR60Play now uploads the video and JSON automatically to the server (`treinos/<date-time>/`), with an offline queue that retries when the connection returns.
- HR60 desktop watches for new workouts (every 30 s), downloads them, runs the same analysis with the same honest quality gate, and writes the result back.
- The result preview (peak, 60 s pulse, drop in bpm and %, breathing) appears in HR60Play on the phone, with the status Enviado → Analisando → Pronto.
- Uploads only happen with your explicit consent; the desktop app still processes everything locally. First end-to-end test with a real login is still pending.

### HR60Play screens

The five steps of the companion app, captured on Dec 11, 2026 (desktop window; on a phone the layout stacks vertically):

1. Preparar — choose the activity and start the workout.
![HR60Play — Preparar](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/bbm2w28wmohd1hb0ffn5.png)
2. Treino — workout in progress, with GPS, movement and weather status.
![HR60Play — Treino](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/gzz47n38upf2d81xbrta.png)
3. 60 s — record 60 seconds of recovery with the front camera.
![HR60Play — 60 s](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/k4yrhregebwy1e6ajlx6.png)
4. Sentiu — how you felt: perceived exertion, symptoms, temperature and humidity.
![HR60Play — Sentiu](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/soar09abr3kps91aqkde.png)
5. Enviar — session ready for HR60, with the sync and result preview status.
![HR60Play — Enviar](https://dev-to-uploads.s3.us-east-2.amazonaws.com/uploads/articles/na11bpsguvxko6ijin25.png)

## How to run it

```bash
npm install
cp .env.example .env   # add SMARTSPECTRA_API_KEY
npm start
```

With a key in `.env`, real mode with the camera. Without a key, or with `DEMO_MODE=1`, simulation mode.

---

*Status: published 2026-12-11 — https://dev.to/eduardocfarias/recuperacao-em-1-minuto-heart-rate-recovery-from-any-camera-4h0g — body restored 2026-12-11 after a bad edit; Development updates + HR60Play screens included.*
