/* Crumble pitch: 3-step checkout (no account) → box packs itself, order confirmed */
(function () {
  const { gsap } = window;
  const D = window.CRUMBLE;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const modal = $('#checkout'), track = $('#coTrack');
  const SLOTS = [['12–3 PM', 15], ['3–6 PM', 18], ['6–9 PM', 21], ['9–11:30 PM', 23.5]];
  let co, step = 0;

  const days = () => Array.from({ length: 5 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() + i);
    return { i, top: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short' }), sub: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) };
  });
  const slotOk = (dayIdx, end) => dayIdx > 0 || new Date().getHours() + 1 < end;
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function open() {
    const b = window.Builder.state;
    if (b.items.length !== b.size) return;
    co = { mode: 'local', day: 0, slot: null, city: '', name: '', phone: '', address: '', gift: false, card: 'none', msg: '', pay: 'card' };
    const firstOk = SLOTS.find(s => slotOk(0, s[1])); if (!firstOk) co.day = 1;
    renderAll(); go(0, true);
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false');
    window.Site.lenis.stop();
  }
  function close() {
    modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true');
    window.Site.lenis.start();
  }
  function go(n, instant) {
    step = n;
    track.style.transition = instant ? 'none' : '';
    track.style.transform = `translateX(${-n * 100}%)`;
    $$('.co-steps span').forEach((s, i) => s.classList.toggle('on', i <= Math.min(n, 2)));
    $('.co-steps').style.visibility = n === 3 ? 'hidden' : '';
    const pane = track.children[n];
    if (pane) requestAnimationFrame(() => { $('.co-viewport').style.height = Math.min(pane.scrollHeight, innerHeight * .92 - 110) + 'px'; });
    if (pane && !instant) gsap.from(pane.children, { y: 16, opacity: 0, stagger: .04, duration: .5, delay: .15, ease: 'power3.out' });
  }

  /* ---------- panes ---------- */
  function p1() {
    const m = co.mode;
    let body = '';
    if (m === 'local' || m === 'pickup') {
      body = `
        <span class="field-label">Which day?</span>
        <div class="chips chips-days">${days().map(d => `<button class="chip ${co.day === d.i ? 'on' : ''}" data-day="${d.i}">${d.top}<small>${d.sub}</small></button>`).join('')}</div>
        <span class="field-label">${m === 'pickup' ? 'Pickup' : 'Delivery'} window</span>
        <div class="chips chips-slots">${SLOTS.map(([s, end]) => `<button class="chip ${co.slot === s ? 'on' : ''}" data-slot="${s}" ${slotOk(co.day, end) ? '' : 'disabled style="opacity:.35"'}>${s}</button>`).join('')}</div>
        ${m === 'pickup' ? `<div class="note" style="margin-top:16px"><b>Pick up from</b>Office 37, 2nd Floor, Arena Mall, Gulberg Greens, Islamabad</div>` : ''}`;
    } else {
      body = `
        <span class="field-label">City</span>
        <input class="inp" id="coCity" placeholder="e.g. Lahore, Karachi, Multan" value="${esc(co.city)}">
        <div class="note" style="margin-top:16px">
          <b>How nationwide works</b>
          Card orders are dispatched on the next working day. Bank transfer orders are dispatched within 1–2 working days after payment confirmation. Delivery takes 3–7 working days by courier.
        </div>`;
    }
    return `<div class="co-pane">
      <h3 id="coTitle">How do you want it?</h3><p class="sub">${boxLine()}</p>
      <div class="seg">
        <button class="${m === 'local' ? 'on' : ''}" data-mode="local"><b>Local delivery</b><small>Islamabad & Rawalpindi</small></button>
        <button class="${m === 'pickup' ? 'on' : ''}" data-mode="pickup"><b>Pickup</b><small>Arena Mall, Gulberg Greens</small></button>
        <button class="${m === 'nationwide' ? 'on' : ''}" data-mode="nationwide"><b>Nationwide</b><small>Anywhere in Pakistan · 3–7 days</small></button>
      </div>
      ${body}
      <div class="co-actions"><button class="btn btn-blue" data-next="1">Continue to your details <span class="arrow">→</span></button></div>
    </div>`;
  }
  function p2() {
    return `<div class="co-pane">
      <h3>Who is it for?</h3><p class="sub">No account needed. We confirm everything on WhatsApp.</p>
      <span class="field-label">Name</span><input class="inp" id="coName" placeholder="First name" value="${esc(co.name)}">
      <span class="field-label">WhatsApp number</span><input class="inp" id="coPhone" inputmode="tel" placeholder="03xx xxxxxxx" value="${esc(co.phone)}">
      ${co.mode === 'pickup' ? '' : `<span class="field-label">Delivery address</span><textarea class="inp" id="coAddr" placeholder="House, street, area">${esc(co.address)}</textarea>`}
      <label class="check"><input type="checkbox" id="coGift" ${co.gift ? 'checked' : ''}><span><b>Is this a gift?</b><br>All prices will be removed from the packing slip.</span></label>
      <span class="field-label">Add a card <span style="font-weight:400;opacity:.6">· Rs 50</span></span>
      <div class="chips">${D.cards.map(c => `<button class="chip ${co.card === c.id ? 'on' : ''}" data-card="${c.id}">${c.name}</button>`).join('')}</div>
      <div id="msgWrap" style="${co.card === 'none' ? 'display:none' : ''}">
        <span class="field-label">Your message <span style="font-weight:400;opacity:.6" id="msgCount">${co.msg.length}/50</span></span>
        <textarea class="inp" id="coMsg" maxlength="50" placeholder="Written by hand on the card">${esc(co.msg)}</textarea>
      </div>
      <div class="co-actions"><button class="btn btn-ghost" data-back="0">Back</button><button class="btn btn-blue" data-next="2">Last look <span class="arrow">→</span></button></div>
    </div>`;
  }
  function p3() {
    const b = window.Builder.state, card = D.cards.find(c => c.id === co.card);
    const total = D.prices[b.size] + card.price;
    return `<div class="co-pane">
      <h3>Last look.</h3><p class="sub">Check it over, then place your order.</p>
      <div class="summary">
        <div class="sum-cookies">${b.items.map(id => `<img src="assets/cut/${id}.webp" alt="${D.byId[id].name}" title="${D.byId[id].name}">`).join('')}</div>
        <div class="sum-row"><span>Box of ${b.size}</span><b>${fmtRs(D.prices[b.size])}</b></div>
        <div class="sum-row"><span>${modeName()}</span><b>${whenLine()}</b></div>
        <div class="sum-row"><span>For</span><b>${esc(co.name)}${co.gift ? ' · gift' : ''}</b></div>
        ${card.price ? `<div class="sum-row"><span>${card.name} card</span><b>${fmtRs(50)}</b></div>` : ''}
      </div>
      <span class="field-label">Payment</span>
      <div class="seg" style="grid-template-columns:1fr 1fr">
        <button class="${co.pay === 'card' ? 'on' : ''}" data-pay="card"><b>Card</b><small>Dispatched next working day</small></button>
        <button class="${co.pay === 'bank' ? 'on' : ''}" data-pay="bank"><b>Bank transfer</b><small>Dispatched 1–2 working days after confirmation</small></button>
      </div>
      <div class="summary"><div class="sum-row sum-total"><span>Total</span><b>${fmtRs(total)}</b></div></div>
      <div class="co-actions"><button class="btn btn-ghost" data-back="1">Back</button><button class="btn btn-blue" id="placeOrder">Place order <span class="arrow">→</span></button></div>
    </div>`;
  }
  function p4(o) {
    const items = o ? o.items : [];
    return `<div class="co-pane done">
      <div class="pack s${items.length > 4 ? 8 : 4}">
        <div class="pack-box">
          <div class="pack-slots">${items.map(id => `<img src="assets/cut/${id}.webp" alt="${D.byId[id].name}">`).join('')}</div>
          <div class="pack-lid l"></div><div class="pack-lid r"></div>
          <div class="pack-seal"><img src="assets/logo.svg" alt="crumble"></div>
        </div>
        <div class="pack-stamp">Order confirmed <span>✓</span></div>
      </div>
      <h3>Thanks${o ? ', ' + esc(o.name.split(' ')[0]) : ''}!</h3>
      <div class="code">${o ? o.code : ''}</div>
      <p>We'll confirm on WhatsApp${o && o.pay === 'Bank transfer' ? ' with our bank details' : ''}. Your box gets baked fresh${o && o.mode !== 'nationwide' ? ' for ' + esc(o.when) : ' and leaves the oven for the courier'}.</p>
      <div class="co-actions"><button class="btn btn-ghost" id="anotherBox">Build another box</button><button class="btn btn-blue" data-close>Done</button></div>
    </div>`;
  }
  function packAnim() {
    const d = $('.done', track), q = s => d.querySelectorAll(s);
    const after = [...q('h3, .code, p, .co-actions')];
    gsap.set(q('.pack-lid.l'), { rotationY: -96, opacity: 0 });
    gsap.set(q('.pack-lid.r'), { rotationY: 96, opacity: 0 });
    gsap.set(q('.pack-seal'), { scale: 0, rotation: -120 });
    gsap.set(q('.pack-stamp'), { scale: 0, opacity: 0 });
    gsap.set(q('.pack-slots img'), { y: -170, opacity: 0, rotation: () => gsap.utils.random(-140, 140), scale: 1.25 });
    gsap.set(after, { y: 18, opacity: 0 });
    return gsap.timeline({ delay: .45 })
      .from(q('.pack-box'), { y: 40, scale: .9, opacity: 0, duration: .55, ease: 'back.out(1.6)' })
      .to(q('.pack-lid'), { opacity: 1, duration: .2 }, '<.1')
      .to(q('.pack-slots img'), { y: 0, opacity: 1, rotation: 0, scale: 1, duration: .55, ease: 'back.out(1.3)', stagger: .11 }, '+=.05')
      .to(q('.pack-box'), { y: 4, duration: .12, yoyo: true, repeat: 1, ease: 'power1.inOut' }, '-=.25')
      .to(q('.pack-lid.l'), { rotationY: 0, duration: .5, ease: 'power3.in' }, '+=.2')
      .to(q('.pack-lid.r'), { rotationY: 0, duration: .5, ease: 'power3.in' }, '<.12')
      .to(q('.pack-box'), { scaleY: .93, scaleX: 1.04, duration: .12, yoyo: true, repeat: 1, ease: 'power2.out' })
      .to(q('.pack-seal'), { scale: 1, rotation: 0, duration: .6, ease: 'back.out(2.4)' }, '-=.1')
      .fromTo(q('.pack-stamp'), { scale: 2.4, rotation: -24 }, { scale: 1, rotation: 7, opacity: 1, duration: .45, ease: 'back.out(2)' }, '-=.2')
      .to(after, { y: 0, opacity: 1, duration: .5, ease: 'power3.out', stagger: .07 }, '-=.15');
  }
  const modeName = () => ({ local: 'Local delivery', pickup: 'Pickup', nationwide: 'Nationwide' })[co.mode];
  const whenLine = () => co.mode === 'nationwide' ? esc(co.city) + ' · 3–7 days' : `${days()[co.day].top} · ${co.slot}`;
  const boxLine = () => { const b = window.Builder.state; return `Box of ${b.size} · ${fmtRs(D.prices[b.size])}`; };

  function renderAll(order) { track.innerHTML = p1() + p2() + p3() + p4(order); }
  function swap(i, html) { const old = track.children[i]; const tmp = document.createElement('div'); tmp.innerHTML = html; old.replaceWith(tmp.firstElementChild); }

  /* ---------- validation ---------- */
  function check(n) {
    const bad = [];
    if (n === 0) {
      if (co.mode === 'nationwide') { co.city = $('#coCity').value.trim(); if (!co.city) bad.push('#coCity'); }
      else if (!co.slot) { gsap.fromTo($$('.co-pane')[0].querySelectorAll('[data-slot]'), { x: -6 }, { x: 0, duration: .5, ease: 'elastic.out(1,.3)' }); return false; }
    }
    if (n === 1) {
      co.name = $('#coName').value.trim(); co.phone = $('#coPhone').value.trim();
      if ($('#coAddr')) co.address = $('#coAddr').value.trim();
      if (!co.name) bad.push('#coName');
      if (co.phone.replace(/\D/g, '').length < 10) bad.push('#coPhone');
      if (co.mode !== 'pickup' && !co.address) bad.push('#coAddr');
    }
    $$('.inp.err', track).forEach(e => e.classList.remove('err'));
    bad.forEach(s => { const e = $(s); e.classList.add('err'); gsap.fromTo(e, { x: -6 }, { x: 0, duration: .5, ease: 'elastic.out(1,.3)' }); });
    if (bad.length) $(bad[0]).focus();
    return !bad.length;
  }

  async function place() {
    const btn = $('#placeOrder'); if (btn.disabled) return;
    const b = window.Builder.state;
    btn.disabled = true; btn.innerHTML = 'Placing your order…';
    $('#coErr') && $('#coErr').remove();
    const payload = {
      size: b.size, items: [...b.items], mode: co.mode, day: co.day, slot: co.slot, city: co.city,
      name: co.name, phone: co.phone, address: co.address, gift: co.gift, card: co.card, msg: co.msg, pay: co.pay,
    };
    try {
      let o;
      try { o = await CrumbleAPI.placeOrder(payload); }
      catch (e) {
        if (!e.noServer) throw e;
        /* demo mode: no order server here (e.g. GitHub Pages), so confirm in this browser only */
        o = CrumbleAPI.demoOrder({
          ...payload,
          pay: co.pay === 'bank' ? 'Bank transfer' : 'Card',
          when: co.mode === 'nationwide' ? co.city : `${days()[co.day].top} · ${co.slot}`,
          total: D.prices[b.size] + D.cards.find(c => c.id === co.card).price,
        });
      }
      swap(3, p4(o)); go(3);
      packAnim();
      window.Builder.reset();
    } catch (err) {
      btn.disabled = false; btn.innerHTML = 'Place order <span class="arrow">→</span>';
      btn.closest('.co-actions').insertAdjacentHTML('afterend', `<div class="note co-err" id="coErr"><b>Couldn't place the order</b>${esc(err.status ? err.message : 'No connection to Crumble. Check your internet and try again.')}</div>`);
      gsap.fromTo('#coErr', { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1,.3)' });
    }
  }

  /* ---------- events ---------- */
  modal.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-close]')) return close();
    const mode = t.closest('[data-mode]'); if (mode) { co.mode = mode.dataset.mode; co.slot = null; swap(0, p1()); swap(1, p2()); return; }
    const day = t.closest('[data-day]'); if (day) { co.day = +day.dataset.day; if (co.slot && !slotOk(co.day, SLOTS.find(s => s[0] === co.slot)[1])) co.slot = null; swap(0, p1()); return; }
    const slot = t.closest('[data-slot]'); if (slot) { co.slot = slot.dataset.slot; $$('[data-slot]', track).forEach(s => s.classList.toggle('on', s === slot)); return; }
    const cardB = t.closest('[data-card]'); if (cardB) {
      co.card = cardB.dataset.card; $$('[data-card]', track).forEach(s => s.classList.toggle('on', s === cardB));
      $('#msgWrap').style.display = co.card === 'none' ? 'none' : ''; if (co.card !== 'none') $('#coMsg').focus(); return;
    }
    const pay = t.closest('[data-pay]'); if (pay) { co.pay = pay.dataset.pay; $$('[data-pay]', track).forEach(s => s.classList.toggle('on', s === pay)); return; }
    const next = t.closest('[data-next]'); if (next) { const n = +next.dataset.next; if (!check(n - 1)) return; if (n === 2) swap(2, p3()); go(n); return; }
    const back = t.closest('[data-back]'); if (back) return go(+back.dataset.back);
    if (t.closest('#placeOrder')) return place();
    if (t.closest('#anotherBox')) { close(); window.Site.scrollWithFlaps('#build'); return; }
  });
  modal.addEventListener('input', e => {
    if (e.target.id === 'coMsg') { co.msg = e.target.value; $('#msgCount').textContent = co.msg.length + '/50'; }
    if (e.target.id === 'coGift') co.gift = e.target.checked;
    if (e.target.id === 'coCity') co.city = e.target.value;
    e.target.classList && e.target.classList.remove('err');
  });
  modal.addEventListener('change', e => { if (e.target.id === 'coGift') co.gift = e.target.checked; });
  addEventListener('keydown', e => { if (e.key === 'Escape' && modal.classList.contains('open')) close(); });

  // keep the card height in step with the active pane (mode switch, card message, errors)
  new MutationObserver(() => requestAnimationFrame(() => {
    const pane = track.children[step]; if (pane) $('.co-viewport').style.height = Math.min(pane.scrollHeight, innerHeight * .92 - 110) + 'px';
  })).observe(track, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });

  window.Checkout = { open, close };
})();
