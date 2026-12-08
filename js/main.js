/* Crumble pitch: site animations */
(function () {
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  const D = window.CRUMBLE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const mobile = () => window.matchMedia('(max-width:900px)').matches;

  /* ---------- smooth scroll ---------- */
  const lenis = new Lenis({ lerp: 0.09 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();

  /* ---------- nav hide on scroll ---------- */
  const nav = $('.nav');
  lenis.on('scroll', ({ scroll, direction }) => nav.classList.toggle('hide', direction === 1 && scroll > 400));

  /* ---------- page flaps (box folds shut) ---------- */
  const flaps = {
    close() {
      return gsap.timeline()
        .set('#flaps', { pointerEvents: 'auto' })
        .to('.flap', { scaleX: 1, duration: .55, ease: 'power3.inOut' })
        .fromTo('.flap-badge', { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: .5, ease: 'back.out(2.2)' }, '-=.15')
        .to('.flap-badge', { rotation: 10, duration: .12, yoyo: true, repeat: 3, ease: 'sine.inOut' });
    },
    open() {
      return gsap.timeline()
        .to('.flap-badge', { scale: 0, duration: .3, ease: 'back.in(2)' })
        .to('.flap', { scaleX: 0, duration: .6, ease: 'power3.inOut' }, '-=.05')
        .set('#flaps', { pointerEvents: 'none' });
    },
  };
  function scrollWithFlaps(target, after) {
    flaps.close().add(() => {
      lenis.scrollTo(target, { immediate: true, force: true, offset: target === '#top' ? 0 : -10 });
      ScrollTrigger.refresh();
      after && after();
      flaps.open();
    });
  }
  $$('a[data-scroll]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    const href = a.getAttribute('href');
    const size = a.dataset.size;
    scrollWithFlaps(href, size ? () => window.Builder && window.Builder.setSize(+size) : null);
  }));
  $$('a[data-transition]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    sessionStorage.setItem('crumble_flap', '1');
    flaps.close().add(() => { location.href = a.href; }, '+=.1');
  }));

  window.Site = { lenis, flaps, scrollWithFlaps };

  /* ---------- loader: bitten cookie + counter ---------- */
  function runLoader() {
    const fromFlap = sessionStorage.getItem('crumble_flap');
    sessionStorage.removeItem('crumble_flap');
    if (fromFlap) {
      $('#loader').remove();
      gsap.set('.flap', { scaleX: 1 }); gsap.set('.flap-badge', { scale: 1 });
      document.body.classList.remove('is-loading');
      lenis.start();
      flaps.open(); intro();
      return;
    }
    const num = $('#loadNum'), status = $('#loadStatus'), bites = $('#bites'), crumbs = $('.loader-crumbs');
    const words = ['Preheating the oven', 'Folding in the chocolate', 'Baking big cookies', 'Packing the blue box', 'Out for delivery'];
    const biteAt = [18, 41, 63, 84];
    const angles = [-40, 160, 60, 250];
    let b = 0;
    const p = { v: 0 };
    const tl = gsap.timeline();
    tl.from('.loader-cookie', { scale: .6, rotation: -60, opacity: 0, duration: .8, ease: 'back.out(1.6)' })
      .from('.loader-logo', { y: -30, opacity: 0, duration: .6 }, '<.1')
      .to(p, {
        v: 100, duration: 2.6, ease: 'power1.inOut',
        onUpdate() {
          const v = Math.round(p.v);
          num.textContent = String(v).padStart(2, '0');
          status.textContent = words[Math.min(words.length - 1, Math.floor(v / 21))];
          if (b < biteAt.length && v >= biteAt[b]) { bite(angles[b]); b++; }
        },
      }, '-=.2')
      .to('.loader-cookie', { scale: .2, rotation: 200, duration: .6, ease: 'back.in(1.6)' }, '+=.15')
      .to(['.loader-logo', '.loader-count', '.loader-status'], { opacity: 0, duration: .3 }, '<')
      .to('.loader-wipe', { scale: Math.hypot(innerWidth, innerHeight) / 10 * 1.1, duration: .7, ease: 'power3.in' }, '-=.3')
      .add(bubbleOut);

    function bite(deg) {
      const a = deg * Math.PI / 180, R = 196;
      const cx = 200 + Math.cos(a) * R, cy = 200 + Math.sin(a) * R;
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', 0);
      bites.appendChild(c);
      gsap.to(c, { attr: { r: 46 + Math.random() * 14 }, duration: .22, ease: 'back.out(3)' });
      gsap.fromTo('.loader-cookie', { rotation: '+=0' }, { rotation: '+=6', duration: .08, yoyo: true, repeat: 1 });
      const box = crumbs.getBoundingClientRect();
      for (let i = 0; i < 9; i++) {
        const el = document.createElement('i');
        el.style.left = (cx / 400 * box.width) + 'px'; el.style.top = (cy / 400 * box.height) + 'px';
        el.style.background = ['#b07a3c', '#8a5525', '#d9a866', '#4b2a12'][i % 4];
        crumbs.appendChild(el);
        gsap.to(el, {
          x: Math.cos(a) * (40 + Math.random() * 90) + (Math.random() - .5) * 60,
          y: Math.sin(a) * (40 + Math.random() * 60) + 80 + Math.random() * 120,
          rotation: Math.random() * 360, opacity: 0, duration: .9 + Math.random() * .5, ease: 'power2.out',
          onComplete: () => el.remove(),
        });
      }
    }
    function bubbleOut() {
      const L = $('#loader');
      L.style.background = 'transparent';
      $$('.loader-cookie,.loader-logo,.loader-count,.loader-status,.loader-wipe', L).forEach(e => e.remove());
      const cols = mobile() ? 4 : 8, rows = mobile() ? 7 : 5;
      const cw = innerWidth / cols, ch = innerHeight / rows, d = Math.hypot(cw, ch) * 1.25;
      const bubbles = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const el = document.createElement('div');
        Object.assign(el.style, { position: 'absolute', width: d + 'px', height: d + 'px', borderRadius: '50%', background: 'var(--blue)',
          left: (c * cw + cw / 2 - d / 2) + 'px', top: (r * ch + ch / 2 - d / 2) + 'px' });
        L.appendChild(el); bubbles.push(el);
      }
      document.body.classList.remove('is-loading');
      intro(.35);
      gsap.to(bubbles, { scale: 0, duration: .7, ease: 'power3.in', stagger: { amount: .55, from: [0.5, 1], grid: [rows, cols] },
        onComplete: () => { L.remove(); lenis.start(); } });
    }
  }

  /* ---------- hero intro ---------- */
  function intro(delay = 0) {
    const tl = gsap.timeline({ delay });
    tl.from('.hero-title .line>span', { yPercent: 110, duration: 1, ease: 'expo.out', stagger: .12 })
      .from('.hero .pill', { y: 20, opacity: 0, duration: .6 }, '<.1')
      .to('.hero .reveal-up', { y: 0, opacity: 1, duration: .8, ease: 'power3.out', stagger: .1 }, '<.3')
      .from('.hero-plate', { yPercent: 40, opacity: 0, duration: 1.1, ease: 'expo.out' }, 0)
      .from('.hero-video', { y: 80, scale: .9, opacity: 0, duration: 1.2, ease: 'expo.out' }, .1)
      .from('.float-cookie', { scale: 0, rotation: -120, duration: 1.1, ease: 'back.out(1.5)', stagger: .12 }, .3)
      .add(() => lenis.start());
  }

  /* ---------- floating cookies: idle bob + mouse/scroll parallax ---------- */
  function floats() {
    $$('.float-cookie, .bf').forEach((el, i) => {
      gsap.to(el, { y: i % 2 ? 16 : -16, rotation: i % 2 ? -9 : 9, duration: 3 + i * .6, ease: 'sine.inOut', yoyo: true, repeat: -1 });
    });
    const set = new Map();
    $$('.float-cookie, .bf').forEach((el, i) => set.set(el, { depth: [1.4, -1, 2.2, 1.2, -1.6][i % 5], mx: 0, my: 0, sy: 0 }));
    let mx = 0, my = 0;
    addEventListener('mousemove', e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; });
    gsap.ticker.add(() => {
      set.forEach((s, el) => {
        s.mx += (mx * 30 * s.depth - s.mx) * .06;
        s.my += (my * 30 * s.depth - s.my) * .06;
        el.style.translate = `${s.mx}px ${s.my + s.sy}px`;
      });
    });
    [['.hero', '.float-cookie'], ['.build', '.bf']].forEach(([sec, sel]) => {
      ScrollTrigger.create({ trigger: sec, start: 'top top', end: 'bottom top', scrub: true,
        onUpdate: st => $$(sel).forEach(el => { const s = set.get(el); s.sy = -st.progress * 260 * Math.abs(s.depth); }) });
    });
  }

  /* ---------- section title reveals ---------- */
  function titles() {
    $$('.sec-title').forEach(t => {
      if (t.closest('.hero')) return;
      const spans = $$('.line>span', t);
      if (spans.length) gsap.from(spans, { yPercent: 110, duration: 1, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: t, start: 'top 85%' } });
      else gsap.from(t, { y: 50, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: t, start: 'top 85%' } });
    });
    $$('.pill').forEach(p => { if (!p.closest('.hero')) gsap.from(p, { y: 16, opacity: 0, duration: .6, scrollTrigger: { trigger: p, start: 'top 90%' } }); });
  }

  /* ---------- offer card stacks over hero ---------- */
  function offer() {
    gsap.from('.offer-card', { y: 160, scale: .94, ease: 'none', scrollTrigger: { trigger: '.offer-wrap', start: 'top bottom', end: 'top 45%', scrub: true } });
    gsap.from('.offer-sticker', { scale: 0, rotation: -180, duration: 1, ease: 'back.out(1.8)', scrollTrigger: { trigger: '.offer-card', start: 'top 70%' } });
    gsap.from('.offer-rows li', { x: 40, opacity: 0, stagger: .1, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: '.offer-card', start: 'top 70%' } });
  }

  /* ---------- giant numeral sizes ---------- */
  function sizes() {
    $$('.size-card').forEach((c, i) => {
      const tl = gsap.timeline({ scrollTrigger: { trigger: c, start: 'top 80%' } });
      tl.from($('.size-num', c), { yPercent: 50, opacity: 0, duration: 1, ease: 'expo.out', delay: i * .12 })
        .from($('.size-img', c), { y: 120, rotation: i ? 8 : -8, opacity: 0, duration: 1, ease: 'back.out(1.4)' }, '-=.7')
        .from($('.size-meta', c), { y: 20, opacity: 0, duration: .6 }, '-=.5');
      gsap.to($('.size-num', c), { yPercent: -18, ease: 'none', scrollTrigger: { trigger: c, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  /* ---------- monthly drop ---------- */
  function drop() {
    gsap.fromTo('.drop-media video', { scale: 1.08 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '.drop', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.drop', { clipPath: 'inset(12% 8% 12% 8% round 28px)', ease: 'none', scrollTrigger: { trigger: '.drop', start: 'top bottom', end: 'top 30%', scrub: true } });
    gsap.from('.drop-copy p, .drop-copy .btn', { y: 30, opacity: 0, stagger: .1, duration: .8, scrollTrigger: { trigger: '.drop-copy', start: 'top 70%' } });
  }

  /* ---------- how it works: pinned horizontal track ---------- */
  function how() {
    const track = $('#howTrack');
    track.innerHTML = D.steps.map((s, i) => `
      <article class="how-card">
        <img src="assets/web/${s.img}.webp" alt="" loading="lazy">
        <div class="hc-body"><span class="hc-n">STEP 0${i + 1}</span><h3>${s.t}</h3><p>${s.d}</p></div>
      </article>`).join('');
    const dist = () => Math.max(0, track.scrollWidth - (innerWidth - track.getBoundingClientRect().left) + 40);
    gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '.how', start: 'top top', end: () => '+=' + (dist() + innerHeight * .3), pin: '.how-pin', scrub: .6, invalidateOnRefresh: true, anticipatePin: 1 },
    });
    gsap.from('.how-card', { y: 100, rotation: 4, opacity: 0, stagger: .1, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.how', start: 'top 60%' } });
  }

  /* ---------- flavour spotlight ---------- */
  function spotlight() {
    const F = D.flavours, N = F.length;
    const stage = $('#flStage'), names = $('#flNames'), info = $('#flInfo'), dots = $('#flDots'), num = $('#flNum');
    F.forEach((f, i) => {
      stage.insertAdjacentHTML('beforeend', `<img src="assets/cut/${f.id}.webp" class="fl-cookie" data-i="${i}" alt="${f.name}">`);
      const lines = f.name.split(' ').reduce((acc, w) => {
        const last = acc[acc.length - 1];
        if (last && (last + ' ' + w).length <= 10) acc[acc.length - 1] = last + ' ' + w; else acc.push(w);
        return acc;
      }, []);
      names.insertAdjacentHTML('beforeend', `<div class="fl-name" data-i="${i}">
        ${f.tag ? `<span class="pill pill-blue fl-tag">${f.tag}</span>` : ''}
        ${lines.map(l => `<span class="line"><span>${l}</span></span>`).join('')}</div>`);
      info.insertAdjacentHTML('beforeend', `<div class="fl-desc" data-i="${i}"><p>${f.desc}</p>
        <button class="btn btn-blue btn-sm" data-add="${f.id}">Add to box <span class="arrow">+</span></button></div>`);
      dots.insertAdjacentHTML('beforeend', `<i class="${i ? '' : 'on'}"></i>`);
    });
    const cookies = $$('.fl-cookie', stage), nm = $$('.fl-name', names), ds = $$('.fl-desc', info), dt = $$('i', dots);
    const off = () => (mobile() ? 90 : 75) + 'vw';
    gsap.set(cookies, { x: () => off(), rotation: 140, scale: .8 });
    gsap.set(cookies[0], { x: 0, rotation: 0, scale: 1 });
    gsap.set($$('.line>span', names), { yPercent: 110 });
    gsap.set($$('.line>span', nm[0]), { yPercent: 0 });
    gsap.set($$('.fl-tag', names), { opacity: 0, y: 10 });
    gsap.set(ds[0], { opacity: 1 });
    gsap.set('.fl-bg', { backgroundColor: F[0].tint });
    if (F[0].tag) gsap.set($('.fl-tag', nm[0]), { opacity: 1, y: 0 });

    const tl = gsap.timeline({ defaults: { ease: 'power2.inOut', duration: 1 } });
    for (let i = 0; i < N - 1; i++) {
      const at = i * 1.4 + .2;
      tl.to(cookies[i], { x: () => '-' + off(), rotation: -160, scale: .7, filter: 'blur(10px)' }, at)
        .fromTo(cookies[i + 1], { filter: 'blur(8px)' }, { x: 0, rotation: 0, scale: 1, filter: 'blur(0px)' }, at)
        .to($$('.line>span', nm[i]), { yPercent: -110, duration: .6, stagger: .05, ease: 'power2.in' }, at)
        .fromTo($$('.line>span', nm[i + 1]), { yPercent: 110 }, { yPercent: 0, duration: .7, stagger: .06, ease: 'power3.out' }, at + .45)
        .to(ds[i], { opacity: 0, y: -20, duration: .4 }, at)
        .fromTo(ds[i + 1], { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: .5 }, at + .55)
        .to('.fl-bg', { backgroundColor: F[i + 1].tint }, at);
      if (F[i].tag) tl.to($('.fl-tag', nm[i]), { opacity: 0, y: -10, duration: .3 }, at);
      if (F[i + 1].tag) tl.to($('.fl-tag', nm[i + 1]), { opacity: 1, y: 0, duration: .4 }, at + .6);
    }
    tl.to({}, { duration: .3 });
    let cur = 0;
    ScrollTrigger.create({
      trigger: '.flavours', start: 'top top', end: () => '+=' + (N - 1) * innerHeight * .85, pin: '.fl-pin', scrub: .7, animation: tl, invalidateOnRefresh: true,
      onUpdate(st) {
        const t = st.progress * tl.duration();
        const i = Math.max(0, Math.min(N - 1, Math.floor((t - .2 + .7) / 1.4)));
        if (i !== cur) {
          cur = i; num.textContent = String(i + 1).padStart(2, '0');
          dt.forEach((d, k) => d.classList.toggle('on', k === i));
          ds.forEach((d, k) => d.style.pointerEvents = k === i ? 'auto' : 'none');
        }
      },
    });
    ds.forEach((d, k) => d.style.pointerEvents = k === 0 ? 'auto' : 'none');
  }

  /* ---------- corporate, story, insta, closing, footer ---------- */
  function rest() {
    gsap.to('.corp-img img', { yPercent: -12, ease: 'none', scrollTrigger: { trigger: '.corporate', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.corp-copy .quote, .corp-copy p, .corp-copy .btn', { y: 30, opacity: 0, stagger: .1, duration: .8, scrollTrigger: { trigger: '.corp-copy', start: 'top 70%' } });
    gsap.from('.story-steps>div', { y: 60, opacity: 0, stagger: .15, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.story-steps', start: 'top 80%' } });
    gsap.to('#instaStrip', { x: () => -Math.max(0, $('#instaStrip').scrollWidth - innerWidth), ease: 'none', scrollTrigger: { trigger: '.insta', start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true } });
    gsap.from('#instaStrip img', { y: 80, opacity: 0, stagger: .06, duration: .9, ease: 'expo.out', scrollTrigger: { trigger: '#instaStrip', start: 'top 85%' } });
    gsap.from('.contact-band span', { y: 20, opacity: 0, stagger: .1, scrollTrigger: { trigger: '.contact-band', start: 'top 90%' } });
    gsap.from('.closing-pile', { yPercent: 40, scale: .9, ease: 'none', scrollTrigger: { trigger: '.closing', start: 'top 80%', end: 'bottom bottom', scrub: true } });
    ScrollTrigger.create({ trigger: '#closingTitle', start: 'top 85%', once: true, onEnter: () => scramble($('#closingTitle')) });
    gsap.from('.foot-mark img', { yPercent: 70, ease: 'none', scrollTrigger: { trigger: '.foot-mark', start: 'top bottom', end: 'bottom bottom', scrub: true } });
  }
  // scramble letters in place: every letter gets a fixed-width slot, so the line never re-wraps or jumps
  function scramble(el) {
    const final = el.textContent, chars = 'crubleCRUBLE?';
    el.setAttribute('aria-label', final);
    el.innerHTML = final.split(' ').map(w => `<span class="scr-w" aria-hidden="true">${[...w].map(c => `<span class="scr-c">${c}</span>`).join('')}</span>`).join(' ');
    const cells = [...el.querySelectorAll('.scr-c')];
    cells.forEach(c => { c.dataset.f = c.textContent; c.style.width = c.getBoundingClientRect().width + 'px'; });
    const p = { v: 0 };
    gsap.to(p, { v: 1, duration: 1.2, ease: 'power2.out', onUpdate() {
      const n = Math.floor(p.v * cells.length);
      cells.forEach((c, i) => (c.textContent = i < n ? c.dataset.f : chars[Math.floor(Math.random() * chars.length)]));
    }, onComplete: () => cells.forEach(c => (c.textContent = c.dataset.f)) });
  }

  /* ---------- boot ---------- */
  floats(); titles(); offer(); sizes(); drop(); how(); spotlight(); rest();
  addEventListener('load', () => ScrollTrigger.refresh());
  runLoader();
})();
