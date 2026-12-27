/* Live Sarthi on the phone: reading the resume, and a job description from a file. */

import { post } from "./api.js?v=20261224-demo";

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.min.mjs";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
const MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash"];   // when the server cannot be asked
const MAX_CHARS = 24000;
const MAX_FILE = 8 * 1024 * 1024;

let pdfjsPromise = null;
const pdfjs = () => (pdfjsPromise ||= import(PDFJS).then((lib) => { lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return lib; }));

async function pdfText(file) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    let line = "", lastY = null; const out = [];
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = item.transform ? Math.round(item.transform[5]) : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) { out.push(line); line = ""; }
      line += (line && !line.endsWith(" ") && item.str && !item.str.startsWith(" ") ? " " : "") + item.str;
      lastY = y;
    }
    if (line) out.push(line);
    pages.push(out.join("\n"));
  }
  return tidy(pages.join("\n\n"));
}

export function tidy(text) {
  return String(text || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim().slice(0, MAX_CHARS);
}

const SYSTEM = "You read a CV for a job interview assistant. Keep every employer, role, date range, project name, " +
  "technology and number exactly as written. Never add or embellish anything. Reply with JSON only.";

function prompt(withText) {
  const today = new Date().toLocaleString("en-GB", { month: "long", year: "numeric" });
  return `Return JSON with exactly this shape:
{
  "name": "the candidate's name exactly as written on the CV",
  ${withText ? '"text": "every word of the CV as plain text, in reading order, one line per line, contact details left out",\n  ' : ""}"field": "the candidate's field in 2-5 words, as an interviewer would name it (e.g. 'backend engineering', 'digital marketing', 'nursing')",
  "level": "the candidate's PAID work experience in years -- count job dates only (not internships, college projects or education) and round DOWN -- then exactly one of: 'fresher' (under 1 year), '1-3' (1 to under 3 years), '3-8' (3 to under 8 years), '8+' (8 years or more)",
  "vocabulary": ["30-60 terms an interviewer in this field would say and a transcriber might mishear: tools, methods, acronyms, product and company names -- every one from the CV first"]
}

Today is ${today}: a job dated to 'present' runs until ${today}.`;
}

/* Who reads the resume, and in which order: the same list as the Windows app, from our server. */
let listed = null;
async function models() {
  if (!listed) {
    const r = await post("/live/web/models", {}, { timeout: 3000 });
    if (r.ok && Array.isArray(r.resume) && r.resume.length) listed = r.resume;
  }
  return listed || MODELS;
}

async function gemini(key, parts, maxTokens, system = SYSTEM) {
  let last = "google";
  const list = await models();
  // The first model once more at the end: a busy minute has often passed by then. A request that hangs ends after 25 s
  // (it had no limit), and a thinking model used as the backup thinks little: 3.6 Flash spent its whole answer on it.
  for (const [i, model] of [...list, list[0]].entries()) {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 25000);
    const generationConfig = { temperature: 0, maxOutputTokens: maxTokens, responseMimeType: "application/json" };
    if (i && !model.includes("lite")) generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", signal: ac.signal,
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts }], generationConfig }),
      });
      if (r.status === 400 || r.status === 401 || r.status === 403) { last = "gemini_key"; break; }
      if (!r.ok) { last = r.status === 429 ? "gemini_quota" : "google"; continue; }
      const d = await r.json();
      const text = ((d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).map((p) => p.text || "").join("");
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    } catch (_) { last = "google"; }
    finally { clearTimeout(timer); }
  }
  throw Object.assign(new Error(last), { reason: last });
}

const LEVELS = ["fresher", "1-3", "3-8", "8+"];
function clean(meta, text) {
  const vocab = Array.isArray(meta.vocabulary) ? meta.vocabulary.map((v) => String(v).trim()).filter((v) => v && v.length < 40) : [];
  let name = String(meta.name || "").split(/\s+/).join(" ").trim().slice(0, 60);
  if (name && name === name.toUpperCase()) name = name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
  return { text: tidy(text), name, field: String(meta.field || "").trim().slice(0, 60),
    level: LEVELS.includes(String(meta.level || "").trim()) ? String(meta.level).trim() : "", terms: [...new Set(vocab)].slice(0, 60) };
}

const toB64 = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// ── any chosen file: what it is, and the text it holds ─────────────────────────────────────────────────────────
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const fail = (reason) => Object.assign(new Error(reason), { reason });

/** "pdf" | "image" | "text" | "docx" | "" (a kind this app can't read). */
export function fileKind(file) {
  const nm = (file.name || "").toLowerCase(), type = file.type || "";
  if (nm.endsWith(".pdf") || type === "application/pdf") return "pdf";
  if (nm.endsWith(".docx") || type === DOCX_TYPE) return "docx";
  if (/^image\//.test(type) || /\.(jpe?g|png|webp|heic)$/.test(nm)) return "image";
  if (/\.(txt|md|text)$/.test(nm) || /^text\//.test(type)) return "text";
  return "";
}

/** The text read on this phone alone: a text file, a Word file, or a PDF's own text. "" when there is none (a photo,
 * a scanned PDF). Throws "word_unreadable" when a Word file can't be opened. */
async function localText(file, kind) {
  if (kind === "text") return tidy(await file.text());
  if (kind === "docx") { try { return tidy(await docxText(file)); } catch (_) { throw fail("word_unreadable"); } }
  if (kind === "pdf") { try { return await pdfText(file); } catch (_) { return ""; } }
  return "";
}

/** A photo or a scanned PDF, for Gemini to read. */
async function filePart(file, kind) {
  const mime = kind === "pdf" ? "application/pdf" : (file.type && file.type !== "image/heic" ? file.type : "image/jpeg");
  return { inlineData: { mimeType: mime, data: await toB64(file) } };
}

/* A Word file (.docx) is a zip archive; its text is in word/document.xml. Read with the browser's own unzip. */
export async function docxText(file) {
  const xml = await zipEntry(await file.arrayBuffer(), "word/document.xml");
  if (xml === null) throw new Error("not a Word file");
  return docxXmlText(xml);
}

async function zipEntry(buf, wanted) {
  const v = new DataView(buf), dec = new TextDecoder();
  let end = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65535); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("not a zip");
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("bad zip");
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true), extraLen = v.getUint16(p + 30, true), noteLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    if (dec.decode(new Uint8Array(buf, p + 46, nameLen)) === wanted) {
      const data = new Uint8Array(buf, local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), size);
      if (method === 0) return dec.decode(data);
      if (method !== 8) throw new Error("unknown packing");
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    p += 46 + nameLen + extraLen + noteLen;
  }
  return null;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
export function docxXmlText(xml) {
  return String(xml).replace(/[\r\n]+/g, "")
    .replace(/<w:(instrText|delText)\b[^>]*>[\s\S]*?<\/w:\1>/g, "")
    .replace(/<w:tab\/>/g, "\t").replace(/<w:(br|cr)\b[^>]*\/>/g, "\n").replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => e[0] === "#"
      ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()]);
}

/* Without a Google key (the free demo): the resume's text is used as it is, the name guessed from its first line, and the
 * person checks the name on the next screen. A photo or a scanned PDF has no text to use, so those need a pass. */
function guess(text) {
  const first = (text.split("\n").map((l) => l.trim()).find(Boolean) || "").replace(/\s+/g, " ");
  const name = /^[A-Za-z][A-Za-z.'\-]*( [A-Za-z][A-Za-z.'\-]*){1,3}$/.test(first) && first.length <= 40 ? first : "";
  return { text, name, field: "", level: "", terms: [] };
}

/** A chosen file (PDF, Word, photo or text) -> { text, name, field, level, terms }. Throws with .reason. */
export async function readCvFile(file, key) {
  if (file.size > MAX_FILE) throw fail("cv_too_big");
  const kind = fileKind(file);
  if (!kind) throw fail("cv_type");
  const text = await localText(file, kind);
  if (text.length > 200 || (kind === "docx" && text)) return key ? clean(await gemini(key, [{ text: prompt(false) + "\n\nCV:\n" + text }], 3000), text) : guess(text);
  if (kind === "docx") throw fail("cv_unreadable");
  if (!key) throw fail("cv_needs_key");
  const meta = await gemini(key, [await filePart(file, kind), { text: prompt(true) }], 8000);
  if (!String(meta.text || "").trim()) throw fail("cv_unreadable");
  return clean(meta, meta.text);
}

const JD_MAX = 20000;
const JD_SYSTEM = "You copy the text of a job post for a job interview assistant. Keep every word as written. Never add, " +
  "shorten or summarise anything. Reply with JSON only.";
const JD_PROMPT = 'Return JSON with exactly this shape: {"text": "every word of the job post as plain text, in reading order, one line per line"}';

/** A job description from a file (PDF, Word, photo or text) -> its text. A photo or a scanned PDF is read by Gemini
 * with the person's key, like a resume. Throws with .reason. */
export async function readJdFile(file, key) {
  if (file.size > MAX_FILE) throw fail("jd_too_big");
  const kind = fileKind(file);
  if (!kind) throw fail("jd_type");
  let text = await localText(file, kind);
  if (!text && (kind === "pdf" || kind === "image") && !key) throw fail("jd_needs_key");
  if (!text && (kind === "pdf" || kind === "image")) text = tidy(String((await gemini(key, [await filePart(file, kind), { text: JD_PROMPT }], 8000, JD_SYSTEM)).text || ""));
  if (!text) throw fail("jd_unreadable");
  return text.slice(0, JD_MAX);
}

/** Pasted CV text -> the same shape. */
export async function readCvText(raw, key) {
  const text = tidy(raw);
  if (text.length < 50) throw Object.assign(new Error("short"), { reason: "cv_short" });
  if (!key) return guess(text);
  try { return clean(await gemini(key, [{ text: prompt(false) + "\n\nCV:\n" + text }], 3000), text); }
  catch (e) { if (e.reason === "gemini_key") throw e; return { text, name: "", field: "", level: "", terms: [] }; }
}

/** Does Google accept this key? "ok" | "bad" | "blocked" | "limit" | "offline" */
export async function checkKey(key) {
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=" + encodeURIComponent(key), { cache: "no-store" });
    if (r.ok) return "ok";
    if (r.status === 400 || r.status === 401) return "bad";
    if (r.status === 403) return "blocked";
    if (r.status === 429) return "limit";
    return "offline";
  } catch (_) { return "offline"; }
}
