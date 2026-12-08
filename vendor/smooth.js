/* Tiny smooth-scroll (Lenis-compatible subset: on, raf, start, stop, scrollTo) */
(function () {
  class Lenis {
    constructor(o = {}) {
      this.lerp = o.lerp || 0.1; this.cur = scrollY; this.target = scrollY; this.stopped = false;
      this.cbs = []; this.dir = 0; this.touch = matchMedia('(pointer:coarse)').matches;
      document.documentElement.classList.add('lenis', 'lenis-smooth');
      addEventListener('wheel', e => {
        if (this.stopped) { if (!e.target.closest('.modal')) e.preventDefault(); return; }
        if (this.touch || e.ctrlKey) return;
        e.preventDefault();
        this.target = Math.max(0, Math.min(this.max(), this.target + e.deltaY * (e.deltaMode === 1 ? 40 : 1)));
      }, { passive: false });
      addEventListener('scroll', () => {
        if (Math.abs(scrollY - this.cur) > 2 && !this.animating) { this.cur = this.target = scrollY; this.emit(); }
      }, { passive: true });
      addEventListener('keydown', e => { if (this.stopped && ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Space'].includes(e.key)) e.preventDefault(); });
      addEventListener('touchmove', e => { if (this.stopped && !e.target.closest('.modal')) e.preventDefault(); }, { passive: false });
    }
    max() { return document.documentElement.scrollHeight - innerHeight; }
    on(ev, cb) { if (ev === 'scroll') this.cbs.push(cb); }
    emit() { this.cbs.forEach(cb => cb({ scroll: this.cur, direction: this.dir })); }
    raf() {
      if (this.touch) return;
      const d = this.target - this.cur;
      if (Math.abs(d) < 0.5) { if (this.animating) { this.cur = this.target; scrollTo(0, this.cur); this.animating = false; this.emit(); } return; }
      this.animating = true; this.dir = d > 0 ? 1 : -1;
      this.cur += d * this.lerp; scrollTo(0, this.cur); this.emit();
    }
    stop() { this.stopped = true; document.documentElement.style.overflow = 'hidden'; }
    start() { this.stopped = false; document.documentElement.style.overflow = ''; }
    scrollTo(t, o = {}) {
      let y = typeof t === 'number' ? t : (t === '#top' ? 0 : (document.querySelector(t)?.getBoundingClientRect().top || 0) + scrollY);
      y = Math.max(0, Math.min(this.max(), y + (o.offset || 0)));
      this.target = y;
      if (o.immediate) { this.cur = y; scrollTo(0, y); this.animating = false; this.emit(); }
    }
  }
  window.Lenis = Lenis;
})();
