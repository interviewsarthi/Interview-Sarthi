// From 1 January 2027, India time: Live 2-Day Pass ₹199 (was ₹149), Live month ₹399 (was ₹299), Job Hunt Pack ₹499 (was
// ₹399), Meeting month ₹399 (was ₹299). The checkout changes at
// that minute by itself; this keeps an open or cached page in step. data-2027 is the new text, data-until-2027 goes away.
(() => {
  'use strict';
  const AT = Date.parse('2027-01-01T00:00:00+05:30');
  function change() {
    document.querySelectorAll('[data-2027]').forEach(el => {
      const now = el.getAttribute('data-2027'), was = el.getAttribute('data-in');
      if (was === null) { el.innerHTML = now; return; }          // the ₹/$ switch has not read this text yet
      const rupees = el.innerHTML === was;
      el.setAttribute('data-in', now);
      if (rupees) el.innerHTML = now;
    });
    document.querySelectorAll('[data-until-2027]').forEach(el => { el.hidden = true; });
  }
  const wait = AT - Date.now();
  if (wait <= 0) change();
  else if (wait < 2 ** 31) setTimeout(change, wait);             // a page left open over midnight
})();
