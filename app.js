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

  /* ---------- الخيط: بندول حقيقي ---------- */

  var AX = 286, AY = 210, LEN = 140;  /* نقطة تعليق الخيط وطوله بوحدات الـSVG */
  var T_SWING = 1.05;                 /* مدة الذبذبة الكاملة بالثانية */
  var W0 = 2 * Math.PI / T_SWING;
  var ZETA = 0.09;                    /* التخميد */
  var DAMP = 2 * ZETA * W0;
  var KR = 260, CR = 26;              /* مرونة الخيط نفسه */
  var MAX_STRETCH = 0.55;             /* أقصى شد */
  var FIRE = 0.13;                    /* نسبة الشد اللي بتشغّل اللمبة */
  var MAX_ANGLE = 0.85;               /* أقصى ميل */
  var DT = 1 / 240;                   /* خطوة الفيزياء الثابتة */

  var lineEl = document.querySelector('.cord__line');
  var knobEl = document.querySelector('.cord__knob');
  var lampSvg = document.querySelector('.lamp');

  var theta = 0, omega = 0;   /* زاوية الميل وسرعتها */
  var rad = LEN, radV = 0;    /* طول الخيط وسرعة تغيّره */
  var dragging = false, armed = false, rafId = 0, lastT = 0, acc = 0;
  var pointerId = null, moved = 0, lastPointerAt = 0;
  var grabX = 0, grabY = 0, prevTheta = 0, prevTime = 0, U = 1;

  function refreshScale() {
    var b = lampSvg ? lampSvg.getBoundingClientRect() : null;
    U = b && b.width > 0 ? b.width / 500 : 1;
  }

  function beadX() { return AX + rad * Math.sin(theta); }
  function beadY() { return AY + rad * Math.cos(theta); }

  function renderCord() {
    var bx = beadX(), by = beadY();
    var ux = Math.sin(theta), uy = Math.cos(theta);
    var tipX = bx - ux * 12, tipY = by - uy * 12;
    /* ارتخاء لو الخيط قصير + انحناء بيمشي ورا الحركة */
    var slack = Math.max(0, LEN - rad);
    var sag = slack * 0.4 - omega * 4.5;
    var dx = tipX - AX, dy = tipY - AY;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    /* قوس ناعم بدرجتين عشان الخيط يبقى منحنى متصل من غير كسر */
    var nx = dy / len, ny = -dx / len;
    var c1x = AX + (tipX - AX) * 0.33 + nx * sag * 0.55;
    var c1y = AY + (tipY - AY) * 0.33 + ny * sag * 0.55;
    var c2x = AX + (tipX - AX) * 0.72 + nx * sag * 0.95;
    var c2y = AY + (tipY - AY) * 0.72 + ny * sag * 0.95;
    lineEl.setAttribute('d', 'M' + AX + ' ' + AY + ' C' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ' ' + c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ' ' + tipX.toFixed(2) + ' ' + tipY.toFixed(2));
    knobEl.style.transform = 'translate(' + (bx - AX).toFixed(2) + 'px,' + (by - AY - LEN).toFixed(2) + 'px)';
    cord.style.transform = 'translateX(' + ((bx - AX) * U).toFixed(2) + 'px)';
  }

  function physics(h) {
    if (dragging) return;
    /* بندول مخمّد:  θ'' = -(g/L)·sin θ - c·ω */
    omega += (-W0 * W0 * Math.sin(theta) - DAMP * omega) * h;
    theta += omega * h;
    /* الخيط نفسه مرن شوية */
    radV += (-KR * (rad - LEN) - CR * radV) * h;
    rad += radV * h;
    if (rad < LEN * 0.9) { rad = LEN * 0.9; radV = 0; }
    if (theta > 1.4) { theta = 1.4; omega = -omega * 0.5; }
    if (theta < -1.4) { theta = -1.4; omega = -omega * 0.5; }
  }

  function frame(t) {
    rafId = 0;
    var dt = lastT ? (t - lastT) / 1000 : 1 / 60;
    lastT = t;
    if (dt > 0.1) dt = 0.1;

    /* وقت متراكم بخطوة ثابتة، عشان الحركة تبقى واحدة على أي شاشة */
    acc += dt;
    while (acc >= DT) { physics(DT); acc -= DT; }

    if (dragging) {
      var now = t / 1000;
      if (prevTime) {
        var inst = (theta - prevTheta) / Math.max(0.001, now - prevTime);
        omega = omega * 0.55 + inst * 0.45;
      }
      prevTheta = theta;
      prevTime = now;
    }

    renderCord();

    var calm = !dragging && Math.abs(theta) < 0.001 && Math.abs(omega) < 0.01 &&
               Math.abs(rad - LEN) < 0.05 && Math.abs(radV) < 0.5;
    if (calm) {
      theta = 0; omega = 0; rad = LEN; radV = 0;
      renderCord();
      lastT = 0; acc = 0;
      return;
    }
    rafId = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (rafId) return;
    rafId = window.requestAnimationFrame(frame);
  }

  function pointFromEvent(e) {
    var b = lampSvg.getBoundingClientRect();
    var s = b.width > 0 ? b.width / 500 : 1;
    return { x: (e.clientX - b.left) / s, y: (e.clientY - b.top) / s };
  }

  cord.addEventListener('pointerdown', function (e) {
    if (e.button != null && e.button !== 0) return;
    refreshScale();
    dragging = true;
    pointerId = e.pointerId;
    moved = 0;
    armed = false;
    var p = pointFromEvent(e);
    grabX = beadX() - p.x;
    grabY = beadY() - p.y;
    prevTheta = theta;
    prevTime = performance.now() / 1000;
    stage.classList.add('is-dragging');
    if (cord.setPointerCapture) {
      try { cord.setPointerCapture(pointerId); } catch (err) {}
    }
    if (e.cancelable) e.preventDefault();
    startLoop();
  });

  cord.addEventListener('pointermove', function (e) {
    if (!dragging || e.pointerId !== pointerId) return;
    var p = pointFromEvent(e);
    var dx = p.x + grabX - AX;
    var dy = p.y + grabY - AY;
    var dist = Math.sqrt(dx * dx + dy * dy) || 1;
    if (Math.abs(dist - LEN) > moved) moved = Math.abs(dist - LEN);
    var minR = LEN * 0.82, maxR = LEN * (1 + MAX_STRETCH);
    rad = Math.min(maxR, Math.max(minR, dist));
    theta = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, Math.atan2(dx, dy)));
    if (!armed && rad >= LEN * (1 + FIRE)) {
      armed = true;
      toggleCord();
    }
    startLoop();
    if (e.cancelable) e.preventDefault();
  });

  function endDrag() {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    if (cord.releasePointerCapture && pointerId != null) {
      try { cord.releasePointerCapture(pointerId); } catch (err) {}
    }
    pointerId = null;
    lastPointerAt = performance.now();

    if (moved < 6) {
      /* نقرة: تشغيل + دفعة صغيرة تبدأ الذبذبة */
      if (!armed) { armed = true; toggleCord(); }
      rad = LEN * 1.12;
      radV = -30;
      omega = (Math.random() < 0.5 ? -1 : 1) * 0.9;
    } else if (Math.abs(omega) < 0.35) {
      /* شد لتحت لوحده: لمسة ميل صغيرة عشان الخيط يتمايل طبيعي */
      omega += (Math.random() < 0.5 ? -1 : 1) * 0.45;
    }
    startLoop();
  }

  cord.addEventListener('pointerup', endDrag);
  cord.addEventListener('pointercancel', endDrag);
  cord.addEventListener('lostpointercapture', endDrag);

  /* الكيبورد */
  cord.addEventListener('click', function () {
    if (performance.now() - lastPointerAt < 700) return;
    if (!armed) { armed = true; toggleCord(); }
    rad = LEN * 1.12;
    radV = -30;
    omega = (Math.random() < 0.5 ? -1 : 1) * 0.9;
    armed = false;
    startLoop();
  });

  window.addEventListener('resize', function () { refreshScale(); renderCord(); });
  refreshScale();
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
