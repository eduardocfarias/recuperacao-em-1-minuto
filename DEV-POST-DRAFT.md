# Recuperação em 1 minuto — Heart-Rate Recovery from Any Camera

**Submission for the Presage SmartSpectra SDK Challenge — Round Two**
**Tag:** #presagechallenge
**Repo:** https://github.com/eduardocfarias/recuperacao-em-1-minuto
**Demo video:** [LINK — to record in real mode on PC]

## What I built

"Recuperação em 1 minuto" (1-Minute Recovery) is a desktop app (Electron) that measures heart-rate recovery with a webcam. You do 2 minutes of moderate-to-vigorous exercise — indoor rowing, treadmill or indoor bike — then stand still for 60 seconds while the camera keeps measuring your pulse. The app shows your peak pulse, your pulse at 60 seconds, and the drop in beats per minute and as a percentage.

It also works with a recorded video: film your workout on your phone, upload the video, trim it to the exact moment you stopped the hard effort and stood still in front of the camera for one minute, and the app measures the recovery from that point.

The app is for anyone — sedentary people, cardiac patients and athletes — as information to take to their doctor, never as a diagnosis. It is available in 4 languages (Portuguese, English, Spanish and Mandarin), chosen by flag.

## How SmartSpectra is used

The app uses the SmartSpectra Node.js SDK in a desktop Electron app. The live webcam stream (and uploaded videos via `captureStream()`) feed `useMediaStream()`, which returns live pulse, HRV (RMSSD) and breathing rate. The app draws a live pulse chart, a 60-second recovery countdown and the final result screen.

Demo mode (`DEMO_MODE=1`) simulates a plausible pulse curve for testing the flow without a key or camera, clearly badged SIMULAÇÃO.

## Why heart-rate recovery matters

Heart-rate recovery in the first minute after exercise is a known signal: a Cleveland Clinic study published in the New England Journal of Medicine followed more than 2,400 people for 6 years and found that a drop of 12 beats or fewer in the first minute was linked to double the risk of death. The app shows this reference as education only — it is a population study, not an individual assessment.

Calf raises were removed from the app on purpose: they are too light to raise the pulse enough for the recovery test to mean anything. The test needs moderate-to-vigorous effort (perceived exertion 5–7 out of 10, or 77–95% of estimated max heart rate, 220 minus age), always with medical clearance.

## Consent and Data Handling

- **What is collected:** webcam images, processed locally by the SmartSpectra SDK to extract pulse and HRV. Nothing is recorded, sent or stored.
- **Uploaded videos:** stay on the user's computer as a temporary local URL and are discarded when leaving the screen.
- **Profile and notes:** the chosen profile (sedentary / cardiac patient / athlete) and the user's optional notes stay in local storage on the user's computer only. An optional local doctor-report file is never read, analysed or sent — only its name is stored.
- **Consent:** the camera only turns on after the user explicitly accepts on the consent screen. The user can stop at any time; closing the app clears all values.
- **Purpose:** showing heart-rate recovery as educational information only.
- **What it does NOT do:** it does not diagnose, treat or make medical decisions, and it does not monitor anyone without consent. It does not measure plaques and does not verify medication safety.
- **Safety:** results must be interpreted with a cardiologist; never change or stop medication on your own. Every exercise requires clearance from a medical professional.

## The science — and its limits

Remote photoplethysmography (rPPG) is peer-reviewed science, and SmartSpectra Vital Signs Monitor 1.0 received FDA 510(k) clearance (K254169) for contactless pulse and respiratory-rate measurement, with pulse RMSE of 1.73 bpm (Android) / 1.77 bpm (iPhone) against ECG in clinical validation.

The app is honest about the limits: melanin absorbs more light, so the pulse signal is weaker on darker skin — older rPPG methods had a mean error of 5.2 bpm on light skin vs 14.1 bpm on very dark skin, and newer models narrowed it to 6.0 vs 9.5 bpm. Presage tested across all six Fitzpatrick skin types. The FAQ inside the app links the sources, explains the Medicine 3.0 idea (the patient understands their own body and takes the information to their doctor to prevent future illness), and tells the user to verify the camera reading against a watch.

## Next steps (future version)

1. Import a workout file from a smartwatch (Garmin, Coros, Amazfit/Zepp) and compare watch pulse with camera pulse side by side.
2. Live smartwatch sync, with the user's authorisation — one connection per brand.
3. Camera-vs-watch comparison, history and trends, and a simple summary to show the cardiologist.

## How to run it

```bash
npm install
cp .env.example .env   # add SMARTSPECTRA_API_KEY
npm start
```

With a key in `.env`, real mode with the camera. Without a key, or with `DEMO_MODE=1`, simulation mode.

---

*Status: draft — demo video to be recorded in real mode on PC before publishing.*
