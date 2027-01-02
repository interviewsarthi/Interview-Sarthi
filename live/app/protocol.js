/* Live Sarthi on the phone: turning the model's words into an answer card. */

const WRAPPING = /^(?!```)[`"' ]+/;      // in front only, as in the Windows app: at the end it took the last fence of a code block and closing quotes
const JUNK = /<[^<>]{0,40}>|\{[^{}]{0,40}\}/g;
const ONLY_MARKS = /^(?:\s*(?:<[^<>]{0,40}>|\{[^{}]{0,40}\}))+\s*(?:[<{][^<>{}]{0,40})?$/;   // "<no speech>{pause}" and nothing else yet: not an answer
const HAS_LETTERS = /[A-Za-zऀ-ॿ]/;
const MADE_UP = /(\[+)\s*made[\s-]*up(?:\s+(?:example|story))?\s*(\]+)\s*:?\s*/gi;
/** [the model marked this as made up, the text without the mark], as in the Windows app (answer_protocol.py split_made_up). Asked for at
 *  the start, it also came as "[made-up] ANSWER: One of our ..." and "[[[made-up]]] We'd check ...". A [[ ]] around the words beside it stays. */
export function splitMadeUp(text) {
  let found = false;
  const rest = String(text || "").replace(MADE_UP, (_, open, close) => { found = true; return open.length > 2 && close.length < 3 ? "[[" : close.length > 2 && open.length < 3 ? "]] " : ""; });
  return found ? [true, rest.trimStart().replace(/^[*_]*ANSWER\s*[:\uff1a][*_]*\s*/i, "")] : [false, String(text || "")];
}
/** Does the answer tell of something that happened? The text model also marked 8 of 151 answers as made up that told no event, and the card
 *  said so over plain advice. Without a past tense the mark goes; in doubt it stays. English answers only (answer_protocol.py tells_of_the_past). */
const PAST = new RegExp("(?=(?<![\\w'’])([a-z][a-z'’]*)\\s+(?:(?:just|also|then|really|actually|once|even|never|finally|only|quickly|both|all|almost|nearly|always|usually)\\s+){0,2}" +
  "(?:(?:did|could|was|were|had)n['’]t|was|were|had|did|went|saw|took|made|got|wrote|ran|found|broke|lost|kept|came|told|said|knew|thought|brought|bought|built|sent|spent|left|met|sat|stood|" +
  "fell|felt|held|gave|grew|led|began|chose|caught|taught|dealt|drove|meant|paid|slept|woke|threw|stuck|sold|spoke|hung|bit|blew|froze|won|fought|heard|quit|became|understood|forgot|drew|rose|shook|swept|wore|(?!need|feed|speed|seed|indeed|hundred)[a-z]{2,}ed)\\b)", "gi");
const NO_DOER = new Set("what feel feels stay stays look looks seem seems is are am be been being gets get getting have has having would will can could should might may must to if a an the and or of for with by not when every each your our their its his her my any some no more most well too than as very fully in on at from into use uses using handle handles provide provides via like".split(" "));
const ONLY_IF = /\b(?:if|unless|imagine|suppose|until|once)(?:\s+[\w'’]+){0,3}\s*$/i;
/* A thing that is described tells nothing either: "platform built for ...", "use predefined schemas", "I've explored it", "I've spent seven years" (31 Dec 2026) (answer_protocol.py _DESCRIBED). */
const DESCRIBED = /^(?!(?:i|we|he|she|they|it|you|who)\s)[a-z]+\s+(?:built|used|based|designed|made|meant|called|known|stored|kept)\s+(?:for|on|as|around|to|in|by|from)\b/i;
const HAVE_DONE = /\b(?:I|we)(?:['’]ve|\s+have)\s+(?!to\b|got\b|no\b|an?\b|the\b|any\b|some\b|explored\b|spent\b)\w|\bI\s+(?:set|put|cut|hit)\b/i;
export function tellsOfThePast(text) {
  const t = text.replace(/\[\[|\]\]|\*\*|```[\s\S]*?```|`[^`]*`/g, "");
  return HAVE_DONE.test(t) || [...t.matchAll(PAST)].some((m) => {
    const doer = m[1].toLowerCase().replace(/’/g, "'");
    return !NO_DOER.has(doer) && !/(?:n't|'(?:ve|d|s|ll|re))$/.test(doer) && !ONLY_IF.test(t.slice(Math.max(0, m.index - 40), m.index)) && !DESCRIBED.test(t.slice(m.index, m.index + 80));
  });
}
/** More letters of another script than Latin or Devanagari (Greek and the signs of a formula do not count), as in the Windows app. */
export const otherScript = (text) => (text.match(/(?![\u0000-\u03ff\u0900-\u097f\u1e00-\u1eff\u2100-\u214f\uff00-\uff5e\u{1d400}-\u{1d7ff}])\p{L}/gu) || []).length
  > (text.match(/[A-Za-z\u0900-\u097f]/g) || []).length;
const ASKED_BACK = /(?<=[.!?])[*\]]*\s+\**(?![^?]*\b(?:repeat|again|hear|heard|mean|meant|rephrase|clarify)\b)(?=[^.!?\n"]*\b(?:you|your|this role|the role|this position|(?:the|this) (?:\w+ ){0,3}team)\b)(?:(?:so|and|but|uh|um|by the way|out of curiosity),?\s+){0,2}(?:are you|are there|do you|does (?:that|this)|did you|have you|is there|is (?:that|this)|what|which|how|when|where|who|could you|can you|would you)\b[^.!?\n"]*\?\**\s*$/i;
const MAY_ASK = /\bquestions?\b|\bask\b|\b(?:like|want|wish) to know\b|\bclarif|\bsawaal|\bsawal|\bpoochh?n/i;
/** The candidate does not end an answer by asking the interviewer something, unless invited to (answer_protocol.py without_question_back). */
export const withoutQuestionBack = (answer, question) => (answer.includes("```") || MAY_ASK.test(question || "") ? answer : answer.replace(ASKED_BACK, "").trimEnd());
/** One word of another script in an English answer ("latency metrics [Arabic word] the batch window") cannot be read aloud: it goes. In quotes
 * or brackets, or in an answer about a language, it stays (answer_language.py without_strays). */
const OTHER = "(?:(?![\\u0000-\\u03ff\\u0900-\\u097f\\u1e00-\\u1eff\\u2100-\\u214f\\uff00-\\uff5e\\u{1d400}-\\u{1d7ff}])\\p{L})";
const WORD = OTHER + "[^\\s\\u0000-\\u03ff\\u0900-\\u097f\\u1e00-\\u2bff\\u3000-\\u303f\\uff00-\\uff5e]*";      // with its vowel signs and tone marks
const A_STRAY = new RegExp(OTHER, "u"), STRAY = new RegExp(`(?<=[A-Za-z0-9,.;:!?])[ \\t]*${WORD}(?:,?[ \\t]+${WORD}){0,2}(?=[\\s,.;:!?]|$)`, "gu");
const NAMES_A_LANGUAGE = /\b(?:arabic|urdu|persian|farsi|hebrew|chinese|mandarin|cantonese|japanese|korean|russian|ukrainian|thai|bengali|bangla|tamil|telugu|kannada|malayalam|gujarati|punjabi|marathi|odia|assamese|nepali|sinhala|burmese|khmer|lao|georgian|armenian|amharic|translat\w*|alphabet|script|unicode|character)\b/i;
export function withoutStrays(text, language, question = "") {
  if (language === "auto" || !A_STRAY.test(text || "") || NAMES_A_LANGUAGE.test(`${question} ${text}`)) return text;
  return text.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((part) => (part.startsWith("`") ? part : part.replace(STRAY, ""))).join("");
}
// Spaces inside the marks go outside, one each: "ran out of heap [[ space ]] it" (answer_protocol.py _INNER_SPACE)
const INNER_SPACE = /(?:(?<=\p{L} )|(?<=^))\[\[ +(\p{L}[^\[\]`\n]*?) *\]\]|\[\[(\p{L}[^\[\]`\n]*?) +\]\]/gu;
// One mark without its partner: "data[[ using", "you know.]] Producers" (answer_protocol.py _LOOSE_END, _LOOSE_START)
const looseMarks = (s) => s.replace(/\s*\[\[(?=[,.;:!?](?:\s|$))/g, "").replace(/(^|\s)\[\[\s*(`[^`\n]*`)\s*\]\]/g, "$1$2").replace(/(^|\s)\[\[\s*(?=`)/g, "$1").replace(/^([^[\]]*(?:\p{L}{2}|\p{L}[.,!?\u2026]))\]\](?=\s|$)/u, "$1").replace(/(?<=\p{L}{2})\[\[ +(?=\p{L}[^[\]`\n]*(?:\n|$))/gu, " ");
const innerSpaces = (s) => s.replace(INNER_SPACE, (m, a, b, at) => `[[${a || b}]]${/^(?:[\s.,;:!?)]|$)/.test(s.slice(at + m.length)) ? "" : " "}`);
const CLAIM = /\[\[(?=[^\[\]`\n]*?\w\s+\w)([^\[\]`\n]+?)\]\]/g;
const FENCE = /```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```/;
const TRAILING_CHECKIN = new RegExp(
  "\\s*(?:(?:so[, ]+)?(?:does (?:that|this) make sense|is (?:that|this) clear|" +
  "(?:i )?hope (?:that|this) helps|hope that answers (?:it|your question)|" +
  "let me know if you (?:need|want|have)[^.?!]*|" +
  "(?:do you|would you like me to|want me to|should i)[^.?!]*(?:more detail|" +
  "deeper|elaborate|examples?|further)[^.?!]*|happy to (?:go deeper|elaborate)" +
  "[^.?!]*)[.?!]*\\s*)+$", "i");

const LEAD_TOKEN = /^\s*(?:<[^<>]{0,40}>|\{[^{}]{0,40}\})/;
const VERDICTS = ["ANSWER:", "NO_ANSWER", "NO ANSWER"];

/** [the text without tags the model put in front of its verdict ("<speaker:Name>ANSWER: ..."), still unknown].
 * A tag is dropped only when a verdict follows (or may still follow), or it is a speaker tag; other markup stays.
 * Still unknown: an unclosed tag at the start may become one. */
function dropLeadTags(text) {
  let rest = text;
  for (;;) {
    const m = rest.match(LEAD_TOKEN);
    if (!m) break;
    const after = rest.slice(m[0].length).trimStart().replace(/^[`"' ]+/, "");
    const probe = after.toUpperCase();
    const verdictAhead = !probe || VERDICTS.some((v) => probe.startsWith(v) || v.startsWith(probe));
    if (!(verdictAhead || m[0].trim().toLowerCase().startsWith("<speaker"))) break;
    rest = after;
  }
  const head = rest.trimStart();
  const unknown = !!head && "<{".includes(head[0]) && !head.slice(0, 42).includes(head[0] === "<" ? ">" : "}") && head.length <= 41;
  return [rest, unknown];
}

/* Without the quotes and backticks around a protocol word. The ``` of an answer that begins with code stays. */
const CODE_FIRST = /^\s*```[a-zA-Z0-9_+#-]*[ \t]*\n(?!\s*(?:NO[_ ]ANSWER|ANSWER\s*:))/i, ONLY_CODE = "I'd write it like this:";
const unwrap = (t) => (CODE_FIRST.test(t) ? t.trimStart() : t.replace(/^[`"' ]+/, ""));

/* What the voice model notes for itself instead of saying it: "<no speech>{pause} Uh, during my ..."; and the form of its own notes copied in
 * front of the answer: "Q: Why do you ...? -> I've built ..." (answer_protocol.py without_notes, _ASKED_AGAIN). */
const NOTE = "(?:no[ _-]?speech(?: detected)?|(?:background )?noise|silence|(?:short |long )?pause|breath(?:s|es|ing|e)?|sigh(?:s|ing)?|laugh(?:s|ter|ing)?|chuckles?|coughs?|clears throat|inaudible|hesitat(?:es|ion))";
const STAGE_NOTE = new RegExp(`[ \\t]{0,3}(?:<\\s*${NOTE}\\s*/?>|\\{\\s*${NOTE}\\s*\\})(?=([ \\t]*)([.,;:!?]?))`, "gi");
const ASKED_AGAIN = /^((?:\s*\[+\s*made[\s-]*up[^\[\]]*\]+\s*:?)?)\s*(?:\**Q(?:uestion)?\s*:[^\n]{3,500}?|[^\n?.!]{3,300}\?)\s*\**(?:->|\u2192)\s*/i;
const ASKED_AGAIN_YET = /^(?:\s*\[+\s*made[\s-]*up[^\[\]]*\]+\s*:?)?\s*\**Q(?:uestion)?\s*:[^\n]{0,500}$/i;
export function withoutNotes(text) {
  const t = String(text || "");
  if (!/[<{]/.test(t) || t.search(STAGE_NOTE) < 0) return t;
  return t.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((p) => (p.startsWith("`") ? p : p.replace(STAGE_NOTE, (m, space, mark, at) => (mark || space || !p.slice(0, at).trim() ? "" : " ")))).join("");
}

/** Streaming: null while the verdict is unknown, "" for NO_ANSWER, otherwise the visible answer so far. */
export function stripAnswerPrefix(partial) {
  const said = withoutNotes(partial), [rest, unknown] = dropLeadTags(unwrap(said.trimStart()));
  if (unknown) return null;  // "<speak": a tag still arriving, nothing to show yet
  const cleaned = unwrap(rest.trimStart());
  const probe = cleaned.toUpperCase();
  if (probe.startsWith("NO_ANSWER") || probe.startsWith("NO ANSWER")) return "";
  let shown = probe.startsWith("ANSWER:") ? unwrap(cleaned.slice(7).trimStart()) : cleaned;
  if (ONLY_MARKS.test(shown) || (ASKED_AGAIN_YET.test(shown) && !ASKED_AGAIN.test(shown))) return null;
  shown = shown.replace(ASKED_AGAIN, "$1");
  if (probe.startsWith("ANSWER:")) return shown || null;
  if (probe.length < 9 && ("NO_ANSWER".startsWith(probe) || "ANSWER:".startsWith(probe))) return null;
  return shown;
}

/* A mark opened in front of plain words and never closed: the voice model began it and the text model finished the sentence
 * without it (2 of the first 10 answers of the 26 Dec 2026 test). Code such as [[0, 1] is left alone. */
const OPEN_CLAIM = /\[\[(?=[\p{L}"'*][^\[\]`\n]*\s[\p{L}])(?![\s\S]*\]\])/gu;

/* Signs a person does not say: "a {{min-heap}}", "$O(N \\log K)$", "$K$" (27 Dec 2026). Only these shapes; prices and {{ templates }} stay. */
const plainSigns = (t) => t.replace(/\{\{([\p{L}\p{N}][^{}\n`]{0,58}[\p{L}\p{N})])\}\}/gu, "$1")
  .replace(/\$([A-Za-z]|O\([^$\n]{1,40}\))\$/g, (_, x) => x.replace(/\\(?=[a-z])/g, ""));

/** The parts of an answer for the card: words, the made-up label, sentences to defend, code. null = no answer. */
export function parseAnswer(text) {
  let cleaned = unwrap(dropLeadTags(unwrap(withoutNotes(text).trim()))[0].trim());
  const probe = cleaned.toUpperCase();
  if (!cleaned || probe.startsWith("NO_ANSWER") || probe.startsWith("NO ANSWER")) return null;
  if (probe.startsWith("ANSWER:")) cleaned = unwrap(cleaned.slice(7).trim());
  cleaned = cleaned.replace(ASKED_AGAIN, "$1");
  if (!HAS_LETTERS.test(cleaned.replace(JUNK, ""))) return null;
  let madeUp;
  [madeUp, cleaned] = splitMadeUp(cleaned);
  let code = "", codeTag = "";
  const fence = cleaned.match(FENCE);
  if (fence) {
    code = fence[2].trim(); codeTag = fence[1];
    cleaned = (cleaned.slice(0, fence.index) + " " + cleaned.slice(fence.index + fence[0].length)).trim();
  }
  const claims = [];
  for (const c of cleaned.matchAll(CLAIM)) if (c[1].trim()) claims.push(c[1].trim());
  cleaned = innerSpaces(looseMarks(cleaned)).replace(CLAIM, "$1").replace(/\[\[([^\[\]`\n]{1,60}?)\]\]/g, "$1").replace(OPEN_CLAIM, "").trim(); cleaned = plainSigns(cleaned).replace(TRAILING_CHECKIN, "").trimEnd();
  if (!cleaned && !code) return null;
  return { answer: cleaned || ONLY_CODE, madeUp, claims, code, codeTag };
}

/** An answer that stops mid-sentence (a cut or stalled turn). */
export function looksCutShort(text) {
  const whole = String(text || "").trim(), t = whole.replace(/["'*)\]_`]+$/, "");
  if (!t) return false;
  if (whole.endsWith("```") && (whole.match(/```/g) || []).length % 2 === 0) return false;      // it ends in a finished code block
  if (/```/.test(t) && (t.match(/```/g) || []).length % 2 === 1) return true;
  return !/[.!?।॥]$/.test(t);
}

/* Which language is this in? Word lists only (answer_language.py spoken_language): "" = cannot tell. */
const HINGLISH = true;      // this brand's answers can be in Hinglish
const HINDI_WORDS = new Set(("hai hain mein maine main hoon hum aap aapne apne apna apni kiya kiye karte karta kya kaise kyun " +
  "kab kahan batao bataiye boliye se ka ki ke ko aur toh bhi nahi nahin kyunki jab yeh ye woh " +
  "kaun kitna sabse liye tha thi raha rahe hota hoti sakte sakta ek mujhe hamein karne kuch " +
  "bahut abhi phir agar lekin par pe wala wali kar").split(" "));
const SPANISH_WORDS = new Set(("el la los las que de en es un una por para con como pero porque mi mis muy también cuando " +
  "qué cómo cuál dónde puedes puede usted tu tus su sus del al lo se").split(" "));
const ENGLISH_WORDS = new Set(("the a an and or to of in on for with is are was were it that this i we my our you your at by as be been have " +
  "has had not but so if then from they there which what when how can will would should could do did does its " +
  "into about more than also because using used use like one all each them their me am who where very").split(" "));
export function spokenLanguage(text) {
  const t = String(text || ""), hindi = HINGLISH ? "hinglish" : "en";
  if (/[\u0900-\u097F]/.test(t)) return hindi;
  const list = t.toLowerCase().match(/[a-záéíóúñü]+/g) || [], share = (set, w = list) => w.filter((x) => set.has(x)).length / w.length;
  if (list.length < 3) return "";
  if (/[¿¡ñ]/.test(t) || share(SPANISH_WORDS) >= 0.2) return "spanish";
  if (share(HINDI_WORDS) >= 0.2) return hindi;
  const plain = t.toLowerCase().match(/[a-z']+/g) || [];
  return plain.length >= 10 && share(ENGLISH_WORDS, plain) < 0.06 ? "other" : "en";
}

/** The language this answer has to be written again in ("" = it is right): Setup's choice, or the question's own language.
 * Hindi letters are always written again, in English letters. */
export function rewriteTo(mode, question, answer) {
  if (HINGLISH && mode && mode !== "en" && /[\u0900-\u097F]/.test(answer)) return "hinglish";
  const said = spokenLanguage(answer), want = mode === "auto" ? spokenLanguage(question) : mode || "en";
  return want && said && want !== said ? want : "";
}

/** Worth asking the code writer: the question reads like a coding task, or the answer promises code. */
const ASKS = /\b(write|implement|coding|snippet|program|script|regex|pseudo-?code|likho|likhiye|likh ke)\b|\b(?:a|the|this|your) (?:function|method|class|query)\b|\b(?:a|the|this) code\b(?! review)|\bcode (?:for|to|that|it|this)\b/i;
const NOSQL = /\bno-?\s?sql\b/i, SQL = /\bsql\b/i;       // "SQL" alone is a subject as often as a task
const SQL_TERM = String.raw`(?:an? |the )?(?:delete|truncate|drop|where|having|union(?: all)?|(?:dense_?\s?)?rank|row_?\s?number|(?:inner|outer|left|right|full|cross|self)(?: outer)?(?: join)?|joins?|char|varchar|n?varchar2?|(?:primary|foreign|unique|candidate|composite|surrogate)(?: key)?|views?|tables?|index(?:es)?|(?:non-?\s?)?clustered(?: index)?|functions?|(?:stored )?procedures?|triggers?|ctes?|sub-?\s?quer(?:y|ies)|in|exists|group by|order by|null|zero|count|temp(?:orary)? tables?|(?:t-?|pl\W?|my|ms\W?)?sql(?: server)?|postgres\w*|oracle|mongo\w*|python|excel|ddl|dml|oltp|olap)\b`;
const SQL_TASK = /\bsql\s+(?:(?:query|statement|table|code)\s+)?(?:to|for|that|which|you(?:'d| would| will)|jisse|jo)\b(?! you\b)|\b(?:this|these|following|given)\b.{0,20}\b(?:sql|tables?|quer)/i;
const SQL_TALK = new RegExp(String.raw`\b(?:differences? between|differences? of|compare|versus|vs\.?|choose|choosing|pick|prefer(?:red)?)\s+${SQL_TERM}|${SQL_TERM}\s+(?:versus|vs\.?|or|aur|and)\s+${SQL_TERM}|\b(?:experience|comfortable|familiar|confiden\w+|worked (?:with|on|in)|(?:have|did|where|when) (?:you|aapne)\b.{0,12}\bus(?:e|ed)|you used|how (?:good|well|strong|many years|much)|good (?:at|in)|know sql|rate your\w*|level in|like more|kitna|aata hai|aati hai|aapne|kahan|resume|cv)\b|\bwhy (?:did|do|are|is)\b|\bwhich\b.{0,20}\b(?:sql\s+)?databases?\b|\binjection\b|\b(?:optimi[sz]\w*|tun(?:e|ing)|performance|slow|faster)\b|\border of execution\b|\btypes? of\b|\bis sql\b|\bsql compare|\b(?:what(?:'s| is| are)|explain|define|describe)\s+(?:(?:an?|the)\s+)?(?:(?!with\b)[\w-]+\s+){0,2}?(?:in\s+)?sql\b|\bkya (?:hai|hota|hoti|hote|farak|fark|difference|antar)\b`, "i");
const SAYS = /write it like this|here'?s the code|the code (?:would|is)|i'?d write (?:it|this|something|the (?:code|function|query|loop)|an? (?:\w+ )?(?:function|query|loop|script|class|method))\b|code like this/i;
export function wantsCode(question, card) {
  if (card && card.code) return true;
  if (card && SAYS.test(card.answer || "")) return true;
  const q = String(question || "").replace(/\u2019/g, "'").split(/\s+/).join(" ").trim();
  return ASKS.test(q) || (SQL.test(q) && !NOSQL.test(q) && (SQL_TASK.test(q) || !SQL_TALK.test(q)));
}

/** The code writer's reply: { code, explain, lang } or null for NO_CODE. */
export function parseCode(text) {
  const t = String(text || "").trim();
  if (!t || /^NO_CODE/i.test(t)) return null;
  const fences = [...t.matchAll(/```([a-zA-Z0-9_+#-]*)\n?([\s\S]*?)```/g)].filter((f) => f[2].trim());
  if (!fences.length) return null;
  const code = fences.length === 1 ? fences[0][2].replace(/^\n+|\s+$/g, "")
    : fences.map((f) => `── ${f[1] || "Code"} ──\n${f[2].replace(/^\n+|\s+$/g, "")}`).join("\n\n");
  let rest = t;
  for (const f of fences) rest = rest.replace(f[0], " ");
  return { code, explain: rest.split(/\s+/).join(" ").trim(), lang: (fences[0][1] || "").toLowerCase() };
}

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ESC[c]);

/** The answer as HTML: **key phrases** bold, [[claims]] marked, line breaks kept. Text is escaped first. */
export function answerHtml(text, claims = []) {
  let html = esc(text);
  for (const c of claims) {
    const e = esc(c);
    if (e && html.includes(e)) html = html.replace(e, `<mark class="claim">${e}</mark>`);
  }
  html = html.replace(/\*\*([^*\n]{1,120})\*\*/g, "<b>$1</b>").replace(/\*\*/g, "");
  return html.replace(/\n/g, "<br>");
}

/** Streaming view of a partial answer, before parseAnswer can run on the whole. */
export function partialView(visible) {
  let [madeUp, t] = splitMadeUp(visible);
  if (!madeUp && /^\s*\[[^\]]{0,15}$/.test(t)) t = "";          // the label is still coming
  const claims = [...t.matchAll(CLAIM)].map((c) => c[1].trim());
  t = plainSigns(innerSpaces(t).replace(CLAIM, "$1").replace(/\[\[|\]\]/g, ""));
  return { text: t, madeUp, claims };
}
