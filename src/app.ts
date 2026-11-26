import { SYNTHETIC_DISCLAIMER, SYNTHETIC_FIXTURES } from "./data/fixtures";
import { PAPER_SAMPLES } from "./data/paper-samples";
import {
  availabilityNotes,
  onDeviceCapableLabel,
  probeChrome,
  probeLanguageModelAvailability,
  ON_DEVICE_UNAVAILABLE_MESSAGE,
  type ChromeDiagnostics,
} from "./diagnostics/chrome";
import { getFirebaseApp, readFirebaseSettings, type FieldKeepFirebaseSettings } from "./firebase/config";
import { initAppCheck } from "./firebase/app-check";
import { DEFAULT_REMOTE_FLAGS, loadRemoteFlags, type RemoteFlags } from "./firebase/remote-config";
import { getHybridRuntime, type HybridRuntime } from "./firebase/hybrid";
import { estimateHygienePayloadBytes, runHygiene } from "./ai/hygiene";
import { runFollowups } from "./ai/followups";
import { runBriefing, runSynthesis } from "./ai/briefing";
import { applyBaselineRedaction } from "./privacy/baseline";
import { canSendToCloud } from "./privacy/gate";
import { diffWords } from "./privacy/diff";
import { scoreBaseline, scoreHygiene } from "./benchmark/score";
import {
  createInterview,
  deleteInterview,
  listInterviews,
  saveInterview,
} from "./storage/interviews";
import type { BenchmarkRow, InterviewRecord, StoredImage } from "./types";
import {
  clearedSessionError,
  escapeHtml,
  formatWhen,
  hygienePrivacyCopy,
  hygieneRunButtonLabel,
  metaBadge,
  photoPrivacyNotice,
} from "./ui/format";
import { cloudModelLabel } from "./firebase/hybrid";
import { FREE_CLOUD_MODELS, type FreeCloudModel } from "./types";

type Tab = "capture" | "review" | "briefing" | "benchmark" | "library";

interface AppState {
  settings: FieldKeepFirebaseSettings;
  flags: RemoteFlags;
  runtime: HybridRuntime | null;
  initError: string | null;
  privacyLock: boolean;
  diagnostics: ChromeDiagnostics;
  deviceStatus: "idle" | "downloading" | "ready" | "unavailable" | "error";
  deviceProgress: number;
  deviceError: string | null;
  tab: Tab;
  captureTitle: string;
  captureNotes: string;
  captureFixtureId?: string;
  capturePaperSampleId?: string;
  captureImage?: StoredImage;
  current: InterviewRecord | null;
  library: InterviewRecord[];
  busy: string | null;
  notice: string | null;
  error: string | null;
  reviewView: "side" | "diff";
  benchmarkRows: BenchmarkRow[] | null;
  benchmarkAiRan: boolean;
  benchmarkRunning: boolean;
  synthesis: Awaited<ReturnType<typeof runSynthesis>> | null;
  selectedSynth: Record<string, boolean>;
}

const state: AppState = {
  settings: readFirebaseSettings(),
  flags: { ...DEFAULT_REMOTE_FLAGS },
  runtime: null,
  initError: null,
  privacyLock: true,
  diagnostics: probeChrome(),
  deviceStatus: "idle",
  deviceProgress: 0,
  deviceError: null,
  tab: "capture",
  captureTitle: "",
  captureNotes: "",
  current: null,
  library: [],
  busy: null,
  notice: null,
  error: null,
  reviewView: "side",
  benchmarkRows: null,
  benchmarkAiRan: false,
  benchmarkRunning: false,
  synthesis: null,
  selectedSynth: {},
};

let root: HTMLElement;

export async function mount(el: HTMLElement): Promise<void> {
  root = el;
  window.addEventListener("online", refreshDiag);
  window.addEventListener("offline", refreshDiag);
  await bootstrap();
  render();
}

async function refreshDiag() {
  const diagnostics = probeChrome();
  diagnostics.promptApiAvailability = await probeLanguageModelAvailability();
  diagnostics.notes = [...diagnostics.notes, ...availabilityNotes(diagnostics.promptApiAvailability)];
  state.diagnostics = diagnostics;
  render();
}

async function bootstrap() {
  const diagnostics = probeChrome();
  diagnostics.promptApiAvailability = await probeLanguageModelAvailability();
  diagnostics.notes = [...diagnostics.notes, ...availabilityNotes(diagnostics.promptApiAvailability)];
  state.diagnostics = diagnostics;
  try {
    state.library = await listInterviews();
  } catch (err) {
    state.error = err instanceof Error ? err.message : String(err);
  }
  if (!state.settings.configured || !state.settings.config) return;
  try {
    const app = getFirebaseApp();
    initAppCheck(app, state.settings);
    state.flags = await loadRemoteFlags(app);
    state.privacyLock = state.flags.defaultPrivacyLock;
    state.runtime = getHybridRuntime(app);
  } catch (err) {
    state.initError = err instanceof Error ? err.message : String(err);
  }
}

function liveReady(): boolean {
  return Boolean(state.settings.configured && state.runtime);
}

function render() {
  if (!root) return;
  const live = liveReady();
  root.innerHTML = `
    <div class="app">
      ${renderTopbar(live)}
      <div class="banners">${renderBanners(live)}</div>
      <div class="shell">
        ${renderSidebar()}
        <main class="main">${renderMain(live)}</main>
      </div>
    </div>
  `;
  bind();
}

function renderTopbar(live: boolean): string {
  const online = state.diagnostics.online;
  const lock = state.privacyLock;
  return `<header class="topbar">
    <div class="brand">
      <img class="brand-mark" src="/favicon.svg" alt="" width="36" height="36" />
      <div>
        <h1>FieldKeep</h1>
        <p>Paper-to-handover hybrid AI for primary health clinics &amp; outreach teams. Paper registers stay on the device. Clean shift handovers leave only when you say so.</p>
      </div>
    </div>
    <div class="top-meta">
      <span class="pill ${live ? "pill-live" : "pill-baseline"}">${live ? "Live Hybrid AI" : "Synthetic Benchmark Baseline"}</span>
      <span class="pill ${online ? "pill-ok" : "pill-warn"}"><span class="dot"></span>${online ? "Online" : "Offline"}</span>
      <span class="pill ${lock ? "pill-lock" : "pill-ok"}">${lock ? "Privacy Lock on" : "Privacy Lock off"}</span>
    </div>
  </header>`;
}

function renderBanners(live: boolean): string {
  const bits: string[] = [];
  if (!live) {
    bits.push(`<div class="banner banner-connect" role="status">
      <div><strong>Connect a Firebase Spark project to run Live Hybrid AI.</strong>
      Until then you can load synthetic paper forms and shift notes, use the library, and run the seeded <em>Synthetic Benchmark Baseline</em>.
      Copy <code>.env.example</code> to <code>.env.local</code> with your web config. ${state.settings.missing.length ? `Missing: ${escapeHtml(state.settings.missing.join(", "))}.` : ""}</div>
    </div>`);
  }
  if (state.initError) {
    bits.push(`<div class="banner banner-error" role="alert">${escapeHtml(state.initError)}</div>`);
  }
  if (state.error) {
    bits.push(`<div class="banner banner-error" data-error-banner="session" role="alert">${escapeHtml(state.error)}</div>`);
  }
  if (state.notice) {
    bits.push(`<div class="banner banner-info" role="status">${escapeHtml(state.notice)}</div>`);
  }
  if (state.busy) {
    bits.push(`<div class="banner banner-info" role="status">${escapeHtml(state.busy)}</div>`);
  }
  return bits.join("");
}

function renderSidebar(): string {
  const items = state.library
    .slice(0, 12)
    .map((r) => {
      const approved = r.approval?.approved ? " · approved" : "";
      return `<button class="library-item" type="button" data-open="${escapeHtml(r.id)}">
        <strong>${escapeHtml(r.title || "Untitled")}</strong>
        <span>${escapeHtml(formatWhen(r.updatedAt))}${approved}</span>
      </button>`;
    })
    .join("");
  return `<aside class="sidebar">
    <nav class="nav" aria-label="Workflow">
      ${navBtn("capture", "1", "Capture")}
      ${navBtn("review", "2", "Review gate")}
      ${navBtn("briefing", "3", "Cloud briefing")}
      ${navBtn("benchmark", "", "Seeded benchmark")}
    </nav>
    <div class="side-block">
      <h2>Saved on this device</h2>
      <div class="library-list">${items || `<p class="lede">Nothing saved yet. Interviews stay in this browser only.</p>`}</div>
    </div>
  </aside>`;
}

function navBtn(tab: Tab, num: string, label: string): string {
  const current = state.tab === tab ? `aria-current="page"` : "";
  return `<button type="button" data-tab="${tab}" ${current}><span class="step-num">${num}</span>${label}</button>`;
}

function renderMain(live: boolean): string {
  switch (state.tab) {
    case "review":
      return renderReview();
    case "briefing":
      return renderBriefing(live);
    case "benchmark":
      return renderBenchmark(live);
    default:
      return renderCapture(live);
  }
}

function renderCapture(live: boolean): string {
  const d = state.diagnostics;
  const fixtures = SYNTHETIC_FIXTURES.map((f) => {
    const pressed = state.captureFixtureId === f.id;
    return `<button type="button" class="fixture" data-fixture="${f.id}" aria-pressed="${pressed}">
      <strong>${escapeHtml(f.title)}</strong>
      <div class="meta">${escapeHtml(f.locationLabel)} · ${escapeHtml(f.languageLabel)}</div>
      <p class="syn">${escapeHtml(f.synopsis)}</p>
    </button>`;
  }).join("");

  const papers = PAPER_SAMPLES.map((s) => {
    const pressed = state.capturePaperSampleId === s.id;
    return `<button type="button" class="fixture paper-sample" data-paper-sample="${s.id}" aria-pressed="${pressed}">
      <img src="${escapeHtml(s.src)}" alt="" width="220" height="294" />
      <span>
        <strong>${escapeHtml(s.title)}</strong>
        <div class="meta">${escapeHtml(s.formType)} · ${escapeHtml(s.locationLabel)}</div>
        <p class="syn">${escapeHtml(s.synopsis)}</p>
      </span>
    </button>`;
  }).join("");

  const pct = Math.round(state.deviceProgress * 100);
  const deviceLabel =
    state.deviceStatus === "ready"
      ? "On-device model ready"
      : state.deviceStatus === "downloading"
        ? `Downloading on-device model… ${pct}%`
        : state.deviceStatus === "unavailable"
          ? "On-device model unavailable"
          : state.deviceStatus === "error"
            ? `On-device init failed`
            : "On-device model not initialized";

  const estimatedBytes = state.captureImage
    ? estimateHygienePayloadBytes(
        { rawNotes: state.captureNotes, image: state.captureImage },
        state.flags.redactionStrictness,
      )
    : 0;
  const photoNotice = state.captureImage
    ? `<div class="callout ${state.privacyLock ? "callout-warn" : "callout-bad"}" data-photo-privacy-notice>${escapeHtml(
        photoPrivacyNotice({ privacyLock: state.privacyLock, estimatedBytes }),
      )}</div>`
    : "";

  return `
    <section class="panel">
      <h2>Initialize the on-device model</h2>
      <p class="lede">Chrome requires a real click before Gemini Nano can be downloaded. This must happen before you go offline.</p>
      <div class="row">
        <button class="btn btn-primary" type="button" data-action="init-device" ${!live || state.deviceStatus === "downloading" ? "disabled" : ""}>Initialize On-Device Model</button>
        <span class="pill ${state.deviceStatus === "ready" ? "pill-on-device" : "pill-off"}">${escapeHtml(deviceLabel)}</span>
      </div>
      <div class="progress" aria-hidden="${state.deviceStatus !== "downloading"}"><span style="width:${pct}%"></span></div>
      ${state.deviceError ? `<div class="callout callout-bad">${escapeHtml(state.deviceError)}</div>` : ""}
      <div class="diag" role="group" aria-label="Chrome capability diagnostics">
        <div><dt>Chrome</dt><dd>${d.chromeVersion ?? "Not detected"} ${d.isDesktop ? "desktop" : "mobile"}</dd></div>
        <div><dt>On-device capable</dt><dd>${escapeHtml(onDeviceCapableLabel(d))}</dd></div>
        <div><dt>Prompt API</dt><dd>${d.promptApiAvailable ? d.promptApiName : "Not visible yet"}</dd></div>
        <div><dt>Network</dt><dd>${d.online ? "Online" : "Offline"}</dd></div>
      </div>
      ${d.notes.map((n) => `<div class="callout callout-warn">${escapeHtml(n)}</div>`).join("")}
    </section>

    <section class="panel">
      <h2>1. Capture a paper handover</h2>
      <p class="lede">Photograph a shift register or referral slip, type free-text or Pidgin shift notes, or load a synthetic sample. Paper photos and raw notes stay in this browser until you approve a redacted handover briefing.</p>
      <label class="lock-toggle ${state.privacyLock ? "" : "off"}">
        <input type="checkbox" data-action="toggle-lock" ${state.privacyLock ? "checked" : ""} />
        <span><strong>Privacy Lock</strong> — when on, hygiene runs as <code>ONLY_ON_DEVICE</code>. Raw notes and paper photos cannot fall back to the cloud, even if Nano is missing.</span>
      </label>
      <div class="grid-2" style="margin-top:16px">
        <div>
          <label class="field">Title
            <input type="text" id="capture-title" value="${escapeHtml(state.captureTitle)}" placeholder="e.g. Night-shift handover, Ward 2" />
          </label>
          <label class="field" style="margin-top:10px">Shift notes or handover context
            <textarea id="capture-notes" placeholder="Paste shift notes here, or load a sample paper form. ${SYNTHETIC_DISCLAIMER}">${escapeHtml(state.captureNotes)}</textarea>
          </label>
          <label class="field" style="margin-top:10px">Paper form photo (JPEG or PNG only)
            <input type="file" id="capture-image" accept="image/jpeg,image/png" />
          </label>
          ${
            state.captureImage
              ? `<figure class="form-preview">
            <img class="thumb thumb-form" alt="Paper form preview" src="${escapeHtml(state.captureImage.dataUrl)}" />
            <figcaption>Preview of the paper form that will be sent to hygiene. JPEG/PNG only.</figcaption>
          </figure>`
              : ""
          }
          ${photoNotice}
          <div class="row" style="margin-top:12px">
            <button class="btn btn-primary" type="button" data-action="run-hygiene" ${!live ? "disabled" : ""}>${hygieneRunButtonLabel(state.privacyLock)}</button>
            <button class="btn" type="button" data-action="save-draft">Save draft on this device</button>
            <button class="btn btn-quiet" type="button" data-action="clear-capture">Clear</button>
          </div>
          ${!live ? `<p class="footer-note">Live hygiene needs Firebase. You can still load a synthetic paper form or shift notes and inspect them, or open the benchmark tab.</p>` : ""}
        </div>
        <div>
          <h3 style="margin:0 0 8px;font-size:0.95rem">Sample paper forms</h3>
          <p class="lede">One click loads a synthetic night-shift register or referral slip photo. Every form is marked <em>SYNTHETIC DEMO FORM — FICTITIOUS DATA</em>.</p>
          <div class="fixtures paper-samples">${papers}</div>
          <h3 style="margin:16px 0 8px;font-size:0.95rem">Synthetic shift notes</h3>
          <p class="lede">Five seeded Nigerian free-text / Pidgin / Yoruba / Hausa handover notes. Every file starts with a synthetic-data banner.</p>
          <div class="fixtures">${fixtures}</div>
        </div>
      </div>
    </section>
  `;
}

function renderReview(): string {
  const rec = state.current;
  if (!rec) {
    return `<section class="panel"><h2>2. Human review gate</h2><p class="lede">Run hygiene on a capture first, or open a saved handover from the left.</p></section>`;
  }
  const redacted = rec.editedRedactedNotes ?? rec.hygiene?.redactedNotes ?? "";
  const raw = rec.rawNotes;
  const consent = rec.hygiene
    ? { ...rec.hygiene.consent, status: rec.consentOverride ?? rec.hygiene.consent.status }
    : undefined;
  const pii = rec.editedPii ?? rec.hygiene?.piiInventory ?? [];

  const diffHtml = diffWords(raw, redacted)
    .map((seg) => {
      const t = escapeHtml(seg.text);
      if (seg.type === "added") return `<span class="diff-added">${t}</span>`;
      if (seg.type === "removed") return `<span class="diff-removed">${t}</span>`;
      return t;
    })
    .join("");

  const piiRows = pii
    .map(
      (p, i) => `<div class="pii-row">
        <span class="token">${escapeHtml(p.token)}</span>
        <span>${escapeHtml(p.type)}</span>
        <input type="text" data-pii-index="${i}" value="${escapeHtml(p.original)}" aria-label="Original for ${escapeHtml(p.token)} (stored locally only)" />
      </div>`,
    )
    .join("");

  const consentBox =
    consent?.status === "pass"
      ? `<div class="callout callout-ok"><strong>Consent: pass.</strong> ${escapeHtml(consent.rationale)} Quote: “${escapeHtml(consent.quote)}”</div>`
      : `<div class="callout ${consent?.status === "missing" ? "callout-bad" : "callout-warn"}"><strong>Consent: ${escapeHtml(consent?.status ?? "unknown")}.</strong> ${escapeHtml(consent?.rationale ?? "")} Quote: “${escapeHtml(consent?.quote ?? "")}”</div>`;

  const contradictions = (rec.hygiene?.contradictions ?? [])
    .map((c) => `<li><strong>${escapeHtml(c.summary)}</strong> ${escapeHtml(c.evidence.join(" · "))}</li>`)
    .join("");

  const followups = rec.followups?.questions.map((q) => `<li>${escapeHtml(q)}</li>`).join("") ?? "";
  const gate = canSendToCloud(rec);

  return `
    <section class="panel">
      <h2>2. Review the redacted record</h2>
      <p class="lede" data-hygiene-copy="true">${escapeHtml(hygienePrivacyCopy(rec.hygieneMeta))}</p>
      ${rec.hygieneMeta ? `<div class="meta-line">${metaBadge(rec.hygieneMeta)}</div>` : ""}
      ${consentBox}
      <div class="row" style="margin:10px 0">
        <button class="btn ${state.reviewView === "side" ? "btn-primary" : ""}" data-view="side" type="button">Side by side</button>
        <button class="btn ${state.reviewView === "diff" ? "btn-primary" : ""}" data-view="diff" type="button">Word diff</button>
      </div>
      ${
        state.reviewView === "diff"
          ? `<div class="notes-redacted">${diffHtml}</div>`
          : `<div class="grid-2">
              <div>
                <h3 style="margin:0 0 6px;font-size:0.9rem">Raw notes (local only)</h3>
                <pre class="notes-raw">${escapeHtml(raw)}</pre>
              </div>
              <div>
                <h3 style="margin:0 0 6px;font-size:0.9rem">Redacted &amp; structured record</h3>
                <textarea id="review-redacted">${escapeHtml(redacted)}</textarea>
              </div>
            </div>`
      }
    </section>
    <section class="panel">
      <h2>PII inventory (kept on this device)</h2>
      <p class="lede">Originals are used only so you can check the model’s work. They are stripped before any cloud call.</p>
      <div class="pii-list">${piiRows || "<p>No PII items listed.</p>"}</div>
      ${contradictions ? `<h3 style="margin:16px 0 6px;font-size:0.9rem">Flagged contradictions</h3><ul class="brief-list">${contradictions}</ul>` : ""}
    </section>
    <section class="panel">
      <h2>Follow-up suggestions</h2>
      <p class="lede">These use the redacted record and <code>PREFER_ON_DEVICE</code> (or <code>ONLY_ON_DEVICE</code> when the lock is on), so they still work when the network drops.</p>
      <button class="btn" type="button" data-action="followups" ${!liveReady() ? "disabled" : ""}>Suggest follow-up questions</button>
      ${rec.followups ? `<div class="meta-line" style="margin:8px 0">${metaBadge(rec.followups.meta)}</div><ul class="brief-list">${followups}</ul>` : ""}
    </section>
    <section class="panel">
      <h2>Approve for cloud briefing</h2>
      <label class="check-row">
        <input type="checkbox" data-action="approve" ${rec.approval?.approved ? "checked" : ""} />
        <span><strong>Approve redacted record for cloud briefing.</strong> I have checked the redactions. Raw notes and originals will not be sent.</span>
      </label>
      ${
        (consent?.status ?? "missing") !== "pass"
          ? `<label class="check-row" style="margin-top:8px">
              <input type="checkbox" data-action="ack-consent" ${rec.approval?.consentAcknowledged ? "checked" : ""} />
              <span>I acknowledge the consent gap and still want a supervisor briefing of the redacted record only.</span>
            </label>`
          : ""
      }
      <p class="footer-note">${gate.ok ? "This record is ready for a cloud briefing." : escapeHtml(gate.reason)}</p>
      <div class="row" style="margin-top:10px">
        <button class="btn btn-primary" type="button" data-action="goto-briefing" ${gate.ok ? "" : "disabled"}>Continue to briefing</button>
        <button class="btn btn-danger" type="button" data-action="delete-current">Delete from this device</button>
      </div>
    </section>
  `;
}

function renderBriefing(live: boolean): string {
  const rec = state.current;
  const brief = rec?.briefing;
  const approved = state.library.filter((r) => r.approval?.approved && r.hygiene);
  const synthChoices = approved
    .map((r) => {
      const checked = state.selectedSynth[r.id] ? "checked" : "";
      return `<label class="check-row" style="background:var(--paper-2);border-color:var(--line);margin-bottom:6px">
        <input type="checkbox" data-synth="${escapeHtml(r.id)}" ${checked} />
        <span>${escapeHtml(r.title)}</span>
      </label>`;
    })
    .join("");

  return `
    <section class="panel">
      <h2>3. Supervisor briefing (cloud, after approval)</h2>
      <p class="lede">This step uses <code>PREFER_IN_CLOUD</code> with the same default cloud model for a single briefing and for synthesis: <strong>Gemini 3.5 Flash-Lite</strong>. <code>gemini-3.8-flash</code> is optional via the selector or Remote Config. Only the approved redacted record is sent.</p>
      <label class="field" style="max-width:24rem">Briefing model
        <select id="briefing-model">${modelOptions(state.flags.cloudModel)}</select>
      </label>
      ${!rec ? `<p>Open an approved interview first.</p>` : ""}
      ${rec?.hygiene ? `<div class="row">
        <button class="btn btn-primary" type="button" data-action="run-briefing" ${!live || canSendToCloud(rec).ok === false ? "disabled" : ""}>Generate supervisor briefing</button>
      </div>` : ""}
      ${brief ? `
        <div class="meta-line" style="margin:12px 0">${metaBadge(brief.meta)}</div>
        <h3 style="margin:0 0 6px">${escapeHtml(brief.title)}</h3>
        <p>${escapeHtml(brief.executiveSummary)}</p>
        <p><strong>Consent:</strong> ${escapeHtml(brief.consentStatus)}</p>
        ${listBlock("Urgent issues", brief.urgentIssues)}
        ${listBlock("Clinic or supply flags", brief.clinicOrSupplyFlags)}
        ${listBlock("Recommended actions", brief.recommendedActions)}
        ${listBlock("Remaining risks", brief.remainingRisks)}
      ` : ""}
    </section>
    <section class="panel">
      <h2>Cross-interview synthesis</h2>
      <p class="lede">Choose two or more approved redacted interviews. This is a multi-item task that uses <code>PREFER_IN_CLOUD</code>. The default model is the same Flash-Lite used for a single briefing; you can opt into <code>gemini-3.8-flash</code> if you want a heavier pass.</p>
      <label class="field" style="max-width:24rem;margin-bottom:10px">Synthesis model
        <select id="synthesis-model">${modelOptions(state.flags.synthesisModel)}</select>
      </label>
      ${synthChoices || `<p class="lede">Approve at least two redacted interviews first.</p>`}
      <button class="btn btn-primary" type="button" data-action="run-synthesis" ${!live ? "disabled" : ""}>Synthesize approved interviews</button>
      ${
        state.synthesis
          ? `<div class="meta-line" style="margin:12px 0">${metaBadge(state.synthesis.meta)}</div>
             <h3>${escapeHtml(state.synthesis.title)}</h3>
             <p>${escapeHtml(state.synthesis.executiveSummary)}</p>
             ${state.synthesis.consentCompliance ? `<p><strong>Consent compliance:</strong> ${escapeHtml(state.synthesis.consentCompliance)}</p>` : ""}
             ${listBlock("Patterns", state.synthesis.patterns ?? [])}
             ${listBlock("Urgent issues", state.synthesis.urgentIssues)}
             ${listBlock("Clinic or supply flags", state.synthesis.clinicOrSupplyFlags)}
             ${listBlock("Recommended actions", state.synthesis.recommendedActions)}`
          : ""
      }
    </section>
  `;
}

function listBlock(title: string, items: string[]): string {
  if (!items.length) return "";
  return `<h3 style="margin:12px 0 6px;font-size:0.9rem">${escapeHtml(title)}</h3><ul class="brief-list">${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
}

function modelOptions(selected: FreeCloudModel): string {
  return FREE_CLOUD_MODELS.map((model) => {
    const current = model === selected ? "selected" : "";
    return `<option value="${model}" ${current}>${escapeHtml(cloudModelLabel(model))} (${model})</option>`;
  }).join("");
}

function clearSessionError(event: "hygiene-start" | "privacy-lock-toggle" | "hygiene-success"): void {
  state.error = clearedSessionError(event);
  root?.querySelectorAll("[data-error-banner='session']").forEach((el) => el.remove());
}

function syncPrivacyLockUi(on: boolean): void {
  const label = root.querySelector(".lock-toggle");
  if (label) label.classList.toggle("off", !on);
  const box = root.querySelector<HTMLInputElement>("[data-action='toggle-lock']");
  if (box) box.checked = on;
  const pills = root.querySelectorAll(".top-meta .pill");
  pills.forEach((pill) => {
    const text = pill.textContent ?? "";
    if (text.includes("Privacy Lock")) {
      pill.className = on ? "pill pill-lock" : "pill pill-ok";
      pill.textContent = on ? "Privacy Lock on" : "Privacy Lock off";
    }
  });
  const runBtn = root.querySelector<HTMLButtonElement>("[data-action='run-hygiene']");
  if (runBtn) runBtn.textContent = hygieneRunButtonLabel(on);
  const photoNotice = root.querySelector<HTMLElement>("[data-photo-privacy-notice]");
  if (photoNotice && state.captureImage) {
    const estimatedBytes = estimateHygienePayloadBytes(
      { rawNotes: state.captureNotes, image: state.captureImage },
      state.flags.redactionStrictness,
    );
    photoNotice.className = `callout ${on ? "callout-warn" : "callout-bad"}`;
    photoNotice.setAttribute("data-photo-privacy-notice", "");
    photoNotice.textContent = photoPrivacyNotice({ privacyLock: on, estimatedBytes });
  }
}

function renderBenchmark(live: boolean): string {
  const rows = state.benchmarkRows;
  const table = rows
    ? `<table class="score">
      <thead><tr>
        <th>Interview</th>
        <th>Baseline PII recall</th>
        <th>Baseline consent</th>
        <th>Baseline contradictions</th>
        <th>Live Hybrid AI PII recall</th>
        <th>Live consent</th>
        <th>Live contradictions</th>
        <th>AI source</th>
      </tr></thead>
      <tbody>
        ${rows
          .map((r) => {
            const ai = r.ai;
            return `<tr>
              <td>${escapeHtml(r.title)}</td>
              <td class="num">${pct(r.baseline.piiRecall)} <small>(${r.baseline.piiCaught}/${r.baseline.piiTotal})</small></td>
              <td>${r.baseline.consentCorrect ? "correct" : "miss"} / gap ${r.baseline.consentGapCaught ? "caught" : "missed"}</td>
              <td class="num">${r.baseline.contradictionsCaught}/${r.baseline.contradictionsTotal}</td>
              <td class="num">${ai ? `${pct(ai.piiRecall)} (${ai.piiCaught}/${ai.piiTotal})` : "—"}</td>
              <td>${ai ? `${ai.consentCorrect ? "correct" : "miss"} / gap ${ai.consentGapCaught ? "caught" : "missed"}` : "Connect Live Hybrid AI"}</td>
              <td class="num">${ai ? `${ai.contradictionsCaught}/${ai.contradictionsTotal}` : "—"}</td>
              <td>${ai?.source ? escapeHtml(ai.source) : "not run"}</td>
            </tr>`;
          })
          .join("")}
      </tbody>
    </table>`
    : "";

  return `<section class="panel">
    <h2>About &amp; seeded benchmark</h2>
    <p class="lede">FieldKeep is <strong>paper-to-handover hybrid AI</strong> for primary health clinics and outreach teams. It is not a replacement for ODK, Kobo or other CAPI apps. Those tools already work offline and can flag inconsistent numeric or checkbox answers on a structured form. FieldKeep is for the unstructured layer those tools do not cover: paper shift registers, referral slips, and free-text or Pidgin handover notes, where patient names and phone numbers sit next to clinical findings and fixed skip-logic cannot redact an identity or summarize a shift change.</p>
    <p class="lede">The table below compares FieldKeep’s structured AI hygiene with a naive regex/keyword baseline on the five synthetic text handovers. The baseline column is deterministic and always available. The Live Hybrid AI column is filled only when Firebase is connected and the model actually ran — never with a mock. The two sample paper forms in Capture are also synthetic; they are meant for a live multimodal demo, not this text baseline.</p>
    <div class="row">
      <button class="btn" type="button" data-action="run-baseline">Run Synthetic Benchmark Baseline</button>
      <button class="btn btn-primary" type="button" data-action="run-ai-benchmark" ${!live ? "disabled" : ""}>Run Live Hybrid AI benchmark</button>
    </div>
    ${state.benchmarkRunning ? `<p class="lede">Running…</p>` : ""}
    ${table}
    <div class="footer-note">
      <strong>Honest limits.</strong> On-device inference on the web requires Chrome desktop 139 or higher with the Prompt API / Gemma 4 flags enabled. Phones and other browsers can fall back to the cloud for text — and, if Privacy Lock is off, for a paper photo — only when the lock is off. If Privacy Lock is on, a missing Nano model fails closed and nothing is sent. All demo registers, slips and notes are synthetic. The regex baseline is intentionally naive — it usually catches phone numbers and a few cued names, and it is weak on contradiction detection. A result is not reported as AI unless the Firebase AI Logic SDK returned it, including a real <code>inferenceSource</code>.
    </div>
  </section>`;
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function bind() {
  root.querySelectorAll<HTMLButtonElement>("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab as Tab;
      render();
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const rec = state.library.find((r) => r.id === btn.dataset.open);
      if (rec) {
        state.current = rec;
        state.tab = rec.hygiene ? "review" : "capture";
        if (!rec.hygiene) {
          state.captureTitle = rec.title;
          state.captureNotes = rec.rawNotes;
          state.captureFixtureId = rec.fixtureId;
          state.capturePaperSampleId = PAPER_SAMPLES.some((s) => s.id === rec.fixtureId)
            ? rec.fixtureId
            : undefined;
          state.captureImage = rec.image;
        }
        render();
      }
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-fixture]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fixture = SYNTHETIC_FIXTURES.find((f) => f.id === btn.dataset.fixture);
      if (!fixture) return;
      state.captureFixtureId = fixture.id;
      state.capturePaperSampleId = undefined;
      state.captureTitle = fixture.title;
      state.captureNotes = fixture.notes;
      state.captureImage = undefined;
      render();
      const ta = document.getElementById("capture-notes") as HTMLTextAreaElement | null;
      ta?.focus();
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-paper-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sample = PAPER_SAMPLES.find((s) => s.id === btn.dataset.paperSample);
      if (!sample) return;
      void loadPaperSample(sample).catch((err) => {
        state.error = err instanceof Error ? err.message : String(err);
        render();
      });
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.reviewView = btn.dataset.view === "diff" ? "diff" : "side";
      persistReviewEdits();
      render();
    });
  });

  const title = document.getElementById("capture-title") as HTMLInputElement | null;
  title?.addEventListener("input", () => {
    state.captureTitle = title.value;
  });
  const notes = document.getElementById("capture-notes") as HTMLTextAreaElement | null;
  notes?.addEventListener("input", () => {
    state.captureNotes = notes.value;
  });
  const red = document.getElementById("review-redacted") as HTMLTextAreaElement | null;
  red?.addEventListener("input", () => {
    if (state.current) state.current.editedRedactedNotes = red.value;
  });
  const file = document.getElementById("capture-image") as HTMLInputElement | null;
  file?.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    if (chosen.type !== "image/jpeg" && chosen.type !== "image/png") {
      state.error = "Only JPEG or PNG images can be used for paper-form hygiene.";
      render();
      return;
    }
    const dataUrl = await readBlobAsDataUrl(chosen);
    state.capturePaperSampleId = undefined;
    state.captureImage = { mimeType: chosen.type, dataUrl };
    render();
  });

  root.querySelectorAll<HTMLInputElement>("[data-pii-index]").forEach((input) => {
    input.addEventListener("change", () => {
      if (!state.current?.hygiene) return;
      const list = (state.current.editedPii ?? state.current.hygiene.piiInventory).map((p) => ({ ...p }));
      const idx = Number(input.dataset.piiIndex);
      if (list[idx]) list[idx].original = input.value;
      state.current.editedPii = list;
    });
  });

  const lockBox = root.querySelector<HTMLInputElement>("[data-action='toggle-lock']");
  lockBox?.addEventListener("input", () => {
    state.privacyLock = Boolean(lockBox.checked);
    clearSessionError("privacy-lock-toggle");
    syncPrivacyLockUi(state.privacyLock);
  });
  delegate("init-device", "click", onInitDevice);
  delegate("run-hygiene", "click", onRunHygiene);
  delegate("save-draft", "click", onSaveDraft);
  delegate("clear-capture", "click", () => {
    state.captureTitle = "";
    state.captureNotes = "";
    state.captureFixtureId = undefined;
    state.capturePaperSampleId = undefined;
    state.captureImage = undefined;
    render();
  });
  delegate("followups", "click", onFollowups);
  delegate("approve", "change", onApprove);
  delegate("ack-consent", "change", onAckConsent);
  delegate("goto-briefing", "click", () => {
    persistReviewEdits();
    state.tab = "briefing";
    render();
  });
  delegate("delete-current", "click", onDelete);
  delegate("run-briefing", "click", onBriefing);
  delegate("run-synthesis", "click", onSynthesis);
  delegate("run-baseline", "click", () => runBenchmark(false));
  delegate("run-ai-benchmark", "click", () => runBenchmark(true));

  root.querySelectorAll<HTMLInputElement>("[data-synth]").forEach((box) => {
    box.addEventListener("change", () => {
      const id = box.dataset.synth;
      if (id) state.selectedSynth[id] = box.checked;
    });
  });
  const briefingModel = document.getElementById("briefing-model") as HTMLSelectElement | null;
  briefingModel?.addEventListener("change", () => {
    if (FREE_CLOUD_MODELS.includes(briefingModel.value as FreeCloudModel)) {
      state.flags.cloudModel = briefingModel.value as FreeCloudModel;
    }
  });
  const synthesisModel = document.getElementById("synthesis-model") as HTMLSelectElement | null;
  synthesisModel?.addEventListener("change", () => {
    if (FREE_CLOUD_MODELS.includes(synthesisModel.value as FreeCloudModel)) {
      state.flags.synthesisModel = synthesisModel.value as FreeCloudModel;
    }
  });
}

function delegate(action: string, event: "click" | "change", handler: () => void | Promise<void>) {
  const el = root.querySelector(`[data-action="${action}"]`);
  el?.addEventListener(event, (ev) => {
    ev.preventDefault();
    void Promise.resolve(handler()).catch((err) => {
      state.busy = null;
      state.error = err instanceof Error ? err.message : String(err);
      render();
    });
  });
}

async function onInitDevice() {
  if (!state.runtime) throw new Error("Connect Firebase first.");
  state.deviceStatus = "downloading";
  state.deviceProgress = 0;
  state.deviceError = null;
  state.notice = null;
  render();
  try {
    await state.runtime.initializeOnDevice((fraction) => {
      state.deviceProgress = fraction;
      const bar = root.querySelector<HTMLElement>(".progress > span");
      if (bar) bar.style.width = `${Math.round(fraction * 100)}%`;
    });
    const availability = await probeLanguageModelAvailability();
    state.diagnostics = {
      ...probeChrome(),
      promptApiAvailability: availability,
    };
    state.diagnostics.notes = [
      ...state.diagnostics.notes,
      ...availabilityNotes(availability),
    ];
    if (availability.status !== "available" || !state.runtime.onDeviceReady) {
      state.deviceStatus = "unavailable";
      state.deviceProgress = 0;
      state.deviceError = ON_DEVICE_UNAVAILABLE_MESSAGE;
      state.notice = null;
      render();
      return;
    }
    state.deviceStatus = "ready";
    state.deviceProgress = 1;
    state.notice = "On-device model is ready. You can now go offline and still run hygiene.";
    render();
  } catch (err) {
    const availability = await probeLanguageModelAvailability();
    state.diagnostics = {
      ...probeChrome(),
      promptApiAvailability: availability,
    };
    state.diagnostics.notes = [
      ...state.diagnostics.notes,
      ...availabilityNotes(availability),
    ];
    const message = err instanceof Error ? err.message : String(err);
    const unavailable =
      availability.status === "unavailable" ||
      availability.status === "missing" ||
      message === ON_DEVICE_UNAVAILABLE_MESSAGE;
    state.deviceStatus = unavailable ? "unavailable" : "error";
    state.deviceError = unavailable ? ON_DEVICE_UNAVAILABLE_MESSAGE : message;
    state.notice = null;
    render();
  }
}

async function onSaveDraft() {
  const rec = createInterview({
    title: state.captureTitle || "Untitled handover",
    rawNotes: state.captureNotes,
    fixtureId: state.captureFixtureId,
    image: state.captureImage,
  });
  await saveInterview(rec);
  state.current = rec;
  state.library = await listInterviews();
  state.notice = "Draft saved in this browser (IndexedDB). Raw notes and paper photos did not leave the device.";
  render();
}

async function onRunHygiene() {
  if (!state.runtime) throw new Error("Connect Firebase first to run Live Hybrid AI.");
  clearSessionError("hygiene-start");
  state.busy = state.privacyLock ? "Running on-device hygiene…" : "Running hygiene (cloud fallback allowed)…";
  render();
  const rec = createInterview({
    title: state.captureTitle || "Untitled handover",
    rawNotes: state.captureNotes,
    fixtureId: state.captureFixtureId,
    image: state.captureImage,
  });
  const { hygiene, meta } = await runHygiene(rec, {
    runtime: state.runtime,
    privacyLock: state.privacyLock,
    strictness: state.flags.redactionStrictness,
  });
  rec.hygiene = hygiene;
  rec.hygieneMeta = meta;
  rec.title = hygiene.interviewTitle || rec.title;
  rec.editedRedactedNotes = hygiene.redactedNotes;
  rec.editedPii = hygiene.piiInventory;
  await saveInterview(rec);
  state.current = rec;
  state.library = await listInterviews();
  state.busy = null;
  clearSessionError("hygiene-success");
  state.notice = `Hygiene finished · ${meta.source === "on_device" ? "on this device" : "in the cloud"} · ${meta.latencyMs} ms · ${meta.payloadBytesToCloud} B sent to the cloud.`;
  state.tab = "review";
  render();
}

function persistReviewEdits() {
  const red = document.getElementById("review-redacted") as HTMLTextAreaElement | null;
  if (red && state.current) state.current.editedRedactedNotes = red.value;
}

async function persistCurrent() {
  if (!state.current) return;
  persistReviewEdits();
  await saveInterview(state.current);
  state.library = await listInterviews();
}

async function onFollowups() {
  if (!state.runtime || !state.current) return;
  state.busy = "Suggesting follow-up questions…";
  render();
  persistReviewEdits();
  state.current.followups = await runFollowups(state.current, state.runtime, state.privacyLock);
  await persistCurrent();
  state.busy = null;
  state.notice = "Follow-up questions are ready. They were generated from the redacted record only.";
  render();
}

async function onApprove() {
  if (!state.current) return;
  const box = root.querySelector<HTMLInputElement>("[data-action='approve']");
  persistReviewEdits();
  const approved = Boolean(box?.checked);
  state.current.approval = {
    approved,
    approvedAt: approved ? new Date().toISOString() : undefined,
    consentAcknowledged: state.current.approval?.consentAcknowledged ?? false,
  };
  await persistCurrent();
  render();
}

async function onAckConsent() {
  if (!state.current) return;
  const box = root.querySelector<HTMLInputElement>("[data-action='ack-consent']");
  state.current.approval = {
    approved: state.current.approval?.approved ?? false,
    approvedAt: state.current.approval?.approvedAt,
    consentAcknowledged: Boolean(box?.checked),
  };
  await persistCurrent();
  render();
}

async function onDelete() {
  if (!state.current) return;
  if (!confirm("Delete this interview from this browser? This cannot be undone.")) return;
  await deleteInterview(state.current.id);
  state.current = null;
  state.library = await listInterviews();
  state.tab = "capture";
  state.notice = "Deleted from this device.";
  render();
}

async function onBriefing() {
  if (!state.runtime || !state.current) return;
  persistReviewEdits();
  state.busy = "Generating supervisor briefing in the cloud from the approved redacted record…";
  render();
  state.current.briefing = await runBriefing(state.current, state.runtime, state.flags.cloudModel);
  await persistCurrent();
  state.busy = null;
  render();
}

async function onSynthesis() {
  if (!state.runtime) return;
  const records = state.library.filter((r) => state.selectedSynth[r.id]);
  state.busy = "Synthesizing approved redacted interviews…";
  render();
  state.synthesis = await runSynthesis(records, state.runtime, state.flags.synthesisModel);
  state.busy = null;
  render();
}

async function runBenchmark(withAi: boolean) {
  state.benchmarkRunning = true;
  state.error = null;
  render();
  const rows: BenchmarkRow[] = SYNTHETIC_FIXTURES.map((fixture) => {
    const baseline = applyBaselineRedaction(fixture.notes);
    const b = scoreBaseline(fixture.groundTruth, baseline);
    return {
      fixtureId: fixture.id,
      title: fixture.title,
      baseline: {
        piiRecall: b.piiRecall,
        piiCaught: b.piiCaught,
        piiTotal: b.piiTotal,
        consentCorrect: b.consentCorrect,
        consentGapCaught: b.consentGapCaught,
        contradictionsCaught: b.contradictionsCaught,
        contradictionsTotal: b.contradictionsTotal,
        redactedNotes: baseline.redactedNotes,
      },
    };
  });
  if (withAi) {
    if (!state.runtime) {
      state.benchmarkRunning = false;
      state.error = "Live Hybrid AI benchmark needs a connected Firebase Spark project.";
      state.benchmarkRows = rows;
      render();
      return;
    }
    for (const row of rows) {
      const fixture = SYNTHETIC_FIXTURES.find((f) => f.id === row.fixtureId)!;
      try {
        const { hygiene, meta } = await runHygiene(
          { rawNotes: fixture.notes },
          { runtime: state.runtime, privacyLock: state.privacyLock, strictness: state.flags.redactionStrictness },
        );
        const s = scoreHygiene(fixture.groundTruth, hygiene);
        row.ai = {
          piiRecall: s.piiRecall,
          piiCaught: s.piiCaught,
          piiTotal: s.piiTotal,
          consentCorrect: s.consentCorrect,
          consentGapCaught: s.consentGapCaught,
          contradictionsCaught: s.contradictionsCaught,
          contradictionsTotal: s.contradictionsTotal,
          source: meta.source,
          redactedNotes: hygiene.redactedNotes,
        };
      } catch (err) {
        state.error = `AI benchmark stopped on ${fixture.id}: ${err instanceof Error ? err.message : String(err)}`;
        break;
      }
    }
    state.benchmarkAiRan = rows.some((r) => r.ai);
  }
  state.benchmarkRows = rows;
  state.benchmarkRunning = false;
  render();
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the image"));
    reader.readAsDataURL(blob);
  });
}

async function loadPaperSample(sample: (typeof PAPER_SAMPLES)[number]): Promise<void> {
  const res = await fetch(sample.src);
  if (!res.ok) {
    throw new Error(`Could not load the sample form ${sample.filename}.`);
  }
  const blob = await res.blob();
  const dataUrl = await readBlobAsDataUrl(blob);
  state.capturePaperSampleId = sample.id;
  state.captureFixtureId = sample.id;
  state.captureTitle = sample.title;
  state.captureNotes = sample.notes;
  state.captureImage = { mimeType: "image/jpeg", dataUrl };
  render();
}
