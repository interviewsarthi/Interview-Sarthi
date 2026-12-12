// Load asynchronously. Use data-festive="calm" or "off" on body to limit the trim.
(() => {
  if (/^\/live\/app(\/|$)/.test(location.pathname)) return;
  const start = Date.parse('2026-12-01T00:00:00+05:30');
  const newYear = Date.parse('2026-12-27T00:00:00+05:30');
  const end = Date.parse('2027-01-04T00:00:00+05:30');
  const preview = location.hostname === '127.0.0.1' && new URLSearchParams(location.search).get('festive');
  const find = selector => document.querySelector(selector);
  let timer, layer, sizes;
  function paint() {
    clearTimeout(timer);
    sizes?.disconnect();
    layer?.remove();
    layer = sizes = null;
    const now = Date.now();
    const season = preview || (now < start || now >= end ? 'off' : now < newYear ? 'christmas' : 'newyear');
    const mode = document.body.dataset.festive;
    if (mode === 'off' || !['christmas','newyear'].includes(season)) return;
    // Prep switches screens without reloading. Keep the entire Live test flow bare,
    // including a reload before its modules finish initialising.
    if (find('#s-live')) {
      if (find('.ps-livetest,#s-live.on,#s-livetest.on') || find('#s-pass.on #pass-running')?.offsetWidth ||
          new URLSearchParams(location.search).get('from') === 'livesarthi') return;
      try { if (sessionStorage.ps_live_test === '1') return; } catch {}
    }
    const nav = find('body > :is(.site-nav,.top,.nav,.topbar,nav,header:not(.hero)),body>.wrap>header,body>.card');
    if (!nav) return;
    const christmas = season === 'christmas';
    const art = artwork(christmas);
    layer = document.createElement('div');
    layer.setAttribute('aria-hidden','true');
    layer.style.cssText = 'position:absolute;inset:0 0 auto;height:0;pointer-events:none;user-select:none;z-index:3;overflow-x:clip';
    const root = layer.attachShadow({mode:'open'});
    root.innerHTML = art.defs + '<style>svg,div{position:absolute;display:block;pointer-events:none}</style><section></section>';
    const surface = root.querySelector('section');
    const render = () => draw(surface,nav,art,christmas,mode==='calm');
    render();
    document.body.append(layer);
    if (window.ResizeObserver) {
      sizes = new ResizeObserver(render);
      sizes.observe(nav);
      document.querySelectorAll('body,body>main,body>section,body>header,body>nav,.site-nav,.hero-top,.live-visual,.pr-head,.pr-grid,.pack-band,.app-grid,.media-panel,footer,h1,.screen,.appbar .navright,.crumb,.panel-wrap,.product-visual,.hero>.call,.wrap>.card,#pack-card').forEach(el=>sizes.observe(el));
    }
    if (!preview) timer = setTimeout(paint,Math.min(2147483647,(christmas ? newYear : end)-now));
  }
  function init() {
    // Focusing a demo tab can scroll the clipped hero itself, independently of the page.
    find('.hero>.panel-wrap')?.parentElement.addEventListener('scroll',paint,{passive:true});
    if (find('#s-live')) {
      const screens = new MutationObserver(paint);
      if (find('#pass-running')) screens.observe(find('#pass-running'),{attributes:true,attributeFilter:['style']});
      for (const el of document.querySelectorAll('.screen')) screens.observe(el,{attributes:true,attributeFilter:['class']});
    }
    requestAnimationFrame(() => setTimeout(paint, 0));
    new MutationObserver(paint).observe(document.body,{attributes:true,attributeFilter:['data-festive']});
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
  window.addEventListener('pageshow',e=>{ if(e.persisted) paint(); });
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) paint(); });

  // Document coordinates ignore the existing scroll reveals and sticky navigation.
  function box(el) {
    let y=0;
    const x=el.getBoundingClientRect().left;
    for(let e=el;e;e=e.offsetParent){ y+=e.offsetTop+(e.offsetParent?.clientTop||0); }
    return {x,y,w:el.offsetWidth,h:el.offsetHeight,right:x+el.offsetWidth,bottom:y+el.offsetHeight};
  }
  function draw(surface,nav,art,christmas,calm) {
    const {use,hang,garland,gift,scene}=art;
    const w=document.documentElement.clientWidth, top=nav.matches(".card")?0:box(nav).bottom;
    const home=find('body[data-home] .hero-top'), pricing=find('.pr-head'), live=find('header.hero .hvis');
    const standard=home||pricing||live;
    const mobile=w<=680, narrow=w<=940;
    const pieces=[];
    const place=(x,y,content,css='')=>pieces.push(`<div style="left:${Math.round(x)}px;top:${Math.round(y)}px;${css}">${content}</div>`);
    const svg=(x,y,width,height,content,css='')=>place(x,y,`<svg width="${width}" height="${height}">${content}</svg>`,css);
    const symbol=(id,x,y,s,size=60,css='')=>svg(x-size/2,y-size/2,size,size,use(id,size/2,size/2,s),css);
    const trim=(y,h,quiet)=>place(0,y,garland(w,h,quiet));
    const ice=christmas?'flake':'spark';
    const cluster=(x,y,k)=>svg(x,y,Math.ceil(96*k),Math.ceil(106*k),`
      <g transform="scale(${k})">${hang('orb-gold',15,41,.88)}${hang('bauble',48,73,1.75)}${hang('striped',80,45,1.19)}
      ${use('bow',48,46,.52)}${use('spark',19,80,.82)}${use('star',83,80,.71)}</g>`);
    const corner=(b,k=1,id="corner")=>svg(b.right-64*k,b.y-23*k,79*k,64*k,
      `<g transform="translate(${53*k} ${22*k}) scale(${-k} ${k})">${use(id)}</g>`);
    const frost=(b,f=.42)=> {
      const length=Math.min(216,b.w*f);
      if(!christmas) {
        svg(b.x+3,b.y-8,length,18,`<path d="M0 8H${length}" stroke="#eeb340" stroke-width="2"/>${use('spark',21,8,.8)}${use('star',40,8,.67,12)}${use('spark',56,8,.46)}`);
        return;
      }
      svg(b.x+4,b.y-9,length,20,`<g transform="translate(0 9) scale(${length/200} .85)">${use('frost')}</g>`);
    };
    const each=(selector,fn)=>document.querySelectorAll(selector).forEach((el,i)=>{
      if(el.offsetWidth) fn(box(el),i,el);
    });

    if (calm) trim(top,7,true);
    else {
      // First screen. Keep the drawing inside the space beside the actual wrapped lines.
      const height = live ? (mobile?39:45) : pricing ? (mobile?26:36) : home ? (mobile?24:29) : 10;
      if (!standard) {
        // These pages range from a centred article to a two-column product demo.
        // Measure the actual header and first label, including wrapped breadcrumbs.
        const first=[...document.querySelectorAll('.crumb,.hero-tag,.eyebrow,.kicker,.hero .label,.screen.on>.label,.screen.on>:first-child,.live-gift-notice,h1')]
          .find(el=>el.offsetWidth && box(el).y>=top);
        const panel=find('.hero>.panel-wrap');
        const inset=panel?.parentElement.scrollTop || 0;
        const gap=Math.min(first ? box(first).y-top : 10,panel ? box(panel).y-top : Infinity)-inset;
        let edge=top;
        if (top && getComputedStyle(nav).position!=='sticky') {
          const bottom=nav.getBoundingClientRect().bottom;
          const ends=[...nav.querySelectorAll('a,button,img')].filter(e=>e.offsetWidth && !e.closest('.acct-menu'))
            .map(e=>Math.ceil(top+e.getBoundingClientRect().bottom-bottom));
          if(ends.length) edge=Math.max(top-(gap<10?31:12), Math.max(...ends)+3);
        }
        const y=Math.max(edge,Math.min(top,top+gap-38));
        const h=Math.min(36,top+gap-y-2);
        if(h>0) trim(y,h,h<18);
        const col=find('.screen.on,.crumb,.wrap>.card,body>.card,.wrap>main,.wrap>article,.wrap>header');
        const margin=col?Math.min(box(col).x,w-box(col).right):0;
        if(margin>75 && !find('.hero>.call,body>.card')){
          const k=Math.min(1.17,(margin-12)/96);
          cluster((margin-96*k)/2,top,k);
          cluster(w-(margin+96*k)/2,top,k);
          const width=Math.min(360,margin-16), height=Math.min(145,width*.73);
          place(w-(margin+width)/2,top+164,scene(width,height,true));
        }
        const foot=find('footer');
        const limit=Math.min(foot?box(foot).y:document.body.offsetHeight,12000);
        for(let y=top+62,i=0;y<limit-25;y+=177,i++){
          const x=mobile?7:Math.min(13,Math.max(7,margin/2));
          symbol(i%3?ice:'spark',i%2?x:w-x,y,x/17,2*x,'color:#91bada;opacity:.8');
        }
        each('.product-visual,.panel-wrap,.hero>.call',(b,i,el)=>{
          if(el.matches('.panel-wrap')) {
            // On Meeting the demo starts with tabs. Use the space above the text instead.
            if(inset) return;
            const copy=box(find('.hero-copy'));
            const room=Math.min(115,copy.y-top-h-20,copy.w/3);
            if(room>53) place(copy.x+(copy.w-room*3)/2,copy.y-room-10,scene(room*3,room,true));
            b.y-=20;
          }
          const height=Math.min(156,b.y-top-h-5);
          if(!narrow && height>48 && !el.matches('.panel-wrap')) place(b.x+(b.w-height*2.9)/2,b.y-height,scene(height*2.9,height,true));
          if(b.y-top-h<24) return;
          frost(b,.55);
          corner(b,.52);
        });
        each('#pack-card,.screen.on>.card,.wrap>main>.card,.wrap>.card,body>.card,.app-strip,.promo,.box,.price-card,.guide-card,.plans .plan', (b,i,el)=>{
          if(b.y-top<30 && top) return;
          if(el.id==='pack-card'){
            corner(b,.7);
            frost(b,.64);
            return;
          }
          if (el.matches('body>.card') && b.y>110) place(w/2-108,b.y-70,scene(216,72,true));
          if (el.matches('.card,.app-strip,.promo,.price-card,.plan') || i%2===0) frost(b);
          if(el.matches('.card,.promo,.box,.guide-card') && parseFloat(getComputedStyle(el).paddingTop)>=15)
            corner(b,.44,i%2?'berries':'corner');
        });
        each('.wrap h2,article>h2',(b,i,el)=>{
          if(i%2 || el.closest('.card,table,.screen,.box,.promo') || parseFloat(getComputedStyle(el).marginTop)<24) return;
          symbol(christmas?'berries':'star',b.x+18,b.y-15,.42,26);
        });
      }
      if (standard) {
        const hero=box(home||pricing||find('header.hero'));
        const depth=live?440:hero.h;
        place(0,top,'',`width:${w}px;height:${depth}px;background:radial-gradient(ellipse at 96% 0%,${christmas?'#71bcd839':'#8960fd33'},transparent 57%),radial-gradient(ellipse at 0% 0%,#a1bef22b,transparent 46%);`);
        const heading=find('h1');
        const range=document.createRange();
        range.selectNodeContents(heading);
        const lines=Array.from(range.getClientRects()).filter(r=>r.width&&r.height<parseFloat(getComputedStyle(heading).lineHeight)*1.5);
        const clear=Math.max(hero.right,...lines.map(l=>l.right));
        if(home) {
          const offer=box(find('.starting-offer'));
          const right=offer.w ? offer.x-13 : w-4;
          const room=right-Math.max(...lines.map(l=>l.right))-9;
          const floor=box(find('.hero-intro')).y-7;
          // The narrow tip of a tree fits above the wider base and presents.
          let size=Math.min(171,floor-top-height-8);
          while(size>=60 && lines.some(l=>{
            const d=(floor-l.bottom-scrollY)/size;
            const extent=christmas && d>.42 ? .73 : .95;
            return d<1 && l.right+8>right-extent*size;
          })) size-=3;
          if(size>=60 && lines.length) place(right-size*.92,floor-size,scene(size*.92,size));
          if(mobile && lines.length) {
            const label=find('.hero-top .section-label');
            range.selectNodeContents(label);
            const k=Math.min(.8,(w-lines[0].right-8)/97,(w-range.getBoundingClientRect().right-8)/96);
            if(k>.46) cluster(w-Math.ceil(96*k)-3,top,k);
          }
          else if (room>size+91) cluster(right-size-80,top,.82);
          else if(offer.y-top>80) cluster(w-78,top,.74);
          const screen=box(find('.live-screen'));
          const air=screen.y-box(find('.app-card-top')).bottom;
          if(w>1000 && air>63) {
            const h=Math.min(130,air-6);
            place(screen.right-h*3.2,screen.y-h+1,scene(h*3.2,h));
          }
          frost(screen,.84);
          if(narrow) corner(screen,.57);
        }
        if(pricing) {
          const room=w-clear-38;
          if(room>170) {
            const h=Math.min(201,hero.h-46,room*.64);
            const width=Math.min(room,3.1*h);
            place(w-width-34,hero.bottom-h-16,scene(width,h,true));
          } else if (w<681 && lines[0] && lines[0].right<w-62) cluster(w-55,top,.54);
        }
        if(live) {
          const photo=box(live);
          if(!narrow) {
            const h=Math.min(232,photo.y-top-70,photo.w*.34);
            if(h>70) place(photo.x+(photo.w-h*3)/2,photo.y-h,scene(3*h,h,true));
          } else {
            const k=Math.max(0,Math.min(.78,(w-222)/192));
            cluster(1,top,k); cluster(w-Math.ceil(96*k),top,k);
          }
          frost({...photo,y:photo.y-3},.64);
          corner({...photo,y:photo.y-6},.64);
        }
        trim(top,height,false);
        const margin=live?21:mobile?9:narrow?11:18;
        for(let i=0;i<(live?10:4);i++) {
          const y=top+height+44+i*(live?79:48);
          const x=i%2?w-margin:margin;
          symbol(i%3?ice:'spark',x,y,live?.88:mobile?.48:narrow?.58:.82,Math.min(28,margin*2),'color:#8fc2e3;opacity:.84');
        }
      }
      // The card contents and controls stay untouched.
      if (standard) each('.app-card,.price-card,.pr-app,.media-panel,.plans .plan:not(#job-hunt-pack),.refbox,.final,.f.rv,.ssc.rv', (b,i,el)=>{
        if(!el.classList.contains('best')) frost(b);
        if(el.closest('#how')) return;
        corner(b,el.classList.contains('live-lead')?.77:.65, i%3===1?'berries':'corner');
      });
      each('#job-hunt-pack',(b,i,el)=>{
        const inset=el.querySelector('.badge') ? 133 : 2;
        place(b.x+inset,b.y-25,gift(b.w-inset-3));
      });
      each(standard?'body>section,.showcase-section,.plans-section,.faq-section,.pr-faq':'main>section:not(.hero),body>section:not(.hero)', (b,i,el)=>{
        const space=el.classList.contains('pr-faq')?48:parseFloat(getComputedStyle(el).paddingTop);
        if(space<(standard?30:48)) return;
        const h=Math.min(space-4,78);
        const y=el.classList.contains('pr-faq')?b.y-space:b.y;
        const illustrated=h>=50 || !standard;
        if (i%4===2 && illustrated) {
          const k=h/100;
          svg(w/2-92,y,184,h,`<g transform="translate(92 ${h*.9}) scale(${k})">
            ${christmas?use('gifts',-48,-3,1.3)+use('snowman')+use('pine',52,-2,.76):use('burst',-48,-40)+use('clock',20,-40,.88)+use('spark',83,-22)}
          </g>`);
        } else if (i%4===0 && illustrated) {
          place(w/2-h*1.5,y,scene(h*3,h,true));
        } else {
          const k=Math.min(.93,h/63);
          svg(w/2-100,y,200,h,`<g transform="translate(100 ${h*.46}) scale(${k})">
            ${christmas?use('spray',9,0,1.6)+use('spray',-9,0,1.6,180):use('burst',-43,0,.55)+use('burst',43,0,.55)}
            ${use(christmas?'bow':'star',0,-2,1.02)}${use('spark',-79,0)}${use('spark',79,0)}
          </g>`);
        }
      });
      each('body>footer,.wrap>footer',(b,i,el)=>{
        const h=Math.min(home?47:64,b.y,w*.16);
        if(standard) place((w-h*3.5)/2,b.y-h+4,scene(h*3.5,h,true));
        if(parseFloat(getComputedStyle(el).paddingTop)>18) trim(b.y,16,true);
      });
    }
    const html=pieces.join('');
    if(surface.lastDrawing!==html){surface.innerHTML=html;surface.lastDrawing=html;}
  }
  // All artwork is local. One copy of each drawing is shared by the SVG instances.
  function artwork(christmas) {
    const repeat = (n, fn) => Array.from({length:n}, (_,i) => fn(i)).join('');
    const use = (id,x=0,y=0,s=1,r=0) =>
      `<use href="#${id}" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`;
    const gradient = (id,colors,radial=false) => {
      const tag = radial ? 'radialGradient' : 'linearGradient';
      return `<${tag} id="${id}" ${radial ? 'cx=".32" cy=".23" r=".78"' : 'x2="0.2" y2="1"'}>` +
        colors.split(' ').map((c,i,a)=>`<stop offset="${i/(a.length-1)}" stop-color="#${c}"/>`).join('') + `</${tag}>`;
    };
    const ribbon = christmas ? 'ruby' : 'midnight';
    const colors = christmas ? ['red','gold','violet','ice'] : ['gold','violet','ice','gold'];
    const defs = `<svg width="0" height="0" style="position:absolute"><defs>
      ${gradient('gold','fff4b5 ffd565 eca129 b65a09 ffc64a',true)}
      ${gradient('metal','fff7bd ffcd56 e49617 ffec80 b96715')}
      ${gradient('ruby','fb5056 d50d34 ab002b 83092b')}
      ${gradient('midnight','5651ad 282967 161645 363272')}
      ${gradient('red','ff9991 f74344 d5092c 8e0728',true)}
      ${gradient('violet','e1c5ff 9671ff 6242cb 312281',true)}
      ${gradient('ice','e8fdff 62bbff 2764de 143297',true)}
      ${gradient('fir','42b58a 147a5e 075349 073f3a')}
      ${gradient('snow','ffffff f7fdff d7eafa a5c5e5')}
      <radialGradient id="glow"><stop stop-color="#fffbc6"/><stop offset=".35" stop-color="#ffcc53" stop-opacity=".65"/><stop offset="1" stop-color="#ffc554" stop-opacity="0"/></radialGradient>
      <g id="lamp"><circle r="8" fill="url(#glow)"/><circle r="2.2" fill="#ffdc75"/><circle cy="-.4" r="1.55" fill="#ffffec"/></g>
      <path id="spark" fill="url(#metal)" d="M0-11Q1-1 8 0 1 1 0 11-1 1-8 0-1-1 0-11Z"/>
      <g id="star"><path fill="url(#metal)" stroke="#e39b23" stroke-width=".6" d="M0-12 3.4-4 12-3 5.6 2.5 7.5 11 0 6.6-7.5 11-5.6 2.5-12-3-3.4-4Z"/>
        <path fill="#fff3a0" d="M0-12V0L-3.4-4ZM0 0 12-3 5.6 2.5ZM0 0-7.5 11-5.6 2.5Z"/></g>
      <g id="flake" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.6">
        ${repeat(6,i=>`<path transform="rotate(${i*60})" d="M0 0V-12m-3.4 2.6L0-6l3.4-3.4M-2-3l2-1.4L2-3"/>`)}
      </g>
      ${['red','ice','violet','gold'].map(c=>`<g id="orb-${c}">
        <path d="M-2-11q-3-6 2-6t2 6" fill="none" stroke="#b3771b"/>
        <rect x="-4.3" y="-14" width="8.6" height="6" rx="1.4" fill="url(#metal)"/>
        <circle r="12" fill="url(#${c})"/><path d="M-9-5q1-3 5-4" fill="none" stroke="white" stroke-opacity=".78" stroke-linecap="round" stroke-width="1.7"/>
        <path d="M-9 6Q0 15 9 6Q0 16-9 6" fill="#ffebbc"/></g>`).join('')}
      <g id="bauble">${use(christmas?'orb-red':'orb-violet')}<g color="#fff5d9">${use('flake',0,0,.67,12)}</g></g>
      <g id="striped">${use(christmas?'orb-violet':'orb-ice')}<path d="M-11-3Q0 7 11-3M-11 2Q0 12 11 2" fill="none" stroke="#ffe899" stroke-width="1.7"/></g>
      <g id="bow">
        ${[1,-1].map(d=>`<g transform="scale(${d} 1)">
          <path fill="url(#${ribbon})" stroke="#ffbe54" stroke-width=".7" d="M1 2Q12 7 17 23l-7-4-4 6Q7 14-2 4"/>
          <path fill="url(#${ribbon})" stroke="#ffcf63" stroke-width=".9" d="M1-2Q18-21 23-13T25 5Q23 12 2 4Z"/>
          <path d="M3 0Q21-12 25 1T3 2" fill="${christmas?'#810626':'#151444'}"/>
          <path d="M6-4Q19-17 22-12M8 8l4 8" stroke="#ffdb9c" stroke-width="1" opacity=".74" fill="none"/>
        </g>`).join('')}
        <rect x="-5" y="-6" width="10" height="13" rx="4" fill="url(#${ribbon})" stroke="#ffc965"/>
      </g>
      <g id="box">
        <path d="M-15-22H15V0H-15Z" fill="currentColor"/>
        <path d="M6-22H15V0H6Z" fill="#210d4e" opacity=".22"/>
        <path d="M-17-24H17V-17H-17Z" fill="currentColor"/><path d="M-15-17H15V-15H-15Z" opacity=".18"/>
        <path fill="url(#metal)" d="M-5-24H0V0H-5Z"/><path fill="none" stroke="#ffda65" stroke-width="2.2" d="M-2-24Q-17-27-11-31T-2-24Q4-35 7-30T-2-24"/>
      </g>
      <g id="gifts"><g color="#684ac8">${use('box',7,-4,.96)}</g><g color="#e22a43">${use('box',-12,0,.74)}</g><g color="#2784dd">${use('box',21,1,.55)}</g></g>
      <g id="twig">
        <path fill="currentColor" d="M0 0Q8-6 14-8L10-4 23-10 17-4 30-8 22-3 36-3 26 0 36 3 22 2 29 7 15 3 21 9 8 3 10 6Z"/>
        <path stroke="#a4e4ae" opacity=".52" stroke-width=".8" d="M4 0 29-1M10 0 18-6M16 0 24 4" fill="none"/>
      </g>
      <g id="spray">${['#044535','#106852','#299263'].map((c,i)=>`<g color="${c}">${use('twig',0,i-1,1-i*.14,23-i*27)}</g>`).join('')}</g>
      <g id="swag">
        ${christmas ? `<path d="M-2 0H162V11Q80 33-2 11" fill="#085445"/>
        ${repeat(10,i=>`<g transform="translate(${i*16} ${4+Math.round(9*Math.sin(i*.314))}) scale(${i<5 ? 1 : -1} 1)">${use('spray',0,0,.91,i<5?4:-4)}</g>`)}`
        : `<path fill="url(#midnight)" stroke="#f2c257" stroke-width="1.4" d="M0 0H160V7Q80 33 0 7Z"/>
        <path d="M0 5Q80 44 160 5" fill="none" stroke="#dca849" stroke-width="1.5" stroke-dasharray="1 3"/>`}
        <path d="M-1 6Q40 27 80 13Q120 27 161 6" fill="none" stroke="#f4bf52" stroke-width="1.2"/>
        ${repeat(8,i=>use('lamp',10+i*20,[11,16,18,15,15,18,16,11][i],1))}
        ${repeat(3,i=>use('orb-'+colors[i],40+i*40,i===1?13:10,.53,i*21-30))}
        ${use('star',121,16,.56,12)}${use('spark',58,8,.65)}
      </g>
      <g id="corner">
        ${christmas ? `${use('spray',0,0,1.4,-6)}${use('spray',0,0,1.05,74)}${use('spray',-1,0,.93,120)}`
          : `${use('burst',6,4,.53)}${use('star',37,2,.82,15)}${use('spark',8,22,.95)}`}
        ${use('orb-gold',23,3,.58)}${use('lamp',35,-4)}${use('bow',1,1,.83,-23)}
      </g>
      <g id="berries">
        ${christmas ? `${use('spray',0,0,1.3,-8)}${use('spray',-3,0,.94,54)}
          ${use('orb-red',1,8,.62)}${use('orb-red',0,-6,.65)}${use('orb-red',12,0,.68)}${use('lamp',26,3)}`
          : use('burst',8,1,.67)+use('star',35,1,.87,18)+use('spark',-10,15)}
      </g>
      <g id="frost">
        <path fill="url(#snow)" stroke="#c5dff6" stroke-width=".75" d="M0 1Q2-6 15-4T41-5Q58-9 68-5T94-4Q118-12 131-5T176-4Q192-2 200 0Q170 2 148 2Q143 2 142 6Q139 12 137 5T121 2Q104 1 98 4T83 4Q77 2 76 6T71 5Q70 2 61 3T26 3Q21 3 20 8T16 7Q16 3 9 4T0 1Z"/>
      </g>
      <g id="ribbon">
        <path fill="url(#${ribbon})" stroke="#e9aa36" d="M-90-9H-124L-115 1-124 12H-90ZM90-9H124L115 1 124 12H90Z"/>
        <rect x="-102" y="-14" width="204" height="28" rx="8" fill="url(#${ribbon})" stroke="#ffd983" stroke-width="1.7"/>
        ${use('spark',-90,0,.7)}${use('spark',90,0,.7)}
        <text fill="${christmas?'#fffdf3':'#ffe399'}" text-anchor="middle" textLength="158" lengthAdjust="spacingAndGlyphs" y="6.6" font-size="${christmas?21:17.5}" font-style="italic" font-weight="bold" font-family="Georgia,serif">${christmas?'Merry Christmas':'Happy New Year 2027'}</text>
      </g>
      ${christmas ? winter() : midnight()}
    </defs></svg>`;
    function winter() {
      return `<g id="pine">
        <path fill="#93503b" d="M-5 0V-24H5V0Z"/>
        ${repeat(5,i=>`<g transform="translate(0 ${-7-i*18}) scale(${1-i*.14})">
          <path fill="url(#fir)" stroke="#07584a" stroke-linejoin="round" d="M0-62Q14-26 43-9L34-8 40-3Q21 4 10 0L0 5-9 1Q-23 5-42-3L-34-7-45-9Q-19-22 0-62"/>
          <path d="M-43-9Q-19-22 0-62 16-25 42-9L29-12 32-9 18-13 21-9 5-17 7-12-3-18-15-11-13-16-30-9-26-14Z" fill="#369c74"/>
          <path fill="url(#snow)" d="M0-64Q14-33 38-13Q42-7 33-9L18-15Q15-6 7-15L1-22Q-2-13-10-12L-17-16Q-20-10-30-11Q-43-5-39-12Q-15-32 0-64"/>
        </g>`)}
      </g>
      <g id="tree">
        ${use('pine')}
        <path stroke="#efb241" fill="none" stroke-width="1.8" d="M-15-76Q-3-63 20-63M-24-54Q0-39 25-51M-31-30Q-6-15 36-24"/>
        ${[[-11,-73],[15,-64],[-21,-52],[4,-46],[20,-49],[-27,-28],[-4,-21],[24,-22],[2,-84]].map(([x,y],i)=>use('orb-'+colors[i%4],x,y,.43)).join('')}
        ${[[0,-69],[-9,-48],[13,-45],[10,-21],[-17,-24],[31,-23],[-7,-86],[11,-78]].map(([x,y])=>use('lamp',x,y,1.14)).join('')}
        ${use('lamp',0,-109,3)}${use('star',0,-109,1.08)}
      </g>
      <g id="snowman">
        <path d="M-13-30-29-45m4 4v-7m37 18 19-16m-7 6v-7" stroke="#985c42" stroke-width="3" stroke-linecap="round"/>
        <circle cy="-20" r="21" fill="url(#snow)" stroke="#accee2"/>
        <circle cy="-48" r="16" fill="url(#snow)" stroke="#accee2"/>
        <path fill="url(#ruby)" d="M-16-39Q0-33 15-39L16-31Q0-24-17-32ZM6-34Q17-29 10-14L19-11Q27-31 11-35"/>
        <path stroke="#ffd56d" stroke-width="2" d="M-15-36Q2-30 15-36M12-19l8 3" fill="none"/>
        <path d="M-15-52Q-19-75 7-72T20-58L11-62 14-57Z" fill="url(#midnight)"/>
        <path stroke="#9175e4" stroke-width="7" d="M-15-54 14-58" stroke-linecap="round"/>
        <circle cx="21" cy="-59" r="6" fill="url(#snow)"/>
        <path d="M-8-45q5 9 12 2" stroke="#234374" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        <path fill="#ff922b" d="M-4-49-18-46-3-45"/>
        <g fill="#18374a"><circle cx="-9" cy="-49" r="1.7"/><circle cx="2" cy="-50" r="1.7"/><circle cy="-22" r="2"/><circle cy="-13" r="2"/></g>
      </g>
      <g id="cottage">
        <path fill="#99405b" d="M-40 0V-34L-16-58 9-34H42V0Z"/>
        <path fill="#d96755" d="M-40 0V-34L-16-58 8-34V0Z"/>
        <path fill="#4a4a88" d="M-18-58H22L50-30H9Z"/>
        <path fill="#733452" d="M20-51V-69H31V-40Z"/>
        <path fill="none" stroke="url(#snow)" stroke-width="8" stroke-linejoin="round" stroke-linecap="round" d="M-47-30-17-60 11-30H48L21-60H-17M19-68H32"/>
        <path fill="#313465" d="M-23 0V-23Q-16-30-9-23V0Z"/>
        ${[-32,0,18,33].map(x=>`<path fill="#ffe384" stroke="#7c3653" stroke-width="2" d="M${x-5}-23h10v14h-10zM${x}-23v14m-5-7h10"/>${use('lamp',x,-16,1.48)}`).join('')}
        ${use('lamp',-16,-37,1.9)}
      </g>`;
    }
    function midnight() {
      return `<g id="burst">
        ${repeat(12,i=>`<g transform="rotate(${i*30})"><path d="M0-6Q-3-20 0-32M4-10 8-23" stroke="${['#ed9530','#8350dd','#e9496d'][i%3]}" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cy="-37" r="2" fill="#ffc02d"/></g>`)}
        ${use('star',0,0,.77)}
      </g>
      <g id="clock">
        <circle r="52" fill="url(#metal)"/><circle r="46" fill="url(#midnight)"/>
        <circle r="42" fill="none" stroke="#fdd477" stroke-width="1.6" stroke-dasharray="1 3.4"/>
        ${repeat(12,i=>`<path transform="rotate(${i*30})" fill="#ffe298" d="M-1.7-38H1.7L0-31Z"/>`)}
        <path stroke="#fff6ce" stroke-linecap="round" stroke-width="3" fill="none" d="M-4-32 0 0V-24"/>
        <circle r="4" fill="url(#gold)"/>
        <text y="23" text-anchor="middle" font-family="Georgia,serif" font-weight="bold" font-size="18" fill="url(#metal)">2027</text>
        ${use('spark',-36,-36,1.25)}${use('star',37,33,.8)}
      </g>
      <g id="skyline">
        ${[34,49,42,70,35,44,66,96,56,38,69,40,52,35,46].map((h,i)=>`
          <g transform="translate(${i*15-112} ${-h})">
          <path d="M0 ${h}V0H16V${h}M4 1V-4H12V1M7-4V-13H9V-4" fill="url(#midnight)"/>
          <path stroke="#ffd36d" stroke-width="3" stroke-dasharray="3 5" d="M5 5v${h-9}M11 9v${h-10}"/>
          </g>`).join('')}
      </g>`;
    }
    const hang = (id,x,y,scale=1) => `<path d="M${x} 4V${y}" stroke="#be802b" stroke-width="1.3"/>${use(id,x,y,scale)}`;
    function garland(w,h,calm=false) {
      const n = Math.max(2,Math.round(w/148)), sw = w/n;
      return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
        <g transform="scale(${sw/160} ${Math.min(h/31,1.19)})">
          ${repeat(n,i=>use('swag',160*i))}
          ${repeat(n+1,i=>use(christmas?(i%2?'bow':'star'):'star',160*i,11,christmas?.8:1.12))}
        </g>
        ${calm ? '' : use('ribbon',w/2,h*.49,Math.min(1.27,h/30,w/340))}
      </svg>`;
    }
    function scene(width,height,large=false) {
      const s = height/138, w = width/s;
      const wide = w>248;
      const pos = wide ? w*.23 : 0;
      const sparkles = repeat(Math.floor(w/19),i=>use(i%3?'spark':christmas?'flake':'star', 10+(i*67%(w-20))-w/2,-26-i*i*23%98,.25+i%4*.13));
      const landscape = christmas ? `
        ${wide ? use('pine',-w*.38,0,.66)+use('cottage',-w*.2,-1,1.03)+use('pine',-w*.04,1,.42) : ''}
        ${wide&&!large ? use('pine',pos+7,0,.87) : use('tree',pos,0,1.03)}
        ${wide||w>146 ? use('gifts',pos+22,0,.8) : ''}
        ${w>146?use('snowman',pos-53,0,.92):use('gifts',-27,-1,.57)}`
        : `${wide ? use('burst',-w*.27,-94,.94)+use('skyline',-w*.16,0,.7):''}
        ${use('burst',pos+42,-87,.79)}${use('burst',pos-41,-74,.57)}
        ${wide&&!large ? use('burst',pos,-44,1.08) : use('clock',pos,-49,.98)}${use('star',pos-39,-10,1.25,-14)}${use('spark',pos+44,-3)}`;
      return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
        <g transform="translate(${width/2} ${height-4*s}) scale(${s})" color="#92c6ed">
          ${sparkles}
          ${large&&wide?use(christmas?'pine':'burst',w*.39,-7,.65):''}
          <ellipse cy="-1" rx="${w/2}" ry="5" fill="${christmas?'#c5dff4':'#eec660'}"/>
          ${landscape}
        </g>
      </svg>`;
    }
    function gift(w) {
      return `<svg width="${w}" height="58" viewBox="0 0 ${w} 58">
        <rect x="0" y="22" width="${w}" height="9" rx="4" fill="url(#${ribbon})"/>
        <path stroke="#ffd679" d="M2 24H${w-2}M2 29H${w-2}"/>
        ${use('bow',w*.72,24,w>500?1.04:.82)}
        ${use('spark',w*.72-44,19,.8)}${use('spark',w*.72+38,31,.6)}
      </svg>`;
    }
    return {defs,use,hang,garland,scene,gift};
  }
})();
