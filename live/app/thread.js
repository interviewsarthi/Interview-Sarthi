/* Live Sarthi on the phone: is this the rest of the last question, a follow-up on it, a new one, or only the candidate reading?
 * For the questions the same rules and word lists as the Windows app (engine.py _clearly_new, _followup_kind, _followup_adds_nothing). */

export const PIECES_MAX = 6;           // a question built in pieces grows to this many parts at most
const FOLLOWUPS_MAX = 8;               // follow-ups answered in writing on one question, at most
const FOLLOWUP_SAME = 0.7;             // a follow-up reply sharing this much of its words with an earlier answer adds nothing
const OWN_POINT_WORDS = 2;             // this many words of its own before "it" or "that" are what "it" means
const NEW_OWN_WORDS = 5;               // a question this full on its own, sharing one word with the last one, is a new question
const CHASE = /\bhow (?:will|would|can|do) you (?:actually )?(?:do|fix|handle|prove|ensure|implement) (?:that|this|it)\b|\b(?:be|more) specific\b|\bwhat kind of\b|\bwhat (?:exact|exactly)\b|\bwhich exact\b|\bhow exactly\b|\bwhat function calling\b|\bmy question was\b|\bnot anything like\b|\bnot what i asked\b|\bactually fix\b|\bnew information\b|\bwhat tools?\b|\bwhich tools?\b|\bfor example\b.*\?|\bcan you elaborate\b|\bgive me an example\b/i;
const PUSHBACK = /\bdon'?t you think\b|\bthat'?s not\b|\bbut (?:then|still|how|what about|if|your)\b|\bisn'?t (?:it|that)\b|\bare you sure\b|\bhow can you say\b|\bthen how\b|\bso you need the new\b|\bhow would you consider\b/i;
const CHASE_SHORT = /^\s*(?:(?:okay|ok|yeah|yes|right|so|and|but)[\s,.]+)*(?:(?:how|why|when|where|roughly|really|meaning|then|and then|idempotent how)(?:\s+[\w'-]+){0,2}|how (?:many|much|big|long|often)\b[^.?!]{0,28}|which (?:one|model|tool|embedding)\b[^.?!]{0,28}|what (?:number|metric|about \w+)\b[^.?!]{0,28}|looked at\b[^.?!]{0,12})[.?!]?\s*$/i;
const NEW_TOPIC = /\b(?:moving on|let me ask|next question|something else|another question|let'?s (?:do|talk|move))\b/i;
const STARTS_A_QUESTION = /^\s*(?:(?:okay|ok|yeah|yes|right|so|hmm|good|fine|great|alright|now|next|please)\b[\s,.]*)*(?:what|how|why|when|where|which|who|can|could|would|do|did|does|have|has|are|is|tell|explain|describe|give|write|implement|design|compare|define|list|name|walk|you are|you have|you were|i(?:['\u2019]d| would) (?:like|love) to (?:know|hear|ask|understand)|i want(?:ed)? to (?:know|hear|ask|understand))\b/i;
/* "Imagine our payments service gets slow every evening. ... How do you find it?": a scene of its own (engine.py _SETS_A_SCENE). */
const SETS_A_SCENE = /^\s*(?:(?:okay|ok|yeah|yes|right|so|hmm|good|fine|great|alright|now|next|please)\b[\s,.]*)*(?:imagine|assume|let'?s say|say (?:you|we|your|our))\b(?:\s+that)?([^.?!]*)/i;
/* "Our payment service gets very slow every evening. How would you find the reason?": told first, then asked (engine.py _TELLS_FIRST). */
const TELLS_FIRST = /^\s*(?:(?:okay|ok|yeah|yes|right|so|hmm|good|fine|great|alright|now|next)\b[\s,.]*)*((?:we|our|my|i|the|an?|one|two|your)\b[^.?!]*)[.!]\s+(?=\S)/i;
const TOLD_WORDS = 4;                  // ... with this much in what is told: "The last one. Why?" is no scene
/* Something was asked, not only told: "Our payments service gets very slow every evening." is the start of a question (engine.py _asks). */
const ASKS = /\?|\b(?:what|how|why|(?:can|could|would|will|do|did|have|are|were) you|tell|explain|describe|walk me)\b/i;
const TELLS_YOU = /^[^\p{L}\p{N}_]*(?:(?:okay|ok|yeah|yes|right|so|good|fine|great|alright|now|next)\b[^\p{L}\p{N}_]*)*you (?:are|have|were)\b/iu;
/* "Our payment service gets very slow every evening." is sometimes heard as "Are payments service ...": no "?", nothing asked (engine.py _HEARD_ARE). */
const HEARD_ARE = /^\s*(?:are|is|do|does|did|have|has|can|could|would)\b[^?]*\.\s*$/i;
export const asks = (text) => ASKS.test(text) || (STARTS_A_QUESTION.test(text) && !TELLS_YOU.test(text) && !HEARD_ARE.test(text));
const POINTS_BACK = /\b(?:it|that|this|these|those|them|there|then|same|also|instead)\b/i;
/* "a function that checks ...": this "that" belongs to its own sentence, not to the last question (engine.py _OWN_THAT). */
const OWN_THAT = /\b(an?|any|some|one)((?:\s+\w+){1,4})\s+that(?=\s+(?:\w+s|can|could|will|would|are|have|had|did|you|we)\b)/gi;
const OF_THAT = /\b(?:of|on|in|for|with|from|about|after|during) (?:that|this|these|those)\b/i;      // "the outcome of that comparison"
/* "What is Kafka, and how does it work?": the "it" in the added part is the question's own (engine.py _ADD_ON). */
const ADD_ON = /,?\s+and (?:how|what|why|when|where)\b/i;
const REFERS_BACK = /\b(?:what if|suppose|apart from|you said|you mentioned|is that (?:enough|right|good)|that (?:increases|is not|isn'?t)|do (?:that|this|it) |did (?:that|this|it) |have you done that|you handled it|test that|find that|solve (?:it|that)|differently|did .* not help)\b/i;
const FRAME_OPENING = /^[^\p{L}\p{N}_]*(?:(?:okay|ok|so|right|now|and|yeah)\b[^\p{L}\p{N}_]*)*(?:(?:can|could|would) you\s+)?(?:please\s+)?(?:tell me|talk|walk me through)\b/iu;
const STOP_WORDS = new Set("a an the and or but so if then you your i we it is are was were to of in on for with that this how what will would can do does right okay ok like me my us our they them".split(" "));
const FRAME_WORDS = new Set("tell describe explain walk through talk give share why when where which who should could please time example".split(" "));

const meaning = (text) => new Set((String(text).toLowerCase().match(/[\p{L}\p{N}_']+/gu) || []).filter((w) => !STOP_WORDS.has(w)));
const shared = (a, b) => [...a].filter((w) => b.has(w));

/* "Thank you." "That is a good answer." "Hi, thanks for joining." "Kabir,": said before the next question and no part of it
 * (engine.py _after_remarks). */
const REMARK = /^\s*(?!(?:we|our|my|the|an?|one|two|you|your|it|its|there|in|on|at|for|from|with|to|as|by|if|when|while|after|before|and|but|or|so|like|also|then|only|not|suppose|assume|imagine|say|let'?s|i (?!see(?![\p{L}\p{N}_])|got(?![\p{L}\p{N}_])|understand(?![\p{L}\p{N}_])|like(?![\p{L}\p{N}_])|love(?![\p{L}\p{N}_])|agree(?![\p{L}\p{N}_])))(?![\p{L}\p{N}_]))(?:[^.?!]+[.!]+|(?:hi|hello|hey|thanks?|good (?:morning|afternoon|evening)|got it|i see|sure|perfect|nice|cool|great|awesome|excellent|wonderful|interesting|understood|sorry)(?![\p{L}\p{N}_])[^,.?!]{0,30},|[\p{L}\p{N}_'-]+,)\s+(?=\S)/iu;
const REMARK_WORDS = 8;
function afterRemarks(text, thread) {
  const last = meaning([...thread.parts, ...(thread.chases || [])].join(" "));
  for (let m; (m = text.match(REMARK));) {
    const said = m[0], rest = text.slice(said.length);
    if (said.trim().split(/\s+/).length > REMARK_WORDS || asks(said) || shared(meaning(said), last).length || ![...meaning(rest)].some((w) => !FRAME_WORDS.has(w))
        || [CHASE, CHASE_SHORT, PUSHBACK, REFERS_BACK, NEW_TOPIC].some((p) => p.test(said))) break;
    text = rest;
  }
  return text;
}

/* The words of this question that only frame it (engine.py _frame). */
const frames = (text) => { const about = FRAME_OPENING.test(text), between = /difference between/i.test(text);
  return (w) => FRAME_WORDS.has(w) || (about && w === "about") || (between && (w === "difference" || w === "between")); };

/* Said around a question that is asked again: "Sorry, let me ask again: why do you want to leave?" (engine.py _said_again). */
const ASKS_AGAIN = new Set(("a an the so and but or then ok okay right now well yes yeah sorry please again hello hi um uh just i me my you can "
  + "could hear said was asking ask repeat question let").split(" "));
const SAID_AGAIN = 0.6;                // ... with this much of the first one's words in it, and no new word
const LONG = { s: " is", re: " are", ve: " have", ll: " will", d: " would" };
const everyWord = (text) => new Set(String(text).toLowerCase().replace(/\u2019/g, "'").replace(/n't(?![\p{L}\p{N}_])/gu, " not")
  .replace(/'(s|re|ve|ll|d)(?![\p{L}\p{N}_])/gu, (_, end) => LONG[end]).match(/[^\s.,;:!?…–—।"()]+/g) || []);

/** The same question in the same words, whole or nearly. One new word makes it another question. */
export function saidAgain(question, thread) {
  const mine = everyWord(question);
  return [...thread.parts, thread.parts.join(" "), ...thread.chases.slice(-1)].some((text) => {
    const first = everyWord(text), point = [...first].filter((w) => !ASKS_AGAIN.has(w)), both = point.filter((w) => mine.has(w));
    return both.length >= 2 && both.length >= SAID_AGAIN * point.length && [...mine].every((w) => first.has(w) || ASKS_AGAIN.has(w));
  });
}

/** A whole question of its own, on nothing said so far: new, even if the candidate stayed silent. */
export function clearlyNew(question, thread) {
  const text = question.trim();
  if (NEW_TOPIC.test(text)) return true;
  if (!thread.parts.some(asks)) return false;      // "Our payments service gets slow." (a pause) "How would you find the reason?"
  return standsAlone(text, thread) || standsAlone(afterRemarks(text, thread), thread);
}

function standsAlone(text, thread) {
  let scene = text.match(SETS_A_SCENE);
  let told = scene || STARTS_A_QUESTION.test(text) ? null : text.match(TELLS_FIRST);
  if (told && !(!asks(told[1]) && asks(text.slice(told[0].length)) && meaning(told[1]).size >= TOLD_WORDS)) told = null;
  scene ||= told;
  const opening = (scene ? scene[1] : text.split(ADD_ON)[0]).replace(OWN_THAT, "$1$2");
  let back = opening.match(POINTS_BACK);
  if (back && told && meaning(opening.slice(0, back.index)).size > OWN_POINT_WORDS) back = null;      // "six people and two of them": its own people
  if (!(scene || STARTS_A_QUESTION.test(text)) || back) return false;
  const mine = meaning(text), frame = frames(text), both = shared(mine, meaning(thread.parts.join(" "))).filter((w) => !frame(w));
  return !both.length || (both.length === 1 && mine.size >= NEW_OWN_WORDS && !told);
}

/* "Tell me about a time you had a disagreement with a teammate. And how you handled it.": a story of its own (engine.py _OWN_STORY). */
const OWN_STORY = /\b(?:a|another|one) (?:time|situation|moment|day|case|project|conflict|challenge|mistake|problem)\b|\ban (?:example|instance|occasion|incident)\b/i;

/** "chase", "pushback" or "reask" of the thread's question; "" for a new question. */
export function followupKind(question, thread) {
  if (thread.chases.length >= FOLLOWUPS_MAX || NEW_TOPIC.test(question)) return "";
  const text = afterRemarks(question.trim(), thread), frame = frames(text);
  const mine = meaning(text), root = meaning(thread.parts.join(" "));
  const point = [...mine].filter((w) => !frame(w));      // not by "Tell me about a time" alone
  if (mine.size >= 4 && point.length && Math.min(shared(mine, root).length / mine.size, point.filter((w) => root.has(w)).length / point.length) >= 0.6) return "reask";
  if (PUSHBACK.test(text)) return "pushback";
  const back = text.match(CHASE) || text.match(CHASE_SHORT) || text.match(REFERS_BACK);
  if (!back) return "";
  // "Tell me about a time you had a disagreement with a teammate, and how you handled it.": the "it" is in the question itself
  const own = [...meaning(text.slice(0, back.index))].filter((w) => !FRAME_WORDS.has(w) && w !== "about");
  const answers = OWN_STORY.test(text.slice(0, back.index)) ? [] : thread.answers;
  const said = meaning([...thread.parts, ...thread.chases, ...answers].join(" "));
  return STARTS_A_QUESTION.test(text) && own.length >= OWN_POINT_WORDS && !own.some((w) => said.has(w)) && !OF_THAT.test(text.slice(0, back.index)) ? "" : "chase";
}

/** The reply says what one of the last answers already said. */
export function addsNothing(answer, thread) {
  const said = meaning(answer);
  return said.size > 0 && thread.answers.slice(-3).some((a) => shared(said, meaning(a)).length / said.size >= FOLLOWUP_SAME);
}

/* Said around a question that is asked again: "Sorry, let me ask again: why do you want to leave?" (engine.py _said_again). */
const ASKS_AGAIN = new Set(("a an the so and but or then ok okay right now well yes yeah sorry please again hello hi um uh just i me my you can "
  + "could hear said was asking ask repeat question let").split(" "));
const SAID_AGAIN = 0.6;                // ... with this much of the first one's words in it, and no new word
const LONG = { s: " is", re: " are", ve: " have", ll: " will", d: " would" };
const everyWord = (text) => new Set(String(text).toLowerCase().replace(/\u2019/g, "'").replace(/n't(?![\p{L}\p{N}_])/gu, " not")
  .replace(/'(s|re|ve|ll|d)(?![\p{L}\p{N}_])/gu, (_, end) => LONG[end]).match(/[^\s.,;:!?…–—।"()]+/g) || []);

/** The same question in the same words, whole or nearly. One new word makes it another question. */
export function saidAgain(question, thread) {
  const mine = everyWord(question);
  return [...thread.parts, thread.parts.join(" "), ...thread.chases.slice(-1)].some((text) => {
    const first = everyWord(text), point = [...first].filter((w) => !ASKS_AGAIN.has(w)), both = point.filter((w) => mine.has(w));
    return both.length >= 2 && both.length >= SAID_AGAIN * point.length && [...mine].every((w) => first.has(w) || ASKS_AGAIN.has(w));
  });
}

const CUES = new Set("how why what which when where who said mentioned kaise kyun kya".split(" "));

/** Is this the answer on the screen, read aloud? Most of its words come in the same order in one stretch of the answer, as heard
 * by a microphone. A question about the answer has a word of its own ("Why ...", "You said ...") and is not. Phone only: the
 * Windows app hears the interviewer alone. (27 Dec 2026: none of 3,545 real questions, all 4 of 4 readings that had got an answer.) */
export function readsAloud(text, shown) {
  const list = (s) => String(s).toLowerCase().replace(/’/g, "'").match(/[\p{L}\p{M}\p{N}']+/gu) || [];
  const a = list(text).slice(-60), b = list(shown);
  if (a.length < 5 || !b.length) return false;
  const pairs = new Set(b.slice(1).map((x, i) => b[i] + " " + x));
  const same = a.slice(1).filter((x, i) => pairs.has(a[i] + " " + x)).length;
  if (same < (a.length - 1) * 0.4) return false;
  const span = Math.ceil(a.length * 1.4) + 2;
  let best = 0, own = [];
  for (let s = 0; s === 0 || s + (span >> 1) < b.length; s += Math.max(1, a.length >> 2)) {
    const w = b.slice(s, s + span), L = Array.from({ length: a.length + 1 }, () => new Uint16Array(w.length + 1));
    for (let i = a.length - 1; i >= 0; i--) for (let j = w.length - 1; j >= 0; j--) L[i][j] = a[i] === w[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    if (L[0][0] <= best) continue;
    best = L[0][0]; own = [];
    for (let i = 0, j = 0; i < a.length;) { if (j < w.length && a[i] === w[j]) { i++; j++; } else if (j < w.length && L[i][j + 1] >= L[i + 1][j]) j++; else own.push(a[i++]); }
  }
  if (best / a.length < 0.65 || a.slice(-3).some((x) => CUES.has(x) && own.includes(x))) return false;
  return !own.some((x) => CUES.has(x)) || (best / a.length >= 0.85 && same >= (a.length - 1) * 0.75);      // "I had to ..." is heard as "How to ..."
}
