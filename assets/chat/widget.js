/* Sarthi chat widget: one script for interviewsarthi.com and apply.interviewsarthi.com.
 *
 *   <script src="https://<chat host>/chat/widget.js" data-site="main" defer></script>
 *
 * data-site: "main" (interviewsarthi.com) or "apply" (apply.interviewsarthi.com); guessed from the host if left out.
 * Everything lives in a shadow root, so none of the three design systems can restyle it and it cannot
 * restyle them. Nothing is fetched until the page has loaded, and the chat itself is built on first open.
 * The visitor's chat is kept in localStorage (per site), so it survives moving between pages.
 * window.SarthiChat.open() opens it from any button on the page.
 */
(function () {
  "use strict";

  // ── pure helpers (also exported for the node tests) ─────────────────────
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function safeUrl(u) {
    u = String(u || "").trim();
    if (/^https:\/\/[^\s"'<>]+$/i.test(u) || /^mailto:[^\s"'<>@]+@[^\s"'<>]+$/i.test(u)) return u;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/[^\s"'<>]*$/i.test(u)) return u;
    return "";
  }

  function shortUrl(u) {
    var s = u.replace(/^https?:\/\/(www\.)?/, "").replace(/^mailto:/, "").replace(/\/$/, "");
    return s.length > 42 ? s.slice(0, 40) + "…" : s;
  }

  /* Live Sarthi installs only on Windows: on a phone, tablet or Mac the Store page and the .exe are dead ends
   * (14 Oct 2026: an iPhone visitor tapped the Store link in the chat). The server already leaves them out there;
   * this is the second guard, and it also covers replies saved in this browser before that. Unknown counts as
   * Windows, like the site's own download gate. */
  var INSTALL = /apps\.microsoft\.com|ms-windows-store:|\/releases\/(?:latest\/)?download\/|\.exe(?:[?#]|$)/i;
  function noInstall(ua, platform) {
    if (platform) return /^(Android|iOS|macOS|Chrome OS|Chromium OS|Linux)$/i.test(platform);
    ua = String(ua || "");
    return !/Windows NT/.test(ua) && /Android|iPhone|iPad|iPod|Macintosh|Mac OS X|CrOS|Linux/.test(ua);
  }

  /* A link from this chat to ApplySarthi's home carries a one-time token (?sc=), so the chat there knows what
   * the visitor already said. Only the home page: the bot never links anywhere else on ApplySarthi but /privacy. */
  function carryUrl(url, token, host) {
    if (!token || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return url;
    var m = String(url).match(/^https:\/\/([^\/?#]+)(\/?)(\?[^#]*)?(#.*)?$/);
    if (!m || m[1] !== (host || "apply.interviewsarthi.com")) return url;
    var q = m[3] ? m[3] + "&" : "?";
    return "https://" + m[1] + "/" + q + "sc=" + token + (m[4] || "");
  }

  /* Markdown-lite: **bold**, [text](https://…), bare https links, "- " lists, paragraphs.
   * Everything is escaped first; only links that pass safeUrl become anchors. */
  function fmt(text, opts) {
    var links = [];
    var bare = opts && opts.noInstall;
    var src = String(text || "").replace(/\r/g, "");
    src = src.replace(/\[([^\]\n]{1,120})\]\(([^)\s]+)\)/g, function (m, label, url) {
      var ok = safeUrl(url);
      if (!ok || (bare && INSTALL.test(ok))) return label;
      links.push('<a href="' + esc(ok) + '" target="_blank" rel="noopener">' + esc(label) + "</a>");
      return "\u0000" + (links.length - 1) + "\u0000";
    });
    src = src.replace(/(https:\/\/[^\s<>()\u0000]+[^\s<>().,;:!?'"\u0000])/g, function (url) {
      var ok = safeUrl(url);
      if (bare && ok && INSTALL.test(ok)) return "";
      if (!ok) return url;
      links.push('<a href="' + esc(ok) + '" target="_blank" rel="noopener">' + esc(shortUrl(ok)) + "</a>");
      return "\u0000" + (links.length - 1) + "\u0000";
    });
    var html = esc(src)
      .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\u0000(\d+)\u0000/g, function (m, i) { return links[+i]; });
    var out = [], list = null, para = [];
    function flushPara() { if (para.length) { out.push("<p>" + para.join("<br>") + "</p>"); para = []; } }
    function flushList() { if (list) { out.push("<ul>" + list.join("") + "</ul>"); list = null; } }
    html.split("\n").forEach(function (line) {
      var m = line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
      if (m) { flushPara(); (list = list || []).push("<li>" + m[1] + "</li>"); return; }
      if (!line.trim()) { flushPara(); flushList(); return; }
      flushList(); para.push(line);
    });
    flushPara(); flushList();
    return out.join("");
  }

  function uid() {
    try { if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, ""); } catch (e) { /* old browser */ }
    var s = "";
    for (var i = 0; i < 32; i++) s += Math.floor(Math.random() * 16).toString(16);
    return s;
  }

  if (typeof document === "undefined") {           // node --test
    if (typeof module === "object") module.exports = { esc: esc, fmt: fmt, safeUrl: safeUrl, shortUrl: shortUrl, uid: uid,
                                                        noInstall: noInstall, carryUrl: carryUrl };
    return;
  }
  if (window.SarthiChat) return;

  // ── setup ───────────────────────────────────────────────────────────────
  var script = document.currentScript || document.querySelector('script[src*="/chat/widget.js"]');
  var BASE = script ? new URL(script.src, location.href).origin : location.origin;
  // This file may also be served from another origin: data-api is where the chat answers, data-assets where its
  // pictures are. Unset, both are this file's own origin.
  var API = (script && script.getAttribute("data-api")) || BASE;
  var ASSETS = (script && script.getAttribute("data-assets")) || BASE + "/chat/static";
  var HELLO_WAIT_MS = 5000;                         // no greeting by then: the built-in one
  var SITE = (script && script.getAttribute("data-site")) || (/^apply\./.test(location.hostname) ? "apply" : "main");
  var STRIP = (script && script.getAttribute("data-strip")) || "";
  var KEY = "sarthi-chat:v1:" + SITE;               // one chat per website, even where two share an origin
  var FRESH_AFTER = 12 * 3600 * 1000;               // a new chat after 12 quiet hours
  var COLORS = { live: "#7251bf", prep: "#245adc", apply: "#06725d" };

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; }
  }
  function save() {
    try {
      state.messages = state.messages.slice(-40);
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) { /* private mode: the chat still works for this page */ }
  }
  var state = load();
  state.visitor = state.visitor || uid();
  if (!state.conversation || !state.last || Date.now() - state.last > FRESH_AFTER) {
    state.conversation = uid(); state.messages = []; state.open = false;
  }
  state.messages = state.messages || [];
  var NO_INSTALL = noInstall(navigator.userAgent, navigator.userAgentData && navigator.userAgentData.platform);
  var APPLY_HOST = "apply.interviewsarthi.com";

  /* On ApplySarthi: the token a link from the main site's chat carried. Read now and taken out of the address bar,
   * so a reload or a shared link never carries it again; claimed once the page has loaded (start). */
  var carryToken = "";
  if (SITE === "apply") {
    try {
      var sp = new URLSearchParams(location.search), tk = sp.get("sc") || "";
      if (sp.has("sc")) {
        sp.delete("sc");
        history.replaceState(history.state, "", location.pathname + (sp.toString() ? "?" + sp : "") + location.hash);
      }
      if (/^[A-Za-z0-9_-]{16,64}$/.test(tk)) carryToken = tk;
    } catch (e) { /* old browser: no carry */ }
  }

  function path() {
    var p = location.pathname;
    if (STRIP && p.indexOf(STRIP) === 0) p = p.slice(STRIP.length) || "/";
    return p;
  }
  function pageUrl() { return location.origin + path(); }
  function region() {
    try { var r = localStorage.getItem("sarthi-region"); if (r === "in" || r === "intl") return r; } catch (e) { /* */ }
    try {
      var z = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (z) return z === "Asia/Kolkata" || z === "Asia/Calcutta" ? "in" : "intl";
    } catch (e) { /* */ }
    return "";
  }
  function track(name, params) {
    try { if (typeof window.gtag === "function") window.gtag("event", name, Object.assign({ chat_site: SITE }, params || {})); }
    catch (e) { /* analytics must never break the chat */ }
  }
  function api(path, body) {
    return fetch(API + "/chat/api/" + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "omit"
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok && !d.reply) { var err = new Error("HTTP " + r.status); err.data = d; err.status = r.status; throw err; }
        return d;
      });
    });
  }
  function ev(kind, detail) {
    api("event", { visitor: state.visitor, conversation: state.conversation, kind: kind, detail: detail || "" })
      .catch(function () { /* best effort */ });
  }

  // ── styles ──────────────────────────────────────────────────────────────
  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box}[hidden]{display:none!important}",
    ".w{--ink:#142b43;--muted:#53657a;--line:#dbe4ec;--paper:#f7fafc;--blue:#235ee8;--blue-soft:#edf2ff;--ok:#06725d;",
    "font:15px/1.5 'DM Sans',Inter,system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}",
    "button,input,textarea{font:inherit;color:inherit}",
    "button{cursor:pointer;-webkit-tap-highlight-color:transparent}",
    "a{color:var(--blue)}",
    ":focus-visible{outline:3px solid #2683df;outline-offset:2px}",
    /* launcher */
    ".launch{position:fixed;right:18px;bottom:var(--b,18px);z-index:2147483000;display:flex;align-items:center;gap:10px;max-width:calc(100vw - 36px)}",
    ".fab{height:56px;border-radius:18px;border:1px solid #28445e;padding:8px 17px 8px 8px;background:var(--ink);color:#fff;display:flex;align-items:center;gap:10px;flex-shrink:0;",
    "box-shadow:0 8px 28px rgba(20,43,67,.2);transition:transform .18s ease,box-shadow .18s ease;position:relative;font-size:14px;font-weight:650}",
    ".fab:hover{transform:translateY(-2px) scale(1.03);box-shadow:0 14px 36px rgba(20,43,67,.34)}",
    ".fab img{width:38px;height:38px;border-radius:12px;display:block;background:#edf2ff}",
    ".badge{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;border-radius:10px;background:#e11d48;color:#fff;",
    "font-size:12px;font-weight:700;display:none;align-items:center;justify-content:center;padding:0 5px;border:2px solid #fff}",
    ".badge.on{display:flex}",
    ".teaser{max-width:240px;min-width:0;background:#fff;border:1px solid var(--line);border-radius:14px 14px 4px 14px;padding:10px 30px 10px 13px;",
    "box-shadow:0 10px 30px rgba(20,43,67,.18);font-size:14px;font-weight:500;cursor:pointer;position:relative;",
    "animation:pop .25s ease both}",
    ".teaser .x{position:absolute;top:4px;right:4px;border:0;background:none;width:24px;height:24px;border-radius:50%;",
    "color:var(--muted);font-size:16px;line-height:1}",
    ".teaser .x:hover{background:var(--paper)}",
    "@keyframes pop{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}",
    /* panel */
    ".panel{position:fixed;right:20px;bottom:20px;z-index:2147483001;width:420px;max-width:calc(100vw - 40px);",
    "height:min(740px,calc(100vh - 40px));height:min(740px,calc(100dvh - 40px));min-height:0;",
    "background:#fff;border:1px solid var(--line);border-radius:22px;box-shadow:0 24px 80px rgba(20,43,67,.2),0 4px 16px rgba(20,43,67,.06);display:none;",
    "flex-direction:column;overflow:hidden;animation:pop .2s ease both}",
    ".panel.open{display:flex}",
    ".head{display:flex;align-items:center;gap:10px;padding:16px;border-bottom:1px solid var(--line);background:#fff;flex-shrink:0}",
    ".head img{width:42px;height:42px;border-radius:14px;border:1px solid var(--line);background:#edf2ff}",
    ".head b{display:block;font-size:17px;letter-spacing:-.4px;line-height:1.4}",
    ".head small{display:block;font-size:11px;color:var(--muted)}",
    ".head .sp{flex:1}",
    ".hb{border:1px solid transparent;background:transparent;color:var(--muted);width:40px;height:40px;flex-shrink:0;border-radius:11px;display:grid;place-items:center}",
    ".hb:hover{background:var(--paper);border-color:var(--line);color:var(--ink)}.hb:disabled{opacity:.35;cursor:wait}",
    ".hb svg{width:17px;height:17px;stroke:currentColor;stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}",
    ".log{flex:1;min-height:0;overflow-y:auto;padding:20px 18px 8px;background:var(--paper);overscroll-behavior:contain;scrollbar-width:thin;",
    "display:flex;flex-direction:column}",
    ".log>:first-child{margin-top:0}",
    ".row{display:flex;gap:8px;margin:0 0 10px;align-items:flex-end}",
    ".row.me{justify-content:flex-end}",
    ".row .av{width:28px;height:28px;border-radius:50%;flex:0 0 28px;background:#eaf1ff}",
    ".row.bot{align-items:flex-start}",
    ".row.bot+.row.bot .av{visibility:hidden}",
    ".bub{max-width:86%;padding:12px 14px;border-radius:15px;font-size:14px;line-height:1.65;word-wrap:break-word;overflow-wrap:anywhere}",
    ".bot .bub{background:#fff;border:1px solid var(--line);border-bottom-left-radius:5px}",
    ".me .bub{background:var(--ink);color:#fff;border-bottom-right-radius:5px;white-space:pre-wrap}",
    ".bub p{margin:0 0 6px}.bub p:last-child{margin:0}",
    ".bub ul{margin:4px 0 6px;padding-left:19px}.bub li{margin:2px 0}",
    ".bub a{font-weight:600;text-decoration:underline;text-underline-offset:2px}",
    ".err .bub{border-color:#fecaca;background:#fff7f7}",
    ".retry{margin-top:6px;border:1px solid var(--line);background:#fff;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:600}",
    ".typing{display:inline-flex;gap:4px;padding:13px 14px}",
    ".typing i{width:7px;height:7px;border-radius:50%;background:#94a3b8;animation:blink 1.2s infinite both}",
    ".typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}",
    "@keyframes blink{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}",
    ".chips{display:flex;flex-wrap:wrap;gap:7px;padding:10px 18px 12px;background:var(--paper);max-height:116px;overflow:auto;flex-shrink:0;scrollbar-width:thin}",
    ".chips:empty{display:none}",
    ".chip{border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:9px;padding:9px 11px;font-size:12px;min-height:36px;",
    "font-weight:600;line-height:1.25;text-align:left;transition:background .15s,border-color .15s}",
    ".chip:hover{background:var(--blue-soft);border-color:var(--blue)}",
    ".compose{display:flex;gap:8px;align-items:flex-end;margin:0 14px 10px;padding:5px;border:1px solid var(--line);border-radius:14px;background:#fff;flex-shrink:0;transition:border-color .15s,box-shadow .15s}",
    ".compose:focus-within{border-color:var(--blue);box-shadow:0 0 0 3px #235ee810}",
    ".compose textarea{flex:1;min-width:0;resize:none;border:0;border-radius:9px;padding:10px 9px;font-size:15px;",
    "line-height:1.4;max-height:110px;min-height:42px;outline:none;background:#fff}",
    ".compose textarea:focus{outline:none}",
    ".send{width:40px;height:40px;border-radius:10px;border:0;background:var(--blue);color:#fff;display:grid;place-items:center;flex:0 0 40px}",
    ".send:disabled{opacity:.45;cursor:default}",
    ".send svg{width:19px;height:19px;fill:currentColor}",
    ".foot{font-size:10px;color:var(--muted);text-align:center;padding:0 20px 12px;background:#fff;line-height:1.6;flex-shrink:0}",
    ".foot a{color:var(--muted);font-weight:600}",
    /* A first-visit guide that disappears as soon as the conversation starts. */
    ".welcome-kicker{font-size:10px;letter-spacing:1.5px;font-weight:700;color:var(--blue);margin:0 0 8px;text-transform:uppercase}",
    ".welcome h2{font-size:27px;line-height:1.16;letter-spacing:-1px;font-weight:650;margin:0 0 12px}",
    ".welcome h2 span{color:var(--blue)}",
    ".intro .row.bot .av{display:none}.intro .row.bot .bub{max-width:100%;border:0;padding:0;background:none;color:var(--muted);font-size:13px;line-height:1.6}",
    ".log.intro{display:block}.intro .chips{padding:14px 0 4px;max-height:none;overflow:visible}",
    ".paths{display:grid;gap:8px;margin:10px 0 4px}.path{display:flex;align-items:center;gap:11px;width:100%;border:1px solid var(--line);border-radius:12px;background:#fff;padding:11px 12px;text-align:left;transition:border-color .15s,transform .15s}",
    ".path:hover{border-color:var(--accent);transform:translateX(2px)}.path-mark{display:grid;place-items:center;width:36px;height:36px;flex-shrink:0;border-radius:10px;background:var(--tint);color:var(--accent)}",
    ".path svg{width:19px;height:19px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}",
    ".path-copy{flex:1}.path b{display:block;font-size:13px;font-weight:650}.path small{display:block;font-size:11px;color:var(--muted);margin-top:1px}.path-arrow{color:var(--muted);font-size:18px}",
    ".support{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 18px;background:#fff;border-top:1px solid var(--line);font-size:11px;color:var(--muted);flex-shrink:0;min-height:38px}",
    ".support a{color:var(--ink);font-weight:600;text-decoration:none;padding:4px 0}.support a:hover{text-decoration:underline}.support .wa:empty{display:none}",
    /* cards */
    ".card{margin:2px 0 12px 36px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:12px 13px;font-size:14px}",
    ".card h4{margin:0 0 3px;font-size:14.5px;line-height:1.35}",
    ".card p.sub{margin:0 0 10px;color:var(--muted);font-size:12.5px;line-height:1.4}",
    ".opts{display:grid;grid-template-columns:1fr 1fr;gap:6px}",
    ".opt{display:flex;align-items:center;gap:7px;border:1px solid var(--line);background:#fff;border-radius:10px;padding:7px 9px;",
    "font-size:13px;font-weight:500;text-align:left;min-height:38px}",
    ".opt:hover{border-color:var(--blue)}",
    ".opt.sel{border-color:var(--blue);background:var(--blue-soft)}",
    ".opt svg{width:17px;height:17px;flex:0 0 17px;stroke:currentColor;stroke-width:1.7;fill:none;stroke-linecap:round;stroke-linejoin:round}",
    ".stars{display:flex;gap:2px;margin:2px 0 8px}",
    ".star{border:0;background:none;padding:2px;font-size:27px;line-height:1;color:#cbd5e1;transition:transform .1s}",
    ".star.on{color:#f59e0b}.star:hover{transform:scale(1.12)}",
    ".card input[type=text],.card input[type=email],.card textarea{width:100%;border:1px solid var(--line);border-radius:10px;",
    "padding:8px 10px;font-size:14px;margin:0 0 7px;background:#fff;outline:none}",
    ".card textarea{resize:vertical;min-height:62px}",
    ".card input:focus,.card textarea:focus{border-color:var(--blue)}",
    ".card label.ck{display:flex;gap:7px;align-items:flex-start;font-size:12.5px;color:var(--muted);margin:2px 0 9px}",
    ".card label.ck input{margin-top:2px}",
    ".card .lbl{display:block;font-size:12px;font-weight:600;color:var(--muted);margin:2px 0 3px}",
    ".acts{display:flex;gap:8px;align-items:center;flex-wrap:wrap}",
    ".pri{border:0;background:var(--blue);color:#fff;border-radius:10px;padding:8px 14px;font-weight:600;font-size:14px}",
    ".pri:disabled{opacity:.5;cursor:default}",
    ".lnk{border:0;background:none;color:var(--muted);font-size:13px;padding:6px 4px;text-decoration:underline}",
    ".seg{display:flex;gap:6px;margin:0 0 8px;flex-wrap:wrap}",
    ".seg button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:5px 11px;font-size:13px;font-weight:600}",
    ".seg button.sel{border-color:var(--c,var(--blue));color:var(--c,var(--blue));background:var(--blue-soft)}",
    ".done{color:var(--ok);font-weight:600;font-size:13.5px}",
    ".card.cta{background:none;border:0;padding:0;margin:-2px 0 12px 36px}",
    ".ctab{display:inline-flex;align-items:center;gap:8px;background:var(--c,#235ee8);color:#fff!important;",
    "text-decoration:none!important;font-weight:700;font-size:14.5px;padding:10px 16px;border-radius:12px;",
    "box-shadow:0 6px 16px rgba(20,43,67,.18);transition:transform .15s ease,filter .15s ease}",
    ".ctab:hover{transform:translateY(-1px);filter:brightness(1.08)}",
    "button.ctab{border:0;font-family:inherit;cursor:pointer}",
    ".pcnote{margin:8px 0 0;font-size:13px;line-height:1.45;color:var(--muted);max-width:280px}",
    ".ctab svg{width:16px;height:16px;stroke:currentColor;stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round}",
    ".formerr{color:#b91c1c;font-size:12.5px;margin:0 0 6px}",
    ".thumbs{display:flex;gap:8px}",
    ".thumbs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:6px 14px;font-size:14px;font-weight:600}",
    ".thumbs button:hover{border-color:var(--blue)}",
    ".jl{display:flex;flex-direction:column;gap:6px}",
    ".jl a{display:flex;justify-content:space-between;gap:8px;border:1px solid var(--line);border-radius:10px;padding:8px 11px;",
    "text-decoration:none;color:var(--ink);font-weight:600;font-size:13.5px}",
    ".jl a:hover{border-color:#06725d;color:#06725d}",
    /* phones: the chat takes the whole screen */
    "@media (max-width:560px){",
    ".panel{inset:0;max-width:none;width:100%;height:100%;height:100dvh;border-radius:0;border:0;bottom:0;right:0}",
    ".head{padding-top:max(12px,env(safe-area-inset-top))}.foot{padding-bottom:max(10px,env(safe-area-inset-bottom))}",
    ".launch{right:14px;max-width:calc(100vw - 28px);bottom:max(var(--b,14px),env(safe-area-inset-bottom))}.fab{height:52px;padding-right:13px}.fab img{width:34px;height:34px}",
    ".teaser{max-width:200px;font-size:13.5px}",
    ".compose textarea,.card input[type=text],.card input[type=email],.card textarea{font-size:16px}",
    ".opt,.pri,.lnk,.seg button,.star,.thumbs button,.retry{min-height:44px}.star{min-width:42px}.chip{min-height:40px}",
    ".bub{max-width:86%}",
    "}",
    "@media (max-height:600px){.head{padding-top:8px;padding-bottom:8px}.chips{max-height:88px}.welcome h2{font-size:23px}}",
    "@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}",
    "@media print{.launch,.panel{display:none!important}}"
  ].join("");

  var ICONS = {
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".6"/>',
    youtube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="M10 9.2v5.6l4.8-2.8z"/>',
    google: '<circle cx="11" cy="11" r="6.5"/><path d="M20.5 20.5l-4.9-4.9"/>',
    chatgpt: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/>',
    friend: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><circle cx="17" cy="9" r="2.4"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3.5"/><path d="M8 10.5v6M8 7.6v.1M12 16.5v-3.4c0-1.6 1-2.6 2.3-2.6s2.2.9 2.2 2.6v3.4M12 10.5v6"/>',
    other: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>'
  };
  var TINT = { instagram: "#D6336C", youtube: "#E02424", google: "#2F6FEB", chatgpt: "#0E9F6E", friend: "#7C3AED",
    linkedin: "#0A66C2", other: "#64748B" };
  var SOURCES = [["instagram", "Instagram"], ["youtube", "YouTube"], ["google", "Google search"],
    ["chatgpt", "ChatGPT or other AI"], ["friend", "Friend or colleague"], ["linkedin", "LinkedIn"], ["other", "Somewhere else"]];
  var PRODUCTS = [["live", "Live Sarthi"], ["prep", "Prep Sarthi"], ["apply", "Apply Sarthi"]];

  function icon(name) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + name + "</svg>";
  }
  var I_CLOSE = icon('<path d="M6 6l12 12M18 6L6 18"/>');
  var I_NEW = icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>');
  var I_SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.4 20.4l17.5-7.5a1 1 0 0 0 0-1.8L3.4 3.6a.9.9 0 0 0-1.3 1L4 11l9 1-9 1-1.9 6.4a.9.9 0 0 0 1.3 1z"/></svg>';

  // ── DOM ─────────────────────────────────────────────────────────────────
  var host, root, w, launch, fab, badge, teaserEl, panel, logEl, chipsEl, input, sendBtn, hello = null;
  var busy = false, built = false, unread = 0;
  var pageOverflow = null;

  function fitViewport() {
    if (!panel) return;
    var mobile = window.innerWidth <= 560, opened = panel.classList.contains("open");
    panel.setAttribute("aria-modal", mobile ? "true" : "false");
    var viewport = window.visualViewport;
    // Mobile browsers resize their visual viewport when the keyboard opens.
    panel.style.height = mobile && viewport && viewport.scale === 1 ? viewport.height + "px" : "";
    panel.style.top = mobile && viewport && viewport.scale === 1 ? viewport.offsetTop + "px" : "";
    if (mobile && opened && pageOverflow === null) {
      pageOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    } else if ((!mobile || !opened) && pageOverflow !== null) {
      document.body.style.overflow = pageOverflow; pageOverflow = null;
    }
  }

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  function mount() {
    host = document.createElement("div");
    host.id = "sarthi-chat";
    host.style.cssText = "position:static!important";
    document.body.appendChild(host);
    root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
    var style = el("style"); style.textContent = CSS; root.appendChild(style);
    w = el("div", "w"); root.appendChild(w);

    launch = el("div", "launch");
    fab = el("button", "fab");
    fab.type = "button";
    fab.setAttribute("aria-label", "Ask Sarthi — chat with our assistant");
    fab.setAttribute("aria-expanded", "false");
    fab.innerHTML = '<img alt="" src="' + ASSETS + '/avatar-192.webp" width="38" height="38"><span>Ask Sarthi</span>';
    badge = el("span", "badge"); badge.setAttribute("aria-hidden", "true"); fab.appendChild(badge);
    fab.addEventListener("click", function () { toggle(); });
    launch.appendChild(fab);
    w.appendChild(launch);
    placeAroundWhatsApp();
    // Reopen on the next page only where it does not cover the page (a laptop); a phone starts closed.
    if (state.open && window.innerWidth > 900) open(true);
    else if (state.open) { state.open = false; save(); }
  }

  /* The site already has a floating WhatsApp button (assets/wa.js) in the same corner. The chat sits above it. */
  function placeAroundWhatsApp() {
    var tries = 0;
    (function check() {
      var wa = document.querySelector(".wa-fab");
      if (wa) {
        var h = wa.getBoundingClientRect().height || 48;
        var gap = (window.innerWidth <= 600 ? 14 : 18) + h + 12;
        w.style.setProperty("--b", gap + "px");
        w.style.setProperty("--pb", (gap + 78) + "px");
        return;
      }
      if (++tries < 8) setTimeout(check, 500);
    })();
  }
  function hideWhatsApp(hide) {
    var wa = document.querySelector(".wa-fab");
    if (wa) wa.style.visibility = hide ? "hidden" : "";   // the chat has its own "Talk to a person" link
  }

  function build() {
    if (built) return;
    built = true;
    panel = el("div", "panel");
    panel.id = "sarthi-chat-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Chat with Sarthi");
    fab.setAttribute("aria-controls", panel.id);
    panel.innerHTML =
      '<div class="head"><img alt="" src="' + ASSETS + '/avatar-96.webp" width="40" height="40">' +
      '<div><b>Ask Sarthi</b><small>Your AI guide to InterviewSarthi</small></div><span class="sp"></span>' +
      '<button class="hb" type="button" data-a="new" aria-label="Start a new chat" title="New chat">' + I_NEW + "</button>" +
      '<button class="hb" type="button" data-a="close" aria-label="Close chat" title="Close">' + I_CLOSE + "</button></div>" +
      '<div class="log" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions" tabindex="0"></div>' +
      '<div class="chips"></div>' +
      '<div class="support"><span>Questions? Start here.</span><span class="wa"></span></div>' +
      '<form class="compose"><textarea rows="1" maxlength="800" placeholder="Ask Sarthi a question…" aria-label="Your message"></textarea>' +
      '<button class="send" type="submit" aria-label="Send" disabled>' + I_SEND + "</button></form>" +
      "<div class=\"foot\">AI can make mistakes. Chats are saved.<br>Don't share keys, passwords or card details.</div>";
    w.appendChild(panel);
    logEl = panel.querySelector(".log");
    chipsEl = panel.querySelector(".chips");
    input = panel.querySelector("textarea");
    sendBtn = panel.querySelector(".send");
    panel.querySelector('[data-a="close"]').addEventListener("click", function () { close(); });
    panel.querySelector('[data-a="new"]').addEventListener("click", restart);
    panel.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); send(input.value); });
    input.addEventListener("input", function () {
      sendBtn.disabled = busy || !input.value.trim();
      input.style.height = "auto";
      input.style.height = Math.min(110, input.scrollHeight + 2) + "px";
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
    });
    panel.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      // The full-screen phone dialog must keep keyboard focus on visible controls.
      if (e.key === "Tab" && window.innerWidth <= 560) {
        var stops = Array.from(panel.querySelectorAll('button:not(:disabled),a[href],input,textarea,[tabindex="0"]'))
          .filter(function (node) { return node.getClientRects().length > 0; });
        var first = stops[0], last = stops[stops.length - 1];
        if (e.shiftKey && root.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && root.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    logEl.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a");
      if (a) {
        var where = a.href.replace(/([?&])sc=[^&#]*&?/, "$1").replace(/[?&](#|$)/, "$1");   // the token stays out
        ev("link_click", where); track("chat_link_click", { link_url: where });
      }
    });
    renderAll();
    window.addEventListener("resize", fitViewport);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", fitViewport);
      window.visualViewport.addEventListener("scroll", fitViewport);
    }
  }

  function setWhatsApp() {
    if (!panel || !hello || !hello.whatsapp) return;
    var url = safeUrl(hello.whatsapp);
    if (!url) return;
    var span = panel.querySelector(".support .wa");
    span.innerHTML = ' <a href="' + esc(url) + '" target="_blank" rel="noopener">Talk to a person <span aria-hidden="true">↗</span></a>';
    span.querySelector("a").addEventListener("click", function () { ev("whatsapp_click", "footer"); });
  }

  // ── rendering ───────────────────────────────────────────────────────────
  function scroll() { if (logEl) logEl.scrollTop = logEl.scrollHeight; }

  function welcome() {
    var intro = el("div", "welcome",
      '<p class="welcome-kicker">A little guidance. A next step.</p>' +
      '<h2>Your next step,<br><span>made simpler.</span></h2>');
    logEl.appendChild(intro);
  }

  function productPaths() {
    // Explain the product names without hard-coding prices or changing backend greetings.
    var items = [
      ["apply", "Find the right jobs", "Apply Sarthi · Jobs & applications", "How does ApplySarthi work?", "#eaf7f1", '<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 7V4h6v3M4 12a19 19 0 0 0 16 0M10 13h4"/>'],
      ["prep", "Practise for an interview", "Prep Sarthi · Practice & feedback", "How does Prep Sarthi work?", "#edf2ff", '<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>'],
      ["live", "Get help during a call", "Live Sarthi · Answers on Windows", "How does Live Sarthi work?", "#f2edfc", '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M7 11h2l2-4 2 7 2-3h2"/>']
    ];
    var current = SITE === "apply" || path().indexOf("/apply/") === 0 ? "apply" :
      /^\/(prep|mock)\//.test(path()) ? "prep" : path().indexOf("/live/") === 0 ? "live" : "";
    if (current) items.sort(function (a, b) { return (b[0] === current) - (a[0] === current); });
    var paths = el("div", "paths");
    paths.setAttribute("role", "group"); paths.setAttribute("aria-label", "Explore our three apps");
    items.forEach(function (item) {
      var button = el("button", "path"); button.type = "button";
      button.style.setProperty("--accent", COLORS[item[0]]); button.style.setProperty("--tint", item[4]);
      button.innerHTML = '<span class="path-mark">' + icon(item[5]) + '</span><span class="path-copy"><b>' +
        esc(item[1]) + '</b><small>' + esc(item[2]) + '</small></span><span class="path-arrow" aria-hidden="true">›</span>';
      button.addEventListener("click", function () { ev("chip", item[3]); send(item[3]); });
      paths.appendChild(button);
    });
    logEl.appendChild(paths);
  }

  function renderMessage(m, i) {
    if (m.role === "user") {
      var r = el("div", "row me"); var b = el("div", "bub"); b.textContent = m.text; r.appendChild(b);
      logEl.appendChild(r);
      return;
    }
    var row = el("div", "row bot" + (m.error ? " err" : ""));
    row.innerHTML = '<img class="av" alt="" src="' + ASSETS + '/avatar-96.webp" width="28" height="28">';
    var bub = el("div", "bub", fmt(m.text, { noInstall: NO_INSTALL }));
    if (m.carry) bub.querySelectorAll("a[href]").forEach(function (a) {
      a.href = carryUrl(a.getAttribute("href"), m.carry, APPLY_HOST);
    });
    if (m.error && m.retry) {
      var rb = el("button", "retry", "Try again"); rb.type = "button";
      rb.addEventListener("click", function () {
        state.messages.splice(i, 1); save(); renderAll(); send(m.retry, true);
      });
      bub.appendChild(rb);
    }
    row.appendChild(bub);
    logEl.appendChild(row);
    (m.cards || []).forEach(function (c, j) { logEl.appendChild(renderCard(c, i, j)); });
  }

  function renderAll() {
    if (!logEl) return;
    logEl.innerHTML = "";
    var initial = state.messages.length === 1 && state.messages[0].role === "bot" && !state.messages[0].cards;
    logEl.classList.toggle("intro", initial);
    if (initial) welcome();
    state.messages.forEach(renderMessage);
    // Support pages keep their task-specific quick replies instead of a product menu.
    if (initial && !/^\/(help|refunds|thanks)\.html/.test(path()) && !(SITE === "apply" && path().indexOf("/jobs/") === 0)) productPaths();
    var last = state.messages[state.messages.length - 1];
    renderChips(last && last.role === "bot" ? last.chips || [] : []);
    // Let the welcome choices and suggestions scroll together, especially on small phones.
    if (initial) logEl.appendChild(chipsEl);
    else panel.insertBefore(chipsEl, panel.querySelector(".support"));
    if (initial) logEl.scrollTop = 0; else scroll();
  }

  function renderChips(chips) {
    chipsEl.innerHTML = "";
    (chips || []).slice(0, 3).forEach(function (c) {
      var b = el("button", "chip"); b.type = "button"; b.textContent = c;
      b.addEventListener("click", function () { ev("chip", c); send(c); });
      chipsEl.appendChild(b);
    });
  }

  function typing(on) {
    var t = logEl.querySelector(".typing-row");
    if (on && !t) {
      t = el("div", "row bot typing-row");
      t.innerHTML = '<img class="av" alt="" src="' + ASSETS + '/avatar-96.webp" width="28" height="28">' +
        '<div class="bub typing" aria-label="Sarthi is typing"><i></i><i></i><i></i></div>';
      logEl.appendChild(t); scroll();
    } else if (!on && t) t.remove();
  }

  function addBot(text, extra) {
    var m = Object.assign({ role: "bot", text: text }, extra || {});
    (m.cards || []).forEach(function (c) { c.id = c.id || uid(); });
    state.messages.push(m); state.last = Date.now(); save();
    renderMessage(m, state.messages.length - 1);
    renderChips(m.chips || []);
    scroll();
    if (!state.open) { unread++; badge.textContent = unread; badge.classList.add("on"); }
    return m;
  }

  // ── cards (small forms under a reply) ───────────────────────────────────
  function cardDone(id, note) {
    state.messages.forEach(function (m) {
      (m.cards || []).forEach(function (c) { if (c.id === id) c.done = note || "Thanks!"; });
    });
    save();
  }

  function renderCard(c, i, j) {
    var box = el("div", "card");
    box.setAttribute("data-card", c.type);
    if (c.done) { box.innerHTML = '<span class="done">✓ ' + esc(c.done) + "</span>"; return box; }
    var base = { visitor: state.visitor, conversation: state.conversation };
    function finish(note, botLine) {
      cardDone(c.id, note);
      box.innerHTML = '<span class="done">✓ ' + esc(note) + "</span>";
      if (botLine) addBot(botLine);
    }
    function skip(note) {
      return function () { finish(note || "Skipped"); ev("card_skip", c.type); };
    }

    if (c.type === "heard_from") {
      box.innerHTML = "<h4>Quick question 🙂 Where did you first hear about Interview Sarthi?</h4>" +
        '<p class="sub">It helps us know where to share more. One tap.</p><div class="opts"></div>' +
        '<div class="more" hidden><input type="text" maxlength="200" placeholder="Where? (optional)" aria-label="Where did you hear about us">' +
        '<div class="acts"><button class="pri" type="button">Send</button></div></div>' +
        '<div class="acts"><button class="lnk" type="button" data-skip>Skip</button></div>';
      var opts = box.querySelector(".opts");
      SOURCES.forEach(function (s) {
        var b = el("button", "opt");
        b.type = "button";
        b.innerHTML = '<span style="color:' + TINT[s[0]] + '">' + icon(ICONS[s[0]]) + "</span>" + esc(s[1]);
        b.addEventListener("click", function () {
          if (s[0] === "other") {
            box.querySelectorAll(".opt").forEach(function (o) { o.classList.remove("sel"); });
            b.classList.add("sel");
            box.querySelector(".more").hidden = false;
            box.querySelector(".more input").focus();
            return;
          }
          submitHeard(s[0], "");
        });
        opts.appendChild(b);
      });
      box.querySelector(".more .pri").addEventListener("click", function () {
        submitHeard("other", box.querySelector(".more input").value);
      });
      box.querySelector("[data-skip]").addEventListener("click", function () {
        api("heard", Object.assign({ source: "skip" }, base)).catch(function () {});
        finish("Skipped");
      });
      function submitHeard(source, detail) {
        box.querySelectorAll("button").forEach(function (b) { b.disabled = true; });
        api("heard", Object.assign({ source: source, detail: detail || "" }, base)).then(function () {
          track("chat_heard_from", { source: source });
          finish("Thanks for telling us!");
        }).catch(function () { finish("Thanks!"); });
      }
      return box;
    }

    if (c.type === "review") {
      var product = c.product || "";
      box.innerHTML = "<h4>Would you share a quick review? ⭐</h4>" +
        '<p class="sub">Two lines are plenty. It helps other job seekers decide.</p>' +
        '<div class="seg" role="group" aria-label="Which app"></div>' +
        '<div class="stars" role="radiogroup" aria-label="Your rating"></div>' +
        '<textarea maxlength="1000" placeholder="What did you like? What could be better?" aria-label="Your review"></textarea>' +
        '<input type="text" maxlength="40" placeholder="Your first name (optional)" aria-label="Your first name">' +
        '<label class="ck"><input type="checkbox"> You may show this review on the website with my first name</label>' +
        '<p class="formerr" hidden></p>' +
        '<div class="acts"><button class="pri" type="button" disabled>Send review</button>' +
        '<button class="lnk" type="button" data-skip>Not now</button></div>';
      var seg = box.querySelector(".seg");
      PRODUCTS.forEach(function (p) {
        var b = el("button", p[0] === product ? "sel" : "");
        b.type = "button"; b.textContent = p[1]; b.style.setProperty("--c", COLORS[p[0]]);
        b.setAttribute("aria-pressed", p[0] === product ? "true" : "false");
        b.addEventListener("click", function () {
          product = p[0];
          seg.querySelectorAll("button").forEach(function (x) { x.classList.remove("sel"); x.setAttribute("aria-pressed", "false"); });
          b.classList.add("sel"); b.setAttribute("aria-pressed", "true");
        });
        seg.appendChild(b);
      });
      var stars = 0, starsEl = box.querySelector(".stars"), sendR = box.querySelector(".pri");
      for (var k = 1; k <= 5; k++) (function (n) {
        var s = el("button", "star", "★");
        s.type = "button"; s.setAttribute("role", "radio"); s.setAttribute("aria-label", n + " star" + (n > 1 ? "s" : ""));
        s.setAttribute("aria-checked", "false");
        s.addEventListener("click", function () {
          stars = n; sendR.disabled = false;
          starsEl.querySelectorAll(".star").forEach(function (x, idx) {
            x.classList.toggle("on", idx < n); x.setAttribute("aria-checked", idx === n - 1 ? "true" : "false");
          });
        });
        starsEl.appendChild(s);
      })(k);
      sendR.addEventListener("click", function () {
        var errEl = box.querySelector(".formerr");
        if (!stars) { errEl.textContent = "Tap the stars to rate."; errEl.hidden = false; return; }
        sendR.disabled = true;
        api("review", Object.assign({
          product: product, stars: stars, text: box.querySelector("textarea").value,
          name: box.querySelector('input[type="text"]').value, consent: box.querySelector('input[type="checkbox"]').checked,
          page: pageUrl()
        }, base)).then(function () {
          track("chat_review", { stars: stars, product: product });
          finish("Review sent. Thank you!", stars >= 4 ? "Thank you so much 🙏 That really helps!" :
            "Thank you for being honest 🙏 We'll work on it.");
        }).catch(function () { sendR.disabled = false; errEl.textContent = "Couldn't send. Try again?"; errEl.hidden = false; });
      });
      box.querySelector("[data-skip]").addEventListener("click", skip("Maybe later"));
      return box;
    }

    if (c.type === "rating") {
      box.innerHTML = "<h4>Was this chat helpful?</h4>" +
        '<div class="thumbs"><button type="button" data-v="1">👍 Yes</button><button type="button" data-v="0">👎 Not really</button></div>' +
        '<div class="more" hidden><textarea maxlength="500" placeholder="What could I do better? (optional)" aria-label="What could be better"></textarea>' +
        '<div class="acts"><button class="pri" type="button">Send</button></div></div>';
      box.querySelectorAll(".thumbs button").forEach(function (b) {
        b.addEventListener("click", function () {
          if (b.getAttribute("data-v") === "1") {
            api("rating", Object.assign({ helpful: true }, base)).catch(function () {});
            track("chat_rating", { helpful: 1 });
            finish("Glad it helped!");
          } else {
            box.querySelector(".thumbs").hidden = true;
            box.querySelector(".more").hidden = false;
            box.querySelector(".more textarea").focus();
          }
        });
      });
      box.querySelector(".more .pri").addEventListener("click", function () {
        api("rating", Object.assign({ helpful: false, comment: box.querySelector(".more textarea").value }, base))
          .catch(function () {});
        track("chat_rating", { helpful: 0 });
        finish("Thanks, noted. We'll improve.");
      });
      return box;
    }

    if (c.type === "to_pc") return pcCard(box, c);

    if (c.type === "cta") {
      var href = safeUrl(c.url);
      if (!href || (NO_INSTALL && INSTALL.test(href))) return box;
      href = carryUrl(href, (state.messages[i] || {}).carry, APPLY_HOST);
      box.className = "card cta";
      var b = el("a", "ctab", esc(c.label) + icon('<path d="M5 12h14M13 6l6 6-6 6"/>'));
      b.href = href; b.target = "_blank"; b.rel = "noopener";
      b.style.setProperty("--c", COLORS[c.product] || "#235ee8");
      box.appendChild(b);
      return box;
    }

    if (c.type === "links") {
      var list = el("div", "jl");
      (c.items || []).forEach(function (it) {
        var u = safeUrl(it.url);
        if (!u) return;
        var a = el("a", "", esc(it.label) + '<span aria-hidden="true">→</span>');
        a.href = u; a.target = "_blank"; a.rel = "noopener";
        list.appendChild(a);
      });
      box.appendChild(list);
      return box;
    }

    if (c.type === "handoff") {
      var lastUser = "";
      for (var x = state.messages.length - 1; x >= 0; x--) if (state.messages[x].role === "user") { lastUser = state.messages[x].text; break; }
      box.innerHTML = "<h4>Send this to the team</h4>" +
        '<p class="sub">A person will check it and reply by email. I can\'t see orders or keys myself.</p>' +
        '<label class="lbl">Your email (the one you paid with)</label>' +
        '<input type="email" maxlength="254" autocomplete="email" placeholder="you@example.com" aria-label="Your email">' +
        '<label class="lbl">Order ID (optional, from your payment email)</label>' +
        '<input type="text" maxlength="64" placeholder="e.g. IS_…" aria-label="Order ID">' +
        '<label class="lbl">What happened?</label>' +
        '<textarea maxlength="1000" aria-label="What happened"></textarea>' +
        '<p class="formerr" hidden></p>' +
        '<div class="acts"><button class="pri" type="button">Send to the team</button>' +
        (hello && hello.whatsapp ? '<a class="lnk" target="_blank" rel="noopener" href="' + esc(hello.whatsapp) + '">or WhatsApp us</a>' : "") +
        "</div>";
      box.querySelector("textarea").value = lastUser;
      var waA = box.querySelector("a.lnk");
      if (waA) waA.addEventListener("click", function () { ev("whatsapp_click", "handoff"); });
      var sendH = box.querySelector(".pri");
      sendH.addEventListener("click", function () {
        var email = box.querySelector('input[type="email"]').value.trim();
        var errEl = box.querySelector(".formerr");
        if (!/^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$/.test(email)) {
          errEl.textContent = "Please enter the email you used, so the team can reply."; errEl.hidden = false; return;
        }
        var order = box.querySelector('input[type="text"]').value.trim();
        if (order && !/^[A-Za-z0-9_\-#. ]{1,64}$/.test(order)) {
          errEl.textContent = "The order ID has unusual characters. Copy it from the payment email, or leave it empty.";
          errEl.hidden = false; return;
        }
        sendH.disabled = true; errEl.hidden = true;
        api("handoff", Object.assign({
          kind: c.kind || "question", email: email, order_id: order,
          message: box.querySelector("textarea").value, page: pageUrl()
        }, base)).then(function () {
          track("chat_handoff", { kind: c.kind || "question" });
          finish("Sent to the team", "Done ✅ I've passed it on. The team will reply to " + email +
            " by email. Anything else I can help with meanwhile?");
        }).catch(function (e) {
          sendH.disabled = false;
          errEl.textContent = e && e.status === 422 ? "Please check the email and order ID." : "Couldn't send. Please try again, or email the team.";
          errEl.hidden = false;
        });
      });
      return box;
    }
    return box;
  }

  /* "Send this to my PC": Live Sarthi on a phone, tablet or Mac. Shares (or copies) the same link and words as the
   * /live/ page's own phone sheet (assets/platform.js), tagged utm_content=chat, with a friend's invite code if
   * this browser has one, so the checkout on the PC still knows the friend. */
  function pcLink(url) {
    var code = "";
    try {
      var saved = JSON.parse(localStorage.getItem("sarthi_ref") || "null");
      code = (new URLSearchParams(location.search).get("ref") || (saved && saved.code) || "").toUpperCase().replace(/[\s-]/g, "");
    } catch (e) { /* */ }
    return /^[A-HJ-NP-Z2-9]{7}$/.test(code) ? url + "&ref=" + code : url;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, fail) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { if (document.execCommand("copy")) ok(); else fail(); } catch (e) { fail(e); }
      document.body.removeChild(ta);
    });
  }

  function pcCard(box, c) {
    var url = safeUrl(c.url);
    if (!url) return box;
    box.className = "card cta";
    var b = el("button", "ctab", esc(c.label) +
      icon('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'));
    b.type = "button";
    b.style.setProperty("--c", COLORS.live);
    var note = el("p", "pcnote"); note.hidden = true;
    b.addEventListener("click", function () {
      var link = pcLink(url);
      var text = "Interview Sarthi: real-time interview help on your Windows PC. Install from here: " + link;
      function sent(method, msg) {
        ev("to_pc", method);
        track("mobile_link_sent", { method: method, placement: "chat" });
        note.textContent = msg; note.hidden = false;
      }
      if (typeof navigator.share === "function") {
        navigator.share({ title: "Interview Sarthi", text: text, url: link })
          .then(function () { sent("share", "Sent ✓ Open it on your Windows PC or laptop."); })
          .catch(function () { /* they closed the share sheet */ });
      } else {
        copyText(text).then(function () {
          sent("copy", "Link copied ✓ Send it to yourself (WhatsApp or email) and open it on your Windows PC.");
        }, function () { note.textContent = link; note.hidden = false; });
      }
    });
    box.appendChild(b); box.appendChild(note);
    return box;
  }

  // ── conversation ────────────────────────────────────────────────────────
  function greet() {
    if (state.messages.length) return;
    var g = hello || { text: "Hi, I'm Sarthi 👋 How can I help you today?", chips: [] };
    state.messages.push({ role: "bot", text: g.text, chips: g.chips || [] });
    state.last = Date.now(); save();
    renderAll();
  }

  function send(text, isRetry) {
    text = String(text || "").trim();
    if (!text || busy) return;
    busy = true;
    panel.querySelector('[data-a="new"]').disabled = true;
    logEl.classList.remove("intro");
    logEl.querySelectorAll(".welcome,.paths").forEach(function (node) { node.remove(); });
    panel.insertBefore(chipsEl, panel.querySelector(".support"));
    if (!isRetry) {
      state.messages.push({ role: "user", text: text });
      state.last = Date.now(); save();
      renderMessage(state.messages[state.messages.length - 1], state.messages.length - 1);
    }
    input.value = ""; input.style.height = ""; sendBtn.disabled = true;
    renderChips([]);
    if (window.innerWidth > 560) input.focus({ preventScroll: true });
    else if (root.activeElement !== input) logEl.focus({ preventScroll: true });
    scroll();
    var shownAt = Date.now();
    setTimeout(function () { if (busy) typing(true); }, 250);
    track("chat_message", { page_path: path() });
    api("message", {
      visitor: state.visitor, conversation: state.conversation, text: text, site: SITE,
      page_url: pageUrl(), page_title: document.title.slice(0, 300), region: region()
    }).then(function (d) {
      var wait = Math.max(0, 450 - (Date.now() - shownAt));       // never a reply that lands before the dots
      setTimeout(function () {
        typing(false); busy = false; sendBtn.disabled = !input.value.trim();
        panel.querySelector('[data-a="new"]').disabled = false;
        addBot(d.reply || "…", { chips: d.chips || [], cards: d.cards || [], carry: d.carry || "" });
        (d.cards || []).forEach(function (c) { ev("card_shown", c.type); });
      }, wait);
    }).catch(function () {
      typing(false); busy = false; sendBtn.disabled = !input.value.trim();
      panel.querySelector('[data-a="new"]').disabled = false;
      addBot("I couldn't reach the server. Please check your connection and try again.", { error: true, retry: text });
    });
  }

  function restart() {
    if (busy) return;
    state.conversation = uid(); state.messages = []; save();
    ev("reset", "");
    greet();
    input.focus();
  }

  function open(silent) {
    build();
    state.open = true; save();
    panel.classList.add("open");
    fitViewport();
    launch.style.display = "none";                   // the open chat sits where the buttons were
    fab.setAttribute("aria-expanded", "true");
    unread = 0; badge.classList.remove("on");
    if (teaserEl) { teaserEl.remove(); teaserEl = null; }
    hideWhatsApp(true);
    var go = function () {
      if (!state.open) return;
      greet(); setWhatsApp();
      if (!logEl.classList.contains("intro")) scroll();
      // Leave the phone keyboard closed until the visitor chooses to type.
      if (window.innerWidth > 560) input.focus({ preventScroll: true });
      else panel.querySelector('[data-a="close"]').focus({ preventScroll: true });
    };
    if (hello) go(); else loadHello().then(go, go);
    if (!silent) { ev("open", path()); track("chat_open", { page_path: path() }); }
  }

  function close() {
    if (!panel) return;
    state.open = false; save();
    panel.classList.remove("open");
    fitViewport();
    launch.style.display = "";
    fab.setAttribute("aria-expanded", "false");
    hideWhatsApp(false);
    fab.focus();
    ev("close", "");
  }

  function toggle() { if (panel && panel.classList.contains("open")) close(); else open(); }

  var helloPromise = null;
  function loadHello() {
    helloPromise = helloPromise || Promise.race([
      api("hello?site=" + SITE + "&path=" + encodeURIComponent(path()) + "&visitor=" + encodeURIComponent(state.visitor)),
      new Promise(function (_, no) { setTimeout(function () { no(new Error("hello timed out")); }, HELLO_WAIT_MS); })
    ]).then(function (d) {
      hello = d; setWhatsApp(); return d;
    });
    return helloPromise;
  }

  function maybeTeaser() {
    if (!hello || !hello.teaser || state.open || state.messages.length > 1) return;
    var seen = 0;
    try { seen = +sessionStorage.getItem("sarthi-chat-teaser") || 0; } catch (e) { /* */ }
    if (seen) return;
    setTimeout(function () {
      if (state.open || teaserEl) return;
      try { sessionStorage.setItem("sarthi-chat-teaser", "1"); } catch (e) { /* */ }
      teaserEl = el("div", "teaser");
      teaserEl.setAttribute("role", "button");
      teaserEl.tabIndex = 0;
      teaserEl.innerHTML = esc(hello.teaser) + '<button class="x" type="button" aria-label="Dismiss">×</button>';
      teaserEl.addEventListener("click", function (e) {
        if (e.target.closest(".x")) { e.stopPropagation(); teaserEl.remove(); teaserEl = null; return; }
        ev("teaser_click", ""); open();
      });
      teaserEl.addEventListener("keydown", function (e) { if (e.key === "Enter") open(); });
      launch.insertBefore(teaserEl, launch.firstChild);   // the hint stays hidden while the teaser shows
      ev("teaser_shown", path());
    }, Math.max(3, hello.teaser_delay || 15) * 1000);
  }

  function start() {
    if (carryToken) {
      api("carry", { visitor: state.visitor, conversation: state.conversation, token: carryToken })
        .catch(function () { /* best effort: the chat works without it */ });
    }
    mount();
    loadHello().then(function (d) {
      if (d.hidden) { host.remove(); delete window.SarthiChat; return; }   // a page on the owner's hide list
      if (!d.enabled && !d.dev) { host.remove(); return; }       // no model configured: stay out of the way
      maybeTeaser();
    }).catch(function () { /* the button still opens a chat that explains the problem */ });
  }

  window.SarthiChat = { open: function () { open(); }, close: close, restart: function () { build(); restart(); } };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);
})();
