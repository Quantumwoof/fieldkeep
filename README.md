# FieldKeep

**Raw interviews stay on the device. Clean briefings leave only when you say so.**

- **Code:** https://github.com/Quantumwoof/fieldkeep
- **Live demo:** https://fieldkeep.vercel.app

FieldKeep is a privacy-first web app for community health workers, enumerators, and field researchers who take sensitive interview notes in places where the network drops — and where a name or phone number should never leave the laptop by accident.

It was built for [#BuildHybridAI 2026](https://firebasehybridaihackathon.devpost.com/) using **Firebase AI Logic hybrid inference**: Gemini Nano 4 on-device when it is available, and Gemini 3.5 Flash-Lite in the cloud only after a human approves a *redacted* record.

> All bundled interviews are **synthetic**. They are not real people, facilities, or medical records.

## Why this exists

Electronic field data collection in Nigeria often stalls on connectivity, and consent is easy to skip when a worker is rushing.

- In a Niger Delta household survey using ODK on Android, some interviews ran as long as **seven hours** because collectors were waiting on a data connection to finish and upload forms ([Maduka et al., JMIR 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC5786425/)).
- In an Enugu immunization-data pilot, only **49 of 60 primary health centres (81.7%)** managed to transmit records electronically ([Niger J Clin Pract, 2023](https://doi.org/10.4103/njcp.njcp_555_22)).
- A 2023 digital-health data-collection study in Nigeria likewise reported that timely upload to a central server failed because of poor network service ([Akeju et al., 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10729616/)).

FieldKeep is designed for that reality: do the privacy-critical work **on the device, offline**, and only send a cleaned briefing to the cloud when the worker explicitly says so.

## What it does

1. **Capture** — type or paste notes, or attach a JPEG/PNG photo of a paper form. Or load one of five labelled synthetic Nigerian field-health interviews (English, Pidgin, Yoruba, Hausa).
2. **On-device hygiene** — structured JSON extraction via Firebase AI Logic: consent check (`pass` / `missing` / `ambiguous`), PII redaction with tokens like `[PERSON_1]`, and contradiction flags. **Privacy Lock** forces `ONLY_ON_DEVICE` so raw notes cannot fall back to the cloud.
3. **Human review gate** — side-by-side raw vs redacted notes (raw stays in IndexedDB). Nothing goes to the cloud until the worker ticks **Approve redacted record for cloud briefing**.
4. **Cloud supervisor briefing** — `PREFER_IN_CLOUD` with `gemini-3.5-flash-lite` by default for both a single briefing and cross-interview synthesis. `gemini-3.8-flash` (and `gemini-4-hydrogen`) remain allow-listed and can be chosen in the UI or via Remote Config. Only the approved, leak-checked redacted payload is sent.
5. **Visible `inferenceSource`** on every AI result: “On this device · Gemini Nano” or “In the cloud · Gemini 3.5 Flash-Lite”, plus latency and **payload bytes sent to the cloud** (`0 B` when on-device).
6. **Seeded benchmark** — FieldKeep vs a naive regex/keyword baseline on the five synthetic interviews (PII recall, consent-gap detection, contradiction catching). The baseline always runs. The AI column is filled only when the SDK actually ran — never with a mock.

## Architecture

```mermaid
flowchart LR
  subgraph device [This Chrome laptop]
    Notes[Raw notes + optional JPEG/PNG]
    IDB[(IndexedDB — local only)]
    Nano[Gemini Nano 4<br/>ONLY_ON_DEVICE / PREFER_ON_DEVICE]
    Review[Human review gate]
    Notes --> IDB
    Notes --> Nano
    Nano --> Review
    Review --> IDB
  end
  subgraph cloud [Cloud — only after approval]
    Flash[Gemini 3.5 Flash-Lite / 3.8 Flash<br/>PREFER_IN_CLOUD]
    Brief[Supervisor briefing + synthesis]
    Flash --> Brief
  end
  Review -->|"redacted tokens only<br/>never raw notes or originals"| Flash
```

Firebase AI Logic (`firebase/ai`, JS SDK v13.4.0) is the only model API. The app uses `GoogleAIBackend` (Gemini Developer API) on the **Spark** plan. It does not use Vertex / Agent Platform, image generation, TTS, or the Live API.

| Step | Mode | What is sent | Model |
| --- | --- | --- | --- |
| Hygiene (Privacy Lock on) | `ONLY_ON_DEVICE` | Raw notes ± JPEG/PNG, on device | Gemini Nano 4 |
| Hygiene (lock off, text) | `PREFER_ON_DEVICE` | Raw notes; cloud fallback possible | Nano, else Flash-Lite |
| Hygiene with a photo, lock off | Try `ONLY_ON_DEVICE` with the image; if that fails, retry **text only** with `PREFER_ON_DEVICE` — the photo never goes to the cloud | Nano, else Flash-Lite |
| Follow-up questions | `PREFER_ON_DEVICE` (`ONLY_ON_DEVICE` if locked) | Redacted record only | Nano, else Flash-Lite |
| Supervisor briefing / synthesis | `PREFER_IN_CLOUD` | Approved redacted payload only | Flash-Lite / 3.8 Flash |

Structured output is configured on **both** sides of the hybrid SDK, as required:

- Cloud: `inCloudParams.generationConfig.responseMimeType = "application/json"` + `responseSchema`
- On-device: `onDeviceParams.promptOptions.responseConstraint`

The SDK reports `response.inferenceSource` as `"on_device"` or `"in_cloud"` (`InferenceSource.ON_DEVICE` / `IN_CLOUD`). FieldKeep surfaces that value directly.

## Limits (stated honestly)

- On-device inference on the web is supported for **Chrome on desktop, version 139 or higher**, with Firebase AI Logic JS SDK v12.5.0+. This project pins **firebase 13.4.0**.
- You must enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` (and **Gemma 4 for Built-in AI** if the flag is listed), restart Chrome, then click **Initialize On-Device Model**. That click is required by Chrome before the model can download. The first download can take several minutes.
- On-device generation is **single-turn** text (or JPEG/PNG + text) with structured JSON. Multi-turn chat, PDFs, audio, video, and function calling are not used, because they are not supported on-device.
- Phones and other browsers cannot run Gemini Nano via this web SDK. If Privacy Lock is off, those sessions may fall back to the cloud for *text* hygiene. If Privacy Lock is on, the call fails closed instead of sending raw notes.
- All demo data is synthetic.

## Setup

### 1. Install and run

```bash
npm install
cp .env.example .env.local   # then fill in your Spark web config
npm test
npm run dev
```

Without Firebase config the app still opens. It clearly labels itself **Synthetic Benchmark Baseline**: you can load fixtures, save notes locally, and run the regex benchmark. Live hygiene, follow-ups and briefings stay disabled until a Spark project is connected. That is intentional — we do not fake hybrid AI.

Production build:

```bash
npm run build
npm run preview
```

The production build is a PWA (app shell + locally saved interviews work offline after the first load). The on-device model must already have been initialized while online.

### 2. Chrome flags for on-device Nano

1. Use desktop Chrome 139+ (this project is tested against Chrome 156).
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and set it to **Enabled**.
3. If you see **Gemma 4 for Built-in AI**, enable that too.
4. Restart Chrome.
5. In FieldKeep, click **Initialize On-Device Model** and wait for the progress bar to finish before going offline.

### 3. Firebase Spark project (no billing account)

Stay on the **Spark** plan. Do **not** link a Cloud Billing account (that would move Gemini Developer API usage onto a paid path).

In the [Firebase console](https://console.firebase.google.com/):

1. Create a project and add a **Web** app. Copy the web config into `.env.local` (`VITE_FIREBASE_API_KEY`, `AUTH_DOMAIN`, `PROJECT_ID`, `STORAGE_BUCKET`, `MESSAGING_SENDER_ID`, `APP_ID`).
2. Open **AI Logic / AI Services**, choose the **Gemini Developer API** (not Vertex / Agent Platform), and enable it. Use a billing-not-required text model (`gemini-3.5-flash-lite` is the default; `gemini-3.8-flash` and `gemini-4-hydrogen` are also allow-listed).
3. Enable **App Check**. The 100% free path is **reCAPTCHA v3**: in Firebase Console → App Check, register the web app with reCAPTCHA v3 and put the site key in `VITE_FIREBASE_RECAPTCHA_V3_SITE_KEY`. reCAPTCHA Enterprise (`VITE_FIREBASE_RECAPTCHA_ENTERPRISE_SITE_KEY`) also works if you already have a key; if both are set, v3 is used.
4. For localhost, set `VITE_FIREBASE_APPCHECK_DEBUG_TOKEN=true` in `.env.local` (gitignored) **or** run `localStorage.setItem("FIREBASE_APPCHECK_DEBUG_TOKEN", "true")` in the browser console, reload, and register the printed debug token under App Check → Manage debug tokens. The debug token is installed on `globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN` *before* `initializeAppCheck` runs. The hackathon accepts debug tokens. Never commit a token.
5. Optionally publish Remote Config keys (`hygiene_default_privacy_lock`, `redaction_strictness`, `cloud_model`, `synthesis_model`). The app degrades to safe defaults if Remote Config is empty. Models not on the free allow-list are ignored.
6. Add your Hosting or preview domains to App Check and to authorized domains.

Firebase Hosting on Spark, or any static host, can serve the `dist/` folder. The app talks to Firebase AI Logic from the browser; there is no custom backend.

## Tests

```bash
npm test
```

Vitest covers baseline redaction, the human-approval gate (including leak checks that block raw notes and originals), word-level diff, IndexedDB storage, Chrome capability probes, fixture integrity, and hybrid routing (Privacy Lock, image-to-cloud prohibition, briefing refused without approval).

## License

Apache License 2.0. See [LICENSE](./LICENSE).
