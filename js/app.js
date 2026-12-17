import { buildPlan, microSteps, verbKind, kindOf, estimateMinutes, findDeadline, detectLang } from "./engine.js";
import { STRINGS, fmtMinutes } from "./i18n.js";

// ------------------------------------------------------------------ state & storage

const KEY = "stepwise.v1";
const DEFAULT_SETTINGS = {
  font: "system", size: 18, line: 1.6, letter: 0, word: 0, theme: "light",
  ruler: false, boldStarts: true, motion: false, contrast: false, rate: 1, voice: "",
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
const saved = load();
const state = {
  ui: saved.ui || guessUiLang(),
  settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) },
  plan: saved.plan || null,
  input: saved.input || "",
  focusIndex: 0,
};

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ui: state.ui, settings: state.settings, plan: state.plan, input: state.input }));
  } catch { /* storage can be unavailable (private mode); the app still works */ }
}

function guessUiLang() {
  const l = (navigator.language || "en").slice(0, 2);
  return l === "ru" ? "ru" : l === "kk" ? "kk" : "en";
}

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const T = () => STRINGS[state.ui];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const get = (obj, path) => path.split(".").reduce((o, k) => (o ? o[k] : undefined), obj);

function announce(msg) {
  const a = $("#announcer");
  a.textContent = "";
  setTimeout(() => { a.textContent = msg; }, 50);
}

// ------------------------------------------------------------------ icons per kind

const ICONS = {
  read: '<path d="M3 5h6a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h7z"/>',
  write: '<path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/>',
  solve: '<path d="M5 5h14v14H5zM8 9h3M9.5 7.5v3M13 9h3M8 15l3-3M8 12l3 3M13 14h3M13 16h3"/>',
  memorize: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  make: '<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>',
  submit: '<path d="M4 12l16-8-6 16-3-7zM11 13l9-9"/>',
  review: '<path d="M4 12l5 5L20 6"/>',
  other: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[k] || ICONS.other}</svg>`;

// ------------------------------------------------------------------ settings

function applySettings() {
  const s = state.settings;
  const root = document.documentElement;
  root.style.setProperty("--size", `${s.size}px`);
  root.style.setProperty("--line", s.line);
  root.style.setProperty("--letter", `${s.letter}em`);
  root.style.setProperty("--word", `${s.word}em`);
  root.dataset.font = s.font;
  root.dataset.theme = s.theme;
  root.dataset.contrast = String(s.contrast);
  root.dataset.motion = String(s.motion);
  $("#ruler").hidden = !s.ruler;
  const f = $(".settings-form");
  f.font.value = s.font;
  f.theme.value = s.theme;
  for (const k of ["size", "line", "letter", "word", "rate"]) f[k].value = s[k];
  for (const k of ["ruler", "boldStarts", "motion", "contrast"]) f[k].checked = s[k];
  $("#size-out").textContent = `${s.size}px`;
  $("#line-out").textContent = Number(s.line).toFixed(1);
  $("#letter-out").textContent = Number(s.letter).toFixed(2);
  $("#word-out").textContent = Number(s.word).toFixed(2);
  $("#rate-out").textContent = `${Number(s.rate).toFixed(1)}×`;
}

function readSettingsForm() {
  const f = $(".settings-form");
  state.settings = {
    ...state.settings,
    font: f.font.value, theme: f.theme.value,
    size: Number(f.size.value), line: Number(f.line.value), letter: Number(f.letter.value),
    word: Number(f.word.value), rate: Number(f.rate.value), voice: f.voice.value,
    ruler: f.ruler.checked, boldStarts: f.boldStarts.checked, motion: f.motion.checked, contrast: f.contrast.checked,
  };
  applySettings();
  persist();
  if (state.plan) renderPlan();
}

$(".settings-form").addEventListener("input", readSettingsForm);
$(".settings-form").addEventListener("change", readSettingsForm);
$("#open-settings").addEventListener("click", () => { fillVoices(); $("#settings").showModal(); });
$("#reset-settings").addEventListener("click", () => {
  state.settings = { ...DEFAULT_SETTINGS };
  applySettings(); persist();
  if (state.plan) renderPlan();
});

// reading ruler follows the pointer and keyboard focus
let rulerY = 200;
function placeRuler(y) {
  rulerY = y;
  const r = $("#ruler");
  r.style.top = `${Math.max(0, y - r.offsetHeight / 2)}px`;
}
addEventListener("pointermove", (e) => { if (state.settings.ruler) placeRuler(e.clientY); }, { passive: true });
addEventListener("focusin", (e) => {
  if (!state.settings.ruler) return;
  const b = e.target.getBoundingClientRect();
  placeRuler(b.top + b.height / 2);
});
addEventListener("scroll", () => { if (state.settings.ruler) placeRuler(rulerY); }, { passive: true });

// ------------------------------------------------------------------ language

function applyUiLang() {
  const t = T();
  document.documentElement.lang = state.ui;
  for (const el of $$("[data-i18n]")) {
    const v = get(t, el.dataset.i18n);
    if (typeof v === "string") el.textContent = v;
  }
  for (const el of $$("[data-i18n-placeholder]")) el.placeholder = get(t, el.dataset.i18nPlaceholder);
  for (const b of $$(".lang button")) b.setAttribute("aria-pressed", String(b.dataset.lang === state.ui));
  if (state.plan) renderPlan();
  if (!$("#focus-view").hidden) renderFocus();
  updateTimerButton();
}
for (const b of $$(".lang button")) b.addEventListener("click", () => { state.ui = b.dataset.lang; persist(); applyUiLang(); });

// ------------------------------------------------------------------ speech

const synth = window.speechSynthesis;
const LANG_TAG = { en: "en-US", ru: "ru-RU", kk: "kk-KZ" };

function voicesFor(lang) {
  if (!synth) return [];
  return synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith(lang));
}

function fillVoices() {
  const sel = $("#voice-select");
  const lang = state.plan?.lang || state.ui;
  const list = [...voicesFor(lang), ...(lang === "kk" ? voicesFor("ru") : [])];
  sel.innerHTML = `<option value="">${esc(T().settings.autoVoice)}</option>` +
    list.map((v) => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("");
  sel.value = list.some((v) => v.name === state.settings.voice) ? state.settings.voice : "";
}
if (synth) synth.addEventListener?.("voiceschanged", fillVoices);

let speakingEl = null;
function stopSpeaking() {
  if (synth) synth.cancel();
  if (speakingEl) {
    speakingEl.querySelectorAll(".w.speaking").forEach((w) => w.classList.remove("speaking"));
    speakingEl = null;
  }
  $("#listen-input").textContent = T().listen;
}

/** Speak text; if an element is given, highlight each word as it is spoken. */
function speak(text, lang, el) {
  if (!synth) return;
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANG_TAG[lang] || "en-US";
  u.rate = state.settings.rate;
  const all = synth.getVoices();
  const chosen = all.find((v) => v.name === state.settings.voice) || voicesFor(lang)[0] || (lang === "kk" ? voicesFor("ru")[0] : null);
  if (chosen) { u.voice = chosen; u.lang = chosen.lang; }
  if (el) {
    speakingEl = el;
    const spans = [...el.querySelectorAll(".w")];
    u.onboundary = (e) => {
      if (e.name && e.name !== "word") return;
      spans.forEach((s) => s.classList.toggle("speaking", Number(s.dataset.start) <= e.charIndex && e.charIndex < Number(s.dataset.end)));
    };
  }
  u.onend = u.onerror = () => stopSpeaking();
  synth.speak(u);
}

/** Wrap each word so it can be highlighted while read aloud; bold the action word if enabled. */
function wordsHtml(text, lang) {
  let out = "";
  let boldDone = !state.settings.boldStarts;
  const re = /[\p{L}\d'’-]+/gu;
  let last = 0;
  let m;
  const tokens = [];
  while ((m = re.exec(text))) tokens.push({ w: m[0], i: m.index });
  tokens.forEach((tok, n) => {
    out += esc(text.slice(last, tok.i));
    let html = `<span class="w" data-start="${tok.i}" data-end="${tok.i + tok.w.length}">${esc(tok.w)}</span>`;
    if (!boldDone && verbKind(tok.w, lang, tokens[n + 1]?.w || "")) {
      html = `<strong>${html}</strong>`;
      boldDone = true;
    }
    out += html;
    last = tok.i + tok.w.length;
  });
  return out + esc(text.slice(last));
}

// ------------------------------------------------------------------ input

const textarea = $("#task-text");
textarea.value = state.input;
textarea.addEventListener("input", () => { state.input = textarea.value; persist(); });

$("#try-example").addEventListener("click", () => {
  textarea.value = T().exampleText;
  state.input = textarea.value;
  persist();
  textarea.focus();
});

$("#listen-input").addEventListener("click", () => {
  if (synth && synth.speaking) { stopSpeaking(); return; }
  const text = textarea.value.trim();
  if (!text) return showError(T().emptyError);
  speak(text, detectLang(text));
  $("#listen-input").textContent = T().stop;
});

function showError(msg) {
  const e = $("#task-error");
  e.textContent = msg;
  e.hidden = !msg;
  if (msg) textarea.focus();
}

$("#make-steps").addEventListener("click", () => {
  const text = textarea.value.trim();
  if (!text) return showError(T().emptyError);
  showError("");
  state.plan = buildPlan(text);
  persist();
  renderPlan();
  $("#plan-view").hidden = false;
  $("#plan-title").focus?.();
  $("#plan-view").scrollIntoView({ behavior: state.settings.motion ? "auto" : "smooth", block: "start" });
  announce(T().announceBuilt(state.plan.steps.length));
});

// ------------------------------------------------------------------ plan

function totals() {
  const steps = state.plan.steps;
  const done = steps.filter((s) => s.done).length;
  const left = steps.filter((s) => !s.done).reduce((n, s) => n + s.minutes, 0);
  return { done, n: steps.length, left };
}

function renderPlan() {
  const p = state.plan;
  const t = T();
  if (!p) { $("#plan-view").hidden = true; return; }
  $("#plan-view").hidden = false;
  const { done, n, left } = totals();

  const chips = [`<span class="chip">${esc(t.summarySteps(n))}</span>`];
  if (n) chips.push(`<span class="chip">${esc(t.summaryTime(left || 0))}</span>`);
  if (p.deadline) chips.push(`<span class="chip due">${esc(t.due)}: ${esc(p.deadline)}</span>`);
  $("#plan-summary").innerHTML = chips.join("");

  const pct = n ? Math.round((done / n) * 100) : 0;
  $("#progress").setAttribute("aria-valuenow", String(pct));
  $("#progress").setAttribute("aria-valuetext", t.doneCount(done, n));
  $("#progress-bar").style.width = `${pct}%`;
  $("#progress-text").textContent = t.doneCount(done, n);

  $("#needs-box").hidden = !p.materials.length;
  $("#needs-list").innerHTML = p.materials.map((m) => `<li>${esc(m)}</li>`).join("");
  $("#context-box").hidden = !p.context.length;
  $("#context-list").innerHTML = p.context.map((c) => `<li>${esc(c)}</li>`).join("");

  const list = $("#steps");
  list.innerHTML = p.steps.length ? "" : `<li class="hint">${esc(t.noSteps)}</li>`;
  p.steps.forEach((s, i) => list.appendChild(stepItem(s, i)));

  const allDone = n > 0 && done === n;
  $("#all-done").hidden = !allDone;
  $("#all-done").textContent = t.allDone;
  $("#start-focus").disabled = !n || allDone;
}

function stepItem(s, i) {
  const t = T();
  const lang = state.plan.lang;
  const li = document.createElement("li");
  li.className = `step${s.done ? " done" : ""}`;
  li.dataset.id = s.id;
  const textId = `st-${s.id}`;
  li.innerHTML = `
    <label class="check">
      <input type="checkbox" ${s.done ? "checked" : ""} aria-labelledby="${textId}" aria-describedby="num-${s.id}">
      <span class="box-ui" aria-hidden="true"></span>
    </label>
    <div>
      <span class="step-num" id="num-${s.id}">${esc(t.focusStep(i + 1, state.plan.steps.length))}</span>
      <p class="step-text" id="${textId}" lang="${lang}">${wordsHtml(s.text, lang)}</p>
      <div class="step-meta">
        <span class="chip kind">${icon(s.kind)}${esc(t.kinds[s.kind] || t.kinds.other)}</span>
        <span class="chip">~${esc(fmtMinutes(s.minutes, state.ui))}</span>
        ${s.deadline ? `<span class="chip due">${esc(t.due)}: ${esc(s.deadline)}</span>` : ""}
      </div>
      ${s.notes.length ? `<ul class="notes" lang="${lang}">${s.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      <div class="step-actions">
        <button type="button" class="btn small" data-act="read" aria-describedby="${textId}"><span aria-hidden="true">🔊</span> ${esc(t.listenStep)}</button>
        <button type="button" class="btn small" data-act="stuck" aria-expanded="false">${esc(t.stuck)}</button>
        <button type="button" class="btn small ghost" data-act="edit">${esc(t.edit)}</button>
        <button type="button" class="btn small ghost" data-act="remove">${esc(t.remove)}</button>
      </div>
      <div class="tiny" hidden></div>
    </div>`;

  li.querySelector("input").addEventListener("change", (e) => {
    s.done = e.target.checked;
    persist();
    renderPlan();
    const { done, n } = totals();
    announce(t.announceDone(done, n));
    const again = $(`.step[data-id="${s.id}"] input`);
    again?.focus();
  });
  li.querySelector('[data-act="read"]').addEventListener("click", () => speak(s.text, lang, li.querySelector(".step-text")));
  li.querySelector('[data-act="stuck"]').addEventListener("click", (e) => toggleTiny(s, li.querySelector(".tiny"), e.currentTarget));
  li.querySelector('[data-act="edit"]').addEventListener("click", () => editStep(s, li));
  li.querySelector('[data-act="remove"]').addEventListener("click", () => {
    const idx = state.plan.steps.indexOf(s);
    state.plan.steps.splice(idx, 1);
    persist();
    renderPlan();
    const next = $$(".step input")[Math.min(idx, state.plan.steps.length - 1)];
    (next || $("#add-step")).focus();
  });
  return li;
}

function toggleTiny(s, box, btn, onUse) {
  const t = T();
  if (!box.hidden) { box.hidden = true; btn.setAttribute("aria-expanded", "false"); return; }
  const tiny = microSteps(s, STRINGS[state.plan.lang].stuckTemplates);
  box.innerHTML = `<h3>${esc(t.stuckTitle)}</h3><ol lang="${state.plan.lang}">${tiny.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
    <button type="button" class="btn small primary">${esc(t.useTiny)}</button>`;
  box.hidden = false;
  btn.setAttribute("aria-expanded", "true");
  box.querySelector("button").addEventListener("click", () => {
    const idx = state.plan.steps.indexOf(s);
    const per = Math.max(5, Math.round(s.minutes / tiny.length / 5) * 5);
    const replacement = tiny.map((text, k) => ({
      id: `${s.id}-${k}`, text, kind: s.kind, minutes: per, deadline: k === tiny.length - 1 ? s.deadline : null, notes: [], done: false,
    }));
    state.plan.steps.splice(idx, 1, ...replacement);
    persist();
    renderPlan();
    if (onUse) onUse(idx);
    else $(`.step[data-id="${replacement[0].id}"] input`)?.focus();
  });
}

function editStep(s, li) {
  const t = T();
  const p = li.querySelector(".step-text");
  const area = document.createElement("textarea");
  area.className = "edit-area";
  area.value = s.text;
  area.setAttribute("aria-label", t.edit);
  p.replaceWith(area);
  area.focus();
  const btn = li.querySelector('[data-act="edit"]');
  btn.textContent = t.save;
  const finish = () => {
    const v = area.value.trim();
    if (v) {
      s.text = v;
      s.kind = kindOf(v, state.plan.lang);
      s.minutes = estimateMinutes(v, s.kind);
      s.deadline = findDeadline(v, state.plan.lang);
    }
    persist();
    renderPlan();
    $(`.step[data-id="${s.id}"] [data-act="edit"]`)?.focus();
  };
  btn.replaceWith(btn.cloneNode(true));
  li.querySelector('[data-act="edit"]').addEventListener("click", finish);
  area.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(); } if (e.key === "Escape") renderPlan(); });
}

$("#add-step").addEventListener("click", () => {
  const t = T();
  const s = { id: `n${Date.now().toString(36)}`, text: t.newStep, kind: "other", minutes: 10, deadline: null, notes: [], done: false };
  state.plan.steps.push(s);
  persist();
  renderPlan();
  editStep(s, $(`.step[data-id="${s.id}"]`));
});

$("#print-plan").addEventListener("click", () => window.print());
$("#clear-plan").addEventListener("click", () => {
  stopSpeaking();
  state.plan = null;
  state.input = "";
  textarea.value = "";
  persist();
  renderPlan();
  textarea.focus();
});

// ------------------------------------------------------------------ focus mode

const timer = { total: 600, left: 600, running: false, handle: null };
const RING = 2 * Math.PI * 52;

function openFocus() {
  const steps = state.plan.steps;
  const first = steps.findIndex((s) => !s.done);
  state.focusIndex = first === -1 ? 0 : first;
  $("#input-view").hidden = true;
  $("#plan-view").hidden = true;
  $("#focus-view").hidden = false;
  $("#break-view").hidden = true;
  $(".focus-inner").hidden = false;
  renderFocus(true);
  $("#focus-step-text").setAttribute("tabindex", "-1");
  $("#focus-step-text").focus();
}

function closeFocus() {
  stopTimer();
  stopSpeaking();
  $("#focus-view").hidden = true;
  $("#input-view").hidden = false;
  renderPlan();
  $("#start-focus").focus();
}

function currentStep() { return state.plan.steps[state.focusIndex]; }

function renderFocus(resetTimer = false) {
  const t = T();
  const steps = state.plan.steps;
  const s = currentStep();
  if (!s) return closeFocus();
  const lang = state.plan.lang;
  $("#focus-count").textContent = t.focusStep(state.focusIndex + 1, steps.length);
  const ft = $("#focus-step-text");
  ft.lang = lang;
  ft.innerHTML = wordsHtml(s.text, lang);
  $("#focus-notes").innerHTML = [
    s.deadline ? `<li><span class="chip due">${esc(t.due)}: ${esc(s.deadline)}</span></li>` : "",
    ...s.notes.map((n) => `<li lang="${lang}">${esc(n)}</li>`),
  ].join("");
  const nextIdx = steps.findIndex((x, i) => i > state.focusIndex && !x.done);
  $("#next-up").textContent = nextIdx === -1 ? "" : `${t.nextUp}: ${steps[nextIdx].text}`;
  $("#focus-tiny").hidden = true;
  $("#focus-stuck").setAttribute("aria-expanded", "false");
  if (resetTimer) setTimer(s.minutes * 60);
  updateTimerButton();
}

function setTimer(seconds) {
  stopTimer();
  timer.total = seconds;
  timer.left = seconds;
  $("#timer-msg").textContent = "";
  drawTimer();
}

function drawTimer() {
  const m = Math.floor(timer.left / 60);
  const sec = timer.left % 60;
  $("#timer-time").textContent = `${m}:${String(sec).padStart(2, "0")}`;
  $("#ring-fill").style.strokeDashoffset = String(RING * (1 - timer.left / timer.total));
}

function updateTimerButton() {
  const t = T();
  const b = $("#timer-toggle");
  b.textContent = timer.running ? t.pause : timer.left < timer.total ? t.resume : t.start;
}

function startTimer() {
  if (timer.running || timer.left <= 0) return;
  timer.running = true;
  timer.handle = setInterval(() => {
    timer.left -= 1;
    drawTimer();
    if (timer.left <= 0) {
      stopTimer();
      $("#timer-msg").textContent = T().timeUp; // gentle: text only, no sound, no flashing
    }
  }, 1000);
  updateTimerButton();
}

function stopTimer() {
  timer.running = false;
  clearInterval(timer.handle);
  updateTimerButton();
}

$("#start-focus").addEventListener("click", openFocus);
$("#focus-back").addEventListener("click", closeFocus);
$("#timer-toggle").addEventListener("click", () => (timer.running ? stopTimer() : startTimer()));
$("#timer-reset").addEventListener("click", () => { setTimer(currentStep().minutes * 60); updateTimerButton(); });
$("#focus-done").addEventListener("click", () => {
  const s = currentStep();
  s.done = true;
  persist();
  const next = state.plan.steps.findIndex((x) => !x.done);
  const { done, n } = totals();
  announce(T().announceDone(done, n));
  if (next === -1) { closeFocus(); $("#all-done").focus?.(); return; }
  state.focusIndex = next;
  renderFocus(true);
  $("#focus-step-text").focus();
});
$("#focus-stuck").addEventListener("click", (e) => {
  toggleTiny(currentStep(), $("#focus-tiny"), e.currentTarget, (idx) => {
    state.focusIndex = idx;
    renderFocus(true);
    $("#focus-step-text").focus();
  });
});

let breakHandle = null;
$("#focus-break").addEventListener("click", () => {
  stopTimer();
  $(".focus-inner").hidden = true;
  $("#break-view").hidden = false;
  let left = 120;
  const draw = () => { $("#break-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
  draw();
  clearInterval(breakHandle);
  breakHandle = setInterval(() => { left -= 1; draw(); if (left <= 0) clearInterval(breakHandle); }, 1000);
  $("#break-end").focus();
});
$("#break-end").addEventListener("click", () => {
  clearInterval(breakHandle);
  $("#break-view").hidden = true;
  $(".focus-inner").hidden = false;
  $("#focus-step-text").focus();
});

// keyboard shortcuts in focus mode: Space = start/pause timer, Escape = back to list
addEventListener("keydown", (e) => {
  if ($("#focus-view").hidden || $("#settings").open) return;
  if (e.key === "Escape") closeFocus();
  const tag = (e.target.tagName || "").toLowerCase();
  if (e.key === " " && !["button", "input", "textarea", "select"].includes(tag)) {
    e.preventDefault();
    timer.running ? stopTimer() : startTimer();
  }
});

// ------------------------------------------------------------------ start

applySettings();
applyUiLang();
renderPlan();
