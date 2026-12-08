/* Crumble pitch: build-your-box (checkout comes in step 2) */
(function () {
  const { gsap } = window;
  const D = window.CRUMBLE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const state = { size: 4, items: [] };

  const grid = $('#flavourGrid'), slotsEl = $('#slots'), traySlots = $('#traySlots');

  grid.innerHTML = D.flavours.map(f => `
    <div class="fcard" data-id="${f.id}">
      ${f.tag ? `<span class="fc-tag">${f.tag}</span>` : ''}
      <div class="fc-img" style="background:${f.tint}"><img src="assets/cut/${f.id}.webp" alt="${f.name}" loading="lazy"></div>
      <b>${f.name}</b><span>${f.short}</span>
      <div class="fc-add"><span class="fc-qty"></span><button data-add="${f.id}" aria-label="Add ${f.name}">+</button></div>
    </div>`).join('');
  $('#presets').innerHTML = D.assortments.map(a => `<button class="preset" data-preset="${a.id}">${a.name.replace(' Assortment', '').replace("'", '’')}</button>`).join('');

  function render() {
    const { size, items } = state;
    slotsEl.innerHTML = Array.from({ length: size }, (_, i) => items[i]
      ? `<div class="slot filled" data-rm="${i}"><img src="assets/cut/${items[i]}.webp" alt=""></div>`
      : `<div class="slot ${i === items.length ? 'next' : ''}"></div>`).join('');
    traySlots.innerHTML = Array.from({ length: size }, (_, i) => items[i] ? `<img src="assets/cut/${items[i]}.webp" alt="">` : '<i></i>').join('');
    $$('#sizeToggle button').forEach(b => b.classList.toggle('on', +b.dataset.size === size));
    $('#bpFill').textContent = items.length === size ? 'Box full, ready to go' : `${items.length} of ${size} picked`;
    $('#bpTotal').textContent = fmtRs(D.prices[size]);
    $('#checkoutBtn').disabled = $('#trayBtn').disabled = items.length !== size;
    const nc = $('#navCount'); if (+nc.textContent !== items.length) { nc.textContent = items.length; nc.classList.remove('bump'); void nc.offsetWidth; nc.classList.add('bump'); }
    $$('.fcard').forEach(c => { const n = items.filter(x => x === c.dataset.id).length; const q = $('.fc-qty', c); q.textContent = n ? `× ${n} in box` : ''; q.classList.toggle('on', !!n); });
    $('#tray').classList.toggle('show', items.length > 0 || buildInView);
  }

  function targetRect() {
    const idx = Math.min(state.items.length, state.size - 1);
    const slot = slotsEl.children[idx];
    const r = slot.getBoundingClientRect();
    if (r.top > 0 && r.bottom < innerHeight) return r;
    const tray = $('#tray');
    if (getComputedStyle(tray).display !== 'none') return traySlots.children[idx].getBoundingClientRect();
    return $('#navCount').getBoundingClientRect();
  }

  function fly(id, fromEl) {
    if (state.items.length >= state.size) { gsap.fromTo('#boxPanel, #tray', { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1,.3)' }); return; }
    const from = fromEl.getBoundingClientRect();
    const to = targetRect();
    const w = Math.max(80, Math.min(from.width, 220));
    const img = document.createElement('img');
    img.src = `assets/cut/${id}.webp`; img.className = 'flyer'; img.style.width = w + 'px';
    $('#flyLayer').appendChild(img);
    const sx = from.left + from.width / 2 - w / 2, sy = from.top + from.height / 2 - w / 2;
    const ex = to.left + to.width / 2 - w / 2, ey = to.top + to.height / 2 - w / 2;
    const cx = (sx + ex) / 2, cy = Math.min(sy, ey) - 220;
    const endScale = (to.width * 1.1) / w;
    state.items.push(id); // reserve slot now so fast taps queue properly
    const p = { t: 0 };
    gsap.to(p, {
      t: 1, duration: .85, ease: 'power2.inOut',
      onUpdate() {
        const t = p.t, u = 1 - t;
        const x = u * u * sx + 2 * u * t * cx + t * t * ex;
        const y = u * u * sy + 2 * u * t * cy + t * t * ey;
        const s = t < .4 ? 1 + t * .7 : 1.28 + (endScale - 1.28) * ((t - .4) / .6);
        img.style.transform = `translate(${x}px,${y}px) scale(${s}) rotate(${t * 400}deg)`;
        img.style.filter = `drop-shadow(0 ${30 * (1 - t)}px 30px rgba(60,30,0,.35)) blur(${Math.sin(t * Math.PI) * 1.5}px)`;
      },
      onComplete() {
        img.remove(); render();
        burst(to.left + to.width / 2, to.top + to.height / 2);
        const last = slotsEl.querySelector(`[data-rm="${state.items.length - 1}"] img`);
        last && gsap.from(last, { scale: 1.4, duration: .6, ease: 'elastic.out(1,.4)' });
      },
    });
    render();
    // hide the reserved cookie in its slot until the flyer lands
    const pending = slotsEl.querySelector(`[data-rm="${state.items.length - 1}"] img`);
    if (pending) gsap.set(pending, { opacity: 0, delay: 0 }), gsap.set(pending, { opacity: 1, delay: .85 });
  }

  function burst(x, y) {
    for (let i = 0; i < 12; i++) {
      const c = document.createElement('i'); c.className = 'crumb';
      c.style.background = ['#b07a3c', '#8a5525', '#d9a866', '#4b2a12'][i % 4];
      $('#flyLayer').appendChild(c);
      const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 50;
      gsap.fromTo(c, { x, y }, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 30, rotation: Math.random() * 300, opacity: 0, duration: .7 + Math.random() * .4, ease: 'power2.out', onComplete: () => c.remove() });
    }
  }

  function setSize(n) {
    state.size = n; state.items = state.items.slice(0, n); render();
    gsap.from('.slot', { scale: .6, opacity: 0, stagger: .03, duration: .4, ease: 'back.out(2)' });
  }

  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const id = add.dataset.add;
      const card = add.closest('.fcard');
      let src = card ? $('.fc-img img', card) : null;
      if (!src && add.closest('.fl-desc')) src = $(`.fl-cookie[data-i="${D.flavours.findIndex(f => f.id === id)}"]`);
      if (!src) src = add;
      fly(id, src); return;
    }
    const rm = e.target.closest('[data-rm]');
    if (rm) { state.items.splice(+rm.dataset.rm, 1); render(); return; }
    const sz = e.target.closest('#sizeToggle button');
    if (sz) { setSize(+sz.dataset.size); return; }
    const pr = e.target.closest('[data-preset]');
    if (pr) {
      const a = D.assortments.find(x => x.id === pr.dataset.preset);
      state.items = state.size === 4 ? [...a.picks] : a.picks.flatMap(p => [p, p]);
      render();
      gsap.from('.slot img', { scale: 0, rotation: -180, stagger: .06, duration: .6, ease: 'back.out(1.8)' });
      return;
    }
    if (e.target.closest('#checkoutBtn, #trayBtn')) window.Checkout.open();
  });

  let buildInView = false;
  new IntersectionObserver(([en]) => { buildInView = en.isIntersecting; render(); }, { threshold: .05 }).observe($('#build'));

  $$('.size-card').forEach(c => c.addEventListener('click', () => setSize(+c.dataset.size)));

  window.Builder = { setSize, state, reset() { state.items = []; render(); } };
  render();
})();
