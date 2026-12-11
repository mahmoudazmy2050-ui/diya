/* ضياء — منطق المصباح وصفحة الدخول */
(function () {
  'use strict';

  document.documentElement.classList.remove('no-js');

  var root = document.documentElement;
  var body = document.body;
  var stage = document.getElementById('stage');
  var cord = document.getElementById('cord');
  var auth = document.getElementById('auth');
  var authTitle = document.getElementById('authTitle');
  var authSub = document.getElementById('authSub');
  var toast = document.getElementById('toast');

  /* نفس الألوان اللي في الريل، بالترتيب */
  var hues = [45, 182, 345, 150, 220];
  var palette = [
    { accent: '#efbe4a', ink: '#0a0c0c' },
    { accent: '#2dced3', ink: '#04100f' },
    { accent: '#eb4073', ink: '#12040a' },
    { accent: '#33d086', ink: '#04120b' },
    { accent: '#bccdea', ink: '#080b12' }
  ];

  var step = -1;
  var busy = false;

  /* ---------- اللمبة ---------- */

  function setHue(i) {
    var p = palette[i] || palette[0];
    root.style.setProperty('--accent', p.accent);
    root.style.setProperty('--accent-ink', p.ink);
  }

  function flicker() {
    stage.classList.remove('is-flicker');
    void stage.offsetWidth;
    stage.classList.add('is-flicker');
    window.setTimeout(function () {
      stage.classList.remove('is-flicker');
    }, 600);
  }

  function toggleCord() {
    step++;
    if (step >= hues.length) step = -1;

    var on = step >= 0;
    body.classList.toggle('on', on);
    cord.setAttribute('aria-pressed', on ? 'true' : 'false');
    auth.setAttribute('aria-hidden', on ? 'false' : 'true');

    if (on) {
      setHue(step);
      flicker();
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(10); } catch (err) {}
    }
  }

  /* ---------- الخيط: سحب حقيقي بيتبع الإصبع ---------- */

  var PULL_MAX = 56;    /* أقصى شد بالبكسل زي حركة الصباع */
  var THRESHOLD = 22;   /* حد التشغيل بالبكسل */
  var lineEl = document.querySelector('.cord__line');
  var knobEl = document.querySelector('.cord__knob');
  var rigEl = document.querySelector('.lamp__rig');
  var lampSvg = document.querySelector('.lamp');

  /* كام بكسل في الشاشة يساوي وحدة واحدة من الـSVG (عشان السحب يبقى 1:1 مع الصباع) */
  function pxPerUnit() {
    var w = lampSvg ? lampSvg.getBoundingClientRect().width : 0;
    return w > 0 ? w / 500 : 1;
  }

  var pullState = { y: 0, v: 0 };  /* الخيط: بيتبع الإصبع 1:1 */
  var knobState = { y: 0, v: 0 };  /* الخرزة: بتتأخر ورا الخيط بسبرينج */
  var rigState = { y: 0, v: 0 };   /* جسم اللمبة: بيميل ورا الشد */
  var dragging = false;
  var armed = false;
  var rafId = 0;
  var lastT = 0;
  var pointerId = null;
  var startClientY = 0;
  var startY = 0;
  var moved = 0;
  var lastPointerAt = 0;

  function springTo(s, target, k, c, h) {
    var a = -k * (s.y - target) - c * s.v;
    s.v += a * h;
    s.y += s.v * h;
  }

  function renderCord() {
    var u = pxPerUnit();
    lineEl.style.transform = 'scaleY(' + ((126 + pullState.y / u) / 126).toFixed(4) + ')';
    knobEl.style.transform = 'translateY(' + (knobState.y / u).toFixed(2) + 'px)';
    rigEl.style.transform = 'translateY(' + (rigState.y * 0.12 / u).toFixed(2) + 'px)';
  }

  function frame(t) {
    rafId = 0;
    var dt = lastT ? (t - lastT) / 1000 : 0.016;
    lastT = t;
    if (dt > 0.06) dt = 0.06;

    /* خطوات صغيرة بوقت ثابت: نفس الحركة على 60 و120 هرتز */
    var n = Math.max(1, Math.ceil(dt / 0.008));
    var h = dt / n;
    for (var i = 0; i < n; i++) {
      if (!dragging) springTo(pullState, 0, 420, 30, h);
      springTo(knobState, pullState.y, 300, 26, h);
      springTo(rigState, pullState.y, 220, 24, h);
    }

    if (pullState.y < 0) {
      pullState.y = 0;
      if (pullState.v < 0) pullState.v = 0;
    }

    /* التشغيل بيحصل عند حد الشد نفسه، من أول سحبة */
    if (!armed && pullState.y >= THRESHOLD) {
      armed = true;
      toggleCord();
    } else if (armed && pullState.y < THRESHOLD * 0.4) {
      armed = false;
    }

    renderCord();

    var calm = Math.abs(pullState.y) < 0.05 && Math.abs(pullState.v) < 2 &&
               Math.abs(knobState.y) < 0.05 && Math.abs(knobState.v) < 2 &&
               Math.abs(rigState.y) < 0.05 && Math.abs(rigState.v) < 2;
    if (!dragging && calm) {
      pullState.y = 0; pullState.v = 0;
      knobState.y = 0; knobState.v = 0;
      rigState.y = 0; rigState.v = 0;
      renderCord();
      lastT = 0;
      return;
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId) return;
    rafId = window.requestAnimationFrame(frame);
  }

  cord.addEventListener('pointerdown', function (e) {
    if (e.button != null && e.button !== 0) return;
    dragging = true;
    pointerId = e.pointerId;
    startClientY = e.clientY;
    startY = pullState.y;
    moved = 0;
    pullState.v = 0;
    stage.classList.add('is-dragging');
    if (cord.setPointerCapture) {
      try { cord.setPointerCapture(pointerId); } catch (err) {}
    }
    if (e.cancelable) e.preventDefault();
    startLoop();
  });

  cord.addEventListener('pointermove', function (e) {
    if (!dragging || e.pointerId !== pointerId) return;
    var dy = e.clientY - startClientY;
    if (Math.abs(dy) > moved) moved = Math.abs(dy);
    var y = startY + dy;
    if (y < 0) y = y * 0.3;                                  /* فوق: مقاومة */
    if (y > PULL_MAX) y = PULL_MAX + (y - PULL_MAX) * 0.15;  /* تحت: مقاومة */
    pullState.y = y;
    pullState.v = 0;
    startLoop();
    if (e.cancelable) e.preventDefault();
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    if (cord.releasePointerCapture && pointerId != null) {
      try { cord.releasePointerCapture(pointerId); } catch (err) {}
    }
    pointerId = null;
    lastPointerAt = performance.now();

    if (moved < 8) {
      /* نقرة سريعة: شدة قصيرة بتوصّل لحد التشغيل وبترجع */
      pullState.y = 0;
      pullState.v = 1500;
    } else {
      pullState.v = 0;
    }
    startLoop();
  }

  cord.addEventListener('pointerup', endDrag);
  cord.addEventListener('pointercancel', endDrag);
  cord.addEventListener('lostpointercapture', endDrag);

  /* الكيبورد: Enter أو Space */
  cord.addEventListener('click', function (e) {
    /* النقر باللمس أو الماوس متغطي في pointerup؛ ده للكيبورد بس */
    if (performance.now() - lastPointerAt < 700) return;
    pullState.y = 0;
    pullState.v = 1400;
    startLoop();
  });

  renderCord();

  /* ---------- التابات ---------- */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var panels = {
    login: document.getElementById('panelLogin'),
    signup: document.getElementById('panelSignup')
  };

  function selectTab(name) {
    tabs.forEach(function (t) {
      var active = t.dataset.tab === name;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.tabIndex = active ? 0 : -1;
    });
    Object.keys(panels).forEach(function (k) {
      panels[k].hidden = k !== name;
    });

    var activeTab = tabs.filter(function (t) { return t.dataset.tab === name; })[0];
    if (activeTab && activeTab.dataset.title) {
      authTitle.textContent = activeTab.dataset.title;
      authSub.textContent = activeTab.dataset.sub || '';
    }
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () { selectTab(t.dataset.tab); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var i = tabs.indexOf(t);
      var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      selectTab(next.dataset.tab);
    });
  });

  /* ---------- التحقق ---------- */

  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function fieldOf(input) {
    return input.closest('.field');
  }

  function setError(input, msg) {
    var f = fieldOf(input);
    if (!f) return;
    var err = f.querySelector('.field__err');
    if (msg) {
      f.classList.add('is-error');
      if (err) err.textContent = msg;
      input.setAttribute('aria-invalid', 'true');
    } else {
      f.classList.remove('is-error');
      if (err) err.textContent = '';
      input.removeAttribute('aria-invalid');
    }
  }

  function validate(form) {
    var firstBad = null;
    var inputs = Array.prototype.slice.call(form.querySelectorAll('input'));

    inputs.forEach(function (input) {
      var v = input.value.trim();
      var msg = '';

      if (input.type === 'email') {
        if (!v) msg = input.getAttribute('data-msg-empty') || 'اكتب بريدك الإلكتروني';
        else if (!emailRe.test(v)) msg = input.getAttribute('data-msg-invalid') || 'صيغة البريد الإلكتروني غير صحيحة';
      } else if (input.type === 'password') {
        var min = parseInt(input.getAttribute('data-min') || '1', 10);
        if (!v) msg = input.getAttribute('data-msg-empty') || 'اكتب كلمة السر';
        else if (v.length < min) msg = input.getAttribute('data-msg-short') || ('كلمة السر يجب أن تكون ' + min + ' أحرف على الأقل');
      } else if (input.type === 'text') {
        if (v.length < 2) msg = input.getAttribute('data-msg-empty') || 'اكتب اسمك';
      }

      setError(input, msg);
      if (msg && !firstBad) firstBad = input;
    });

    if (firstBad) {
      auth.classList.remove('is-shake');
      void auth.offsetWidth;
      auth.classList.add('is-shake');
      firstBad.focus();
      return false;
    }
    return true;
  }

  Array.prototype.slice.call(document.querySelectorAll('.form input')).forEach(function (input) {
    input.addEventListener('input', function () {
      if (fieldOf(input) && fieldOf(input).classList.contains('is-error')) setError(input, '');
    });
    input.addEventListener('blur', function () {
      if (input.value.trim()) validate(input.form);
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('.form')).forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!validate(form)) return;

      var btn = form.querySelector('.btn');
      var note = form.querySelector('.form__note');
      if (!btn || btn.classList.contains('is-busy')) return;

      btn.classList.add('is-busy');
      if (note) { note.classList.remove('is-on'); note.textContent = ''; }

      window.setTimeout(function () {
        btn.classList.remove('is-busy');
        btn.classList.add('is-done');
        if (note) {
          note.textContent = btn.getAttribute('data-done') || 'تم ✓';
          note.classList.add('is-on');
        }
        window.setTimeout(function () {
          btn.classList.remove('is-done');
          if (note) note.classList.remove('is-on');
          form.reset();
        }, 2800);
      }, 850);
    });
  });

  /* ---------- التوست ---------- */

  var toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('is-on');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove('is-on');
    }, 2600);
  }

  Array.prototype.slice.call(document.querySelectorAll('.social')).forEach(function (b) {
    b.addEventListener('click', function () {
      showToast((b.getAttribute('data-toast') || 'التسجيل عبر {name} سيتوفر قريبًا').replace('{name}', b.dataset.social));
    });
  });

  var forgot = document.getElementById('forgot');
  if (forgot) {
    forgot.addEventListener('click', function (e) {
      e.preventDefault();
      showToast(forgot.getAttribute('data-toast') || 'اكتب بريدك وسنرسل لك رابط استعادة كلمة السر');
    });
  }

  /* ---------- غبار الضوء ---------- */

  var canvas = document.getElementById('dust');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  var motes = [];
  var raf = null;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  function sizeCanvas() {
    if (!canvas) return;
    var r = stage.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
  }

  function seed() {
    motes = [];
    for (var i = 0; i < 42; i++) {
      motes.push({
        x: 0.5 + (Math.random() - 0.5) * 0.7,
        y: 0.38 + Math.random() * 0.55,
        r: 0.6 + Math.random() * 1.7,
        vy: 0.00035 + Math.random() * 0.0009,
        vx: (Math.random() - 0.5) * 0.00035,
        a: 0.15 + Math.random() * 0.6,
        p: Math.random() * Math.PI * 2
      });
    }
  }

  function draw() {
    raf = null;
    if (!ctx) return;
    var w = canvas.width;
    var h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (!body.classList.contains('on')) return;

    var accent = getComputedStyle(root).getPropertyValue('--accent').trim() || '#efbe4a';
    var t = performance.now() / 1000;

    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.y -= m.vy;
      m.x += m.vx;
      if (m.y < 0.33) { m.y = 0.95; m.x = 0.5 + (Math.random() - 0.5) * 0.7; }
      var spread = 0.06 + (m.y - 0.33) * 0.62;
      var x = (0.46 + (m.x - 0.5) * spread * 2.4) * w;
      var y = m.y * h;
      var alpha = m.a * (0.55 + 0.45 * Math.sin(t * 1.6 + m.p)) * Math.min(1, (0.95 - m.y) * 4);
      if (alpha <= 0.01) continue;
      ctx.beginPath();
      ctx.fillStyle = accent;
      ctx.globalAlpha = Math.min(alpha, 0.75);
      ctx.arc(x, y, m.r * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    raf = window.requestAnimationFrame(draw);
  }

  function kick() {
    if (!raf && ctx && body.classList.contains('on')) raf = window.requestAnimationFrame(draw);
  }

  if (ctx) {
    sizeCanvas();
    seed();
    new MutationObserver(function () { kick(); }).observe(body, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', function () { sizeCanvas(); kick(); });
    kick();
  }

  /* ---------- البداية ---------- */
  selectTab('login');
  setHue(0);
  auth.setAttribute('aria-hidden', 'true');
})();
