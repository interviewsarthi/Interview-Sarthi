/* The 60-minute interview (22 Oct 2026).
 *
 * Prep was built for interviews of up to 18 minutes. Over a full hour the interviewer closed early, re-asked the same
 * CV points (70 to 140 questions an hour from one CV) and, after a backup-model switch, looped two questions. Eleven
 * 1-hour test runs (Prep interviewing, Live Sarthi answering, every question read by hand) settled this setup:
 *
 * - the app leads the topics: right after each interviewer question a context-only note names the next topic not
 *   asked yet (from the interview plan, topped up from the CV), with two follow-up notes between new topics;
 * - topics are checked against everything asked, by words and by meaning (Gemini embeddings: the same question
 *   reworded scored 0.83-0.95, different questions 0.69-0.75), and a question that repeats one asked 3+ minutes
 *   earlier gets an immediate note to withdraw it ("Actually, we covered that");
 * - the hour runs as three 20-minute parts, each a fresh session started silently right after a question, on the main
 *   voice model, with the part's focus, the last few turns and the whole list of questions already asked.
 *
 * She always has one direction for her next question, and it is the last thing she reads (31 Dec 2026, 15 repeats among
 * 1,826 questions of three nights: 13 were asked again after a part switch, when she remembers nothing, and 8 came right
 * after a clock note, which had covered the topic note): the clock note and the part's note end with that direction, and
 * the second follow-up is one certain angle, not "another follow-up", where she took an old topic.
 *
 * Notes are sent the moment the interviewer's turn ends: sent 0.2 s later (after the meaning check) they made the
 * voice model ask its question a second time (11 times in one hour).
 */

export const LONG_INTERVIEW_SECONDS = 45 * 60;          // 45+ planned minutes run as a long interview
export const isLongInterview = (plannedSeconds) => plannedSeconds >= LONG_INTERVIEW_SECONDS;

const PART_SECONDS = 20 * 60;
const PART_FOCUS = [
  "the introduction, one project walkthrough and the first role questions",
  "technical depth for the role: other projects from the CV not discussed yet, system design, trade-offs, failure handling and practical scenarios",
  "behaviour and judgment (collaboration, disagreement, mistakes, learning, ownership, pressure) mixed with practical scenarios; the candidate's questions and the close come only after the app's closing note",
];
const TEXT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];   // the interview plan's models (plan-request.js)
const EMBED_MODEL = "gemini-embedding-2";
const TOPIC_MEANING = 0.78;      // a suggested topic this close to any asked question is dropped
const REPEAT_MEANING = 0.86;     // an asked question this close to one asked 3+ minutes earlier is withdrawn
const REPEAT_GAP_S = 180;
/* The second follow-up on a topic: one angle after the other, from a random one on,
 * each at most once in an interview (an hour has about 35; with 12 angles the same sentence came back three times). */
const ANGLES = [
  "what was hardest in it, and what they did about that",
  "how they knew that it worked: the number, the check or the reaction that showed it",
  "which other way they considered, and why they did not take it",
  "what they would do differently today, and why",
  "who disagreed or was affected by it, and how they dealt with that",
  "what would change with half the time or twice the size",
  "what exactly was their own part, and what others did",
  "what nearly went wrong, and what they had ready for that",
  "what they had to give up to get this result",
  "how they would explain it to somebody who does not know the field",
  "what they checked first, and what that told them",
  "what they learned from it that they used again later",
  "what it cost in money or time, and how they kept that down",
  "which number in it surprised them, and why",
  "what they assumed at the start that turned out to be wrong",
  "who had the last word on it, and how they won that person over",
  "what they did in the very first week of it",
  "which tool or method they chose for it, and what spoke against that one",
  "how they tested it before it went to everybody",
  "what happens to it now that they are not looking after it",
  "how a new colleague would learn to run it",
  "which part of it they would hand to somebody else, and which they would never hand over",
  "what they left out on purpose",
  "which warning sign they watch, and what they do when it shows",
  "what the people who use it complained about",
  "how they kept to the deadline, or what made it late",
  "what information was missing, and how they went on without it",
  "how they noticed the problem in the first place",
  "what a competitor or another team does better there",
  "which rule, standard or safety point limited them",
  "what they wrote down about it, and for whom",
  "which decision in it was the most expensive to undo",
  "how they split the work into steps, and why in that order",
  "what they told their manager when it was not going well",
  "what would break first if the volume grew ten times",
  "which small detail made the biggest difference",
];
/* The standard words of such questions say nothing about their topic: "What would you do differently today?" about two
 * projects is not a repeat (31 Dec 2026: three wrong "we covered that" in 23 minutes). */
const FRAME = ("looking back anything differently different today half twice size changed change changes approach hardest hard knew worked considered " +
  "consider decided decide nearly wrong ready give gave learned later first checked explain somebody someone field part result results time first main challenge " +
  "challenges faced face ensure ensured handle handled manage managed specific specifically particular exactly resume").split(" ");
const GUARD_REARM_S = 25;
const API = "https://generativelanguage.googleapis.com/v1beta/models/";

export const REPEAT_REQUEST_RE = /didn'?t (quite |really )?(catch|hear|understand|get)|could you (please )?(repeat|say that again)|(let'?s )?try (that|it) again|one more time|come again|no entend|lost the connection/i;

const STOPWORDS = new Set(("about after again also answer asked been before between both could describe detail does from have how into " +
  "just like made make more most other over regarding said should some specific such than that their them then there these they this " +
  "those through tell under using walk well were what when where which while with would your yours project projects topic").split(" "));

const FRAME_SET = new Set(FRAME);
/* What a question is about: its content words without the standard ones. */
function subjectWords(s) {
  return new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !FRAME_SET.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
}

function contentWords(s) {
  return new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
}
const overlap = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n; };
function cosine(a, b) { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / Math.sqrt(x * y); }
const topicCore = (c) => String(c).replace(/^New topic:\s*/i, "").replace(/^[^:?]{1,60}:\s*/, "");
const embKey = (s) => String(s).replace(/\s+/g, " ").trim().slice(0, 600);

/* The question sentence of an interviewer turn ("…, so what were the main challenges?" names its topic before). */
function questionOf(text) {
  const sents = String(text).split(/(?<=[.!?])\s+/), qi = sents.map((x) => x.includes("?")).lastIndexOf(true);
  if (qi < 0) return "";
  let q = sents[qi].trim();
  if (contentWords(q).size < 6 && qi > 0) q = sents[qi - 1].trim() + " " + q;
  return q;
}

/* Names and technical terms from the CV, so the interviewer expects them (Live gives its speech recognition the same). */
export function speechTermsFrom(cv) {
  const skip = new Set(("The And For With From Into Built Designed Made Used Rebuilt Moved Added Not Team Our This That When Then Stack " +
    "Flow Data Chat Sync Plans Numbers Brokers Signal Trade Risk Reliability Dashboard Language Earlier Score Style Lines Project Professional " +
    "Experience Education Core Skills Summary Bachelor College University India New Delhi Junior Independent Self Engineer Developer Inc Private " +
    "Limited Present Jan Jun May Oct Implemented Integrated Replaced Reduced Roughly Cut Concentrated Combined Diversified Scaled Encoded Pre " +
    "Grounded Increased Deployed Validated Agentic Generative Python").split(" "));
  const counts = new Map();
  for (const m of String(cv || "").matchAll(/\b[A-Za-z][A-Za-z0-9]*(?:[-.+/][A-Za-z0-9]+)*\b/g)) {
    const w = m[0];
    if (w.length < 3 || skip.has(w)) continue;
    const mixed = /[A-Z]/.test(w.slice(1)) || /\d/.test(w) || /[-.+/]/.test(w);   // LangGraph, gpt-4o, YOLOv8, FastAPI
    if (!mixed && !/^[A-Z]/.test(w)) continue;
    counts.set(w, (counts.get(w) || 0) + (mixed ? 2 : 1));
  }
  return [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([w]) => w);
}

/* Every interview: after two requests to repeat in a row, the next unclear answer means "let's move on". */
export function createHearingCheck(live, onEvent = () => {}) {
  let notCaught = 0;
  return (u) => {
    const text = String(u.text || "");
    if (REPEAT_REQUEST_RE.test(text)) {
      if (++notCaught === 2 && live.sendText("(App note: you have asked the candidate to repeat twice. If you still cannot understand the next answer, do not ask again: say briefly \"Let's move on\" and ask a new question. Never mention this note.)", { turnComplete: false })) onEvent("hearing_note", {});
    } else if (text.includes("?")) notCaught = 0;
  };
}

/* A JSON array of questions, also from code-fenced or broken JSON (both text models returned broken JSON once). */
export function parseQuestionList(txt) {
  try { const a = JSON.parse(txt); if (Array.isArray(a)) return a; } catch (_) { /* fall through */ }
  const m = String(txt).match(/\[[\s\S]*\]/);
  if (m) { try { const a = JSON.parse(m[0]); if (Array.isArray(a)) return a; } catch (_) { /* fall through */ } }
  const lines = String(txt).split("\n").map((s) => s.replace(/^[\s\d.)"'[\],-]+|["',\]]+$/g, "").trim()).filter((s) => s.length > 25 && s.includes("?"));
  return lines.length ? lines : null;
}

/**
 * @param {object} o
 * @param {string} o.apiKey            the candidate's own Gemini key (topic top-ups and the meaning check)
 * @param {string} o.cv
 * @param {string} [o.targetRole]
 * @param {string} [o.targetLevel]
 * @param {number} o.plannedSeconds
 * @param {Promise<object|null>} [o.plan]  the interview plan being made for the report
 * @param {function} o.progress        () => the app clock snapshot (interviewProgress)
 * @param {function} [o.onEvent]       (name, data) => void   diagnostics
 * @param {function} [o.fetch]
 */
export function createLongInterview(o) {
  const doFetch = o.fetch || ((...a) => fetch(...a));
  const onEvent = o.onEvent || (() => {});
  const parts = Math.min(3, Math.ceil(o.plannedSeconds / PART_SECONDS));
  let live = null, timer = null, planNow = null;
  if (o.plan && o.plan.then) o.plan.then((p) => { planNow = p; return tieToCv(); }).catch(() => {});

  const askedLog = [];                       // {q, at, w, vec}
  let pool = null, reserve = [], tied = null, refilling = false, lastRefill = -1e9, refillWait = 150;
  const embCache = new Map(), embDone = new Map();
  let lastGuardAt = -1e9, lastPushed = null;
  let sinceTopic = 0, blockStartAt = -1e9, lastTopicFor = "";
  let direction = "", angle = Math.floor(Math.random() * ANGLES.length), anglesUsed = 0;             // what her next question is about: also the end of the clock note and of a part's note
  let partNow = 1, partDue = null;
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000;

  function askedSoFar(limit = 20) {
    const seen = new Set(), out = [];
    for (const u of (live ? live.transcript.turns : [])) {
      if (u.who !== "interviewer" || !String(u.text).includes("?")) continue;
      const q = String(u.text).split(/(?<=[.!?])\s+/).filter((x) => x.includes("?")).at(-1).trim().slice(0, 160);
      const key = q.toLowerCase().replace(/[^a-z0-9 ]/g, "");
      if (!seen.has(key)) { seen.add(key); out.push(q); }
    }
    return out.slice(-limit);
  }

  function embed(text) {
    const k = embKey(text);
    if (!embCache.has(k)) embCache.set(k, (async () => {
      try {
        const r = await doFetch(`${API}${EMBED_MODEL}:embedContent?key=${encodeURIComponent(o.apiKey)}`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: `models/${EMBED_MODEL}`, content: { parts: [{ text: k }] }, taskType: "SEMANTIC_SIMILARITY" }) });
        const j = await r.json(); const v = j && j.embedding && j.embedding.values;
        if (!r.ok || !Array.isArray(v)) { onEvent("hour_embed_error", { status: r.status }); embCache.delete(k); return null; }
        embDone.set(k, v); return v;
      } catch (e) { onEvent("hour_embed_error", { message: String(e).slice(0, 100) }); embCache.delete(k); return null; }
    })());
    return embCache.get(k);
  }

  function alreadyCovered(prompt) {
    const tw = contentWords(topicCore(prompt));
    if (tw.size < 3) return false;
    if (askedSoFar(500).some((q) => { const qw = contentWords(q), n = overlap(tw, qw); return n >= 3 && n / Math.min(tw.size, qw.size || 1) >= 0.5; })) return true;
    if (askedLog.some((a) => { const n = overlap(tw, a.w); return n >= 5 && n / Math.min(tw.size, a.w.size) >= 0.6; })) return true;
    const v = embDone.get(embKey(topicCore(prompt)));
    if (v) for (const a of askedLog) if (a.vec && cosine(v, a.vec) >= TOPIC_MEANING) return true;
    return false;
  }

  /* The plan's areas come first, each asked about this person's own work (tieToCv); its general follow-ups are kept for
   * the case that no new topics can be made. */
  function ensurePool() {
    if (pool) return;
    const reqs = planNow && Array.isArray(planNow.requirements) ? planNow.requirements : [];
    pool = reqs.map((r, i) => (tied && tied[i] ? "New topic: " + tied[i] : `${r.label}: ${String(r.question || "").slice(0, 180)}`));
    const lists = reqs.map((r) => (Array.isArray(r.followups) ? r.followups : []).filter(Boolean).map((q) => `${r.label}: ${String(q).slice(0, 180)}`));
    for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) reserve.push(l[i]);   // area by area
    pool.forEach((c) => embed(topicCore(c)));
    if (!pool.length) refill();   // the plan can time out: top up from the CV
  }

  /* A JSON list of questions from the first text model that gives one: {list, model}, or null. */
  async function askForQuestions(prompt, event) {
    for (const model of TEXT_MODELS) {
      try {
        const r = await doFetch(`${API}${model}:generateContent?key=${encodeURIComponent(o.apiKey)}`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.8, maxOutputTokens: 3000, responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "minimal" } } }) });
        const j = await r.json();
        const list = parseQuestionList(j?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "");
        if (r.ok && Array.isArray(list) && list.length) return { list: list.map((q) => String(q).trim().slice(0, 220)), model };
        onEvent(event + "_error", { model, status: r.status });
      } catch (e) { onEvent(event + "_error", { model, message: String(e).slice(0, 100) }); }
    }
    return null;
  }
  const roleName = () => [o.targetRole, o.targetLevel].filter(Boolean).join(", ") || "the candidate's target role";
  const FROM_THE_CV = "from one particular line of the CV and name what it is about (the project, employer, tool, number or duty), so that it could only be asked to this person.";

  /* The plan is made for the role, so its questions could be put to anybody (29 Dec 2026: 1 in 3 questions of the first
   * 20 minutes). While the introduction runs, each area gets its question about this person's own work. */
  async function tieToCv() {
    const reqs = planNow && Array.isArray(planNow.requirements) ? planNow.requirements : [];
    if (!reqs.length || !String(o.cv || "").trim()) return;
    const got = await askForQuestions(`You prepare an interviewer for a ${roleName()} practice interview. For each area below write ONE opening question for the candidate whose CV follows. Start it ${FROM_THE_CV} Take the line that fits the area best, a different one for each area. Where no line fits, write a short practical scenario for the area instead. One sentence each, under 25 words, no trivia. Keep the order. Reply with a JSON array of ${reqs.length} strings only.\n\nAREAS:\n${reqs.map((r, i) => `${i + 1}. ${r.label}: ${r.question}`).join("\n")}\n\nCANDIDATE CV:\n${String(o.cv).slice(0, 12000)}`, "hour_topics_tied");
    if (!got || got.list.length !== reqs.length || pool) return;          // too late or incomplete: the plan's own questions stand
    tied = got.list; tied.forEach((q) => embed(topicCore("New topic: " + q)));
    onEvent("hour_topics_tied", { model: got.model, n: tied.length });
  }

  async function refill() {
    if (refilling || now() - lastRefill < refillWait) return;
    refilling = true; lastRefill = now(); refillWait = 20;   // a failed top-up is retried after 20 s
    const asked = askedSoFar(120).concat(pool || []);
    const prompt = `You prepare an interviewer for a ${roleName()} practice interview. Using the candidate CV below, write 12 NEW broad opening questions, each opening a different area for a 2-3 question discussion: 9 about the candidate's own projects and the core skills of the role (each on a different project area: design choices, a hard problem, a trade-off, a practical scenario built on that project), and 3 behavioural or general questions (collaboration, mistakes, learning, ownership, working under pressure) that the candidate can answer from the work in the CV. Mix them, with one behavioural or general question after every three project questions. Start each question, the behavioural ones too, ${FROM_THE_CV} Take a different line for each, beginning with the lines the already-asked questions have not touched. Avoid narrow trivia such as exact parameters, colour spaces, isolation levels or library internals. Each must be NOT covered by the already-asked list. Never repeat or reword an already-asked question. One sentence each, under 25 words. Reply with a JSON array of 12 strings only.\n\nALREADY ASKED:\n${asked.map((q, i) => (i + 1) + ". " + q).join("\n")}\n\nCANDIDATE CV:\n${String(o.cv || "").slice(0, 12000)}`;
    try {
      const got = await askForQuestions(prompt, "hour_topic_refill");
      if (!got) return;
      pool.push(...got.list.map((q) => "New topic: " + q));
      got.list.forEach((q) => embed(topicCore("New topic: " + q)));
      refillWait = got.list.length >= 4 ? 150 : 20;
      onEvent("hour_topic_refill", { model: got.model, added: got.list.length });
    } finally { refilling = false; }
  }

  function nextTopic() {
    ensurePool();
    let next = null;
    for (const from of [pool, reserve]) while (!next && from.length) { const c = from.shift(); if (alreadyCovered(c)) onEvent("hour_topic_dropped", {}); else next = c; }
    if (pool.length < 8) refill();
    if (pool.length < 3) reserve.slice(0, 12).forEach((c) => embed(topicCore(c)));      // needed soon if no new topics come
    return next ? topicCore(next) : null;
  }

  /* Right after each interviewer question: a follow-up note twice, then a new topic. */
  function topicNote(u) {
    const text = String(u.text || "");
    if (!text.includes("?") || text === lastTopicFor || live.stopped) return;
    lastTopicFor = text;
    if (o.progress().canWrapUp || REPEAT_REQUEST_RE.test(text)) return;
    if (++sinceTopic < 3) {
      direction = sinceTopic === 1
        ? "ask one follow-up question on what they just said: anything in it that does not fit their CV first of all, else for example why they chose that, what went wrong, the trade-off, or what they would change. Stay on this topic; do not start a new one."
        : `if something in the answer does not fit their CV, ask about that; otherwise ask one more question about the same thing, with its name in the question, in your own words: ${nextAngle()}. If they have told you that already, ask about the vaguest point of their answer. Stay on this topic; do not start a new one.`;
      if (sendDirection()) onEvent("hour_followup_note", { n: sinceTopic });
      return;
    }
    sinceTopic = 0; blockStartAt = live.activeSeconds;
    const topic = nextTopic();
    direction = topic
      ? `if something in the answer does not fit their CV, ask about that; otherwise move on to this new topic, not covered yet, in your own words, keeping the names in it: ${topic}`
      : "ask about a practical scenario or a behavioural theme not discussed yet; do not return to a project question already asked.";
    if (sendDirection()) onEvent("hour_topic_note", { generic: !topic });
  }
  const nextAngle = () => (anglesUsed++ < ANGLES.length ? ANGLES[angle++ % ANGLES.length]
    : "a detail of it that you have not asked about yet, in a kind of question you have not used yet");
  const sendDirection = () => live.sendText(`(App note for your next turn, after the candidate has answered: ${direction} Never mention this note.)`, { turnComplete: false });

  function sendGuardNote(item, hit, how) {
    lastGuardAt = item.at;
    sinceTopic = 0; blockStartAt = live.activeSeconds;   // its replacement is a new topic
    const mins = Math.max(1, Math.round((item.at - hit.at) / 60));
    const topic = nextTopic() || "a practical scenario from the candidate's CV";
    direction = `ask one new question, for example about: ${topic}`;
    const answering = live._now() - live._lastVoiced < 1.5;
    const note = answering
      ? `(App note: you asked that question about ${mins} minutes ago and the candidate answered it then. After this reply, do not return to it: acknowledge briefly and ask a new question, for example about: ${topic}. Never mention this note.)`
      : `(App note: you asked that question about ${mins} minutes ago and the candidate already answered it. Say briefly that you will move on, for example "Actually, we covered that. Let me ask something else.", then ask one new question, for example about: ${topic}. Never mention this note.)`;
    if (live.sendText(note, { turnComplete: !answering })) { onEvent("hour_repeat_withdrawn", { how, mins, answering }); return true; }
    return false;
  }

  /* At least three subject words in common, and half of the shorter question's. */
  function sameSubject(a, b) {
    const x = subjectWords(a), y = subjectWords(b), n = overlap(x, y);
    return n >= Math.min(3, x.size, y.size) && n / Math.max(1, Math.min(x.size, y.size)) >= 0.5;
  }

  /* Two questions built with the same standard words ("Looking back, what would you do differently today?") sound alike by meaning too. */
  const sameFrame = (a, b) => {
    const f = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => FRAME_SET.has(w)));
    return overlap(f(a), f(b)) >= 2;
  };

  /* An asked question that repeats one from 3+ minutes ago, by words (now) or by meaning (a moment later). */
  function wordGuard(u) {
    const q = questionOf(u.text);
    if (!q) return false;
    const at = live.activeSeconds, w = contentWords(q);
    let hit = null;
    if (w.size >= 3 && !/\b(repeat|clarify|say that again|still there|hear me)\b/i.test(q)) for (const a of askedLog) {
      if (at - a.at < REPEAT_GAP_S || a.at >= blockStartAt) continue;   // follow-ups on the current topic are fine
      const n = overlap(w, a.w);
      if (n >= 5 && n / Math.min(w.size, a.w.size) >= 0.6 && sameSubject(q, a.q)) { hit = a; break; }
    }
    const item = { q, at, w, vec: null };
    askedLog.push(item); lastPushed = item;
    embed(q).then((v) => { if (v) item.vec = v; });
    if (!hit || at - lastGuardAt < GUARD_REARM_S || live.stopped) return false;
    return sendGuardNote(item, hit, "words");
  }

  async function meaningGuard() {
    const item = lastPushed; lastPushed = null;
    if (!item || live.stopped || /\b(repeat|clarify|say that again|still there|hear me|catch)\b/i.test(item.q)) return false;
    const v = item.vec || await Promise.race([embed(item.q), new Promise((r) => setTimeout(() => r(null), 1500))]);
    if (!v || live.stopped) return false;
    item.vec = v;
    let best = null, bs = 0;
    for (const a of askedLog) {
      if (a === item || !a.vec || item.at - a.at < REPEAT_GAP_S || a.at >= blockStartAt) continue;
      const s = cosine(v, a.vec); if (s > bs) { bs = s; best = a; }
    }
    if (!best || bs < REPEAT_MEANING || (sameFrame(item.q, best.q) && !sameSubject(item.q, best.q)) || item.at - lastGuardAt < GUARD_REARM_S) return false;
    return sendGuardNote(item, best, "meaning");
  }

  function part() {
    if (parts <= 1) return null;
    const n = Math.min(parts, 1 + Math.floor((live ? live.activeSeconds : 0) / PART_SECONDS));
    return { n, of: parts, focus: PART_FOCUS[Math.min(n, PART_FOCUS.length) - 1], asked: n > 1 ? askedSoFar(80).map((q) => q.slice(0, 100)) : [] };
  }

  /* A part switch starts from the last 8 turns (the already-asked list is in the part's brief). */
  function partContext() {
    const turns = live ? live.transcript.turns.slice(-8) : [];
    if (!turns.length) return "";
    return "THE LAST FEW TURNS OF THIS SAME INTERVIEW (continue from here; do not repeat a question already asked):\n" +
      turns.map((u) => `${u.who === "interviewer" ? "You (interviewer) said" : "Candidate said"}: ${u.text}${u.interrupted ? " [cut off]" : ""}`).join("\n");
  }

  function checkPart() {
    if (!live || live.stopped) return;
    const p = part();
    if (p && p.n !== partNow && !partDue) partDue = p;
    if (!partDue || !live.quietAfterQuestion()) return;
    const due = partDue; partDue = null; partNow = due.n;
    const carry = direction ? ` For your next question, after the answer: ${direction}` : "";
    const note = `(Part ${due.n} of ${due.of} of this interview starts now in a fresh session. Your last question is in the turns above and the candidate is about to answer it: do not speak now, do not greet or recap. Listen to the answer, then continue with this part's focus.${carry})`;
    if (live.refreshForPart(note)) onEvent("hour_part", { part: due.n, of: due.of, active: Math.round(live.activeSeconds) });
  }

  return {
    part,
    partContext,
    /* The clock tool and the 2-minute clock note: the no-close rule and the last 12 questions asked. */
    progress(p, args) {
      if (!p || p.canWrapUp) return p;
      const out = { ...p, long: true };
      if (args && args.forNote) { out.already_asked = askedSoFar().slice(-12).map((q) => q.slice(0, 110)); out.next = direction; }
      return out;
    },
    /* Call with every finished interviewer turn. */
    async onInterviewerTurn(u) {
      if (!live || live.stopped) return;
      lastPushed = null;
      if (wordGuard(u)) return;
      topicNote(u);              // at once: a late note made the voice model repeat its question
      await meaningGuard();
    },
    attach(session) {
      live = session;
      clearInterval(timer);
      timer = setInterval(checkPart, 200);
    },
    stop() { clearInterval(timer); timer = null; },
  };
}
