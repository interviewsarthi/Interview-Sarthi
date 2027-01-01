/* Live Sarthi on the phone: the listening engine. */

import { API, post, promptBody } from "./api.js?v=20261224-demo";
import { stripAnswerPrefix, parseAnswer, looksCutShort, wantsCode, parseCode, rewriteTo, splitMadeUp, otherScript, withoutQuestionBack } from "./protocol.js?v=20270102-line";
import { PIECES_MAX, asks, saidAgain, clearlyNew, followupKind, addsNothing, readsAloud } from "./thread.js?v=20270102-again";

const TOKEN_URL = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=";
const ONE_WORD_URL = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=";
const MODELS = ["gemini-3.8-live", "gemini-3.1-flash-live-preview"];   // until the server sends its own list at the start
/* When the app moves from one model to the next: the server's numbers, the same as in the Windows app (models.js RULES).
 * These are used until the server has answered. */
const RULES = { backup_s: 3, cut_s: 5, mute_s: 8, switch_after: 2, home_s: 15, write_s: 0, open_words: 0 };
const SETTLE_S = 3;
const DEAF_S = 25;
const DEAD_LINE_S = 4;      // a line that opened and gave not one message although someone spoke (gemini_realtime_live.py)
const UNHEARD_S = 10;       // someone has been speaking this long and Google has sent nothing at all
const SETUP_S = 12;
const BACKLOG_BLOCKS = 100;
/* A line can be dead for many seconds before the phone knows it, and what was said meanwhile went nowhere (28 Dec 2026, as on
 * the PC). So the sound sent since Google last said anything is kept, and after a drop the next line hears it first, once. Less
 * speech than RESEND_LOUD blocks (0.1 s each) is the end of a word Google had already heard. */
const RESEND_S = 25, RESEND_LOUD = 10;
/* The next line can die too before Google has said anything on it, so the sound may go out this often again. And when Google
 * had only written down the start of the question ("What is difference between a"), the whole of it goes out, from this long
 * before its first words; nobody answers half a question (the PC's test, 29 Dec 2026). */
const RESENDS_MOST = 2, WORDS_LAG_S = 3;
const REAL_QUESTION = /^\W*(?:(?:okay|ok|yeah|yes|right|so|well|and|but|then|now|hmm|good|fine|great|alright|sorry)\b[\s,.]*)*(?:what|how|why|which|when|where|who|tell me|walk me|explain|describe|have you|would you(?! (?:like|mind|please|repeat|say that))|(?:can|could|will) you (?:please |also |just )?(?:explain|describe|tell|walk|share|talk|name|write))\b|\b(?:what|how|why|which|when|where|who)\b[^.?!]{0,40}?\b(?:would|do|did|have|are|were|can|could|will|should) you\b/i;      // begins like an interview question, no "Does that make sense?" (gemini_realtime_live.py)
const SMALL_TALK = /\b(?:how are you(?: (?:doing|feeling|today))*\W*$|how do you do\W*$|how (?:was|is) your (?:day|morning|evening|weekend|journey|trip)\b|what time is it|what (?:did you say|was that)\W*$|(?:hear|see) (?:me|my|us)\b|(?:share|sharing) (?:your|the|my) (?:screen|video)\b|how is the (?:sound|audio|connection)\b)/i;
const PASSED_JOIN_S = 8;       // words let pass, then a question within this: they belong together when the first stopped in mid-sentence
const ENDS_OPEN = /\b(?:an?|the|between|of|and|or|to|for|with|in|on|from|by|as|is|are|your|if|about)[^\p{L}\p{N}]*$/iu;
const TROUBLE_WINDOW_S = 300;
const RAPID_CLOSE_S = 5, RAPID_WAIT_MOST_S = 15, REFUSED_S = 90;       // a line closed this soon was refused: 2, 4, 8, 15 s until the next try
const LINE_BACK_S = 60, LINE_LOOK_S = 1;      // an answer that failed because the internet was away: asked for again until then, looked for this often
const HOME_MOST_S = 120, HOME_SLOW_S = 60, HOME_FLAP_S = 120, HOME_TRY_S = 6;
const EARLY_CUT_S = 2.5, EARLY_CUT_WORDS = 25;      // cut this soon after it began: a start on half the question (as on the PC)
const HOLD_SILENCE_S = 3, HOLD_MAX_S = 10;
const CONTINUE_S = 20;      // words with nothing heard before them, this soon after an answer: the same answer goes on
const RUNAWAY_WORDS = 320;
const WRITTEN_VOICE_S = 1.5, WRITTEN_WAIT_S = 20;       // a written question waits for quiet, and this long for its answer
/* The candidate starts to read about 2 s after the first words and Google then cuts the voice model off (27 Dec 2026: 29 to
 * 61 words of an answer, 5 of 5 times). So the room's sound is kept back while the answer is being written, and sent right
 * after. Someone who speaks within READ_S of the first words is the interviewer going on: that goes through at once. */
const READ_S = 1, KEPT_MOST_S = 18;
/* The text model sounds like a person and the voice model does not, whatever it is told (blind marks, 28 Dec 2026: 51 of 54).
 * So with the rule write_s the voice model only decides that something was asked, and the text model writes the answer. The
 * voice model's own words are shown when the text has none after write_s. At its limit it is left alone for a while. */
const READ_NOW = "CONTEXT ONLY, no reply: the candidate's full answer to the last question, which they are saying aloud now: ";
const WRITE_REST_S = 60, WRITE_REST_MOST_S = 600, WRITE_ASKS = 3;
const OPEN_LEAST_S = 2.5, OPEN_MOST_S = 7, READ_WORDS_S = 3;       // the first sentence is read aloud at 3 words a second at most: the rest has that long
const WRITE_LATES = 3, WRITE_LATE_REST_S = 180;      // this many in a row came too late: left alone this long, then one try (text_writes.py)
/* A story is asked for and the setup holds an own mistake: the answer starts with the written words. */
const A_STORY = /\bdisagree|\bconflicts?\b|\bargu(?:ed|ments?)\b|\bclash(?:ed|es)?\b|\bdifferences? of opinion\b|\b(?:tell|describe|share|give|walk|talk)\b.{0,30}\b(?:time|situation|example|instance|occasion)\b/i;
const OWN_MISTAKE = /mistake|weakness|failure|failed|galti|kamzori|गलती|ग़लती|कमजोरी|कमज़ोरी/i;
const VOICED = 0.006;
const MAX_CARDS = 12;
const MEMORY_MAX = 60;
const REPEAT_WINDOW_MS = 25000;
const QUESTION_CUE = /\?|\b(how|why|what|which|when|where|who|explain|elaborate|example|detail|more|again|repeat|sure|really|mean|tell)\b/i;

const now = () => performance.now() / 1000;
/* The two halves of an answer come from two models, and the second sometimes starts with the first one's last words again
 * ("... to measure performance objectively. To measure performance objectively."): said once is enough. "" = wait, so far
 * the second half only repeats. */
export function dropRepeat(base, rest) {
  const plain = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "").replace(/^(?:uh+|um+|uhm|erm|hmm+)$/, "");
  const ended = /[.!?।]["')*\]]*$/.test(base.trimEnd());      // in mid-sentence one word said twice is enough ("a sorted **sorted** set")
  const had = base.split(/\s+/).map(plain).filter(Boolean).slice(-25), parts = rest.match(/\S+\s*/g) || [], said = parts.map(plain);
  for (let k = had.length; k >= 1; k--) {
    const tail = had.slice(-k);
    if (k >= 4 && said[0] && tail[0] !== said[0] && tail[0].endsWith(said[0])) tail[0] = said[0];      // it can start inside a word ("जिससे डेटा..." + "से डेटा...")
    if (said.length < k && said.length >= 2 && said.every((w, i) => w === tail[i] || (i === said.length - 1 && tail[i].startsWith(w)))) return "";
    if (said.length >= k && tail.every((w, i) => w === said[i])
        && (ended ? k >= 6 || /[.!?।]["')*\]]*\s*$/.test(parts[k - 1])      // a new sentence that goes on ("The new payment service cut failures") stays whole
          : k >= 3 || tail.join("").length >= 4)) return parts.slice(k).join("");
  }
  return rest;
}
/* ... or it opens like a new answer ("So basically, umm... we built it" in 7 of 14 tries, 26 Dec 2026). The answer is
 * already going: that opening is left out. "" = wait, so far only the opening has come. */
const UM = "umm+|um(?=\\s*[.,…])|uhh*";      // a bare "um" is a word in Portuguese and German
const FILLER = "(?:so|see|well|" + UM + "|basically|actually|you know)\\b[\\s.,…\\]]*";
const OPENING = new RegExp("^[\\s.,…\\]]*(?:" + FILLER + ")*(?:basically|" + UM + ")\\b[\\s.,…\\]]*(?:" + FILLER + ")*", "i");
const ONLY_FILLER = new RegExp("^[\\s.,…\\]]*(?:" + FILLER + ")*(?:you)?$", "i");
export function dropOpening(rest) {
  if (rest.length < 40 && ONLY_FILLER.test(rest) && !/[^.…\s][.?!]\s*$/.test(rest)) return "";      // "... handled it as" + "well." is an end
  return rest.replace(OPENING, "");
}
/* The same opening after the first sentence of the second half ("... per instance matter. So basically, umm... Deployments are",
 * 1 answer in 3, 27 Dec 2026) reads like a second start: only those words go, the sentence stays. The last part is for an
 * opening that is still being written. */
const REOPEN = /([.?!।]["')*\]]*\s+)\**(?:so,? basically\b|basically\b(?=[\s.,…*]*umm*\b))[\s.,…*]*(?:(?:umm*|uhh*|you know)\b[\s.,…*]*)*(\S?)/gi;
const REOPENING = /([.?!।]["')*\]]*)\s+\**(?:so,?(?:\s+b[a-z]*)?)$/i;
export function dropReopening(rest) {
  return rest.replace(REOPENING, "$1").replace(REOPEN, (all, end, next) => end + (all.split("**").length % 2 ? "" : "**") + next.toUpperCase());   // bold stays in pairs
}
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean).length;

/* The first sentence of at least `least` words once it is whole, "" until then and in an answer that is code (text_writes.py
 * first_sentence). ended: nothing more comes, so a full stop at the very end counts too. */
const SENTENCE_ENDS = /[.?!।]["”'’)*\]]*(?=\s+["“'‘(*[]*[A-Z0-9\u0900-\u097f])/g;
const NO_END = /(?:\.\.|(?:^|[\s(])(?:(?:[A-Za-z]\.)+|\d+\.|e\.g\.|i\.e\.|etc\.|vs\.|approx\.|Dr\.|Mrs?\.|Ms\.|St\.|No\.))$/;
export function firstSentence(said, least, ended = false) {
  const ends = [...said.matchAll(SENTENCE_ENDS)].map((m) => m.index + m[0].length);
  if (ended) ends.push(said.trimEnd().length);
  for (const end of ends) {
    const head = said.slice(0, end).trimEnd();
    if (head.includes("```")) return "";
    if (words(head) >= least && /[.?!।]["”'’)*\]]*$/.test(head) && !NO_END.test(head)) return marksClosed(head);
  }
  return "";
}

/* A mark opened in the first sentence and not closed there: the bold goes, a [[ ]] ends with the sentence it is for
 * (text_writes.py _marks_closed). */
function marksClosed(head) {
  if (head.split("[[").length > head.split("]]").length && /\[\[(?:\*\*)?\p{L}[^[\]`\n]*$/u.test(head)) head += "]]";
  if (head.split("**").length % 2 === 0) head = head.replace(/(^|[\s(["'\u2018\u201c])\*\*(?=\S)(?![^]*\*\*)/, "$1");
  return head;
}

/* What the text model wrote to go on from `base`, ready to stand after it; "" = nothing (yet), or "DONE". */
function restAfter(base, raw) {
  let rest = stripAnswerPrefix(String(raw || "").replace(/^\s+/, ""));
  let marked = false;
  if (rest !== null) [marked, rest] = splitMadeUp(rest);
  if (rest && (/^\[[^\]]{0,15}$/.test(rest) || (marked && "ANSWER:".startsWith(rest.replace(/[[\] ]/g, "").toUpperCase())))) return "";     // the marker, or the label after it, is still coming
  if (rest === null || /^\W*D(O(N(E)?)?)?\W*$/i.test(rest.trim())) return "";   // "DONE" (or its start): nothing to add
  if (base) rest = dropReopening(dropOpening(dropRepeat(base, dropOpening(rest))));
  if (/[.!?।]["')*\]]*$/.test(base)) { rest = rest.replace(/^[.…\s]+/, ""); rest = rest.charAt(0).toUpperCase() + rest.slice(1); }
  return rest;
}

/* `base` and the rest of the answer. Its [made-up] is for the whole answer: it goes to the very start, where the card looks for it. */
const joined = (base, rest, raw) => (splitMadeUp(stripAnswerPrefix(String(raw || "").replace(/^\s+/, "")))[0] && !splitMadeUp(base)[0] ? "[made-up] " : "") + (base ? base + " " + rest : rest);

export class PhoneLive {
  /**
   * @param {object} o
   * @param {() => object} o.setup      the saved setup (api.loadSetup)
   * @param {string} o.device
   * @param {(cards:object[]) => void} o.onCards
   * @param {(text:string) => void} [o.onHeard]
   * @param {(state:string) => void} [o.onStatus]   "starting" | "live" | "quiet-repair" | "ended"
   * @param {(info:object) => void} [o.onAllowance]  { kind, free_seconds_left, expires_at }
   * @param {(reason:string) => void} [o.onEnd]     the interview cannot go on (reason code for api.reasonText)
   * @param {(name:string, data:object) => void} [o.onEvent]
   */
  constructor(o) {
    Object.assign(this, { setupOf: o.setup, device: o.device, onCards: o.onCards, onHeard: o.onHeard || (() => {}), onHeardPiece: o.onHeardPiece || (() => {}),
      onStatus: o.onStatus || (() => {}), onAllowance: o.onAllowance || (() => {}), onEnd: o.onEnd || (() => {}),
      onEvent: o.onEvent || (() => {}) });
    this.cards = []; this.memory = []; this.heard = ""; this.turn = null;
    this.rules = RULES; this.lines = [];     // lines: what was said, for the text model
    this.thread = null; this.candidateAt = null;   // the question being talked about, and when the candidate was last heard
    this.ws = null; this.connected = false; this.stopped = false; this.session = null; this.models = MODELS; this.model = MODELS[0];
    this.backlog = []; this.lastServer = 0; this.lastVoiced = 0; this.lastOutput = 0; this.connectedAt = 0;
    this.attemptAt = null; this.goAway = false; this.failures = 0; this.modelSwitches = 0; this.timers = []; this.kept = [];
    this.trouble = []; this.refusedSince = null; this.homeFails = 0; this.homeAt = null; this.wentHomeAt = null; this.goHome = false;
    this.reconnecting = false; this.beatTimer = null; this.writeRest = 0; this.writeAgainAt = 0; this.writeLimitUntil = 0; this.writeLates = 0;
    this.lastHeard = 0; this.backup = null; this.unheardSince = null;
    this.sent = []; this.lastSaid = 0; this.backlogMost = BACKLOG_BLOCKS;     // sent, backlog, kept: { t, loud, msg }; lastSaid: when Google last said anything
    this.resends = 0; this.heardSince = 0;
  }

  // ── start / stop ─────────────────────────────────────────────────────────────────────────────────────────────
  async start() {
    this.onStatus("starting");
    const s = this.setupOf();
    const body = { ...promptBody(s), device: this.device, model: this.model };
    if (s.demo && !s.licenseKey) { body.demo = true; delete body.gemini_key; }   // the demo runs on our key: the phone sends none
    else if (!s.trial && s.licenseKey) body.license_key = s.licenseKey;
    const r = await post("/live/web/start", body);
    if (!r.ok) { this.stopped = true; this.onStatus("ended"); return { ok: false, reason: r.error || "google" }; }
    this.session = { id: r.session_id, token: r.session_token };
    if (Array.isArray(r.models) && r.models.length) this.models = r.models;   // kept to the end of this interview
    this.rules = { ...RULES, ...(r.rules || {}) };
    this.model = r.model || this.model;
    this.onAllowance({ kind: r.kind, free_seconds_left: r.free_seconds_left, expires_at: r.expires_at, at: Date.now() });
    this.watchdog = setInterval(() => this._check(), 1000);
    this.beatTimer = setInterval(() => this._beat(), (r.beat_seconds || 60) * 1000);
    this._connect(r.token);
    this._event("session_start", { kind: r.kind, model: this.model });
    return { ok: true, kind: r.kind };
  }

  async stop(reason = "stopped") {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.watchdog); clearInterval(this.beatTimer);
    for (const t of this.timers) clearTimeout(t);
    this._closeSocket();
    this.onStatus("ended");
    if (this.session) await post("/live/web/stop", { session_id: this.session.id, session_token: this.session.token }, { timeout: 8000 });
    this._event("session_end", { reason, cards: this.cards.length });
  }

  async _beat() {
    if (this.stopped || !this.session) return;
    const r = await post("/live/web/beat", { session_id: this.session.id, session_token: this.session.token }, { timeout: 15000 });
    if (r.status === 200 && r.ok === true) this.onAllowance({ free_seconds_left: r.free_seconds_left, expires_at: r.expires_at, at: Date.now() });
    if (r.status === 200 && r.ok === false) return this._end(r.reason || "session_ended");
    if (r.status === 410) return this._end("session_ended");
    if (r.status === 0) this._event("beat_failed", {});
  }

  _end(reason) { this._event("ended_by_server", { reason }); this.stop(reason); this.onEnd(reason); }

  // ── audio in ─────────────────────────────────────────────────────────────────────────────────────────────────
  sendAudio(pcm, rms) {
    if (this.stopped) return;
    const t = now();
    if (rms >= VOICED) { this.lastVoiced = t; if (this.unheardSince === null) this.unheardSince = t; }
    const block = { t, loud: rms >= VOICED, msg: JSON.stringify({ realtimeInput: { audio: { data: b64(pcm), mimeType: "audio/pcm;rate=16000" } } }) };
    if (!this.connected || !this.ws || this.ws.readyState !== 1) {
      this.backlog.push(block); if (this.backlog.length > this.backlogMost) this.backlog.shift();
      return;
    }
    if (this._keepsBack(t, rms)) { this.kept.push(block); return; }
    const blocks = [...this.kept.splice(0), block];
    for (const b of blocks) this.sent.push({ ...b, t });
    while (t - this.sent[0].t > RESEND_S) this.sent.shift();
    if (this.ws.bufferedAmount > 1_000_000) { this._event("audio_dropped", {}); return; }     // the kept seconds go out in one go: 100 blocks are 430,000
    try { for (const b of blocks) this.ws.send(b.msg); } catch (_) { this._repair("send_error"); }
  }

  /* Is an answer being written that the candidate's own voice would cut off? */
  _keepsBack(t, rms) {
    const turn = this.turn;
    if (!turn || !turn.card || turn.card.hidden || turn.closed || turn.written || turn.holding) return false;
    const since = turn.writer ? (turn.writer.firstAt ? t - turn.writer.firstAt : 0) : t - turn.startedAt;      // nothing can be read before it is there
    if (since < READ_S) { if (rms >= VOICED && ++turn.spokenOver >= 3) turn.goesOn = true; return false; }
    if (turn.goesOn || since > KEPT_MOST_S || (t - this.lastOutput > 2.5 && !looksCutShort(ownWords(turn)))) return false;
    if (!turn.kept) { turn.kept = true; this._event("held_back", {}); }
    return true;
  }

  // ── connection ───────────────────────────────────────────────────────────────────────────────────────────────
  _connect(token) {
    if (this.stopped) return;
    this.attemptAt = now(); this.connected = false; this.goAway = false;
    let ws;
    try { ws = new WebSocket(TOKEN_URL + encodeURIComponent(token)); } catch (_) { return this._repair("connect_error"); }
    this.ws = ws;
    ws.onopen = () => { if (this.ws === ws) ws.send(JSON.stringify({ setup: { model: `models/${this.model}` } })); };
    ws.onmessage = async (e) => {
      if (this.ws !== ws || this.stopped) return;
      const text = typeof e.data === "string" ? e.data : await (e.data.text ? e.data.text() : new Response(e.data).text());
      let m; try { m = JSON.parse(text); } catch (_) { return; }
      this._handle(m);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws || this.stopped) return;
      const reason = String(e.reason || "");
      this._event("socket_closed", { code: e.code, reason: reason.slice(0, 120), wasConnected: this.connected });
      this.connected = false;
      if (/quota|resource.exhausted|rate.limit/i.test(reason) && this._refused()) return;
      if (/model.*(not found|not supported|unavailable)|not found.*model/i.test(reason)) this._switchModel("model_unavailable");
      else if (e.code === 1011) this._trouble();
      this._repair(e.code === 1011 ? "google_dropped" : "closed");
    };
  }

  _closeSocket() {
    const ws = this.ws; this.ws = null; this.connected = false;
    if (ws) { try { ws.close(); } catch (_) { /* gone */ } }
  }

  /* Google says "quota" for a busy key too: tried again and again, longer apart, as on the PC. The interview ends only when
   * nothing could connect for this long: without the voice line nobody is heard. */
  _refused() {
    if (this.connected && now() - this.connectedAt >= RAPID_CLOSE_S) this.refusedSince = null;
    this.refusedSince ??= now();
    if (now() - this.refusedSince < REFUSED_S) return false;
    this._end("gemini_quota");
    return true;
  }

  /* Google's drops and silences within five minutes; enough of them move the interview to the next voice model. */
  _trouble() {
    const t = now();
    this.trouble = [...this.trouble.filter((x) => t - x <= TROUBLE_WINDOW_S), t];
    if (this.trouble.length >= this.rules.switch_after) this._switchModel("unstable");
  }

  _switchModel(why) {
    const next = this.models[(this.models.indexOf(this.model) + 1) % this.models.length], t = now();
    if (this.modelSwitches >= 2 || next === this.model) return false;
    this.modelSwitches++; this.trouble = [];
    if (this.model === this.models[0]) this.homeFails = this.wentHomeAt !== null && t - this.wentHomeAt <= HOME_FLAP_S ? this.homeFails + 1 : 0;   // it fell again soon after a return
    this.model = next;
    this.homeAt = next === this.models[0] ? null : t + Math.min(this.rules.home_s * 2 ** this.homeFails, HOME_MOST_S);
    this._event("model_fallback", { model: this.model, why });
    return true;
  }

  // ── back to the first voice model as soon as it answers again (gemini_realtime_live.py _home_loop) ────────────────
  async _tryHome() {
    this.homeAt = null;
    const key = this.setupOf().geminiKey, home = this.models[0];
    if (!key) return;                                   // the demo: five minutes on our key, which the phone does not have
    const got = await oneWord(key, home), ok = got === "ok";
    if (this.stopped || this.model === home) return;
    this._event("home_probe", { ok, model: home });
    if (!ok) { this.homeAt = now() + Math.min((got === "quota" ? Math.max(HOME_SLOW_S, this.rules.home_s) : this.rules.home_s) * 2 ** this.homeFails, HOME_MOST_S); return; }
    this.goHome = true;                                 // at the next quiet moment (_check)
  }

  async _repair(why) {
    if (this.stopped || this.reconnecting) return;
    this.reconnecting = true;
    const ours = ["planned", "home", "runaway"].includes(why), lived = this.connected ? now() - this.connectedAt : 0;
    this._closeAnswerTurn("repair");
    const missed = (from) => (ours ? [] : this.sent.filter((b) => b.t > from)), loud = (blocks) => blocks.filter((b) => b.loud).length;
    let lost = missed(this.lastSaid);
    // Google had only heard the start of the question: all of it goes to the next line
    const half = !this.turn && this.heard && !(this.backup && this.backup.shown) && loud(lost) >= RESEND_LOUD && this.resends < RESENDS_MOST;
    if (half) { lost = missed(this.heardSince - WORDS_LAG_S); this._event("half_question_kept", { heard_words: words(this.heard) }); }
    else if (!this.turn && !this.backup) this._askBackup("line");   // the line went after a question: it is still answered
    this._closeSocket();
    // The new session starts a new turn. The old one, never marked finished by Google, swallowed the next answer
    // (the 1-hour test, 26 Dec 2026: 3 questions of 32 after a reconnect showed nothing).
    this.turn = null; this.heard = ""; this.backup = null; this.unheardSince = null;
    this.sent = [];
    if (this.kept.length) this.backlog = [...this.kept.splice(0), ...this.backlog].slice(-BACKLOG_BLOCKS);
    if (loud(lost) >= RESEND_LOUD && this.resends < RESENDS_MOST) {
      this.resends++;
      this.backlog = [...lost, ...this.backlog]; this.backlogMost = BACKLOG_BLOCKS + lost.length;
      this._event("unheard_kept", { seconds: Math.round(lost.length / 10) });
    }
    this.onStatus("quiet-repair");
    if (ours || lived >= RAPID_CLOSE_S) this.failures = 0; else this.failures++;            // a line that lived is opened again at once
    this._event("reconnect", { why, attempt: this.failures + 1 });
    const wait = this.failures && Math.min(2 ** this.failures, RAPID_WAIT_MOST_S);
    if (this.failures >= 3) this._switchModel("unstable");
    await sleep(wait * 1000);
    if (this.stopped) { this.reconnecting = false; return; }
    const r = await post("/live/web/token", { ...promptBody(this.setupOf(), this.memory.slice(-MEMORY_MAX)), session_id: this.session.id, session_token: this.session.token, model: this.model });
    this.reconnecting = false;
    if (this.stopped) return;
    if (r.ok && r.token) { this.model = r.model || this.model; return this._connect(r.token); }
    if (r.error === "gemini_quota" && this._refused()) return;
    if (["trial_over", "demo_over", "demo_full", "demo_off", "pass_ended", "gemini_key", "gemini_billing", "session_ended", "session"].includes(r.error)) return this._end(r.error === "session" ? "session_ended" : r.error);
    this._repair("token_failed");
  }

  _check() {
    if (this.stopped) return;
    const t = now();
    if (!this.connected) {
      if (this.attemptAt !== null && !this.reconnecting && t - this.attemptAt > SETUP_S) this._repair("setup_timeout");
      return;
    }
    const turn = this.turn, R = this.rules;
    if (this.lineSilent && this.resends < RESENDS_MOST && t - Math.max(this.lastVoiced, this.connectedAt) >= DEAD_LINE_S
        && this.sent.filter((b) => b.loud).length >= RESEND_LOUD) { this.lineSilent = false; this._trouble(); return this._repair("dead_line"); }
    if (this.homeAt !== null && t >= this.homeAt) this._tryHome();
    if (turn && turn.holding) {
      // No more words came: the interviewer had finished, so the cut was real. Or more came and the model says nothing to them.
      const more = this.heard.length > turn.holding.heard, waited = t - turn.holding.at;
      if (waited >= HOLD_MAX_S || (more ? t - this.lastHeard >= R.backup_s && t - this.lastVoiced >= 1.5 : waited >= HOLD_SILENCE_S && t - this.lastVoiced >= HOLD_SILENCE_S)) {
        if (more && this._nextQuestion(turn, null)) return;
        turn.holding = null; this._event("hold_ended", {});
        if (more) turn.card.question = this.heard.trim();
        this._closeAnswerTurn("interrupted"); this.turn = null; this.heard = "";
      }
      return;
    }
    if (turn && turn.awaited) { if (t - turn.startedAt > WRITTEN_WAIT_S) { this.turn = null; this._event("written_dropped", { why: "silent" }); } return; }
    if (turn && turn.card && !turn.closed && turn.written && t - this.lastOutput >= 1) this._closeAnswerTurn("complete");      // the rest is only the voice saying it
    else if (turn && turn.card && !turn.closed && t - this.lastOutput >= SETTLE_S && !looksCutShort(ownWords(turn))) this._closeAnswerTurn("settled");
    else if (turn && turn.card && !turn.closed && t - this.lastOutput >= R.cut_s) { this._closeAnswerTurn("stalled"); this._trouble(); return this._repair("stall"); }
    else if (turn && !turn.card && !turn.no && !turn.closed && t - this.lastOutput >= (turn.raw && (!turn.question || turn.reading) ? SETTLE_S : R.cut_s)) {
      if (this._unasked(turn)) { turn.closed = true; return; }
      this.turn = null; return this._repair("stall");      // "ANSWER:" and nothing after it
    }
    if (!turn && this.heard && t - this.lastHeard >= R.backup_s && (t - this.lastVoiced >= 1.5 || t - this.lastHeard >= R.backup_s + 2)) {
      if (!this.backup) this._askBackup("silent");
      if ((this.backup || ENDS_OPEN.test(this.heard)) && t - this.lastHeard >= R.mute_s) { this._trouble(); return this._repair("mute"); }
    }
    if (t - this.connectedAt > 30 && t - this.lastVoiced < 8 && t - this.lastServer > DEAF_S
        && this.unheardSince !== null && t - this.unheardSince > UNHEARD_S) { this._trouble(); return this._repair("deaf"); }
    const asked = !turn && this.heard && t - this.lastHeard < R.backup_s + 1;      // a question just heard is answered first
    if ((this.goAway || this.goHome) && !asked && !(turn && turn.card && !turn.closed) && t - this.lastVoiced > 1.5) {
      if (!this.goHome) return this._repair("planned");
      this.goHome = false; this.model = this.models[0]; this.modelSwitches = 0; this.wentHomeAt = t;
      this._event("model_home", { model: this.model });
      return this._repair("home");
    }
  }

  // ── what Google sends ────────────────────────────────────────────────────────────────────────────────────────
  _handle(m) {
    const t = now();
    this.lastServer = t; this.unheardSince = null; this.lineSilent = m.setupComplete !== undefined;
    if (m.setupComplete !== undefined) {
      this.connected = true; this.attemptAt = null; this.connectedAt = t;
      this.onStatus("live");
      this._event("connected", { model: this.model });
      for (const b of this.backlog.splice(0)) { try { this.ws.send(b.msg); this.sent.push({ ...b, t }); } catch (_) { break; } }
      this.backlogMost = BACKLOG_BLOCKS;
      return;
    }
    if (m.goAway) {
      this.goAway = true;
      const left = parseFloat(m.goAway.timeLeft);
      this.timers.push(setTimeout(() => { if (this.goAway && !this.stopped) this._repair("deadline"); }, Math.max(0, (Number.isFinite(left) ? left - 3 : 1)) * 1000));
      this._event("go_away", {});
      return;
    }
    const sc = m.serverContent;
    if (!sc) return;
    if (sc.inputTranscription || sc.outputTranscription || sc.modelTurn || sc.turnComplete || sc.generationComplete || sc.interrupted) { this.lastSaid = t; this.resends = 0; }
    if (sc.inputTranscription && sc.inputTranscription.text) {
      if (this.turn && (this.turn.closed || this.turn.no) && t - this.lastOutput >= SETTLE_S) { this.turn = null; this.heard = ""; }   // Google never said "done": new words start a new turn
      if (this.turn && this.turn.awaited) { this.turn = null; this.heard = ""; this._event("written_dropped", { why: "interrupted" }); }      // someone goes on: that is answered
      this.refusedSince = null;
      if (this.backup && this.backup.shown) { this.heard = ""; this.backup = null; }   // new words after the backup answered: the next question
      if (!this.heard) this.heardSince = t;
      this.heard += sc.inputTranscription.text;
      this.lastHeard = t;
      if (this.heard.length > 1500) this.heard = this.heard.slice(-1500);
      this.onHeard(this.heard.trim());
      try { this.onHeardPiece(sc.inputTranscription.text); } catch (_) { /* UI */ }
      this._wholeQuestion();
    }
    if (sc.outputTranscription && sc.outputTranscription.text) this._said(sc.outputTranscription.text, t);
    if (sc.generationComplete && this.turn && !this.turn.holding && !this.turn.awaited) this.turn.written = true;      // every word is here; the voice only has to say them
    if (this.turn && this.turn.awaited) return;                               // the end of the answer before a written question
    if (sc.interrupted) this._interrupted(t);
    if (sc.turnComplete && this.turn && this.turn.holding) return;           // the rest of the question is still coming
    if (sc.turnComplete) {
      const said = this.turn && (this.turn.card || this.turn.no || this.turn.closed);
      if (this.turn && !this.turn.closed) this._closeAnswerTurn("complete");
      this.turn = null;
      if (said) { this.heard = ""; this.backup = null; }      // a turn without a word: what was heard still waits for its answer (_check)
      if (this.pendingContext) { const text = this.pendingContext; this.pendingContext = ""; this._context(text, true); }
    }
  }

  _said(piece, t) {
    if (!this.turn) {
      this.turn = newTurn(this.heard.trim(), t);
      const b = this.backup;
      if (b && b.shown) { this.turn.no = true; this._event("voice_late", {}); }       // the backup's answer is on the screen: it stays
      else if (b) { b.dropped = true; b.ac.abort(); this._event("voice_in_time", {}); }
      this.backup = null;
    }
    const turn = this.turn;
    turn.awaited = false;
    this.lastOutput = t;                       // also while its words are not shown: new words heard now do not start a new turn
    if (turn.closed || turn.no) return;
    if (turn.holding) {
      if (this._nextQuestion(turn, t)) return this._said(piece, t);
      this._resumed(turn, piece, t);
    }
    turn.raw += piece;
    const visible = stripAnswerPrefix(turn.raw);
    if (visible === null) return;
    if (visible === "") {
      if (turn.draft || (turn.card && turn.card.whole)) { turn.card.text = turn.draft; turn.written = false; return this._closeAnswerTurn("interrupted"); }      // it declines after all: the first start was the answer
      turn.no = true; this._event("no_answer", {});
      return turn.kind ? undefined : this._notAnswered(this.heard.trim());
    }
    if (!turn.writer && this.setupOf().language !== "auto" && otherScript(visible)) return this._notReadable(turn);
    if (!turn.card) {
      if (!turn.kind) {
        turn.question = this.heard.trim();
        turn.reading = this._readingAloud(turn.question);
        if (turn.reading) return;              // the candidate reads the answer aloud and the model takes it for a question; more words may still make it one
      }
      if (!turn.question) return;              // nothing was heard yet: shown as soon as there is a question (_unasked: when none comes)
      const last = this.cards[0];
      if (!turn.kind && last && !last.photo && Date.now() - last.started < REPEAT_WINDOW_MS && words(turn.question) < 4 && !QUESTION_CUE.test(turn.question)) {
        turn.no = true; this._event("repeat_dropped", { heard_words: words(turn.question) }); return;
      }
      turn.card = { id: Math.random().toString(36).slice(2), question: turn.question, text: "", started: Date.now(), state: "streaming", kind: turn.kind, heardAt: turn.kind ? t : this.lastHeard };
      turn.startedAt = t;
      turn.card.hidden = Boolean(turn.kind && turn.kind !== "whole");       // a second answer to a follow-up: shown when it is there and says something new
      turn.late = !this._writes();
      if (!turn.card.hidden && turn.late) this._show(turn.card);
      this._event("answer_start", { heard_words: words(turn.question) });
    }
    if (!turn.writer && !turn.late) this._write(turn);
    const say = (text) => { if (turn.writer) { turn.writer.said = text; this._opens(turn); } else { turn.card.text = text; this._render(); } };
    say(visible);
    if (words(visible) > RUNAWAY_WORDS) {      // it goes round in circles: what is there is enough
      say((visible.match(/^[\s\S]*[.!?।]["')*\]]*(?=\s|$)/) || [visible])[0]); turn.written = true;
      this._event("runaway", { words: words(visible) });
      this._closeAnswerTurn("runaway"); this._repair("runaway");
    }
  }

  /* New speech cut the voice model off. */
  _interrupted(t) {
    const turn = this.turn;
    if (!turn || turn.closed || turn.holding) return;
    if (!turn.card) { if (turn.no) turn.closed = true; else this.turn = null; return; }       // nothing of it was shown: the question still waits
    if (turn.card.hidden && !turn.written) { turn.closed = true; this._event("written_dropped", { why: "interrupted" }); return; }
    if (turn.written || turn.kind) return this._closeAnswerTurn(turn.written ? "complete" : "interrupted");
    // Words that ask nothing yet ("Our payment service gets very slow every evening."): however much the model has written, a start on half the question.
    if (t - turn.startedAt < EARLY_CUT_S && (words(ownWords(turn)) < EARLY_CUT_WORDS || !asks(turn.question))) {
      // The interviewer paused in mid-question and went on: this start stays on the card until the answer to the whole
      // question writes over it, as on the PC.
      turn.holding = { at: t, heard: this.heard.length };
      if (turn.writer) this._stopWriting(turn);
      this._event("answer_held", { words: words(turn.card.text) });
      return;
    }
    this._closeAnswerTurn("interrupted");
  }

  /* The interviewer did not go on after the pause but asked the next question (the PC's test, 29 Dec 2026: "Please write a
   * Python function ..." landed on the card about REST): the first answer is finished by the text model, the next question
   * gets its own card. */
  _nextQuestion(turn, t) {
    const rest = this.heard.slice(turn.holding.heard).trim();
    if (!rest || !clearlyNew(rest, { parts: [turn.question] })) return false;
    this._event("next_question", { heard_words: words(rest) });
    turn.card.passed = true;
    this._closeAnswerTurn("interrupted");
    this.heard = rest; this.turn = t === null ? null : newTurn(rest, t);
    return true;
  }

  _resumed(turn, piece, t) {
    const start = turn.raw;
    turn.wentOn = this.heard.length > turn.holding.heard;        // the interviewer said more: the whole question is answered in writing (gemini_realtime_live.py _text_writes)
    turn.draft = turn.draft || turn.card.text;
    turn.raw = /^\s*\p{Ll}/u.test(piece) ? start.trimEnd() + " " : "";       // it carries its cut sentence on: the sentence keeps its start
    turn.holding = null; turn.startedAt = t; turn.written = turn.kept = turn.goesOn = false; turn.spokenOver = 0; turn.late = !this._writes(turn.wentOn);
    turn.question = turn.card.question = this.heard.trim();
    this._event("answer_resumed", {});
  }

  /* An answer to nothing anyone said: the last answer goes on after a pause, or it was only noise (as on the PC). */
  _unasked(turn) {
    if (turn.reading) {
      this._event("repeat_dropped", { heard_words: words(turn.question) }); this._candidateSaid(turn.question);
      const h = this.heard.trim(); this.heard = h.startsWith(turn.question) ? h.slice(turn.question.length).trim() : "";      // the next question does not begin with these words
      return true;
    }
    if (turn.question || !turn.raw) return false;
    const more = parseAnswer(turn.raw), last = this.cards[0];
    if (more && more.answer && last && !last.photo && !last.byText && last.state === "done" && last.endedAt && now() - last.endedAt <= CONTINUE_S) {
      last.text = last.text.trimEnd() + " " + more.answer;
      this._event("answer_continued", { words: words(more.answer) });
      this._finish(last);
    } else this._event("noise_dropped", {});
    return true;
  }

  /* The voice model let these words pass: the candidate's own, or small talk. The phone hears both people in one microphone,
   * and 2 of 13 real questions were taken for the candidate's (27 Dec 2026): a clear question is looked at once more. */
  /* 1 of 1,014 answers was in Chinese although the question was in English (Windows check, 29 Dec 2026). Nobody can read it aloud:
   * it is not shown, and the text model answers at once. */
  _notReadable(turn) {
    const question = turn.kind ? turn.question : this.heard.trim();
    if (!question) return;                     // nothing was heard yet
    turn.no = turn.closed = true;              // the rest of it is not shown either
    this._event("other_script", { heard_words: words(question) });
    const card = turn.card || { id: Math.random().toString(36).slice(2), question, started: Date.now(), shown: false, heardAt: this.lastHeard };
    if (turn.card) card.shown = true;
    this._continue(Object.assign(card, { text: "", state: "continuing", whole: true }));
  }

  _notAnswered(text) {
    // "We have a team of six people and one of" (cut there), then "What would you do?": one question (Windows check, 31 Dec 2026)
    const p = this.passed, half = p && now() - p.at <= PASSED_JOIN_S && words(p.text) >= 5 && !/[.?!\u2026\u0964]["'\u201d\u2019)\s]*$/.test(p.text) ? p.text + " " : "";
    this.passed = { text, at: now() };
    this._candidateSaid(text);
    if (!/\?["')\s]*$/.test(text) || words(half + text) < 5 || this._readingAloud(text) || this._askedAlready(text)) return;
    const card = { id: Math.random().toString(36).slice(2), question: half + text, text: "", started: Date.now(), state: "continuing", whole: true, shown: false };
    // Such a half and then a question to "you" is the interviewer's: the server's model may not say NO_ANSWER (it did 2 times in 3)
    if (half && /\byour?\b/i.test(text) && REAL_QUESTION.test(text) && !SMALL_TALK.test(text)) card.heardAt = now();
    this._event("question_checked", { heard_words: words(text) });
    this._continue(card);
  }

  _candidateSaid(text) {
    if (words(text) < 3) return;
    this._line("Candidate or small talk", text);
    this.candidateAt = now();
    if (this.thread) this.thread.words.push(text.slice(0, 400));
  }

  _line(who, text) { this.lines.push(`${who}: ${text}`); if (this.lines.length > 24) this.lines.shift(); }

  /* On the screen, the newest question first. */
  _show(card) {
    let i = 0;
    while (i < this.cards.length && this.cards[i].started > card.started) i++;
    this.cards.splice(i, 0, card);
    if (this.cards.length > MAX_CARDS) this.cards.length = MAX_CARDS;
  }

  _closeAnswerTurn(how, turn = this.turn) {
    if (!turn || turn.closed) return;
    turn.closed = true; turn.holding = null;
    if (turn.writer) { turn.writer.ended = how; this._opens(turn, true); return; }      // the text model is still writing: _write ends the card
    const card = turn.card;
    if (!card) { if (!turn.no) this._unasked(turn); return; }
    // The text model finishes what stopped in mid-sentence, and what was cut off before the voice model had written it all.
    const cut = looksCutShort(card.text) || (!turn.written && (how === "interrupted" || how === "repair"));
    this._event("answer_end", { how, words: words(card.text), cut });
    if (cut) return this._continue(card);
    this._finish(card);
  }

  /* The voice model heard a question and gave nothing back, or its line went: the text model writes the whole answer. */
  _askBackup(why) {
    const question = this.heard.trim();
    if (!this.session || ENDS_OPEN.test(question) || (!QUESTION_CUE.test(question) && words(question) < 6)) return;
    if (this._readingAloud(question)) { this.heard = ""; return; }
    this.backup = { id: Math.random().toString(36).slice(2), question, text: "", started: Date.now(), state: "continuing", whole: true, shown: false };
    this._event("backup_asked", { why, heard_words: words(question) });
    this._continue(this.backup);
  }

  /* The backup's answer is up, or nothing was asked. What was heard since it was asked is the next question and is kept. */
  _dealtWith(card, shown) {
    if (this.backup !== card) return;
    const h = this.heard.trim();
    const more = (h.startsWith(card.question) ? h.slice(card.question.length) : h).replace(/^[^\p{L}\p{N}]+/u, "");
    const next = words(more) >= 4 || (words(more) >= 2 && QUESTION_CUE.test(more));
    if (shown && !next) return;                // it stays: a late voice answer to the same question is not shown as well
    this.backup = null;
    this.heard = next ? more : "";
  }

  /* The candidate says the question once more, to think: its answer is on the screen. */
  _askedAlready(text) { return this.cards.slice(0, 2).some((c) => c.text && saidAgain(text, { parts: [c.question], chases: [] })); }

  /* The candidate reading an answer on the screen aloud is heard too: that is not a question. */
  _readingAloud(text) { return this.cards.slice(0, 2).some((c) => c.text && readsAloud(text, c.text)); }

  /* The text model's words so far, each time there are more. A server that answers in one piece gives them all at once. */
  async _streamed(body, ac, on) {
    let raw = "", t = setTimeout(() => ac.abort(), 12000);
    try {
      const r = await fetch(API + "/live/web/text", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, stream: true }), cache: "no-store", signal: ac.signal });
      if (!(r.ok && r.body && /text\/plain/.test(r.headers.get("content-type") || ""))) {
        clearTimeout(t);
        const d = await r.json().catch(() => ({}));
        if (r.ok && d && d.text) on(raw = d.text);
        return { raw, error: r.ok ? "" : (d && d.error) || "google" };
      }
      const reader = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        clearTimeout(t); t = setTimeout(() => ac.abort(), 15000);
        const { done, value } = await reader.read();
        if (done) return { raw, error: "" };
        raw += dec.decode(value, { stream: true });
        on(raw);
      }
    } catch (_) { return { raw, error: "line" }; } finally { clearTimeout(t); }
  }

  // ── the text model writes the answer (rule write_s) ──────────────────────────────────────────────────────────────
  /* wentOn: also while the first text model rests at its limit. Alone the voice model answers only the second half of 2 in 7 questions
   * asked in two halves (Windows check, 29 Dec 2026), so for these the server asks the next text model (engine.py _realtime_write). */
  _writes(wentOn = false) { return this.rules.write_s > 0 && (now() >= this.writeAgainAt || (wentOn && now() < this.writeLimitUntil)); }

  /* Rule open_words: fast and like a person (owner, 29 Dec 2026; text_writes.py OpenFirst). The voice model's first sentence stands on the
   * card as it comes; the text model writes the rest while it is read. Nothing in time: the voice model's own words go on. */
  _opens(turn, ended = false) {
    const w = turn.writer, card = turn.card;
    if (!w.opens) return;
    const opening = firstSentence(w.said, this.rules.open_words, ended);
    if (!opening && ended) return w.voice("short");           // too short to go on from, or code: the voice model's answer as it is
    card.text = opening || w.said; card.whole = false; card.shown = w.shown = true;
    if (!card.hidden && !this.cards.includes(card)) this._show(card);
    this._render();
    if (opening) { this._event("writer_opening", { words: words(opening) }); this._write(turn, opening); }
  }

  /* The voice model has begun to answer: something was asked. */
  async _write(turn, opening = "") {
    const card = turn.card, ac = new AbortController(), t0 = now(), was = turn.writer || {};
    const whole = turn.wentOn || wantsCode(card.question, null) || (A_STORY.test(card.question) && OWN_MISTAKE.test(this.setupOf().stories || ""));
    const w = turn.writer = { said: opening ? was.said : "", ended: opening ? was.ended : "", firstAt: 0, asks: (was.asks || 0) + (opening ? 0 : 1), ac,
      opens: !opening && this.rules.open_words > 0 && !whole, shown: Boolean(opening) };
    const mine = () => turn.writer === w;
    const put = () => { card.whole = false; card.shown = true; if (!card.hidden && !this.cards.includes(card)) this._show(card); this._render(); };
    const voice = (why) => {                      // the voice model's own answer, as without the rule
      if (!mine() || w.firstAt) return;
      if (why === "late" && /interrupted|repair/.test(w.ended)) return;       // that one was cut off: this text is the sooner one
      ac.abort(); clearTimeout(w.timer); turn.writer = null; turn.late = true;
      if (why === "late") this._writeLate();
      this._event("writer_lost", { why, ms: Math.round((now() - t0) * 1000) });
      card.text = w.said; put();
      if (w.ended) { turn.closed = false; this._closeAnswerTurn(w.ended, turn); }
    };
    w.voice = voice;
    if (w.opens) return;                       // asked when its first sentence is whole
    w.timer = setTimeout(() => voice("late"), opening ? Math.max(OPEN_LEAST_S, Math.min(OPEN_MOST_S, words(opening) / READ_WORDS_S)) * 1000
      : Math.max(500, (this.rules.write_s * (whole ? 2 : 1) - (t0 - turn.startedAt)) * 1000));      // a pause inside it: twice the time (engine.py _realtime_write)
    const s = this.setupOf();
    const body = { ...promptBody(s), session_id: this.session.id, session_token: this.session.token, kind: opening ? "continue" : "complete", first: true, paused: Boolean(turn.wentOn),
      question: card.question, partial: opening, earlier: this.memory.slice(-3).map((x) => x.a), context: this.lines.slice(-12) };
    const { raw: all, error } = await this._streamed(body, ac, (raw) => {
      const text = mine() && (opening ? restAfter(opening, raw) : stripAnswerPrefix(raw.replace(/^\s+/, "")));
      if (!text) return;
      if (!w.firstAt) {
        clearTimeout(w.timer); w.firstAt = now(); this.writeLates = 0; if (!turn.wentOn) this.writeRest = 0;
        this._event("writer_first", { ms: Math.round((w.firstAt - t0) * 1000) });
      }
      card.text = opening ? joined(opening, text, raw) : text; put();
    });
    if (!mine()) return;
    if (!w.firstAt && opening && !error && /^\W*DONE\W*$/i.test(all.trim())) return voice("done");
    if (!w.firstAt) {
      this._writeRests(error);
      return voice("failed");
    }
    const cut = looksCutShort(card.text);
    this._event("answer_end", { how: "written", words: words(card.text), cut });
    turn.writer = null; turn.closed = true; card.byText = true;       // whatever the voice model still says is not needed
    if (cut) return this._continue(card);
    const told = READ_NOW + card.text;
    if (this.turn === turn) this.pendingContext = told; else this._context(told);
    this._finish(card);
  }

  /* The whole of a question that came in pieces, or a second answer to a follow-up: straight to the text model. False = there
   * is no text, the voice session is asked. Someone who goes on before the first words has moved on: dropped. */
  async _writeFollowup(kind, shown, body) {
    const card = { id: Math.random().toString(36).slice(2), question: shown, text: "", started: Date.now(), state: "streaming", kind, heardAt: now(), hidden: kind !== "whole" };
    const ac = new AbortController(), heard = this.lastHeard; let on = false, gone = false;
    const timer = setTimeout(() => { this._writeLate(); ac.abort(); }, this.rules.write_s * 2000);
    const { error } = await this._streamed({ ...promptBody(this.setupOf()), session_id: this.session.id, session_token: this.session.token, kind: "complete", first: true,
      question: shown, written: { what: kind, ...body }, context: this.lines.slice(-12) }, ac, (raw) => {
      const text = stripAnswerPrefix(raw.replace(/^\s+/, ""));
      if (!text || gone) return;
      if (!on && this.lastHeard !== heard) { gone = true; return ac.abort(); }
      if (!on) { on = true; clearTimeout(timer); this.writeLates = 0; if (!card.hidden) this._show(card); }
      card.text = text; this._render();
    });
    clearTimeout(timer);
    if (gone) { this._event("written_dropped", { why: "interrupted" }); return true; }
    if (!on) { this._writeRests(error); return false; }
    this._event("followup", { why: kind });
    card.byText = true;
    if (looksCutShort(card.text)) this._continue(card);
    else { this._context(READ_NOW + card.text); this._finish(card); }
    return true;
  }

  /* A written answer that comes too late is a request for nothing, and the free allowance is small. */
  _writeLate() {
    if (++this.writeLates < WRITE_LATES) return;
    this.writeAgainAt = Math.max(this.writeAgainAt, now() + WRITE_LATE_REST_S);
    this._event("writer_rest", { lates: this.writeLates });
  }

  _writeRests(error) {
    if (error !== "gemini_quota") return;
    this.writeRest = Math.min(this.writeRest * 2 || WRITE_REST_S, WRITE_REST_MOST_S); this.writeAgainAt = this.writeLimitUntil = now() + this.writeRest;
  }

  /* The interviewer goes on: this answer is written again when the whole question is there. What can be read already stays. */
  _stopWriting(turn) {
    const w = turn.writer, card = turn.card;
    turn.writer = null; w.ac.abort(); clearTimeout(w.timer);
    if (!w.firstAt && !w.shown) { card.text = ""; card.whole = true; }      // never shown: if nothing more comes, the text model writes all of it
  }

  /* The last words of a question can arrive after the voice model has begun to answer: the text model is told them too. */
  _wholeQuestion() {
    const turn = this.turn, w = turn && turn.writer;
    if (!w || w.firstAt || turn.kind || turn.closed || w.asks >= WRITE_ASKS || words(this.heard) <= words(turn.question)) return;
    turn.question = turn.card.question = this.heard.trim();
    w.ac.abort(); clearTimeout(w.timer);
    const said = w.said;
    this._write(turn); turn.writer.said = said; this._opens(turn);
  }

  async _continue(card) {
    const put = (rest, raw) => {
      if (card.dropped) return;
      if (card.whole && !card.shown) { card.shown = true; this._show(card); this._dealtWith(card, true); }
      card.text = joined(base, rest, raw);
    };
    const base = card.text.trimEnd();
    const fresh = card.whole && !base;           // nothing is on the screen yet: the whole answer is written here
    card.state = "continuing"; if (!fresh) this._render();
    const s = this.setupOf();
    const body = { ...promptBody(s), session_id: this.session.id, session_token: this.session.token, kind: fresh ? "complete" : "continue",
      question: card.question || "(the interviewer's last question)", partial: card.text, earlier: this.memory.slice(-3).map((x) => x.a), context: this.lines.slice(-12) };
    if (fresh && card.heardAt === undefined) body.heard_only = true;      // the server's model may say NO_ANSWER: these can be the candidate's own words
    const tidy = (raw) => restAfter(base, raw);
    let got = false;
    // streamed: the words are added below as they are written, nothing above them moves
    const { raw } = await this._streamed(body, card.ac = new AbortController(), (all) => { const rest = tidy(all); if (rest) { put(rest, all); got = true; this._render(); } });
    if (card.dropped) return;        // the voice model answered after all
    if (fresh && /^\W*NO_ANSWER/i.test(raw)) { this._event("backup_no_answer", {}); return this._dealtWith(card, false); }   // nothing was asked: no card
    if (got || /^\W*DONE\W*$/i.test(raw.trim())) {
      this._event("continued", { words: got ? words(tidy(raw)) : 0, done: !got });
      // Google's line went in mid-sentence ("... was causing the biggest drop-off and"): the rest is asked for once more
      if (got && !card.again && looksCutShort(card.text)) { card.again = true; this._event("continue_cut", {}); return this._continue(card); }
      if (got) this._context(READ_NOW + card.text);
      return this._finish(card);
    }
    // not streamed (an old server, a dropped stream): one request for the whole rest
    const r = await post("/live/web/text", body, { timeout: 35000 });
    if (card.dropped) return;
    const rest = r.ok && r.text ? tidy(r.text) : "";
    if (r.ok && r.text && !rest) {
      this._event("continued", { words: 0, done: true });
      if (fresh) return this._dealtWith(card, false);   // not a question after all: no card
    } else if (rest) {
      put(rest, r.text);
      this._event("continued", { words: words(rest) });
      this._context(READ_NOW + card.text);
    } else if (r.error === "network" && await this._lineIsBack(card)) {
      return this._continue(card);
    } else {
      this._event("continue_failed", { reason: r.error || "", whole: !!card.whole });
      if (fresh) return this._dealtWith(card, false);
    }
    this._finish(card);
  }

  /* No internet: the rest of this answer is asked for again when the voice line is back (engine.py _line_is_back; Windows check,
   * 29 Dec 2026: 30 s without Wi-Fi and the answer stayed cut). False: too late, or the interviewer is at another question. */
  async _lineIsBack(card) {
    const newest = this.cards[0]; card.away ||= now();
    while (now() - card.away < LINE_BACK_S) {
      await sleep(LINE_LOOK_S * 1000);
      if (this.stopped || card.dropped || this.cards[0] !== newest) return false;
      if (this.connected) { this._event("answer_asked_again", { after_s: Math.round(now() - card.away) }); return true; }
    }
    return false;
  }

  _finish(card) {
    const parsed = parseAnswer(card.text);
    if (parsed) { parsed.answer = withoutQuestionBack(parsed.answer, card.question); Object.assign(card, { view: parsed }); }
    card.state = "done"; card.endedAt = now();
    const answer = (parsed && parsed.answer) || card.text;
    if (card.kept) card.kept.a = answer;                       // a finished answer that went on: the same entry
    else {
      card.kept = { q: card.question, a: answer };
      if (card.hidden && !this._hasNews(card, answer)) return;
      this.memory.push(card.kept);
      if (this.memory.length > MEMORY_MAX) this.memory.shift();
      if (!card.kind) this._line("Interviewer", card.question);
      if (!card.whole && !card.passed) this._pieceArrived(card, answer);
    }
    this._render();
    const to = parsed && rewriteTo(this.setupOf().language, card.question, answer);
    if (to) this._rewrite(card, to);
    if (wantsCode(card.question, parsed) && !card.codeState) this._code(card, parsed);
  }

  // ── questions in pieces and follow-ups (engine.py _piece_arrived) ────────────────────────────────────────────────
  /* The candidate was silent since the last answer: more of the same question, and the whole of it is asked in writing. They
   * spoke and the interviewer comes back on the same point: a follow-up, asked with what was already said. Else: a new question. */
  _pieceArrived(card, answer) {
    const th = this.thread;
    if (card.kind) {
      if (th) th.answers.push(answer);
      if (card.kind === "whole" && th) { const old = th.whole; th.whole = card; if (old) this.cards = this.cards.filter((c) => c !== old); }
      return;
    }
    const spoke = !th || this.candidateAt === null || this.candidateAt > th.since;       // a candidate never heard yet: their silence says nothing
    if (th && !spoke && saidAgain(card.question, th)) {      // asked once more to a silent candidate: its own card has answered it
      th.since = card.heardAt; th.answers.push(answer);
      return this._event("followup_same", {});
    }
    if (th && !spoke && th.parts.length < PIECES_MAX && !clearlyNew(card.question, th)) {
      th.parts.push(card.question); th.since = card.heardAt; th.answers.push(answer);
      return this._askWritten("whole", th.parts.join(" "), { parts: th.parts });
    }
    const kind = th ? followupKind(card.question, th) : "";
    if (kind) {
      th.since = card.heardAt; th.chases.push(card.question); th.answers.push(answer);
      return this._askWritten(kind, card.question, { root: th.parts.join(" "), question: card.question, answers: th.answers.slice(-3), words: th.words.slice(-6) });
    }
    this.thread = { parts: [card.question], whole: null, since: card.heardAt, answers: [answer], words: [], chases: [] };
  }

  /* A question put to the running voice model in writing. Only in a quiet moment: it would wipe out what someone is saying. */
  async _askWritten(kind, shown, body) {
    if (this._writes() && await this._writeFollowup(kind, shown, body)) return;
    const line = this.ws, busy = () => this.stopped || !this.connected || this.ws !== line || (this.turn && !this.turn.closed) || now() - this.lastVoiced < WRITTEN_VOICE_S || now() - this.lastHeard < WRITTEN_VOICE_S;
    if (busy()) await sleep(0);                                   // the answer's own turn is being closed right now
    const r = busy() ? null : await post("/live/web/text", { gemini_key: this.setupOf().geminiKey, session_id: this.session.id, session_token: this.session.token, kind: "written", what: kind, ...body }, { timeout: 5000 });
    if (!r || !r.ok || !r.text || busy()) return this._event("written_dropped", { why: r && !r.ok ? "failed" : "busy" });
    this.turn = { ...newTurn(shown, now()), kind, awaited: true }; this.heard = "";
    try { this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: "user", parts: [{ text: r.text }] }], turnComplete: true } })); } catch (_) { this.turn = null; return; }
    this._event("followup", { why: kind });
  }

  /* The second answer to a follow-up: dropped when it only says the same again. Someone is reading the first one aloud by
   * now: it goes under it. */
  _hasNews(card, answer) {
    if (!this.thread || addsNothing(answer, this.thread)) { this._event("followup_same", {}); return false; }
    card.hidden = false;
    if (this.cards[0] && now() - this.lastVoiced < WRITTEN_VOICE_S) card.started = this.cards[0].started - 1;
    this._show(card);
    return true;
  }

  /* The answer came in another language than the one chosen in Setup: it is written again in place, as on the PC. */
  async _rewrite(card, to) {
    const text = card.view.answer;
    for (let i = 1; i <= 3 && !this.stopped; i++) {
      const r = await post("/live/web/text", { gemini_key: this.setupOf().geminiKey, session_id: this.session.id, session_token: this.session.token, kind: "rewrite", text, to,
        lines: this.lines.filter((l) => l.startsWith("Interviewer: ")).slice(-6) }, { timeout: 35000 });
      if (card.view.answer !== text) return;                   // it went on meanwhile: that one is looked at by itself
      if (r.ok && r.text) {
        card.view = { ...card.view, answer: String(r.text).trim(), claims: [] }; card.kept.a = card.view.answer;
        this._event("rewritten", {});
        return this._render();
      }
      if (i < 3) await sleep(3000 * i);
    }
    this._event("rewrite_failed", {});
  }

  async _code(card, parsed, force = "") {
    card.codeState = "writing"; this._render();
    const s = this.setupOf();
    const lastCode = this.cards.find((c) => c !== card && c.codeLang);
    const r = await post("/live/web/text", { ...promptBody(s), session_id: this.session.id, session_token: this.session.token, kind: "code",
      question: card.question, spoken: (parsed && parsed.answer) || card.text, last_code_language: lastCode ? lastCode.codeLang : "", force }, { timeout: 40000 });
    const out = r.ok && parseCode(r.text);
    if (out) Object.assign(card, { code: out.code, codeExplain: out.explain, codeLang: out.lang, codeState: "done" });
    else card.codeState = parsed && parsed.code ? "done" : "none";
    if (!out && parsed && parsed.code) card.code = parsed.code;
    this._event("code", { ok: !!out });
    this._render();
  }

  /* A photo of the laptop screen. */
  async snap(jpegBase64) {
    if (!this.session) return { ok: false };
    const card = { id: Math.random().toString(36).slice(2), question: "Reading your photo…", text: "", started: Date.now(), state: "continuing", photo: true };
    this.cards.unshift(card); this._render();
    const r = await post("/live/web/text", { ...promptBody(this.setupOf()), session_id: this.session.id, session_token: this.session.token, kind: "snap",
      image: jpegBase64, context: this.memory.slice(-6).flatMap((x) => [`Interviewer: ${x.q}`, `Candidate: ${x.a}`]) }, { timeout: 45000 });
    const res = r.ok && r.result;
    if (!res || res.kind === "other" || !(res.answer || res.code)) {
      card.question = "Couldn't read a question in that photo";
      card.text = "Hold the phone straight, close enough that the text is sharp, and try again.";
      card.state = "done"; card.failed = true; this._render(); this._event("snap", { ok: false });
      return { ok: false };
    }
    card.question = res.question || "From your photo";
    card.text = res.answer || "";
    card.view = parseAnswer("ANSWER: " + (res.answer || "")) || { answer: res.answer || "", claims: [], madeUp: false };
    if (res.code) Object.assign(card, { code: res.code, codeState: "done" });
    card.state = "done";
    this.memory.push({ q: card.question + (res.seen ? `\n(on screen: ${String(res.seen).slice(0, 1500)})` : ""), a: res.answer || res.code || "" });
    this._context(`CONTEXT ONLY, no reply: the interviewer's screen shows: ${String(res.seen || "").slice(0, 2000)}\nThe candidate's answer: ${res.answer || ""}`);
    this._render(); this._event("snap", { ok: true, kind: res.kind });
    return { ok: true };
  }

  recode(cardId, lang) {
    const card = this.cards.find((c) => c.id === cardId);
    if (card) this._code(card, card.view, lang);
  }

  _context(text, now_ = false) {
    if (!now_ && this.turn && !this.turn.closed) { this.pendingContext = text; return; }
    if (!this.connected || !this.ws) return;
    try { this.ws.send(JSON.stringify({ clientContent: { turns: [{ role: "user", parts: [{ text }] }], turnComplete: false } })); } catch (_) { /* repaired by the watchdog */ }
  }

  _render() { try { this.onCards(this.cards); } catch (_) { /* UI */ } }
  _event(name, data) { try { this.onEvent(name, data); } catch (_) { /* UI */ } }
}

const newTurn = (question, startedAt) => ({ raw: "", card: null, kind: "", awaited: false, closed: false, no: false, question, startedAt, written: false, kept: false, goesOn: false, spokenOver: 0, holding: null, draft: "", reading: false, writer: null, late: false });
/* What the voice model itself has said in this turn. */
const ownWords = (turn) => (turn.writer ? turn.writer.said : turn.card.text);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Does this voice model answer right now? One word on a line of its own, never the interview's instructions
 * (gemini_realtime_live.py try_session: a model can take the line and then stay silent). */
// No small limit on the reply: gemini-3.8-live says nothing at all within 16 tokens (269 of 269 checks, 29 Dec to 1 Jan).
function oneWord(key, model) {
  return new Promise((resolve) => {
    let ws, over = false;
    const done = (ok) => { if (over) return; over = true; clearTimeout(timer); try { ws.close(); } catch (_) { /* closed */ } resolve(ok); };
    const timer = setTimeout(() => done("silent"), HOME_TRY_S * 1000);
    try { ws = new WebSocket(ONE_WORD_URL + encodeURIComponent(key)); } catch (_) { return done("line"); }
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: `models/${model}`, generationConfig: { responseModalities: ["AUDIO"] }, systemInstruction: { parts: [{ text: "Reply with the one word yes." }] } } }));
    ws.onerror = () => done("line");
    ws.onclose = (e) => done(/quota|resource.exhausted|rate.limit/i.test(String((e && e.reason) || "")) ? "quota" : "line");
    ws.onmessage = async (e) => {
      let m; try { m = JSON.parse(typeof e.data === "string" ? e.data : await new Response(e.data).text()); } catch (_) { return; }
      if (m.setupComplete !== undefined) ws.send(JSON.stringify({ clientContent: { turns: [{ role: "user", parts: [{ text: "Are you there?" }] }], turnComplete: true } }));
      else if (m.serverContent && (m.serverContent.modelTurn || m.serverContent.outputTranscription)) done("ok");
    };
  });
}

function b64(int16) {
  const bytes = new Uint8Array(int16.buffer, int16.byteOffset, int16.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
