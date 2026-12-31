// Use the Windows Store directly on Windows; offer a link for the PC on other devices.
// On phones and tablets the Live Sarthi buttons start the free trial in the phone's browser instead,
// with a small "Have a Windows PC?" line that keeps the link box. Buttons marked .phone-alt
// (a second "use on your phone" button) hide on phones, where the main button already says it.
(() => {
  const windows = navigator.userAgentData ? navigator.userAgentData.platform === 'Windows' : /Windows NT/.test(navigator.userAgent);
  if (windows) return;
  const isPhone = (() => {
    const uad = navigator.userAgentData;
    if (uad && (uad.mobile || /^(Android|iOS)$/i.test(uad.platform || ''))) return true;
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
    // iPadOS asks for desktop pages and reports a Mac; its touch screen gives it away.
    return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
  })();
  if (isPhone) {
    document.documentElement.classList.add('is-phone');
    const hide = document.createElement('style');
    hide.textContent = '.is-phone .phone-alt{display:none!important}';
    document.head.append(hide);
  }
  const report = (name, params) => {
    if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    if (typeof window.clarity === 'function') window.clarity('set', name, 'yes');
  };
  const buttons = [...document.querySelectorAll('a[href*="apps.microsoft.com"]')];
  if (!buttons.length) return;
  const modal = document.createElement('dialog');
  modal.className = 'download-dialog';
  modal.setAttribute('aria-labelledby', 'download-dialog-title');
  modal.innerHTML = '<button class="download-close" type="button" aria-label="Close download help">×</button><h2 id="download-dialog-title">Get Live Sarthi on your Windows PC.</h2><p>Live runs on Windows 10/11. Copy the link and open it on your PC to start your free 30-minute trial.</p><button class="copy-live-link" type="button">Copy Live Sarthi link</button><a class="store-anyway" href="https://apps.microsoft.com/detail/9NMKQPSQ1KS8">View the Microsoft Store listing</a>';
  document.body.append(modal);
  modal.querySelector('.download-close').addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => {
    if (event.target === modal) {
      const box = modal.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) modal.close();
    }
  });
  modal.querySelector('.copy-live-link').addEventListener('click', async event => {
    const url = 'https://interviewsarthi.com/live/';
    try {
      await navigator.clipboard.writeText(url);
      event.target.textContent = 'Link copied · open it on your Windows PC';
    } catch {
      const field = document.createElement('input');
      field.value = url;
      field.readOnly = true;
      field.style.cssText = 'width:100%;padding:10px;margin-top:12px;font-size:14px';
      if (!modal.querySelector('input')) { modal.append(field); field.focus(); field.select(); }
    }
  });
  buttons.forEach(button => {
    button.setAttribute('data-gated', '1');
    const inHeader = !!button.closest('header');
    const toPhone = isPhone && /9NMKQPSQ1KS8/i.test(button.getAttribute('href') || '');
    const label = button.querySelector('[data-download-label]');
    if (label) label.textContent = inHeader ? 'Get Live Sarthi' : (toPhone ? 'Try free on this phone' : 'Windows only · get the app link');
    button.addEventListener('click', event => {
      event.preventDefault();
      if (toPhone) {
        report('phone_try_click', { placement: inHeader ? 'nav' : (button.closest('section') ? 'section' : 'page') });
        location.href = '/live/app/#try';
      } else {
        modal.showModal();
      }
    });
    // Under the main Live button on a phone: keep the way to the Windows app.
    if (toPhone && !inHeader && !document.querySelector('.pf-pc')) {
      const host = button.closest('.live-actions') || button;
      const line = document.createElement('p');
      line.className = 'pf-pc';
      line.append('Have a Windows PC? ');
      const send = document.createElement('a');
      send.href = '#';
      send.setAttribute('role', 'button');
      send.textContent = 'Get the app link';
      send.addEventListener('click', event => { event.preventDefault(); modal.showModal(); });
      line.append(send);
      host.after(line);
    }
  });
})();
