/* Live Sarthi on the phone: the screens. */

import { loadSetup, saveSetup, deviceId, reasonText, LOCAL, post } from "./api.js?v=20261224-demo";
import { readCvFile, readCvText, readJdFile, checkKey } from "./cv.js?v=20261226-models";
import { Mic } from "./mic.js?v=20261123-follow";
import { PhoneLive } from "./engine.js?v=20270102-again";
import { answerHtml, partialView, tellsOfThePast, esc, withoutStrays } from "./protocol.js?v=20270102-line";
import { hear, norm } from "./follow.js?v=20261123-jump";
import { A, loggedIn, googleClientId, logIn, loadAccount, logOutHere, deleteSaved, saveNow, passLine } from "./account.js?v=20261224-demo";
import { readFragment, openParcel, setupPatch, listWords } from "./handoff.js?v=20261203-handoff";
import { showReviewAsk } from "/assets/review-ask.js?v=20261203-reviews";

const $ = (id) => document.getElementById(id);
const SCREENS = ["s-gate", "s-start", "s-login", "s-key", "s-gemini", "s-cv", "s-ready", "s-live", "s-ended"];
let shows = 0;   // screens shown so far: a late account refresh only moves someone who hasn't moved
function show(id) { shows++; if (H.noteAt && shows > H.noteAt) hideHandoffNote(); if (id === "s-start") paintAcctBar(); for (const s of SCREENS) $(s).hidden = s !== id; document.body.classList.toggle("interview", id === "s-live"); if (id !== "s-live") document.documentElement.classList.remove("light"); else setTheme(!!loadSetup().light); window.scrollTo(0, 0); }
function notice(id, text, kind = "") { const el = $(id); el.hidden = !text; el.textContent = text || ""; el.className = "notice" + (kind ? " " + kind : ""); }
const track = (name, data = {}) => { try { if (window.gtag) window.gtag("event", name, data); } catch (_) { /* no analytics */ } };

// ── phones and tablets only ──────────────────────────────────────────────────────────────────────────────────────
function isPhoneOrTablet() {
  const ua = navigator.userAgent || "";
  if (navigator.userAgentData && navigator.userAgentData.mobile) return true;
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|Opera Mini/i.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;   // an iPad asking for the desktop site
}

const S = { live: null, mic: null, wake: null, allowance: null, tick: null, prevKeyScreen: "s-start", keyOpenedAt: 0 };
const H = { link: null, until: 0, noteAt: 0 };   // a setup handed over from the Windows app (below)

// ── setup ────────────────────────────────────────────────────────────────────────────────────────────────────────

/* The demo's sample resume (owner, 24 Dec 2026): a made-up candidate, so a phone can try Live Sarthi without finding a resume.
 * Picking it sets the sample aside from the person's own details; a pass, or "Add my resume", brings their own back. */
const SAMPLE = { name: "Asha Rao", label: "Sample resume (Asha Rao)", field: "software", level: "1-3",
  terms: ["Spring Boot", "Kafka", "PostgreSQL", "Razorpay", "Docker", "Grafana", "Testcontainers", "idempotency"],
  cv: `Asha Rao
Backend Engineer, Bengaluru. 3 years.

SUMMARY
Backend engineer with 3 years on payments and order systems at a Bengaluru e-commerce company. Java, Spring Boot, PostgreSQL, Kafka. Comfortable owning a service from design to on-call.

EXPERIENCE
Software Engineer II, Flipmart Technologies (a made-up company), Bengaluru. Jun 2024 to present.
- Own the checkout and payments service (Java 17, Spring Boot, PostgreSQL), about 40,000 orders a day.
- Cut checkout time from 4.1 s to 2.3 s by caching cart totals in Redis and removing two sequential calls to the pricing service.
- Led the move from a cron-based payment reconciliation job to a Kafka consumer; mismatches now show up within minutes instead of the next morning.
- Added idempotency keys to the payment API after duplicate charges during a UPI outage; zero duplicate charges since.
- On-call one week in five; wrote the runbook for payment gateway failover (Razorpay to Cashfree).

Software Engineer, Flipmart Technologies, Bengaluru. Jul 2023 to May 2024.
- Built REST APIs for order history and returns (Spring Boot, JPA), with unit and integration tests (JUnit 5, Testcontainers).
- Fixed an N+1 query that slowed the order page; page load fell from 3 s to under 1 s.
- Worked with the Android team on the API for order tracking notifications.

EDUCATION
B.E. Computer Science, Visvesvaraya Technological University, 2023. CGPA 8.4.

SKILLS
Java, Spring Boot, PostgreSQL, Redis, Kafka, Docker, Git, REST APIs, SQL, basic AWS (EC2, S3, RDS), Grafana, JUnit.

PROJECT
Split-bill app (Kotlin, Firebase): a side project with about 300 users among friends and college seniors.` };
const inDemo = (s) => !!s.demo && !s.licenseKey;
const OWN = { cv: "", cvName: "", name: "", level: "", field: "", terms: [] };
const ownOf = (s) => Object.fromEntries(Object.keys(OWN).map((k) => [k, s[k]]));
let sampleCleared = false;
/* A pass needs the phone's own key and the person's own resume: the demo flag goes, and so does the sample. */
function leaveDemo(patch) {
  const s = loadSetup();
  if (s.sample) sampleCleared = true;
  return saveSetup({ ...patch, demo: false, trial: false, ...(s.sample ? { ...(s.kept || OWN), sample: false, kept: null } : {}) });
}

$("go-demo").onclick = () => { saveSetup({ demo: true, trial: false }); showCv(); track("liveweb_demo_pick"); };
function showPassKey() { $("lic").value = loadSetup().licenseKey || ""; notice("lic-notice", ""); show("s-key"); $("lic").focus(); }
$("go-pass").onclick = showPassKey;
$("have-pass").onclick = () => { showPassKey(); track("liveweb_pass_from_demo", { where: "ready" }); };
$("end-pass").onclick = () => { showPassKey(); track("liveweb_pass_from_demo", { where: "ended" }); };
$("ready-login").onclick = () => showLogin("login");
$("ready-signup").onclick = () => showLogin("signup");
for (const b of document.querySelectorAll("[data-back]")) b.onclick = () => show(b.dataset.back);
$("gem-back").onclick = () => show(S.prevKeyScreen);

$("lic-next").onclick = () => {
  const key = $("lic").value.trim().toUpperCase().replace(/\s+/g, "");
  if (!/^IS-[A-Z0-9-]{8,}$/.test(key)) return notice("lic-notice", "That doesn't look like a pass key. It starts with IS- and is in your email.", "bad");
  notice("lic-notice", "");
  leaveDemo({ licenseKey: key });
  S.prevKeyScreen = "s-key";
  if (setupComplete(loadSetup())) return showReady();   // a phone that already has its key and resume: straight to Start
  showGemini();
};

/* The free trial button of the website opens #try on a phone: straight into the demo, without the start page.
 * Inside another app's browser the start page stays: it says to open Chrome or Safari, where the microphone works. */
function tryFromLink() {
  if (location.hash !== "#try") return false;
  try { history.replaceState(null, "", location.pathname + location.search); } catch (_) { /* old browser */ }
  if (!$("inapp").hidden) return false;
  track("liveweb_try_link");
  return true;
}

/* A link with the pass key in it (#pass=IS-...) sets the pass on this phone. The part after # never reaches a server. */
function passFromLink() {
  const m = /(?:^#|&)pass=([A-Za-z0-9-]+)/.exec(location.hash || "");
  if (!m) return false;
  const key = decodeURIComponent(m[1]).trim().toUpperCase();
  try { history.replaceState(null, "", location.pathname + location.search); } catch (_) { /* old browser */ }
  if (!/^IS-[A-Z0-9-]{8,}$/.test(key)) return false;
  leaveDemo({ licenseKey: key });
  track("liveweb_pass_link");
  return true;
}
window.addEventListener("hashchange", () => { if (passFromLink() && !S.live) route(); });   // link opened in a tab already on this page

function showGemini() {
  const v = loadSetup().geminiKey || "";
  $("gem").value = v; $("gem-next").hidden = !v; notice("gem-notice", "");
  $("kstep-paste").classList.remove("now"); $("gem-paste").classList.remove("pulse");
  let back = false; try { back = !v && !!sessionStorage.getItem("lw_keyopen"); } catch (_) { back = false; }   // the page reloaded on the way back from Google
  if (back) $("kstep-paste").classList.add("now");
  show("s-gemini");
}

$("gem-next").onclick = async () => {
  const key = $("gem").value.trim();
  if (!key) return notice("gem-notice", "Paste the key first.", "bad");
  $("gem-next").disabled = true; notice("gem-notice", "Checking with Google…");
  const r = await checkKey(key);
  $("gem-next").disabled = false;
  if (r === "bad") return notice("gem-notice", "Google says this key isn't valid. Copy it again from Google AI Studio.", "bad");
  if (r === "blocked") return notice("gem-notice", "This key exists but isn't allowed to use Gemini. Make a new key in Google AI Studio.", "bad");
  if (r === "offline") return notice("gem-notice", "Couldn't reach Google. Check your internet and try again.", "bad");
  saveSetup({ geminiKey: key });
  notice("gem-notice", "");
  try { sessionStorage.removeItem("lw_keyopen"); } catch (_) { /* private mode */ }
  track("liveweb_key_ok");
  showCv();
};

/* The key screen: one-tap paste, a key-shaped paste checks itself, and a nudge when the user comes back from Google. */
const KEY_SHAPE = /^AIza[\w-]{30,}$/;          // a Google key as they look today: checks itself without a tap
const TOKEN_SHAPE = /^[\w-]{20,}$/;             // anything key-like from the clipboard: Google decides
const toPaste = () => { const li = $("kstep-paste"); li.classList.add("now"); li.scrollIntoView({ behavior: "smooth", block: "center" }); const b = $("gem-paste"); b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse"); };
$("gem-have").onclick = (e) => { e.preventDefault(); toPaste(); track("liveweb_key_have"); };
$("gem").addEventListener("input", () => {
  const v = $("gem").value.trim();
  $("gem-next").hidden = !v;
  if (KEY_SHAPE.test(v) && !$("gem-next").disabled) { track("liveweb_key_autocheck"); $("gem-next").click(); }
});
$("gem-paste").onclick = async () => {
  if ($("gem-next").disabled) return;
  let text = "";
  try { text = navigator.clipboard && navigator.clipboard.readText ? String((await navigator.clipboard.readText()) || "") : ""; } catch (_) { text = ""; }
  text = text.trim();
  if (!text) { track("liveweb_key_paste_manual"); notice("gem-notice", "Press and hold in the box below, then tap Paste."); $("gem").focus(); return; }
  if (!TOKEN_SHAPE.test(text)) { track("liveweb_key_paste_other"); notice("gem-notice", "That doesn't look like a key. In Google AI Studio, tap the copy icon next to the key, then tap Paste my key again. Or paste it in the box below.", "bad"); return; }
  $("gem").value = text; $("gem-next").hidden = false; track("liveweb_key_paste");
  $("gem-next").click();
};
$("gem-open").addEventListener("click", () => { S.keyOpenedAt = Date.now(); try { sessionStorage.setItem("lw_keyopen", "1"); } catch (_) { /* private mode */ } track("liveweb_key_open_google"); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || $("s-gemini").hidden || !S.keyOpenedAt || $("gem").value.trim()) return;
  toPaste();
  track("liveweb_key_return");
});

/* The Windows app, for phone users who also have a PC: they send themselves the link, like the site's download gate. */
const PC_URL = "https://interviewsarthi.com/live/?utm_source=self_share&utm_medium=phone_app&utm_content=free";
const PC_TEXT = "Interview Sarthi: real-time interview help on your Windows PC. Install from here: " + PC_URL;
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (_) { /* an older browser: below */ }
  const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  ta.remove(); return ok;
}
const canShare = typeof navigator.share === "function";
const sharePc = (where) => navigator.share({ title: "Interview Sarthi", text: PC_TEXT, url: PC_URL }).then(() => track("liveweb_pc_link", { method: "share", where })).catch(() => { /* closed the share sheet */ });
async function copyPc(btn, where, label) { if (await copyText(PC_TEXT)) { btn.textContent = "Copied ✓"; track("liveweb_pc_link", { method: "copy", where }); setTimeout(() => { btn.textContent = label; }, 1600); } }
if (canShare) $("pc-share").onclick = () => sharePc("start"); else $("pc-share").hidden = true;
$("pc-copy").onclick = () => copyPc($("pc-copy"), "start", "Copy link");
$("end-pc").onclick = () => (canShare ? sharePc("ended") : copyPc($("end-pc"), "ended", "Send me the Windows app link"));
/* Opened inside another app's browser (Instagram, LinkedIn, Facebook): the microphone and Google's page often don't work there. */
if (/FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Twitter|Snapchat|MicroMessenger|Line\//i.test(navigator.userAgent)) { $("inapp").hidden = false; track("liveweb_inapp_browser"); }
$("inapp-copy").onclick = async () => { if (await copyText("https://interviewsarthi.com/live/app/")) { $("inapp-copy").textContent = "Copied ✓"; track("liveweb_inapp_copy"); } };

function showCv() {
  const s = loadSetup(), demo = inDemo(s);
  fillStyle(s);
  $("cv-back").dataset.back = demo ? "s-start" : "s-gemini";
  $("cv-title").textContent = demo ? "Whose resume for the demo?" : "Your resume";
  $("cv-lede").textContent = demo ? "Answers are built from a resume. Use our sample to see how it works in a minute, or add yours for answers about you."
    : "Answers are built from it. A PDF, a Word file or a photo of it works.";
  $("cv-choice").classList.toggle("demo", demo);
  $("choice-sample").hidden = !demo || !!s.sample;
  $("choice-own-head").hidden = !demo;
  $("cv-done").hidden = !s.cv;
  $("delete-saved").hidden = !loggedIn();
  if (s.cv) $("cv-okline").textContent = s.sample ? `✓ The sample resume is in use (Asha Rao). Add your own above to replace it.` : `✓ Resume read${s.cvName ? ": " + s.cvName : ""}. Choose again to replace it.`;
  notice("cv-notice", sampleCleared && !s.cv ? "The demo used a sample resume. For your interview, add your own." : "");
  sampleCleared = false;
  show("s-cv");
}

$("cv-sample").onclick = () => {
  const s = loadSetup();
  saveSetup({ ...SAMPLE, cvName: SAMPLE.label, sample: true, kept: s.cv && !s.sample ? ownOf(s) : s.kept || null });
  track("liveweb_cv_sample");
  showReady();
};
$("cv-sample-peek").onclick = () => {
  const el = $("cv-sample-text");
  el.textContent = SAMPLE.cv; el.hidden = !el.hidden;
  $("cv-sample-peek").textContent = el.hidden ? "Read the sample" : "Hide the sample";
};
/* Ready's one-line switch: the sample for the person's own resume (kept aside), or back again. */
$("demo-cv-switch").onclick = () => {
  const s = loadSetup();
  if (!s.sample) return $("cv-sample").onclick();
  if (s.kept && s.kept.cv) { saveSetup({ ...s.kept, sample: false, kept: null }); return showReady(); }
  saveSetup({ ...OWN, sample: false, kept: null });
  showCv();
};

function fillStyle(s) {
  $("nm").value = s.name || ""; $("lvl").value = s.level || ""; $("len").value = s.length; $("eng").value = s.english;
  $("lang").value = s.language; $("code").value = s.code; $("jd").value = s.jd || ""; $("stories").value = s.stories || "";
  $("pay-cur").value = s.pay.current_ctc || ""; $("pay-exp").value = s.pay.expected_ctc || ""; $("pay-not").value = s.pay.notice || ""; $("pay-off").value = s.pay.offers || "";
}

const CV_ERRORS = {
  cv_too_big: "That file is over 8 MB. Use a smaller PDF, or paste the text.",
  cv_type: "Use a PDF, a Word file (.docx), a photo of your resume, or a text file. Or paste the text.",
  word_unreadable: "Couldn't open that Word file. Save it as a PDF, or paste the text.",
  jd_needs_key: "A photo or a scanned PDF of the job post needs a pass with your own Google key. Paste its text instead.",
  cv_unreadable: "Couldn't read any text in that file. Try a clearer photo, or paste the text.",
  cv_short: "That's too short for a resume. Paste the whole thing.",
  cv_needs_key: "A photo or a scanned PDF needs a pass with your own Google key. For the demo, use a PDF with text, a Word file, or paste the text.",
};

async function useCv(result, label) {
  const was = loadSetup(), own = was.sample ? was.kept || {} : was;   // the sample's name and level never stick to a real resume
  const s = saveSetup({ cv: result.text, cvName: label, name: own.name || result.name, field: result.field,
    level: own.level || result.level, terms: result.terms, sample: false, kept: null });
  fillStyle(s);
  $("cv-okline").textContent = `✓ Resume read${label ? ": " + label : ""}.`;
  $("cv-done").hidden = false;
  notice("cv-notice", "");
  track("liveweb_cv_ok");
}

$("cv-file").onchange = async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  notice("cv-notice", "Reading your resume…");
  try { await useCv(await readCvFile(file, loadSetup().geminiKey), file.name); }
  catch (err) { notice("cv-notice", CV_ERRORS[err.reason] || reasonText(err.reason), "bad"); }
};
$("cv-paste-go").onclick = async () => {
  notice("cv-notice", "Reading your resume…");
  try { await useCv(await readCvText($("cv-paste").value, loadSetup().geminiKey), "pasted text"); }
  catch (err) { notice("cv-notice", CV_ERRORS[err.reason] || reasonText(err.reason), "bad"); }
};

const JD_ERRORS = {
  jd_too_big: "That file is over 8 MB. Use a smaller one, or paste the text.",
  jd_type: "Use a PDF, a Word file (.docx), a photo or a text file. Or paste the text.",
  jd_unreadable: "Couldn't read any text in that file. Try a clearer photo, or paste the text.",
  word_unreadable: "Couldn't open that Word file. Save it as a PDF, or paste the text.",
  jd_needs_key: "A photo or a scanned PDF of the job post needs a pass with your own Google key. Paste its text instead.",
};
$("jd-file").onchange = async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  notice("jd-notice", "Reading the job description…");
  try {
    $("jd").value = await readJdFile(file, loadSetup().geminiKey);
    notice("jd-notice", "✓ Added from your file. Check it, then tap Save.", "ok");
    track("liveweb_jd_file_ok");
  } catch (err) { notice("jd-notice", JD_ERRORS[err.reason] || reasonText(err.reason), "bad"); }
};

$("cv-save").onclick = () => {
  const name = $("nm").value.trim();
  if (!name) { $("nm").focus(); return notice("cv-notice", "Add your name: answers are spoken as you.", "bad"); }
  saveSetup({ name, level: $("lvl").value, length: $("len").value, english: $("eng").value, language: $("lang").value, code: $("code").value,
    jd: $("jd").value.trim(), stories: $("stories").value.trim(),
    pay: { current_ctc: $("pay-cur").value.trim(), expected_ctc: $("pay-exp").value.trim(), notice: $("pay-not").value.trim(), offers: $("pay-off").value.trim() } });
  showReady();
};

$("edit-setup").onclick = () => {
  const s = loadSetup();
  if (inDemo(s)) return showCv();
  if (loggedIn()) { S.prevKeyScreen = "s-ready"; return showGemini(); }
  S.prevKeyScreen = "s-key";
  show("s-start");
};

// ── Log in / Sign up / Log out ───────────────────────────────────────────────────────────────────────────────────
const LOGIN_WORDS = {
  login: ["Log in", "Use the Google account you bought your pass with. Your pass and everything you saved come back."],
  signup: ["Sign up", "Free, with your Google account. Your resume and answer choices are kept, so your next interview starts in one tap."],
};
const BLOCKED = "Google login did not load. An ad blocker or Brave Shields usually causes this: allow accounts.google.com for this site, or open it in another browser, then try again.";
$("go-login").onclick = () => showLogin("login");
$("go-signup").onclick = () => showLogin("signup");
function showLogin(mode) {
  const [title, lede] = LOGIN_WORDS[mode];
  $("login-title").textContent = title; $("login-lede").textContent = lede;
  notice("login-notice", "");
  show("s-login");
  drawGoogle();
  track("liveweb_login_open", { mode });
}
let googleDrawn = null;
function loadScript(src) { return new Promise((res, rej) => { const el = document.createElement("script"); el.src = src; el.async = true; el.onload = res; el.onerror = rej; document.head.appendChild(el); }); }
function drawGoogle() {
  if (googleDrawn) return googleDrawn;
  googleDrawn = (async () => {
    const id = await googleClientId();
    if (!id) { if (LOCAL) { $("testlogin").hidden = false; return; } throw new Error("no client"); }
    await loadScript("https://accounts.google.com/gsi/client");
    if (!window.google || !window.google.accounts) throw new Error("blocked");
    window.google.accounts.id.initialize({ client_id: id, callback: (r) => afterGoogle(r.credential), ux_mode: "popup" });
    window.google.accounts.id.renderButton($("gbutton"), { theme: "filled_black", size: "large", shape: "pill", text: "continue_with", width: 300 });
    setTimeout(() => { if (!$("gbutton").childElementCount) notice("login-notice", BLOCKED, "bad"); }, 1500);
  })().catch(() => { googleDrawn = null; notice("login-notice", BLOCKED, "bad"); });
  return googleDrawn;
}
$("testlogin-go").onclick = () => afterGoogle("test:" + ($("testlogin-email").value.trim() || "tester@example.com"));
async function afterGoogle(credential) {
  notice("login-notice", "Logging you in…");
  const r = await logIn(credential);
  if (!r.ok) return notice("login-notice", r.reason === "network" ? reasonText("network") : "Google login didn't work. Try again.", "bad");
  const a = await loadAccount();
  if (!a.ok) return notice("login-notice", a.reason === "network" ? reasonText("network") : "Your login didn't go through. Try again.", "bad");
  notice("login-notice", "");
  track("liveweb_login_ok", { passes: (a.me.keys || []).length });
  route();
}
function paintAcctBar() {
  const on = loggedIn(), acc = (A.me && A.me.account) || {};
  $("acct-who").hidden = !on;
  $("acct-who").textContent = on ? (acc.email ? "Logged in as " + acc.email : "Logged in") : "";
  $("logout-top").hidden = !on; $("go-login").hidden = on; $("go-signup").hidden = on;
}
function doLogout() { logOutHere(); track("liveweb_logout"); show("s-start"); }
$("logout").onclick = doLogout;
$("ready-logout").onclick = doLogout;
$("logout-top").onclick = doLogout;
$("delete-saved").onclick = async () => {
  if (!confirm("Delete your saved resume, job description, own examples, answer choices and Google key from your account? Your pass stays. This phone will be logged out.")) return;
  if (!(await deleteSaved())) return notice("cv-notice", reasonText("network"), "bad");
  track("liveweb_saved_deleted");
  show("s-start");
};

/* The next screen for what this phone has: ready, or the first step still missing. */
function route() {
  let s = loadSetup();
  if (s.trial && !s.licenseKey) s = saveSetup({ trial: false, demo: true });                 // the own-key trial became the demo (24 Dec 2026)
  if (s.sample && !inDemo(s)) { sampleCleared = true; s = saveSetup({ ...(s.kept || OWN), sample: false, kept: null }); }   // a pass never runs on the sample
  if (setupComplete(s)) return showReady();
  if (!(s.demo || s.licenseKey)) return show("s-start");
  if (inDemo(s)) return showCv();                                                            // the demo needs no key of its own
  if (!s.geminiKey) { S.prevKeyScreen = "s-key"; return showGemini(); }
  return showCv();
}

const LEN_WORDS = { detailed: "Detailed", auto: "Automatic length", normal: "Normal length", short: "Short" };
const ENG_WORDS = { simple: "simple English", polished: "polished English" };
const LANG_WORDS = { en: "in English", hinglish: "in Hinglish", auto: "in the interviewer's language" };
const styleWords = (s) => [LEN_WORDS[s.length], ENG_WORDS[s.english], LANG_WORDS[s.language]].filter(Boolean).join(", ");

// ── ready ────────────────────────────────────────────────────────────────────────────────────────────────────────
function setupComplete(s) { return !!(s.cv && s.name && (inDemo(s) || (s.geminiKey && s.licenseKey && !s.sample))); }

function showReady() {
  const s = loadSetup(), on = loggedIn(), acc = (A.me && A.me.account) || {};
  const demo = inDemo(s);
  const pass = demo ? "Free demo: 5 minutes, nothing to set up." : (on && passLine(s)) || `Pass ${s.licenseKey.slice(0, 7)}… ready.`;
  $("allow").textContent = pass;
  $("allow").hidden = on;
  $("acct-card").hidden = !on;
  $("logout").hidden = true;   // Log out sits in the top bar
  if (on) {
    $("acct-name").textContent = s.name || acc.name || acc.email || "Logged in";
    $("acct-pass").textContent = pass.replace(/\.$/, "");
    $("acct-cv").textContent = s.cv ? "Resume: " + (s.cvName || "added") : "";
    $("acct-style").textContent = "Answers: " + styleWords(s);
  }
  $("s-ready").classList.toggle("is-demo", demo);   // the demo: what to try first, the real interview's list below it
  $("try-alone").hidden = !demo;
  $("real-title").hidden = !demo;
  $("demo-cv").hidden = !demo;
  if (demo) {
    $("demo-cv-text").textContent = s.sample ? "Resume for the demo: our sample (Asha Rao). The answers will be hers." : `Resume for the demo: yours${s.cvName ? " (" + s.cvName + ")" : ""}.`;
    $("demo-cv-switch").textContent = s.sample ? "Use my own resume" : "Use the sample instead";
  }
  $("buy-link").hidden = !demo;
  $("have-pass").hidden = !demo;
  $("ready-login").hidden = on;
  $("ready-signup").hidden = on;
  $("ready-logout").hidden = !on;
  notice("start-notice", "");
  show("s-ready");
}

$("start").onclick = async () => {
  await saveNow();
  LOG.length = 0; logSent = 0;
  const s = loadSetup();
  $("start").disabled = true;
  notice("start-notice", "Starting…");
  S.mic = new Mic({ cleanup: !!s.micCleanup });
  try { await S.mic.start(); }
  catch (_) { $("start").disabled = false; return notice("start-notice", "Allow the microphone for this page: your browser asks once. In settings, look for Microphone under this site.", "bad"); }
  await keepAwake();
  S.live = new PhoneLive({ setup: loadSetup, device: deviceId(), onCards: renderCards, onHeard: (t) => { $("hearing").textContent = t ? "Hearing: " + t.slice(-140) : ""; }, onHeardPiece: followHeard,
    onStatus: setState, onAllowance: setAllowance, onEnd: ended, onEvent: logEvent });
  S.mic.onChunk = (pcm, rms) => { if (S.live) S.live.sendAudio(pcm, rms); level(rms); silenceCheck(rms); };
  S.mic.onState = (st) => { logEvent("mic", { state: st }); if (st === "muted") callNote(true); if (st === "live") callNote(false); if (st === "ended") askResume(); };
  const r = await S.live.start();
  $("start").disabled = false;
  if (!r.ok) {
    await stopAll();
    if (["trial_over", "demo_over", "demo_full", "demo_off"].includes(r.reason)) { $("buy-link").hidden = false; $("have-pass").hidden = false; }
    return notice("start-notice", reasonText(r.reason), "bad");
  }
  notice("start-notice", "");
  S.demoEnding = false;
  $("demo-strip").hidden = !(r.kind === "demo" && s.sample);
  $("try-say").hidden = r.kind !== "demo";
  S.logTimer = setInterval(() => flushLog(S.live), 30000);
  renderCards([]);
  show("s-live");
  track("liveweb_start", { kind: r.kind });
};

// ── listening ────────────────────────────────────────────────────────────────────────────────────────────────────
function setState(st) {
  $("dot").className = "dot " + (st === "live" ? "on" : st === "ended" ? "" : "wait");
  $("state").textContent = st === "ended" ? "Stopped" : "Listening";
}

function setAllowance(a) {
  S.allowance = { ...(S.allowance || {}), ...Object.fromEntries(Object.entries(a).filter(([, v]) => v !== undefined && v !== null)) };
  clearInterval(S.tick);
  const paint = () => {
    const al = S.allowance || {};
    if (al.free_seconds_left !== undefined && al.free_seconds_left !== null && (al.kind === "trial" || al.kind === "demo" || !al.expires_at)) {
      const left = Math.max(0, Math.round(al.free_seconds_left - (Date.now() - al.at) / 1000));
      $("left").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} ${al.kind === "demo" ? "demo" : "free"} left`;
      if (left === 0 && al.kind === "demo" && S.live && !S.demoEnding) { S.demoEnding = true; S.live.stop("demo_over").then(() => ended("demo_over")); }   // the phone ends on the second; the server agrees at its next beat
    } else if (al.expires_at) {
      const d = new Date(al.expires_at);
      $("left").textContent = "Pass until " + d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    }
  };
  paint(); S.tick = setInterval(paint, 1000);
}

/* A phone on a call gives other apps pure silence (or mutes the mic). A real mic always hears a little noise, so
   3 seconds of exact silence means the phone can't hear: say so in plain words, and hide it when sound comes back. */
const SILENT_CHUNKS = 30;   // 100 ms each
let silentRun = 0;
function silenceCheck(rms) {
  if (rms > 0.00001) { silentRun = 0; callNote(false); return; }
  if (++silentRun === SILENT_CHUNKS) callNote(true);
}
function callNote(on) {
  const el = $("call-note");
  if (el.hidden === !on) return;
  el.hidden = !on;
  if (on) { logEvent("mic_silent", {}); track("liveweb_mic_silent"); }
  else logEvent("mic_sound_back", {});
}

let levelSmooth = 0;
function level(rms) { levelSmooth = levelSmooth * 0.7 + Math.min(1, rms * 12) * 0.3; $("level").style.width = Math.round(levelSmooth * 100) + "%"; }

// ── text size: one button cycles through four sizes; the menu nudges ─────────────────────────────────────────────
const SIZES = [20, 24, 28, 32];
function setSize(px) {
  const s = saveSetup({ textSize: Math.max(16, Math.min(36, px)) });
  document.documentElement.style.setProperty("--answer-size", s.textSize + "px");
  scrollHint();
}
$("size").onclick = () => { const cur = loadSetup().textSize || 24; setSize(SIZES.find((x) => x > cur) || SIZES[0]); };
$("smaller").onclick = () => setSize((loadSetup().textSize || 24) - 2);
$("bigger").onclick = () => setSize((loadSetup().textSize || 24) + 2);
setSize(loadSetup().textSize || 24);

// ── light screen for a bright room ───────────────────────────────────────────────────────────────────────────────
function setTheme(light) {
  document.documentElement.classList.toggle("light", !!light);
  $("theme-btn").textContent = light ? "Dark screen (less glare)" : "Light screen (for a bright room)";
  saveSetup({ light: !!light });
}
$("theme-btn").onclick = () => { setTheme(!loadSetup().light); closeSheets(); };

// ── sheets ───────────────────────────────────────────────────────────────────────────────────────────────────────
function openSheet(id) { closeSheets(); $(id).hidden = false; }
function closeSheets() { for (const id of ["sheet-earlier", "sheet-menu", "sheet-stop"]) $(id).hidden = true; }
for (const sh of document.querySelectorAll(".sheet")) sh.addEventListener("click", (e) => { if (e.target === sh || e.target.closest("[data-close]")) closeSheets(); });
$("menu").onclick = () => openSheet("sheet-menu");
$("stop").onclick = () => openSheet("sheet-stop");
$("stop-yes").onclick = async () => { closeSheets(); await stopAll(); ended("stopped"); };

// ── the answer on screen: only the newest, big; earlier ones behind a button ─────────────────────────────────────
const LANG_LABEL = { cpp: "C++", javascript: "JS", sql: "SQL", python: "Python", java: "Java" };
function viewOf(c) {
  const v = c.view || partialView(c.text);
  const s = loadSetup(), clean = (t) => withoutStrays(t, s.language, c.question), words = clean(c.view ? c.view.answer : v.text);
  const madeUp = (c.view || v).madeUp && (s.language !== "en" || !String(s.cv || "").trim() || tellsOfThePast(words));      // engine.py _may_be_made_up
  return { words, madeUp, claims: ((c.view ? c.view.claims : v.claims) || []).map(clean) };
}

/* The answer as word spans (data-i = word number), so the words already said can be greyed out. **bold** stays bold;
 * the opening sentence (8 words or more) is a little bigger; sentences to defend get a dotted underline. */
function wordsHtml(text, claims) {
  const t = String(text || "");
  const plain = t.replace(/\*\*/g, "");
  const marked = [];
  for (const c of claims || []) { const i = plain.indexOf(c); if (i >= 0) marked.push([i, i + c.length]); }
  const re = /[.!?](?=\s+[A-Z"'(]|\s*$)/g;
  let gistEnd = -1, m;
  while ((m = re.exec(plain))) { if (plain.slice(0, m.index + 1).split(/\s+/).length >= 8) { gistEnd = m.index + 1; break; } if (m.index > 320) break; }
  // bold: the words between a pair of **, and while the answer is still arriving also the pair that is not closed yet
  const strong = [];
  for (const b of t.matchAll(/\*\*([^\s*.,;:!?)](?:[^*\n]{0,118}[^\s*])?)\*\*|\*\*([^\s*.,;:!?)][^*\n]{0,118})$/g)) {
    const from = t.slice(0, b.index).replace(/\*\*/g, "").length;
    strong.push([from, from + (b[1] || b[2]).length]);
  }
  let n = 0, pos = 0, out = "";
  for (const tok of t.split(/(\s+)/)) {
    if (!tok) continue;
    if (/^\s+$/.test(tok)) { out += tok.includes("\n") ? "<br>" : " "; pos += tok.length; continue; }
    const inner = tok.replace(/\*\*/g, "");
    const at = pos;
    pos += inner.length;
    if (inner) {
      const cls = ["w"];
      if (strong.some(([a, b]) => at < b && at + inner.length > a)) cls.push("b");
      if (gistEnd > 0 && at < gistEnd) cls.push("g");
      if (marked.some(([a, b]) => at >= a && at < b)) cls.push("claim");
      out += `<span class="${cls.join(" ")}" data-i="${n++}">${esc(inner)}</span>`;
    }
  }
  return out;
}

// ── follow-along: the phone hears the candidate read; what is said turns grey and the screen keeps up ─────────────
const F = { id: null, cursor: 0, heard: [], words: [], manualAt: 0 };
function followReset(id) { F.id = id; F.cursor = 0; F.heard = []; }
function followWords() {
  F.words = [...document.querySelectorAll("#cards .answer .w")].map((el) => norm(el.textContent));
}
function followHeard(piece) {
  if (!F.id) return;
  const r = hear(F.words, F.heard, F.cursor, piece);
  F.heard = r.heard;
  if (r.cursor > F.cursor) { F.cursor = r.cursor; followPaint(true); }
}
let followTimer = 0;
function followPaint(scroll) {
  for (const el of document.querySelectorAll("#cards .answer .w")) el.classList.toggle("said", Number(el.dataset.i) < F.cursor);
  if (F.cursor > 0) $("scroll-hint").hidden = true;
  if (!scroll) return;
  // heard words come in bursts: one scroll after the burst, to an exact place (overlapping smooth scrolls cancel)
  clearTimeout(followTimer);
  followTimer = setTimeout(() => {
    if (Date.now() - F.manualAt < 3000) return;
    const el = document.querySelector(`#cards .answer .w[data-i="${Math.max(0, F.cursor - 1)}"]`);
    if (!el) return;
    const top = el.getBoundingClientRect().top, vh = window.innerHeight;
    if (top > vh * 0.45 || top < vh * 0.12) window.scrollTo({ top: Math.max(0, window.scrollY + top - vh * 0.28), behavior: "smooth" });
  }, 160);
}
for (const ev of ["touchstart", "wheel"]) window.addEventListener(ev, () => { F.manualAt = Date.now(); }, { passive: true });

/* The heard question, in Latin letters when Hindi or Hinglish was heard: "व्हाट इज द डिफरेंस" reads "what is the difference", as in
 * the Windows app. The word list is loaded with the first such question; until then, and without it, it is shown as heard. */
let latin = null;
function questionText(c) {
  const q = c.question || "";
  if (!/[\u0900-\u097f]/.test(q)) return q;
  if (!latin) { latin = (t) => t; import("./roman.js?v=20270102-line").then((m) => { latin = m.toLatin; renderCards(S.cards || []); }).catch(() => {}); }
  return latin(q);
}

let shownId = null;
function renderCards(cards) {
  S.cards = cards;
  const c = cards[0];
  $("waiting").hidden = !!c;
  $("earlier-btn").hidden = cards.length < 2;
  $("earlier-btn").textContent = `Earlier answers (${cards.length - 1})`;
  if (!c) { $("cards").innerHTML = ""; shownId = null; followReset(null); scrollHint(); return; }
  const streaming = c.state === "streaming" || c.state === "continuing";
  const { words, madeUp, claims } = viewOf(c);
  let body = `<p class="q">${esc(questionText(c).slice(-220))}</p>`;
  if (madeUp) body += `<span class="tag">Made-up example</span>`;
  body += `<p class="answer${streaming ? " cursor" : ""}">${wordsHtml(words, claims)}</p>`;
  if (c.code) body += `<pre>${esc(c.code)}</pre>` + (c.codeExplain ? `<p class="explain">${esc(c.codeExplain)}</p>` : "")
    + `<div class="langs">${Object.keys(LANG_LABEL).map((l) => `<button data-card="${c.id}" data-lang="${l}">${LANG_LABEL[l]}</button>`).join("")}</div>`;
  else if (c.codeState === "writing") body += `<p class="more">Writing the code…</p>`;
  const fresh = shownId !== c.id;
  $("cards").innerHTML = `<article class="${fresh ? "focus" : "focus still"}">${body}</article>`;
  if (fresh) { shownId = c.id; followReset(c.id); window.scrollTo({ top: 0 }); }
  followWords();
  followPaint(false);
  scrollHint();
}
/* A long answer the phone can't follow (the candidate says it in other words): tap to page. */
function scrollHint() {
  const long = document.documentElement.scrollHeight > window.innerHeight + 40 && !$("s-live").hidden;
  $("scroll-hint").hidden = !long || window.scrollY > 40 || F.cursor > 0;
}
window.addEventListener("scroll", scrollHint, { passive: true });
$("cards").addEventListener("click", (e) => {
  const b = e.target.closest("button[data-lang]");
  if (b) { if (S.live) S.live.recode(b.dataset.card, b.dataset.lang); return; }
  F.manualAt = Date.now();
  const page = window.innerHeight * 0.7;
  window.scrollBy({ top: e.clientY > window.innerHeight / 2 ? page : -page, behavior: "smooth" });
});
$("scroll-hint").onclick = () => window.scrollBy({ top: window.innerHeight * 0.7, behavior: "smooth" });
function earlierHtml(list) {
  return list.map((c) => { const { words } = viewOf(c); return `<button class="sheet-item" data-id="${c.id}"><small>${esc(questionText(c).slice(-120))}</small>${esc(String(words || "").replace(/\*\*/g, "").slice(0, 140))}…</button>`; }).join("");
}
$("earlier-btn").onclick = () => {
  $("earlier-list").innerHTML = `<h3>Earlier answers</h3>${earlierHtml((S.cards || []).slice(1))}<button class="btn" data-close>Close</button>`;
  openSheet("sheet-earlier");
};
$("earlier-list").addEventListener("click", (e) => {
  const b = e.target.closest(".sheet-item[data-id]");
  if (!b || !S.cards) return;
  const i = S.cards.findIndex((c) => c.id === b.dataset.id);
  if (i > 0) { const [c] = S.cards.splice(i, 1); S.cards.unshift(c); renderCards(S.cards); }
  closeSheets();
});

// photo of the question
$("snap").onclick = () => $("snap-file").click();
$("snap-file").onchange = async (e) => {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file || !S.live) return;
  try { await S.live.snap(await jpegBase64(file, 1280, 0.72)); } catch (_) { logEvent("snap_failed", {}); }
};
async function jpegBase64(file, maxW, quality) {
  const bmp = await createImageBitmap(file).catch(() => null);
  const img = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const scale = Math.min(1, maxW / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality).split(",")[1];
}

async function stopAll() {
  const live = S.live; S.live = null;
  clearInterval(S.logTimer);
  if (live) { await flushLog(live); await live.stop(); await flushLog(live); }
  if (S.mic) { await S.mic.stop(); S.mic = null; }
  clearInterval(S.tick);
  releaseWake();
  silentRun = 0; $("call-note").hidden = true;
}

function ended(reason) {
  stopAll();
  const demo = (S.allowance || {}).kind === "demo", demoOver = reason === "demo_over";
  const busy = demo && ["gemini_quota", "gemini_key", "gemini_billing", "demo_full", "demo_off"].includes(reason);   // our key's limit, never the person's
  const free = reason === "trial_over" || demoOver;
  $("end-title").textContent = demoOver ? "Your free demo is over" : free ? "Your free minutes are up" : busy ? "The demo is busy right now"
    : reason === "stopped" ? (demo ? "That was the demo" : "Interview ended") : "Listening stopped";
  $("end-text").textContent = demoOver ? "You've seen how it works. A pass gives you unlimited interviews on this phone and in the Windows app, with your own resume."
    : busy ? reasonText("demo_full")
    : reason === "stopped" ? (demo ? "Liked it? A pass gives you unlimited interviews with your own resume. Your demo answers stay below until you leave this page." : "Good luck! Your answers from this interview are below until you leave this page.")
    : reasonText(reason);
  const sell = free || busy || demo || reason === "pass_ended";
  $("end-buy").hidden = !sell;
  $("end-how").hidden = !(sell && reason !== "pass_ended");
  $("end-pass").hidden = !(sell && reason !== "pass_ended");
  $("demo-strip").hidden = true;
  $("end-list").innerHTML = (S.cards || []).length ? `<h3>Answers from this interview</h3>${earlierHtml(S.cards)}` : "";
  $("end-reviews").hidden = true;
  show("s-ended");
  track("liveweb_end", { reason });
  showReviewAsk($("end-reviews"), { linkClass: "btn", onEvent: (name, data) => track("liveweb_review_" + name, data) });
}
$("end-again").onclick = () => showReady();

// ── keeping the phone listening ──────────────────────────────────────────────────────────────────────────────────
async function keepAwake() {
  try { if ("wakeLock" in navigator) { S.wake = await navigator.wakeLock.request("screen"); S.wake.addEventListener("release", () => logEvent("wake_released", {})); } }
  catch (_) { logEvent("wake_failed", {}); }
}
function releaseWake() { try { if (S.wake) S.wake.release(); } catch (_) { /* gone */ } S.wake = null; }

document.addEventListener("visibilitychange", async () => {
  if (!S.live) return;
  logEvent("visibility", { state: document.visibilityState });
  if (document.visibilityState !== "visible") return;
  await keepAwake();
  const ok = S.mic && await S.mic.revive().catch(() => false);
  if (!ok) askResume();
});
function askResume() { if (S.live) $("tap-resume").hidden = false; }
$("resume").onclick = async () => {
  const ok = S.mic && await S.mic.revive().catch(() => false);
  if (ok) { $("tap-resume").hidden = true; await keepAwake(); }
};

// ── event log ──────────────────────────────────────────────────────────────────────────────────────────────────────
const LOG = [];
function logEvent(name, data) {
  LOG.push({ t: Math.round(performance.now()), name, ...data });
  if (LOG.length > 500) LOG.shift();
  if (LOCAL) console.debug("[live]", name, data);
}
window.__liveLog = LOG;
let logSent = 0;
async function flushLog(live) {
  if (!live || !live.session || logSent >= LOG.length) return;
  const batch = LOG.slice(logSent, logSent + 100);
  const r = await post("/live/web/log", { session_id: live.session.id, session_token: live.session.token, events: batch }, { timeout: 10000 });
  if (r.ok) logSent += batch.length;
}

// ── a setup handed over from the Windows app (QR code) ───────────────────────────────────────────────────────────
// The link is /live/app/#h=<code>.<key>. The page's first script takes it out of the address bar at once; the key stays
// in this page's memory only and is never sent anywhere. The code works once, for 10 minutes after it was made.
const HANDOFF_WORDS = {
  gone: "This code was already used or has expired. Make a new one in the Windows app.",
  broken: "This code didn't work. Make a new one in the Windows app.",
  network: "No connection. Check your internet and try again.",
  server: "Our server didn't answer. Try again in a moment.",
};

function takeFragment() {
  let raw = window.__lwHandoff || "";
  window.__lwHandoff = undefined;
  if (!raw && location.hash.indexOf("#h=") === 0) { raw = location.hash; history.replaceState(null, "", location.pathname + location.search); }
  if (!raw) return null;
  return readFragment(raw) || { broken: true };
}

function handoffNote(kind, title, text, retry = false) {
  const el = $("handoff");
  el.className = "handoff" + (kind ? " " + kind : "");
  $("handoff-title").textContent = title;
  $("handoff-text").textContent = text || "";
  $("handoff-text").hidden = !text;
  $("handoff-retry").hidden = !retry;
  el.hidden = false;
  H.noteAt = shows;             // stays on this screen; the next screen hides it
}
function hideHandoffNote() { $("handoff").hidden = true; H.noteAt = 0; }

/* Take the locked setup from our server once, open it with the key from the QR, and save it as Setup would. */
async function receiveHandoff() {
  const link = H.link;
  if (!link || link.broken) return { ok: false, reason: "broken" };
  const r = await post("/live/web/handoff/take", { code: link.code }, { timeout: 15000 });
  if (r.status === 404) { H.link = null; return { ok: false, reason: "gone" }; }
  if (!r.ok || typeof r.data !== "string") return { ok: false, reason: r.status === 0 ? "network" : "server" };
  H.link = null;                // used: the key is forgotten either way
  let parcel;
  try { parcel = await openParcel(r.data, link.key); } catch (_) { return { ok: false, reason: "broken" }; }
  const languages = [...$("lang").options].map((o) => o.value);
  const { patch, items } = setupPatch(parcel, loadSetup(), languages);
  saveSetup(patch);
  return { ok: true, patch, items };
}

/* Logged in, the account's saved setup comes to the phone; what just came from the PC stays on top of it. */
function keepHandoff(patch, keys) {
  const s = loadSetup(), again = { ...patch };
  if (again.licenseKey && s.licenseKey !== again.licenseKey) {
    const here = (keys || []).find((k) => k.key === again.licenseKey);
    if (here && here.state === "ended") { delete again.licenseKey; delete again.trial; delete again.demo; }    // the account found a pass that still runs
  }
  if ((again.trial || again.demo) && s.licenseKey && !s.trial && !s.demo) { delete again.trial; delete again.demo; }   // the account found a pass
  const changed = Object.keys(again).filter((k) => JSON.stringify(s[k]) !== JSON.stringify(again[k]));
  if (changed.length) saveSetup(Object.fromEntries(changed.map((k) => [k, again[k]])));
}

/* The resume's words (for hearing names and tools right), read in the background like a chosen resume. */
function fillFromResume(patch) {
  const s = loadSetup();
  if (!patch.cv || !s.geminiKey || (s.terms || []).length) return;
  readCvText(patch.cv, s.geminiKey).then((res) => {
    const now = loadSetup();
    if (now.cv !== patch.cv) return;
    const up = { terms: res.terms || [] };
    if (!now.field && res.field) up.field = res.field;
    if (!now.level && res.level) up.level = res.level;
    if (!now.name && res.name) up.name = res.name;
    saveSetup(up);
    if (up.name && !$("s-cv").hidden && !$("nm").value) $("nm").value = up.name;
  }).catch(() => { /* the setup works without them */ });
}

async function handoffFlow() {
  handoffNote("wait", "Getting your setup from your PC…", "");
  const r = await receiveHandoff();
  logEvent("handoff", { result: r.ok ? "ok" : r.reason, fields: r.ok ? r.items.length : 0 });
  track("liveweb_handoff", { result: r.ok ? "ok" : r.reason });
  if (!r.ok) {
    if (!shows) firstScreen();
    const retry = (r.reason === "network" || r.reason === "server") && Date.now() < H.until;
    const reason = (r.reason === "network" || r.reason === "server") && !retry ? "gone" : r.reason;
    return handoffNote("bad", reason === "gone" || reason === "broken" ? "This code didn't open" : "Couldn't get your setup", HANDOFF_WORDS[reason], retry);
  }
  const done = () => {
    route();
    const missing = !setupComplete(loadSetup());
    handoffNote("", "All set from your PC", (r.items.length ? `Came over: ${listWords(r.items)}.` : "") + (missing ? " Add what's missing below." : ""));
  };
  done();
  fillFromResume(r.patch);
  if (loggedIn()) {
    const at = shows;
    const a = await loadAccount();
    keepHandoff(r.patch, a.ok ? (a.me.keys || []) : []);
    if (shows === at) done();
  }
}
$("handoff-retry").onclick = () => {
  if (Date.now() >= H.until) { H.link = null; return handoffNote("bad", "This code didn't open", HANDOFF_WORDS.gone); }
  handoffFlow();
};

// A hand-over link opened in a page that is already open: taken the same way (never during an interview).
addEventListener("hashchange", () => {
  const link = takeFragment();
  if (!link || !isPhoneOrTablet() || S.live) return;
  H.link = link; H.until = Date.now() + 10 * 60 * 1000;
  handoffFlow();
});

// ── first screen ─────────────────────────────────────────────────────────────────────────────────────────────────
async function firstScreen() {
  const fromLink = passFromLink();   // first: a pass link ends the demo and clears its sample resume
  const fromTry = tryFromLink();
  const s = loadSetup();
  if (!loggedIn() && fromTry && !setupComplete(s) && !s.licenseKey) return $("go-demo").onclick();
  if (!loggedIn()) return setupComplete(s) ? showReady() : fromLink || fromTry ? route() : show("s-start");
  // logged in: show what this phone has at once, then bring the account up to date (time left, things saved elsewhere)
  if (setupComplete(s)) showReady(); else { show("s-start"); $("acct-who").hidden = false; $("acct-who").textContent = "Loading your account…"; }
  const at = shows;
  await loadAccount();
  if (shows === at) { const keep = H.noteAt === shows; route(); if (keep) H.noteAt = shows; }
}

(async function boot() {
  const link = takeFragment();
  if (!isPhoneOrTablet()) { show("s-gate"); track("liveweb_gate"); return; }
  track("liveweb_open", { logged_in: loggedIn(), handoff: !!link });
  if (link) { H.link = link; H.until = Date.now() + 10 * 60 * 1000; return handoffFlow(); }
  return firstScreen();
})();
