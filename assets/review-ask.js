/* "Help others find us": links to public review sites after an interview.
 *
 * The words and the sites come from the "reviews" block of this site's /version.json. Without the block nothing is
 * shown. Web pages offer https:// links only. Shown at most once a week in a browser.
 */

const SEEN = "review_ask_shown_v1";
const WEEK = 7 * 24 * 3600 * 1000;
const MAX = { sites: 6, title: 80, text: 200, hint: 200, name: 30, url: 300 };

const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The version.json data -> { title, text, hint, sites: [{ id, name, url }] }, or null when there is nothing to show. */
export function pickReviews(data) {
  const r = data && typeof data === "object" ? data.reviews : null;
  if (!r || typeof r !== "object" || !Array.isArray(r.sites)) return null;
  const sites = [];
  for (const s of r.sites) {
    if (!s || typeof s !== "object") continue;
    const name = str(s.name, MAX.name), url = typeof s.url === "string" ? s.url.trim() : "";
    if (!name || url.length > MAX.url || !/^https:\/\/[^\s"'<>]+$/i.test(url)) continue;
    try { new URL(url); } catch (_) { continue; }
    sites.push({ id: str(s.id, 30), name, url });
    if (sites.length >= MAX.sites) break;
  }
  if (!sites.length) return null;
  return { title: str(r.title, MAX.title), text: str(r.text, MAX.text), hint: str(r.hint, MAX.hint), sites };
}

const store = {
  get() { try { return Number(localStorage.getItem(SEEN)) || 0; } catch (_) { return 0; } },
  set(v) { try { localStorage.setItem(SEEN, String(v)); } catch (_) { /* private mode: asks again next time */ } },
};

/** Is it time to ask in this browser? */
export function dueNow(now = Date.now(), last = store.get()) { return !(last && now - last < WEEK && now >= last); }

/**
 * Fill `el` with the ask, when it is due and the site has a reviews block. `linkClass` styles the site buttons, and
 * `onEvent(name, data)` hears "shown", "open" (with the site id) and "closed". Returns true when shown.
 */
export async function showReviewAsk(el, { linkClass = "", onEvent = () => {}, source = "/version.json" } = {}) {
  if (!el || !dueNow()) return false;
  let block = null;
  try {
    const r = await fetch(source, { cache: "no-store" });
    if (r.ok) block = pickReviews(await r.json());
  } catch (_) { block = null; }
  if (!block || !dueNow()) return false;

  el.textContent = "";
  const box = document.createElement("div");
  box.className = "review-ask";
  const add = (tag, cls, text) => { if (!text) return null; const n = document.createElement(tag); n.className = cls; n.textContent = text; box.appendChild(n); return n; };
  add("h3", "review-title", block.title);
  add("p", "review-text", block.text);
  add("p", "review-hint", block.hint);
  const row = document.createElement("div");
  row.className = "review-sites";
  for (const s of block.sites) {
    const a = document.createElement("a");
    a.className = linkClass; a.href = s.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = s.name;
    a.dataset.site = s.id;
    a.addEventListener("click", () => { store.set(Date.now()); onEvent("open", { site: s.id }); });
    row.appendChild(a);
  }
  box.appendChild(row);
  const close = document.createElement("button");
  close.type = "button"; close.className = "review-close"; close.textContent = "Not now";
  close.addEventListener("click", () => { el.hidden = true; onEvent("closed", {}); });
  box.appendChild(close);
  el.appendChild(box);
  el.hidden = false;
  store.set(Date.now());               // shown once: the week starts now
  onEvent("shown", { sites: block.sites.length });
  return true;
}
