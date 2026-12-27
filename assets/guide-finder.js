/* Search the links already on this page. No requests, storage or tracking. */
(function () {
  'use strict';
  var box = document.querySelector('[data-guide-finder]');
  if (!box) return;
  var input = box.querySelector('input');
  var output = box.querySelector('[role="status"]');
  var results = box.querySelector('[data-results]');
  var reset = box.querySelector('button');
  var seen = new Set();
  var normalize = function (s) { return s.normalize('NFKC').toLocaleLowerCase().replace(/[-_/]+/g, ' ').replace(/\s+/g, ' ').trim(); };
  var items = Array.from(document.querySelectorAll(box.dataset.source)).filter(function (a) {
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || seen.has(url.pathname)) return false;
    seen.add(url.pathname);
    return true;
  }).map(function (a) {
    var heading = a.querySelector('h2,h3,strong');
    return { href: a.href, label: (heading || a).textContent.trim(), text: normalize(a.textContent + ' ' + new URL(a.href).pathname) };
  });
  if (!items.length) return;
  function update() {
    var terms = normalize(input.value).split(' ').filter(Boolean);
    results.replaceChildren();
    results.hidden = terms.length === 0;
    reset.hidden = terms.length === 0;
    if (!terms.length) { output.textContent = box.dataset.idle; return; }
    var matches = items.filter(function (item) { return terms.every(function (word) { return item.text.includes(word); }); });
    output.textContent = matches.length ? box.dataset.count.replace('{n}', String(matches.length)) : box.dataset.empty;
    matches.forEach(function (item) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = item.href;
      a.textContent = item.label;
      li.append(a);
      results.append(li);
    });
  }
  input.addEventListener('input', update);
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { input.value = ''; update(); } });
  reset.addEventListener('click', function () { input.value = ''; update(); input.focus(); });
  box.hidden = false;
  update();
})();
