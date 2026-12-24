(() => {
  'use strict';
  const paths = {
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    play: '<path d="m9 5 10 7-10 7V5Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12a24 24 0 0 0 18 0M10 12h4v3h-4z"/>',
    wave: '<path d="M3 10v4M7.5 6v12M12 3v18M16.5 7v10M21 10v4"/>',
    'eye-off': '<path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.5 5.4A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.8M6.2 6.2A20 20 0 0 0 2 12s4 7 10 7a10 10 0 0 0 5.8-1.8"/>',
    key: '<circle cx="8" cy="8" r="4.5"/><path d="m11.5 11.5 9 9m-3-3 3-3m-6 0 2-2"/>',
  };
  const icon = key => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${paths[key] || paths.arrow}</svg>`;
  function paint(root = document) {
    root.querySelectorAll('[data-icon]:not([data-painted])').forEach(el => {
      el.innerHTML = icon(el.dataset.icon); el.dataset.painted = 'true';
    });
  }
  const products = {
    apply: {
      name: 'Apply Sarthi', eyebrow: 'APPLY SARTHI · FIND & APPLY', title: "Finds jobs that match your CV and applies to them for you, automatically.",
      description: 'A Windows app. Add your CV once, log in to your job sites and press Start applying. It finds matching jobs, applies automatically and records the result.',
      points: ['Works with supported job portals', 'Runs by itself, every day', '20 applications free once, within safe daily limits per site'],
      url: '/apply/', views: [
        {label:'The app dashboard',src:'/assets/apply-app-dashboard.png',alt:'The Apply Sarthi app dashboard with a Start applying button and a checklist',caption:'The Apply Sarthi app on Windows, shown with a made-up account.'}
      ]
    },
    meeting: {
      name: 'Meeting Sarthi', eyebrow: 'MEETING SARTHI · CLIENT MEETINGS', title: "Shows what your client says, suggests answers from your project notes and writes a recap after the call.",
      description: 'Live captions show what the client said, even when the accent is hard to follow. A short reply from your own project shows you what to say.',
      points: ['Stays out of supported screen sharing', 'Never joins the meeting; nobody is invited', 'Captions and recaps free; 30 free minutes of live answers'],
      url: '/meeting/', views: [
        {label:'During a meeting',src:'/assets/meeting-app.png',alt:'Meeting Sarthi showing a client question and a short reply from the user\'s project',caption:'Meeting Sarthi on Windows. Example project and notes.'}
      ]
    },
    prep: {
      name: 'Prep Sarthi', eyebrow: 'PREP SARTHI · MOCK INTERVIEWS', title: "A mock interview that feels like a real interview.",
      description: 'Get feedback on the answers you struggled with, and see a stronger way to answer. Your report also reviews your pace, pauses and filler words.',
      points: ['Questions based on your CV and target role', 'Follow-ups when your answer needs more detail', 'Practise on your phone or computer'],
      url: '/prep/', views: [
        {label:'Feedback report',src:'/assets/prep-report-existing.png',alt:'Existing published Prep Sarthi report with scores, feedback and a stronger answer',caption:'Report published on the existing Prep Sarthi website. Example feedback, not a promised result.'},
        {label:'Interview setup',src:'/assets/prep-app-current.png',alt:'Current Prep Sarthi setup with CV, job description, language and role fields',caption:'Current Prep app setup. Add your CV and target role before a voice mock interview.'}
      ]
    },
    live: {
      name: 'Live Sarthi', eyebrow: 'LIVE SARTHI · INTERVIEW ANSWERS', title: 'What does each person see?',
      description: 'Hidden only from supported screen sharing (showing your screen to others) on Windows 10 version 2004 or later and Windows 11. Test it first. Use it only where allowed.',
      points: ['Answers start in about 1 second; timing varies', 'Based on your CV, with no bot joining the call', 'Supported Windows capture; check your setup first'],
      url:'/live/',views:[
        {label:'Your screen',src:'/assets/shot-you-see.webp',alt:'Existing Live Sarthi website demonstration with answer panel visible on your screen',caption:'Your screen: the Live answer panel is visible. Existing website demonstration.'},
        {label:'Shared screen',src:'/assets/shot-they-see.webp',alt:'Existing Live Sarthi website demonstration of a shared view with no answer panel',caption:'Shared screen: the answer panel is excluded. Requires supported Windows screen capture.'}
      ]
    }
  };
  let active = 'live';
  let activeView = 0;
  const tabs = [...document.querySelectorAll('[data-media-tab]')];
  const panel = document.getElementById('media-panel');
  const picture = document.getElementById('product-screenshot');
  const options = document.getElementById('media-options');
  const dialog = document.getElementById('media-dialog');
  const dialogBody = document.getElementById('dialog-body');
  function showView(index) {
    const product = products[active];
    activeView = product.views[index] ? index : 0;
    const view = product.views[activeView];
    picture.src = view.src; picture.alt = view.alt;
    // Intrinsic ratios differ; retain a natural aspect ratio for every source.
    picture.removeAttribute('width'); picture.removeAttribute('height');
    document.getElementById('media-caption').textContent = view.caption;
    options.querySelectorAll('button').forEach((button, i) => button.setAttribute('aria-pressed', String(i === activeView)));
  }
  function showProduct(key, scroll = false) {
    if (!Object.hasOwn(products, key)) return;
    active = key;
    const product = products[key];
    tabs.forEach(tab => { tab.setAttribute('aria-selected', String(tab.dataset.mediaTab === key)); tab.tabIndex = tab.dataset.mediaTab === key ? 0 : -1; });
    panel.setAttribute('aria-labelledby', 'tab-' + key);
    document.getElementById('media-eyebrow').textContent = product.eyebrow;
    document.getElementById('media-title').textContent = product.title;
    document.getElementById('media-description').textContent = product.description;
    document.getElementById('media-points').replaceChildren(...product.points.map(text => { const li = document.createElement('li'); li.textContent = text; return li; }));
    const link = document.getElementById('media-product-link');
    link.href = product.url; link.dataset.product = key; link.innerHTML = `Explore ${product.name} ${icon('arrow')}`;
    options.replaceChildren(...product.views.map((view, index) => {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = view.label;
      button.setAttribute('aria-pressed', String(index === 0)); button.addEventListener('click', () => showView(index)); return button;
    }));
    showView(0);
    if (scroll) {
      tabs.find(tab => tab.dataset.mediaTab === key).focus({preventScroll:true});
      document.getElementById('see-inside').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  }
  tabs.forEach(tab => {
    tab.addEventListener('click', () => showProduct(tab.dataset.mediaTab));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault(); let index = tabs.indexOf(tab);
      if (event.key === 'Home') index = 0; else if (event.key === 'End') index = tabs.length - 1;
      else index = (index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
      tabs[index].focus(); showProduct(tabs[index].dataset.mediaTab);
    });
  });
  document.querySelectorAll('[data-show-product]').forEach(button => button.addEventListener('click', () => showProduct(button.dataset.showProduct, true)));
  function openVideo() {
    // The recorded 9-minute demo and setup video, through YouTube's privacy-enhanced player.
    // The player loads only here, after the click, so the page itself never calls YouTube.
    document.getElementById('dialog-title').textContent = 'Live Sarthi · Demo and setup video (9 min)';
    const frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/YWPb2htQJlU?autoplay=1&rel=0';
    frame.title = 'Live Sarthi setup and demo video, narrated, with captions';
    frame.width = 1280; frame.height = 720;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    const caption = document.createElement('p');
    caption.append('Setup, every option and a sample interview, in 9 minutes. ');
    const yt = document.createElement('a'); yt.href = 'https://www.youtube.com/watch?v=YWPb2htQJlU'; yt.target = '_blank'; yt.rel = 'noopener'; yt.textContent = 'Watch on YouTube';
    const steps = document.createElement('a'); steps.href = '/live/#walkthrough'; steps.textContent = 'Jump to a step on the Live page';
    caption.append(yt, ' · ', steps);
    dialogBody.replaceChildren(frame,caption); dialog.showModal();
  }
  document.querySelectorAll('[data-open-video]').forEach(button => button.addEventListener('click',openVideo));
  document.getElementById('media-zoom').addEventListener('click', () => {
    const view = products[active].views[activeView];
    document.getElementById('dialog-title').textContent = products[active].name + ' · ' + view.label;
    const image = document.createElement('img'); image.src = view.src; image.alt = view.alt;
    const caption = document.createElement('p'); caption.textContent = view.caption;
    dialogBody.replaceChildren(image,caption); dialog.showModal();
  });
  document.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { dialog.querySelector('video')?.pause(); dialogBody.replaceChildren(); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  const menu = document.getElementById('main-menu'); const toggle = document.querySelector('.nav-toggle');
  function closeMenu() { menu.classList.remove('open'); toggle.setAttribute('aria-expanded','false'); toggle.setAttribute('aria-label','Open menu'); }
  toggle.addEventListener('click', () => {
    const open = !menu.classList.contains('open'); menu.classList.toggle('open',open);
    toggle.setAttribute('aria-expanded',String(open)); toggle.setAttribute('aria-label',open ? 'Close menu' : 'Open menu');
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.classList.contains('open')) { closeMenu(); toggle.focus(); } });
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click',closeMenu));
  document.addEventListener('click', event => { if (!event.target.closest('.site-nav')) closeMenu(); });

  paint(); showProduct('live');
})();
