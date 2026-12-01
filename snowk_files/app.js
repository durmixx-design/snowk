(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- soft snowflake sprite (pre-rendered for speed) ---------- */
  const SPRITE = (() => {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,.92)');
    grad.addColorStop(0.55, 'rgba(255,255,255,.32)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  })();

  /* ---------- one independent snow field ---------- */
  class Snowfield {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.opts = Object.assign({
        density: 1,
        speed: 1,
        wind: 6,
        areaPerFlake: 5200,
        max: 400,
        alpha: 0.9
      }, opts);

      this.flakes = [];
      this.time = 0;
      this.w = 1;
      this.h = 1;
      this.dpr = 1;

      this._measure();
      this._syncCount();
    }

    _measure() {
      const rect = this.canvas.getBoundingClientRect();
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = Math.max(1, rect.width);
      this.h = Math.max(1, rect.height);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      for (const f of this.flakes) {
        if (f.x > this.w) f.x = Math.random() * this.w;
        if (f.y > this.h) f.y = Math.random() * this.h;
      }
    }

    _targetCount() {
      const area = this.w * this.h;
      return Math.max(0, Math.round(Math.min(
        this.opts.max,
        (area / this.opts.areaPerFlake) * this.opts.density
      )));
    }

    _make() {
      const depth = 0.4 + Math.random() * 0.6;
      return {
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        depth,
        r: (1.3 + Math.random() * 2.4) * depth,
        vy: (16 + Math.random() * 26) * depth,
        drift: (Math.random() - 0.5) * 10 * depth,
        phase: Math.random() * Math.PI * 2,
        freq: 0.3 + Math.random() * 0.9,
        alpha: 0.45 + Math.random() * 0.55
      };
    }

    _syncCount() {
      const target = this._targetCount();
      while (this.flakes.length < target) this.flakes.push(this._make());
      if (this.flakes.length > target) this.flakes.length = target;
    }

    resize() {
      this._measure();
      this._syncCount();
    }

    setDensity(d) {
      this.opts.density = d;
      this._syncCount();
    }

    step(dt, t) {
      const speed = this.opts.speed;
      const wind = this.opts.wind;
      const w = this.w;
      const h = this.h;

      for (const f of this.flakes) {
        f.y += f.vy * speed * dt;
        f.x += (f.drift + wind * Math.sin(t * f.freq + f.phase)) * speed * dt;

        if (f.y - 4 > h) {
          f.y = -6 - Math.random() * 34;
          f.x = Math.random() * w;
        }
        if (f.x > w + 8) f.x = -8;
        else if (f.x < -8) f.x = w + 8;
      }
    }

    draw() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.w, this.h);
      for (const f of this.flakes) {
        const s = f.r * 3.8;
        const twinkle = 0.82 + 0.18 * Math.sin(this.time * 1.6 + f.phase);
        ctx.globalAlpha = f.alpha * this.opts.alpha * twinkle;
        ctx.drawImage(SPRITE, f.x - s / 2, f.y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    renderStatic() {
      this.step(0, 0);
      this.draw();
    }
  }

  /* ---------- set up fields ---------- */
  const pageCanvas = document.getElementById('pageSnow');
  const demoCanvas = document.getElementById('demoSnow');

  const fields = [];

  const pageSnow = new Snowfield(pageCanvas, {
    density: 0.95,
    speed: 0.8,
    wind: 5,
    areaPerFlake: 13000,
    max: 180,
    alpha: 0.55
  });

  const demoSnow = new Snowfield(demoCanvas, {
    density: 0.6,
    speed: 1,
    wind: 7,
    areaPerFlake: 3800,
    max: 360,
    alpha: 0.95
  });

  fields.push(pageSnow, demoSnow);

  /* demo snow only animates while visible */
  let demoSnowVisible = true;
  if ('IntersectionObserver' in window) {
    const demoObserver = new IntersectionObserver((entries) => {
      for (const e of entries) demoSnowVisible = e.isIntersecting;
    }, { rootMargin: '120px' });
    demoObserver.observe(demoCanvas);
  }

  /* ---------- render loop ---------- */
  let rafId = null;
  let lastTime = 0;

  function frame(now) {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;

    for (const field of fields) {
      if (field === demoSnow && !demoSnowVisible) continue;
      field.time += dt;
      field.step(dt, field.time);
      field.draw();
    }

    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (reduceMotion || rafId !== null) return;
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId === null) return;
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else startLoop();
  });

  /* ---------- resize handling ---------- */
  let resizeQueued = false;
  function queueResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      for (const field of fields) field.resize();
      if (reduceMotion) for (const field of fields) field.renderStatic();
    });
  }

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(queueResize);
    ro.observe(pageCanvas);
    ro.observe(demoCanvas);
  } else {
    window.addEventListener('resize', queueResize);
  }

  /* ---------- demo controls ---------- */
  const densityInput = document.getElementById('density');
  const densityOut = document.getElementById('out');
  const weatherButtons = Array.from(document.querySelectorAll('.seg button'));

  function paintRange() {
    const pct = ((densityInput.value - densityInput.min) /
      (densityInput.max - densityInput.min)) * 100;
    densityInput.style.setProperty('--pct', pct + '%');
  }

  function applyDensity(raw) {
    const v = Number(raw);
    densityOut.textContent = v + '%';
    demoSnow.setDensity((v / 100) * 1.4);
    if (reduceMotion) demoSnow.renderStatic();
  }

  densityInput.addEventListener('input', () => {
    paintRange();
    applyDensity(densityInput.value);
  });

  weatherButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      weatherButtons.forEach((b) => {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', String(b === btn));
      });
      demoSnow.opts.speed = Number(btn.dataset.speed);
      demoSnow.opts.wind = Number(btn.dataset.wind);
      if (reduceMotion) demoSnow.renderStatic();
    });
  });

  paintRange();
  applyDensity(densityInput.value);
  weatherButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.classList.contains('is-active'))));

  /* ---------- clock in the mock desktop ---------- */
  const clockEl = document.getElementById('clock');
  const dateEl = document.getElementById('date');

  function tickClock() {
    const now = new Date();
    const time = new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit'
    }).format(now);

    let date = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'short',
      day: 'numeric',
      month: 'short'
    }).format(now).replace(/\.$/, '');

    clockEl.textContent = time;
    dateEl.textContent = date;
  }

  tickClock();
  setInterval(tickClock, 20000);

  /* ---------- subtle parallax inside the demo ---------- */
  const stage = document.getElementById('stage');
  const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (stage && canHover && !reduceMotion) {
    let px = 0;
    let py = 0;
    let pending = false;

    function applyParallax() {
      pending = false;
      stage.style.setProperty('--px', px.toFixed(2) + 'px');
      stage.style.setProperty('--py', py.toFixed(2) + 'px');
    }

    stage.addEventListener('pointermove', (e) => {
      const rect = stage.getBoundingClientRect();
      px = ((e.clientX - rect.left) / rect.width - 0.5) * 18;
      py = ((e.clientY - rect.top) / rect.height - 0.5) * 12;
      if (!pending) {
        pending = true;
        requestAnimationFrame(applyParallax);
      }
    });

    stage.addEventListener('pointerleave', () => {
      px = 0;
      py = 0;
      if (!pending) {
        pending = true;
        requestAnimationFrame(applyParallax);
      }
    });
  }

  /* ---------- nav state on scroll ---------- */
  const nav = document.getElementById('nav');
  let scrollQueued = false;

  function updateNav() {
    scrollQueued = false;
    nav.classList.toggle('is-scrolled', window.scrollY > 12);
  }

  window.addEventListener('scroll', () => {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(updateNav);
  }, { passive: true });

  updateNav();

  /* ---------- reveal on scroll ---------- */
  const revealEls = Array.from(document.querySelectorAll('.reveal'));

  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach((el) => el.classList.add('in'));
  } else {
    const revealObserver = new IntersectionObserver((entries, obs) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          obs.unobserve(entry.target);
        }
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

    revealEls.forEach((el) => revealObserver.observe(el));
  }

  /* ---------- go ---------- */
  if (reduceMotion) {
    pageSnow.renderStatic();
    demoSnow.renderStatic();
  } else {
    startLoop();
  }
})();
