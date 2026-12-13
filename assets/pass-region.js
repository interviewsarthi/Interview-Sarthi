/* Match the selected display currency on the Live and Meeting checkout links. */
(() => {
  const root = document.documentElement;
  const links = document.querySelectorAll('.ex-plan a[href^="https://license.interviewsarthi.com/buy?plan="]:not([href*="plan=pack"])');
  function update() {
    const region = root.dataset.region;
    if (region !== 'intl' && region !== 'in') return;
    for (const link of links) {
      const url = new URL(link.href);
      url.searchParams.set('region', region);
      link.href = url.href;
    }
  }
  update();
  new MutationObserver(update).observe(root, { attributes: true, attributeFilter: ['data-region'] });
})();
