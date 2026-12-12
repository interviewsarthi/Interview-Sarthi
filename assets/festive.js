// Dates are midnight in India, including for visitors in other time zones.
(() => {
  const start = Date.parse('2026-12-01T00:00:00+05:30');
  const newYear = Date.parse('2026-12-27T00:00:00+05:30');
  const end = Date.parse('2027-01-04T00:00:00+05:30');
  const preview = location.hostname === '127.0.0.1' && new URLSearchParams(location.search).get('festive');
  let timer, ornament;

  function paint() {
    clearTimeout(timer);
    ornament?.remove();
    const now = Date.now();
    const season = preview || (now < start || now >= end ? 'off' : now < newYear ? 'christmas' : 'newyear');
    if (season !== 'christmas' && season !== 'newyear') return;
    const anchor = document.querySelector('body > main, body > header.hero');
    if (!anchor) return;
    const xmas = season === 'christmas';
    const page = document.body.dataset.home ? 'home' : anchor.matches('.hero') ? 'live' : 'pricing';
    ornament = document.createElement('div');
    ornament.setAttribute('aria-hidden', 'true');
    ornament.style.cssText = 'position:absolute;left:0;right:0;height:0;pointer-events:none;user-select:none;z-index:2';
    const art = ornament.attachShadow({mode:'open'});
    art.innerHTML = `
      <style>
        div{display:flex;align-items:center;justify-content:flex-end;margin:auto;max-width:1260px;padding:0 34px;gap:8px}
        span{font-size:14px;line-height:1.3;font-weight:700;color:${xmas ? '#12634e' : '#5943a8'};padding-top:9px}
        svg{width:92px;height:auto}
        .home svg{width:74px}
        @media(min-width:681px){.home{box-sizing:border-box;padding-right:285px}}
        @media(min-width:681px) and (max-width:860px){.home span{display:none}.home{padding-right:260px}}
        .live{justify-content:center}
        @media(max-width:1100px){div{padding:0 24px}.pricing svg{width:64px}.home svg{width:67px}}
        @media(max-width:760px){.pricing svg{width:42px}.pricing span{font-size:12px;padding-top:3px}}
        @media(max-width:580px){.home span{display:none}.home svg{width:64px}.home{padding:0 13px}}
        @media(max-width:350px){.home svg{width:36px}}
      </style>
      <div class="${page}"><span>${xmas ? 'Merry Christmas' : 'Happy New Year!'}</span>
      <svg viewBox="0 0 96 61" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path fill="#e3a128" d="M8 12q1 6 6 7-5 1-6 7-1-6-6-7 5-1 6-7M70 35q1 5 5 6-4 1-5 6-1-5-5-6 4-1 5-6"/>
        ${xmas ? `
        <path stroke="#c59034" d="M23 0v28M48 0v13M81 0v17"/>
        <path fill="#e7a32b" d="m23 23 3.6 7.2 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z"/>
        <path fill="#ffce64" d="m23 23 3.6 7.2 8 1.2L23 35zM23 35l-7.2 10 1.4-8z"/>
        <rect x="76" y="14" width="10" height="7" rx="2" fill="#c68d2f"/>
        <circle cx="81" cy="30" r="12" fill="#09614e"/>
        <ellipse cx="78" cy="28" rx="8" ry="9" fill="#148567"/>
        <path d="M70 26q11 9 22 0m-22 7q11 9 22 0" stroke="#ffda86" stroke-width="2"/>
        <rect x="42" y="16" width="12" height="8" rx="2" fill="#da9d39"/>
        <path stroke="#b52e3d" stroke-width="3" stroke-linejoin="round" d="M48 16Q29 1 35 13q2 4 13 3 14-14 14-6t-14 6l-10 6m10-6 11 6"/>
        <circle cx="48" cy="40" r="18" fill="#ac213a"/>
        <circle cx="46.5" cy="38" r="16.5" fill="#d93445"/>
        <path d="M35 34q2-5 7-7" stroke="#ff9191" stroke-width="2.5" stroke-linecap="round"/>
        <g stroke="#fff6dd" stroke-width="1.5" stroke-linecap="round">
          ${[0,60,120,180,240,300].map(a => `<path transform="rotate(${a} 48 40)" d="M48 40V29m-3 3 3 3 3-3"/>`).join('')}
        </g>` : `
        <g stroke-linecap="round" stroke-width="2.6">
          ${Array.from({length:12}, (_,i) => `<path transform="rotate(${i*30} 36 32)" stroke="${i%2 ? '#7050bf' : '#dc941d'}" d="M36 22v-10m0-5v-1"/>`).join('')}
          ${Array.from({length:8}, (_,i) => `<path transform="rotate(${i*45} 77 19)" stroke="${i%2 ? '#d54855' : '#2563eb'}" d="M77 13V5"/>`).join('')}
        </g><circle cx="36" cy="32" r="4" fill="#edb140"/>`}
      </svg></div>`;
    anchor.before(ornament);
    if (!preview) timer = setTimeout(paint, Math.min(2147483647, (xmas ? newYear : end) - now));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint, {once:true});
  else paint();
  window.addEventListener('pageshow', e => { if (e.persisted) paint(); });
})();
