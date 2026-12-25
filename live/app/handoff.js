/* Live on the phone: a setup handed over from the Windows app by QR code.
 *
 * The QR opens /live/app/#h=<code>.<key>. The page takes the locked setup once from the licence server with the code,
 * and opens it here with the key, which stays in the address fragment (browsers never send it to any server). The
 * locked setup is AES-256-GCM: base64url( 12-byte IV || ciphertext with its 16-byte tag ), plain text UTF-8 JSON.
 * Nothing in this file talks to a server, keeps anything, or logs anything.
 */

const CODE = /^[A-Za-z0-9_-]{22}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;

/** "#h=<code>.<key>" (or just "<code>.<key>") -> { code, key }, or null when it isn't a hand-over link. */
export function readFragment(hash) {
  const raw = String(hash || "").replace(/^#?h=/, "").trim().replace(/=+$/, "");
  const [code, key, ...rest] = raw.split(".");
  if (rest.length || !CODE.test(code || "") || !KEY.test(key || "")) return null;
  return { code, key };
}

export function fromB64url(s) {
  const b64 = String(s).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The locked setup + the key from the QR -> the setup object. Throws on a wrong key, a damaged copy or bad JSON. */
export async function openParcel(blob, key) {
  const raw = fromB64url(key);
  const bytes = fromB64url(blob);
  if (raw.length !== 32 || bytes.length < 12 + 16) throw new Error("broken");
  const k = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12) }, k, bytes.subarray(12));
  const parcel = JSON.parse(new TextDecoder().decode(plain));
  if (!parcel || typeof parcel !== "object" || parcel.v !== 1) throw new Error("broken");
  return parcel;
}

const LEVELS = ["fresher", "1-3", "3-8", "8+"];
const LENGTHS = ["detailed", "auto", "normal", "short"];
const ENGLISH = ["simple", "polished"];
// The Windows app's pay field names -> this app's.
const PAY = { CURRENT_CTC: "current_ctc", EXPECTED_CTC: "expected_ctc", NOTICE_PERIOD: "notice", OTHER_OFFERS: "offers" };
const LIMITS = { name: 60, field: 60, cv: 24000, jd: 20000, stories: 150000, pay: 120, key: 200 };

const text = (v, max) => (typeof v === "string" ? v.replace(/\r/g, "").trim().slice(0, max) : "");
const one = (v, allowed) => (typeof v === "string" && allowed.includes(v.trim()) ? v.trim() : "");

/**
 * The setup from the PC -> { patch, items } for this phone. patch holds only what came over, in this app's own names
 * (unknown or empty fields are left out); items are short names of what came over, for the screen.
 * `languages` lists the answer languages this app offers (the values of its language list).
 */
export function setupPatch(parcel, current = {}, languages = ["en", "auto"]) {
  const p = parcel || {}, patch = {}, items = [];
  const gem = text(p.gemini_key, LIMITS.key);
  if (gem) { patch.geminiKey = gem; items.push("Google key"); }
  const pass = text(p.pass_key, 60).toUpperCase().replace(/\s+/g, "");
  if (/^[A-Z]{2}-[A-Z0-9-]{8,}$/.test(pass)) { patch.licenseKey = pass; patch.trial = false; items.push("pass"); }
  else if (!current.licenseKey) patch.trial = true;          // no pass on the PC: the free minutes, as "Try free" does
  const name = text(p.name, LIMITS.name).split(/\s+/).join(" ");
  if (name) patch.name = name;
  const field = text(p.field, LIMITS.field);
  if (field) patch.field = field;
  const cv = text(p.resume, LIMITS.cv);
  if (cv) {
    patch.cv = cv; patch.cvName = "from your PC";
    if (cv !== current.cv) patch.terms = [];                 // the old resume's words; filled again from this one
    items.push("resume");
  }
  const jd = text(p.jd, LIMITS.jd);
  if (jd) { patch.jd = jd; items.push("job description"); }
  const stories = text(p.stories, LIMITS.stories);
  if (stories) { patch.stories = stories; items.push("your own examples"); }
  if (p.pay && typeof p.pay === "object") {
    const pay = {};
    for (const [theirs, mine] of Object.entries(PAY)) {
      const v = text(p.pay[theirs] ?? p.pay[mine], LIMITS.pay);
      if (v) pay[mine] = v;
    }
    if (Object.keys(pay).length) { patch.pay = { ...(current.pay || {}), ...pay }; items.push("pay and notice"); }
  }
  const st = p.style && typeof p.style === "object" ? p.style : {};
  let style = false;
  const level = one(st.level, LEVELS), length = one(st.length, LENGTHS), english = one(st.english, ENGLISH);
  if (level) { patch.level = level; style = true; }
  if (length) { patch.length = length; style = true; }
  if (english) { patch.english = english; style = true; }
  const lang = one(p.language, languages);
  if (lang) { patch.language = lang; style = true; }
  if (style) items.push("answer style");
  return { patch, items };
}

/** ["Google key", "pass", "resume"] -> "Google key, pass and resume". */
export function listWords(items) {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}
