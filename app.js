/* Hoppa bock — spring, sätt händerna på ryggen, dra upp och hoppa över bocken.
 * En spelare, ingen motståndare, ingen förlust. Svensk röst, inga lästa instruktioner.
 * Testkrok: window.__hb.state() / .spring() / .hand() / .hoppa(px) / .auto()
 */
(function () {
  'use strict';

  var c = document.getElementById('c');
  var ctx = c.getContext('2d');
  var W = 0, H = 0, DPR = 1, L = {};
  window.__errs = [];
  window.addEventListener('error', function (e) { window.__errs.push(String(e.message)); });

  var K = {
    himmel1: '#bfe6f7', himmel2: '#eaf7e4',
    gras: '#8fd06e', grasM: '#7cc25e', grasD: '#66ab4d', grasL: '#a6dd88',
    jord: '#c9a877', jordK: '#b08f5f',
    trad: '#6cab58', tradD: '#5f9c52', stam: '#a97c4e',
    hud: '#3f4348', vit: '#fffdf6',
    guld: '#ffd24a', guldK: '#dda52a',
    bock: '#e8d7b8', bockM: '#d3bd97', bockK: '#a88d63',
    horn: '#c0a67d', hornK: '#9d8259',
    scarf: '#e2574f', scarfK: '#b9413a',
    gron: '#5cc07a', gronK: '#3f9a5c'
  };

  /* ---------------- ljud ---------------- */
  var AC = null;
  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
    }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch (e) {} }
    return AC;
  }
  function ton(f1, f2, dur, typ, vol, fordroj) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + (fordroj || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = typ || 'sine';
    o.frequency.setValueAtTime(f1, t0);
    if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  function brus(dur, vol, frek) {
    var a = ac(); if (!a) return;
    var n = Math.floor(a.sampleRate * dur);
    var buf = a.createBuffer(1, n, a.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var s = a.createBufferSource(); s.buffer = buf;
    var f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = frek || 1400; f.Q.value = 0.8;
    var g = a.createGain(); g.gain.value = vol || 0.09;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }
  function ljudSteg(n) { ton(150 + (n % 2) * 34, 96, 0.07, 'triangle', 0.05); }
  function ljudStopp() { ton(220, 160, 0.09, 'triangle', 0.07); }
  function ljudHand() { ton(300, 380, 0.10, 'sine', 0.08); brus(0.07, 0.03, 900); }
  function ljudSvep() { brus(0.24, 0.05, 1900); ton(320, 640, 0.22, 'sine', 0.045); }
  function ljudLand() { ton(120, 66, 0.18, 'triangle', 0.16); brus(0.13, 0.06, 700); }
  function ljudBom() { ton(180, 120, 0.16, 'square', 0.07); ton(96, 78, 0.22, 'triangle', 0.10); }
  function ljudStjarna(n) {
    var bas = 523 * Math.pow(1.06, n || 0);
    [1, 1.25, 1.5, 2].forEach(function (m, i) { ton(bas * m, bas * m, 0.20, 'triangle', 0.085, i * 0.09); });
  }
  function ljudRes() { ton(300, 470, 0.26, 'sine', 0.09); ton(450, 700, 0.22, 'sine', 0.06, 0.05); }
  function ljudFest() {
    [523, 587, 659, 784, 880, 1047, 784, 1047].forEach(function (f, i) {
      ton(f, f, 0.24, 'triangle', 0.085, i * 0.15);
    });
  }

  /* ---------------- röst ---------------- */
  var texten = '', textTid = 99;
  function say(t) {
    texten = t; textTid = 0;
    if (window.__rost && window.__rost(t)) return true;
    return false;
  }

  /* ---------------- tillstånd ---------------- */
  var G = {
    fas: 'intro', tid: 0, lvl: 0, klara: 0, stjarnor: 0,
    kx: 0, ky: 0, run: false, steg: 0,
    drag: null, fly: null, paus: null, miss: 0,
    bockH: 0, bockMal: 0, bockVick: 0, bockGlad: 0,
    partiklar: [], festT: 0, hintT: 99, kxMal: 0, returT: 0,
    startRuta: null, igenRuta: null, hjalp: 0
  };

  /* ---------------- layout ---------------- */
  function hbFor(lvl) {
    /* bockens rygg över marken, fyra höjder */
    var u = [0.075, 0.115, 0.155, 0.195];
    if (L.land) return H * u[Math.min(3, Math.max(0, lvl))];
    return H * u[Math.min(3, Math.max(0, lvl))] * 0.80;
  }

  function layout() {
    var land = W > H * 1.02;
    L.land = land;
    L.gy = land ? H * 0.80 : H * 0.76;
    L.ks = Math.min(W, H) * (land ? 0.200 : 0.210);
    L.xs = land ? W * 0.10 : W * 0.11;
    L.bockTj = Math.max(10, L.ks * 0.22);
    L.bockLen = Math.min(W * 0.30, L.bockTj * 2.9);
    L.bx0 = land ? W * 0.45 : W * 0.36;
    L.bx1 = L.bx0 + L.bockLen;
    L.tx = L.bx0 - L.ks * 0.40;                       /* satsmärket, där hon stannar */
    L.lx = Math.min(W - L.ks * 0.60, L.bx1 + L.ks * 0.58); /* där hon landar */
    L.stjR = Math.max(11, Math.min(W, H) * 0.026);
    L.fs = Math.max(15, Math.min(W * 0.042, H * 0.040, 26));
    L.handR = Math.max(38, L.ks * 0.26);
    L.spd = Math.max(220, W * 0.40);
    G.bockMal = hbFor(G.lvl);
    if (G.bockH <= 0) G.bockH = G.bockMal;
    G.kx = Math.max(L.xs, Math.min(G.kx || L.xs, L.tx));
    berRakna();
  }

  /* höjd över marken för bågen vid andel u (0..1) mellan sats och landning */
  function bagH(u, A) { return 4 * A * u * (1 - u); }
  function bagY(u, A) { return L.gy - bagH(u, A); }

  /* lägsta höjd över bockens rygg som bågen har, i px (negativt = hon slår i) */
  function marginal(A) {
    var span = L.lx - L.tx, minst = 1e9;
    for (var i = 0; i <= 20; i++) {
      var x = L.bx0 - L.bockTj * 0.5 + (L.bx1 + L.bockTj * 0.5 - L.bx0 + L.bockTj * 0.5) * i / 20;
      var u = (x - L.tx) / span;
      if (u < 0 || u > 1) continue;
      var m = bagH(u, A) - (G.bockMal + L.bockTj * 0.95);
      if (m < minst) minst = m;
    }
    return minst;
  }
  function rensar(A) { return marginal(A) >= 0; }
  function berRakna() {
    var A = 0;
    while (A < H && !rensar(A)) A += 2;
    L.aNeed = Math.min(H * 0.8, A + 4);
  }

  /* ---------------- spel ---------------- */
  function borja() {
    G.lvl = 0; G.klara = 0; G.stjarnor = 0; G.miss = 0; G.partiklar = [];
    G.bockMal = hbFor(0); G.bockH = G.bockMal;
    G.kx = L.xs; G.fas = 'spring'; G.hintT = 0;
    berRakna();
    say('Hej! Nu hoppar vi bock!');
  }
  function omstart() {
    G.fas = 'spring'; G.lvl = 0; G.klara = 0; G.stjarnor = 0; G.miss = 0; G.partiklar = [];
    G.bockMal = hbFor(0); G.kx = L.xs; G.hintT = 0;
    berRakna();
    say('Nu springer vi igen!');
  }

  function tillHand() {
    G.run = false; G.kx = L.tx; G.fas = 'hand';
    ljudStopp();
    say('Sätt händerna på ryggen!');
  }
  function sattsHand() {
    G.fas = 'hoppa'; G.hjalp = 0;
    ljudHand();
    say('Dra upp och släpp!');
  }
  function flygStart(A) {
    var ok = rensar(A);
    G.fly = { t: 0, dur: ok ? 0.66 : 0.50, A: A, ok: ok, x0: L.tx, x1: ok ? L.lx : L.tx };
    G.fas = 'flyg';
    ljudSvep();
  }
  function landa(ok) {
    var A = G.fly.A;
    if (ok) {
      G.klara = Math.min(4, G.klara + 1);
      G.stjarnor = G.klara;
      ljudLand(); ljudStjarna(G.klara - 1);
      gnistor(L.lx, L.gy, 16);
      G.bockGlad = 1;
      var n = G.klara;
      say(n === 1 ? 'Ett hopp!' : n === 2 ? 'Två hopp!' : n === 3 ? 'Tre hopp!' : 'Fyra hopp!');
      G.fas = 'paus';
      G.paus = { t: 0, dur: 1.15, fn: function () {
        if (G.klara < 4) {
          G.lvl = G.klara;
          G.bockMal = hbFor(G.lvl);
          berRakna();
          ljudRes();
          say(G.lvl === 3 ? 'Nu är bocken hög!' : 'Bocken reser sig!');
          G.fas = 'retur'; G.returT = 0; G.kxMal = L.xs;
        } else {
          G.fas = 'fest'; G.festT = 0;
          ljudFest();
          say('Fest! Du klarade alla!');
        }
      } };
      G.fly = null;
    } else {
      G.miss++; G.bockVick = 1;
      ljudBom();
      gnistor(L.tx, L.gy, 8);
      say(G.miss >= 2 ? 'Högre! Dra högre upp!' : 'Oj! Nästan. En gång till!');
      G.fly = null;
      G.fas = 'hoppa'; G.hjalp = G.miss;
    }
  }
  function gnistor(x, y, n) {
    for (var i = 0; i < n; i++) {
      G.partiklar.push({
        x: x, y: y, vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 220 - 40,
        liv: 1, r: 3 + Math.random() * 5, rot: Math.random() * 6.28,
        f: [K.guld, K.vit, '#a8e08a', '#ffb3a0'][i % 4]
      });
    }
  }
  function konfetti() {
    for (var i = 0; i < 3; i++) {
      G.partiklar.push({
        x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 120,
        liv: 1, r: 4 + Math.random() * 6, rot: Math.random() * 6.28,
        f: [K.guld, '#ff9fb2', '#8fd8ff', '#b6f0a0', K.vit][i % 5], konf: 1
      });
    }
  }

  /* ---------------- uppdatering ---------------- */
  function uppdatera(dt) {
    G.tid += dt;
    textTid += dt;
    if (G.hintT < 90) G.hintT += dt;

    /* bocken reser sig mjukt */
    G.bockH += (G.bockMal - G.bockH) * Math.min(1, dt * 4.2);
    if (G.bockVick > 0) G.bockVick = Math.max(0, G.bockVick - dt * 1.8);
    if (G.bockGlad > 0) G.bockGlad = Math.max(0, G.bockGlad - dt * 0.7);

    /* partiklar */
    for (var i = G.partiklar.length - 1; i >= 0; i--) {
      var p = G.partiklar[i];
      p.vy += (p.konf ? 60 : 900) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += dt * (p.konf ? 3 : 6);
      p.liv -= dt * (p.konf ? 0.22 : 1.5);
      if (p.liv <= 0 || p.y > H + 40) G.partiklar.splice(i, 1);
    }

    if (G.fas === 'spring') {
      if (G.run) {
        var forr = G.kx;
        G.kx += L.spd * dt;
        if (Math.floor(G.kx / (L.ks * 0.30)) !== Math.floor(forr / (L.ks * 0.30))) {
          ljudSteg(G.steg++);
          G.ky = Math.abs(Math.sin(G.kx / (L.ks * 0.30))) * L.ks * 0.05;
        }
        if (G.kx >= L.tx) { G.ky = 0; tillHand(); }
      } else {
        G.ky *= Math.max(0, 1 - dt * 8);
      }
    } else if (G.fas === 'retur') {
      G.returT += dt;
      var u = Math.min(1, G.returT / 0.95);
      G.kx = L.lx + (L.xs - L.lx) * u;
      G.ky = Math.abs(Math.sin(u * 14)) * L.ks * 0.05;
      if (u >= 1) {
        G.ky = 0; G.kx = L.xs; G.fas = 'spring'; G.hintT = 0;
        say('Nu springer vi igen!');
      }
    } else if (G.fas === 'flyg' && G.fly) {
      var f = G.fly;
      f.t += dt / f.dur;
      if (f.t >= 1) { f.t = 1; landa(f.ok); }
    } else if (G.fas === 'paus' && G.paus) {
      G.paus.t += dt;
      if (G.paus.t >= G.paus.dur) { var fn = G.paus.fn; G.paus = null; fn(); }
    } else if (G.fas === 'fest') {
      G.festT += dt;
      if (Math.random() < dt * 12) konfetti();
    }
  }

  /* ---------------- ritning: former ---------------- */
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function ell(x, y, rx, ry, f) { ctx.fillStyle = f; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill(); }
  function star(x, y, r, f, kant) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r;
      var px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = f; ctx.fill();
    if (kant) { ctx.lineWidth = Math.max(1.5, r * 0.16); ctx.strokeStyle = kant; ctx.stroke(); }
  }
  function txt(s, x, y, stor, f, just) {
    ctx.font = '800 ' + Math.round(stor) + 'px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = just || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = f;
    ctx.fillText(s, x, y);
    ctx.textAlign = 'start';
  }
  function kapell(s, x, y, stor, f) {
    ctx.font = '800 ' + Math.round(stor) + 'px ui-rounded, "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var b = ctx.measureText(s).width + stor * 1.1;
    ctx.fillStyle = 'rgba(255,252,244,.95)';
    rr(x - b / 2, y - stor * 1.05, b, stor * 2.1, stor * 0.9); ctx.fill();
    ctx.fillStyle = f || K.hud;
    ctx.fillText(s, x, y);
    ctx.textAlign = 'start';
  }
  function vidareKnapp(cx, cy, tid, typ, tint, r) {
    var k = 1 + 0.035 * Math.sin(tid * 6.2), R = r * k;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.10)';
    ctx.beginPath(); ctx.ellipse(cx, cy + R * 0.14, R * 2.08, R * 2.0, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.2, 0, 6.3); ctx.fill();
    ctx.fillStyle = tint || '#63bda8';
    ctx.beginPath(); ctx.arc(cx, cy, R * 2.0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#fff';
    if (typ === 'play') {
      ctx.beginPath();
      ctx.moveTo(cx - R * 0.28, cy - R * 0.40);
      ctx.lineTo(cx - R * 0.28, cy + R * 0.40);
      ctx.lineTo(cx + R * 0.50, cy);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = R * 0.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.66, -2.9, 2.0); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(cx + R * 0.22, cy - R * 0.86);
      ctx.lineTo(cx + R * 1.0, cy - R * 0.6);
      ctx.lineTo(cx + R * 0.42, cy - R * 0.16);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    return { x: cx - R * 2.2, y: cy - R * 2.2, w: R * 4.4, h: R * 4.4 };
  }
  function handIkon(x, y, r, al, f) {
    /* en enkel handflata: rundade fingrar + handlov */
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(x, y);
    ctx.fillStyle = f || K.vit;
    ctx.strokeStyle = 'rgba(90,70,40,.35)';
    ctx.lineWidth = Math.max(2, r * 0.10);
    rr(-r * 0.62, -r * 0.30, r * 1.24, r * 1.10, r * 0.34); ctx.fill(); ctx.stroke();
    for (var i = 0; i < 4; i++) {
      var fx = -r * 0.52 + i * r * 0.35;
      rr(fx - r * 0.14, -r * 0.95 - (i === 1 || i === 2 ? r * 0.16 : 0), r * 0.28, r * 0.78, r * 0.14);
      ctx.fill(); ctx.stroke();
    }
    rr(-r * 0.58, r * 0.62, r * 0.42, r * 0.42, r * 0.18); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function pilUpp(x, y, h, f, al) {
    ctx.save(); ctx.globalAlpha = al;
    ctx.fillStyle = f;
    var w = h * 0.52;
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + w, y - h * 0.36);
    ctx.lineTo(x + w * 0.34, y - h * 0.36);
    ctx.lineTo(x + w * 0.34, y);
    ctx.lineTo(x - w * 0.34, y);
    ctx.lineTo(x - w * 0.34, y - h * 0.36);
    ctx.lineTo(x - w, y - h * 0.36);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---------------- ritning: bakgrund ---------------- */
  function moln(x, y, r, al) {
    ctx.save(); ctx.globalAlpha = 0.88 * al;
    ell(x, y, r * 1.5, r * 0.82, K.vit);
    ell(x - r * 0.9, y + r * 0.16, r * 0.78, r * 0.58, K.vit);
    ell(x + r * 0.95, y + r * 0.20, r * 0.7, r * 0.5, K.vit);
    ctx.restore();
  }
  function trad(x, y, r, al) {
    ctx.save(); ctx.globalAlpha = al || 1;
    ctx.fillStyle = K.stam;
    ctx.fillRect(x - r * 0.10, y - r * 0.55, r * 0.20, r * 0.58);
    ell(x, y - r * 0.86, r * 0.66, r * 0.62, K.trad);
    ell(x - r * 0.38, y - r * 0.66, r * 0.42, r * 0.40, K.tradD);
    ell(x + r * 0.34, y - r * 0.70, r * 0.44, r * 0.42, K.trad);
    ctx.restore();
  }
  function bakgrund() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, K.himmel1); g.addColorStop(0.58, K.himmel2); g.addColorStop(1, K.grasL);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    /* sol (höger om mitten, så vänstra hörnet är fritt för Kotten-fliken) */
    var sx = W * 0.63, sy = H * 0.115, sr = Math.min(W, H) * 0.050;
    ctx.fillStyle = 'rgba(255,238,170,.30)';
    ctx.beginPath(); ctx.arc(sx, sy, sr * 2.0, 0, 6.3); ctx.fill();
    ell(sx, sy, sr, sr, '#ffe27a');
    ell(sx - sr * 0.14, sy - sr * 0.14, sr * 0.6, sr * 0.6, '#fff0a8');

    moln(W * 0.30, H * 0.075, Math.min(W, H) * 0.045, 1);
    moln(W * 0.82, H * 0.055, Math.min(W, H) * 0.034, 0.85);

    /* kullar */
    var ky = L.gy - L.ks * 0.55;
    ell(W * 0.22, ky + L.ks * 0.55, W * 0.42, L.ks * 0.55, '#9ad47e');
    ell(W * 0.78, ky + L.ks * 0.62, W * 0.40, L.ks * 0.50, '#8ecb72');

    /* träd i kanten */
    trad(W * 0.06, L.gy - L.ks * 0.02, L.ks * 0.52, 1);
    trad(W * 0.90, L.gy - L.ks * 0.01, L.ks * 0.46, 1);
    trad(W * 0.96, L.gy + L.ks * 0.02, L.ks * 0.38, 1);

    /* marken */
    var gg = ctx.createLinearGradient(0, L.gy, 0, H);
    gg.addColorStop(0, K.gras); gg.addColorStop(1, K.grasD);
    ctx.fillStyle = gg; ctx.fillRect(0, L.gy, W, H - L.gy);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.fillRect(0, L.gy, W, Math.max(3, H * 0.006));

    /* grässtrån och blommor */
    var n = 26;
    for (var i = 0; i < n; i++) {
      var x = (i + 0.35) * W / n + ((i * 53) % 17);
      var y = L.gy + H * 0.02 + ((i * 71) % 60) / 60 * (H - L.gy) * 0.9;
      ctx.strokeStyle = i % 3 ? 'rgba(88,160,66,.55)' : 'rgba(120,190,90,.65)';
      ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.004);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 5, y - L.ks * 0.075); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 7, y); ctx.lineTo(x + 12, y - L.ks * 0.055); ctx.stroke();
    }
    for (var b = 0; b < 5; b++) {
      var bx = W * (0.16 + b * 0.17), by = L.gy + H * 0.03 + (b % 2) * H * 0.02;
      ell(bx, by, L.ks * 0.026, L.ks * 0.026, b % 2 ? '#fff6a8' : '#ffd6e2');
      ell(bx, by, L.ks * 0.010, L.ks * 0.010, '#f6b93b');
    }

    /* kritstreck där hon stannar och satsar */
    ctx.save();
    ctx.strokeStyle = 'rgba(255,253,246,.85)';
    ctx.lineWidth = Math.max(3, L.ks * 0.028);
    ctx.setLineDash([Math.max(6, L.ks * 0.07), Math.max(6, L.ks * 0.06)]);
    ctx.beginPath(); ctx.moveTo(L.tx, L.gy + L.ks * 0.04); ctx.lineTo(L.tx, L.gy - L.ks * 0.02); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- ritning: bocken ---------------- */
  function bockRita(tid) {
    var hb = G.bockH;
    var x0 = L.bx0, x1 = L.bx1;
    var vick = G.bockVick > 0 ? Math.sin(G.bockVick * 26) * G.bockVick * 0.10 : 0;
    var glad = G.bockGlad > 0 ? Math.min(1, G.bockGlad * 1.6) : 0;
    var fest = G.fas === 'fest' ? 1 : 0;
    var tj = L.bockTj;

    ctx.save();
    ctx.translate(0, 0);
    ctx.rotate(vick * 0.06);

    /* skugga */
    ctx.save(); ctx.globalAlpha = 0.20;
    ell((x0 + x1) / 2, L.gy + tj * 0.20, (x1 - x0) * 0.62, tj * 0.42, '#2f4a24');
    ctx.restore();

    /* kroppens mått: kort och rund kropp, benen blir längre när bocken reser sig */
    var len = x1 - x0;
    var bodyH = Math.min(tj * 1.20, hb * 0.60);
    var bodyTop = L.gy - hb, bodyBot = bodyTop + bodyH;

    /* ben: fyra ben från kroppens undersida ned till marken */
    var benX = [x0 + len * 0.13, x0 + len * 0.27, x1 - len * 0.29, x1 - len * 0.15];
    for (var i = 0; i < benX.length; i++) {
      var bw2 = tj * 0.30;
      ctx.fillStyle = K.bockM;
      rr(benX[i] - bw2 / 2, bodyBot - tj * 0.18, bw2, (L.gy - bodyBot) + tj * 0.18, bw2 * 0.45);
      ctx.fill();
      ctx.fillStyle = K.bockK;
      rr(benX[i] - bw2 * 0.78, L.gy - tj * 0.20, bw2 * 1.56, tj * 0.24, tj * 0.10);
      ctx.fill();
    }

    /* kroppen */
    ctx.fillStyle = K.bock;
    rr(x0, bodyTop, len, bodyH, bodyH * 0.42);
    ctx.fill();
    /* manke vid bogen, så siluetten lutar framåt som en bock */
    ell(x1 - len * 0.18, bodyTop + bodyH * 0.30, len * 0.26, bodyH * 0.46, K.bock);
    /* ljus rygg */
    ctx.fillStyle = 'rgba(255,255,255,.34)';
    rr(x0 + len * 0.10, bodyTop + bodyH * 0.10, len * 0.62, bodyH * 0.20, bodyH * 0.10);
    ctx.fill();
    /* mage */
    ctx.fillStyle = 'rgba(168,141,99,.20)';
    rr(x0 + len * 0.08, bodyBot - bodyH * 0.32, len * 0.72, bodyH * 0.24, bodyH * 0.12);
    ctx.fill();

    /* huvudet vid bortre änden, vänt nedåt */
    var hx = x1 + tj * 0.10 + (glad + fest) * tj * 0.10;
    var hy = bodyTop + bodyH * 0.52 + (glad + fest) * -hb * 0.30;
    var hw = tj * 0.92, hh = tj * 0.74;
    /* horn: två spetsiga horn som pekar uppåt och lite bakåt */
    ctx.fillStyle = '#b08e5e';
    for (var k = 0; k < 2; k++) {
      var bx = hx - hw * 0.34 + k * hw * 0.42, by = hy - hh * 0.56;
      ctx.beginPath();
      ctx.moveTo(bx - hw * 0.14, by);
      ctx.quadraticCurveTo(bx - hw * 0.30, by - hh * 0.92, bx - hw * 0.42, by - hh * 1.62);
      ctx.quadraticCurveTo(bx - hw * 0.02, by - hh * 0.78, bx + hw * 0.14, by);
      ctx.closePath(); ctx.fill();
    }
    /* öron: små, lågt på sidan av huvudet */
    ell(hx - hw * 0.80, hy + hh * 0.14, hw * 0.30, hh * 0.16, K.bockK);
    /* huvud */
    ell(hx, hy, hw, hh, K.bock);
    /* nos */
    ell(hx + hw * 0.50, hy + hh * 0.20, hw * 0.42, hh * 0.44, K.bockM);
    ell(hx + hw * 0.72, hy + hh * 0.26, hw * 0.11, hh * 0.12, '#8a6a4c');
    /* skägg under hakan */
    ctx.fillStyle = K.bockK;
    ctx.beginPath();
    ctx.moveTo(hx + hw * 0.24, hy + hh * 0.60);
    ctx.lineTo(hx + hw * 0.46, hy + hh * 1.34);
    ctx.lineTo(hx + hw * 0.02, hy + hh * 0.70);
    ctx.closePath(); ctx.fill();
    /* öga */
    var oppen = glad > 0.2 || fest || G.fas === 'hand' || G.fas === 'hoppa';
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = Math.max(2, tj * 0.11); ctx.lineCap = 'round';
    if (oppen) {
      ell(hx + hw * 0.02, hy - hh * 0.14, hw * 0.15, hh * 0.19, '#4a3a28');
      ell(hx - hw * 0.03, hy - hh * 0.21, hw * 0.06, hh * 0.07, '#fff');
    } else {
      ctx.beginPath();
      ctx.moveTo(hx - hw * 0.16, hy - hh * 0.12);
      ctx.quadraticCurveTo(hx + hw * 0.02, hy + hh * 0.04, hx + hw * 0.20, hy - hh * 0.12);
      ctx.stroke();
    }
    /* leende */
    ctx.beginPath();
    ctx.moveTo(hx + hw * 0.40, hy + hh * 0.56);
    ctx.quadraticCurveTo(hx + hw * 0.62, hy + hh * 0.68, hx + hw * 0.80, hy + hh * 0.48);
    ctx.stroke();

    /* halsduk runt halsen, mellan kropp och huvud */
    ctx.fillStyle = K.scarf;
    rr(x1 - tj * 0.46, bodyTop + bodyH * 0.04, tj * 0.50, bodyH * 0.94, tj * 0.14); ctx.fill();
    ctx.fillStyle = K.scarfK;
    rr(x1 - tj * 0.52, bodyTop + bodyH * 0.02, tj * 0.22, bodyH * 0.34, tj * 0.08); ctx.fill();

    /* svans */
    ctx.strokeStyle = K.bockM; ctx.lineWidth = Math.max(4, tj * 0.24); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0 + tj * 0.12, bodyTop + bodyH * 0.26);
    ctx.quadraticCurveTo(x0 - tj * 0.62, bodyTop + bodyH * 0.10 + Math.sin(tid * 4) * tj * 0.14, x0 - tj * 0.58, bodyTop - tj * 0.36);
    ctx.stroke();

    ctx.restore();

    /* handflata på ryggen: pulserar medan barnet ska sätta händerna där */
    if (G.fas === 'hand') {
      var hxp = (x0 + x1) / 2, hyp = L.gy - hb * 1.02;
      var pul = 1 + 0.12 * Math.sin(tid * 5.2);
      ctx.save(); ctx.globalAlpha = 0.30;
      ctx.fillStyle = K.guld;
      ctx.beginPath(); ctx.arc(hxp, hyp, L.handR * 1.5 * pul, 0, 6.3); ctx.fill();
      ctx.restore();
      handIkon(hxp, hyp, L.handR * 0.72 * pul, 0.98, K.vit);
    }
  }

  /* ---------------- ritning: Kotten ---------------- */
  function kottenRita(tid) {
    var x = G.kx, y = L.gy - (G.ky || 0);
    var tilt = 0, sq = 1, wave = 0;
    if (G.fas === 'flyg' && G.fly) {
      var f = G.fly;
      var u = f.t;
      x = f.x0 + (f.x1 - f.x0) * u;
      y = bagY(u, f.A);
      tilt = (f.ok ? 1 : 0.5) * (0.30 * Math.sin(u * Math.PI)) * (u < 0.5 ? 1 : -1) * 0.6;
      wave = 1;
      sq = 1.04;
    } else if (G.fas === 'hoppa') {
      sq = 0.96; tilt = 0.10;
    } else if (G.fas === 'fest') {
      y = L.gy - Math.abs(Math.sin(tid * 4.6)) * L.ks * 0.16;
      wave = Math.abs(Math.sin(tid * 4.6)) > 0.4 ? 1 : 0.2;
    }
    ctx.save();
    ctx.translate(x, y);
    if (tilt) ctx.rotate(tilt);
    if (sq !== 1) ctx.scale(1 / Math.sqrt(sq), sq);
    if (window.KOTTEN && KOTTEN.drawAtFeet) KOTTEN.drawAtFeet(ctx, 0, 0, L.ks, { wave: wave });
    ctx.restore();

    /* skugga */
    ctx.save(); ctx.globalAlpha = 0.18;
    var sk = Math.max(0.35, 1 - Math.max(0, (L.gy - y) / (L.ks * 3)));
    ell(x, L.gy + L.ks * 0.035, L.ks * 0.34 * sk, L.ks * 0.085 * sk, '#2f4a24');
    ctx.restore();
  }

  /* ---------------- ritning: bågen ---------------- */
  function bagRita(A, farg, bredd, prick) {
    var n = 30;
    ctx.save();
    ctx.strokeStyle = farg;
    ctx.lineWidth = bredd;
    ctx.lineCap = 'round';
    if (prick) ctx.setLineDash([bredd * 1.6, bredd * 2.2]);
    ctx.beginPath();
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var x = L.tx + (L.lx - L.tx) * u;
      var y = bagY(u, A);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  function forhandsvisning(tid) {
    if (G.fas !== 'hoppa') return;
    /* mål­bågen: så högt behöver hon dra */
    bagRita(L.aNeed, 'rgba(255,255,255,.42)', Math.max(3, L.ks * 0.035), true);
    var A = G.drag ? G.drag.A : 0;
    if (A > 6) {
      var ok = rensar(A);
      bagRita(A, ok ? 'rgba(92,192,122,.95)' : 'rgba(255,255,255,.90)', Math.max(4, L.ks * 0.045), true);
      /* ring vid fingret */
      var u = 0.5;
      var fx = L.tx + (L.lx - L.tx) * u, fy = bagY(u, A);
      ctx.save();
      ctx.strokeStyle = ok ? K.gron : 'rgba(255,253,246,.9)';
      ctx.lineWidth = Math.max(3, L.ks * 0.03);
      ctx.beginPath(); ctx.arc(fx, fy, L.ks * 0.11, 0, 6.3); ctx.stroke();
      ctx.restore();
      if (ok) {
        ctx.save(); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(tid * 8);
        ctx.fillStyle = K.gron;
        ctx.beginPath(); ctx.arc(fx, fy, L.ks * 0.055, 0, 6.3); ctx.fill();
        ctx.restore();
      }
    }
    /* hjälp efter två bommar */
    if (G.hjalp >= 2) {
      pilUpp(L.tx + (L.lx - L.tx) * 0.5, bagY(0.5, L.aNeed) - L.ks * 0.20, L.ks * 0.55, K.guld, 0.55 + 0.35 * Math.sin(tid * 4));
    }
  }

  /* ---------------- ritning: huvudbild ---------------- */
  function rita() {
    var tid = G.tid;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    bakgrund();
    bockRita(tid);
    kottenRita(tid);
    forhandsvisning(tid);

    /* partiklar */
    for (var p = 0; p < G.partiklar.length; p++) {
      var pa = G.partiklar[p];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pa.liv));
      ctx.translate(pa.x, pa.y); ctx.rotate(pa.rot);
      ctx.fillStyle = pa.f;
      ctx.fillRect(-pa.r / 2, -pa.r / 2, pa.r, pa.r * (pa.konf ? 1.5 : 1));
      ctx.restore();
    }

    /* stjärnor */
    var r = L.stjR;
    var px1 = W - r * 2.1, py1 = r * 2.1;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#fffdf6';
    rr(px1 - r * 6.6, py1 - r * 1.75, r * 8.1, r * 3.5, r * 1.15); ctx.fill();
    ctx.strokeStyle = 'rgba(96,84,62,.28)'; ctx.lineWidth = Math.max(1.5, r * 0.14);
    rr(px1 - r * 6.6, py1 - r * 1.75, r * 8.1, r * 3.5, r * 1.15); ctx.stroke();
    ctx.restore();
    for (var stj = 0; stj < 4; stj++) {
      var x = px1 - stj * r * 2.0, y = py1;
      if (stj < G.stjarnor) star(x, y, r, K.guld, K.guldK);
      else star(x, y, r, '#ded2ba', '#9a8a6c');
    }

    /* pratbubbla */
    if (textTid < 4.2 && texten) {
      var al = textTid < 3.4 ? 1 : 1 - (textTid - 3.4) / 0.8;
      ctx.save(); ctx.globalAlpha = Math.max(0, al);
      kapell(texten, W / 2, H * (L.land ? 0.070 : 0.062), L.fs);
      ctx.restore();
    }

    /* intro */
    if (G.fas === 'intro') {
      ctx.fillStyle = 'rgba(32,52,30,.30)';
      ctx.fillRect(0, 0, W, H);
      var bh3 = Math.min(H * 0.38, W * 0.44);
      var cy = H * 0.44 - bh3 * 0.06;
      var bw = Math.min(W * 0.78, H * 0.88);
      ctx.save();
      ctx.fillStyle = 'rgba(255,252,244,.96)';
      rr(W / 2 - bw / 2, cy - bh3 * 0.5, bw, bh3, Math.min(bw, bh3) * 0.12); ctx.fill();
      txt('HOPPA BOCK', W / 2, cy - bh3 * 0.12, Math.min(W, H) * 0.105, '#6a4a26');
      txt('spring och hoppa över', W / 2, cy + bh3 * 0.20, Math.min(W, H) * 0.044, '#8a6a44');
      ctx.restore();
      var br = Math.min(W, H) * 0.050;
      var kn = vidareKnapp(W / 2, cy + bh3 * 0.5 + br * 2.7, tid, 'play', '#63bda8', br);
      G.startRuta = kn;
    }

    /* fest */
    if (G.fas === 'fest') {
      var pul = 1 + 0.05 * Math.sin(tid * 3);
      kapell('FEST!', W / 2, H * 0.17, L.fs * 1.9 * pul, '#6a4a26');
      G.igenRuta = vidareKnapp(W * 0.87, H * 0.85, tid, 'igen', '#e8955f', Math.min(W, H) * 0.044);
    } else G.igenRuta = null;

    /* hjälpande prickad väg i spring-fasen */
    if (G.fas === 'spring' && G.hintT < 4) {
      var al2 = 0.30 + 0.22 * Math.sin(tid * 4);
      ctx.save();
      ctx.globalAlpha = al2;
      ctx.strokeStyle = K.vit;
      ctx.lineWidth = Math.max(4, L.ks * 0.045);
      ctx.lineCap = 'round';
      ctx.setLineDash([Math.max(6, L.ks * 0.05), Math.max(9, L.ks * 0.09)]);
      var x1 = Math.max(G.kx + L.ks * 0.30, L.tx - L.ks * 0.10);
      ctx.beginPath();
      ctx.moveTo(x1, L.gy - L.ks * 0.02);
      ctx.lineTo(L.tx - L.ks * 0.04, L.gy - L.ks * 0.02);
      ctx.stroke();
      ctx.restore();
      /* liten pil framåt */
      ctx.save();
      ctx.globalAlpha = al2 + 0.10;
      ctx.fillStyle = K.vit;
      var ax = L.tx + L.ks * 0.10, ay = L.gy - L.ks * 0.02, ah = L.ks * 0.10;
      ctx.beginPath();
      ctx.moveTo(ax + ah, ay);
      ctx.lineTo(ax - ah * 0.5, ay - ah * 0.8);
      ctx.lineTo(ax - ah * 0.5, ay + ah * 0.8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------------- inmatning ---------------- */
  function pos(e) {
    var r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left), y: (e.clientY - r.top) };
  }
  function iRuta(p, r) { return r && p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h; }

  function ner(e) {
    var p = pos(e);
    ac();
    if (G.fas === 'intro') { borja(); return; }
    if (G.fas === 'fest') { if (iRuta(p, G.igenRuta)) omstart(); return; }
    if (G.fas === 'spring') { G.run = true; e.preventDefault(); return; }
    if (G.fas === 'hand') {
      var hx = (L.bx0 + L.bx1) / 2, hy = L.gy - G.bockH * 1.02;
      if (Math.hypot(p.x - hx, p.y - hy) < L.handR * 2.0) { sattsHand(); }
      else if (G.hintT > 1.4) { say('Sätt händerna på ryggen!'); G.hintT = 0; }
      return;
    }
    if (G.fas === 'hoppa') {
      G.drag = { y0: p.y, y: p.y, A: 0 };
      e.preventDefault();
    }
  }
  function flytt(e) {
    if (!G.drag) return;
    var p = pos(e);
    G.drag.y = p.y;
    G.drag.A = Math.max(0, Math.min(H * 0.78, G.drag.y0 - p.y));
    e.preventDefault();
  }
  function upp() {
    if (G.fas === 'spring') { G.run = false; return; }
    if (!G.drag) return;
    var A = G.drag.A;
    G.drag = null;
    if (A < 12) return;
    flygStart(A);
  }

  c.addEventListener('pointerdown', ner, { passive: false });
  c.addEventListener('pointermove', flytt, { passive: false });
  window.addEventListener('pointerup', upp);
  window.addEventListener('pointercancel', function () { G.drag = null; G.run = false; });
  c.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------------- testkrok ---------------- */
  window.__hb = {
    state: function () {
      return {
        fas: G.fas, lvl: G.lvl, stjarnor: G.stjarnor, miss: G.miss,
        kx: Math.round(G.kx), bockH: Math.round(G.bockH), bockMal: Math.round(G.bockMal),
        aNeed: Math.round(L.aNeed), x: Math.round(W), y: Math.round(H),
        land: !!L.land, fel: window.__errs.slice(0, 4)
      };
    },
    spring: function () {
      if (G.fas !== 'spring') return false;
      G.run = true;
      return true;
    },
    hand: function () {
      if (G.fas !== 'hand') return false;
      sattsHand();
      return true;
    },
    hoppa: function (px) {
      if (G.fas !== 'hoppa') return false;
      flygStart(px == null ? L.aNeed + 6 : px);
      return true;
    },
    auto: function () {
      if (G.fas === 'intro') { borja(); return 'start'; }
      if (G.fas === 'spring') { G.run = true; G.kx = L.tx; return 'spring'; }
      if (G.fas === 'hand') { sattsHand(); return 'hand'; }
      if (G.fas === 'hoppa') { flygStart(L.aNeed + 6); return 'hoppa'; }
      if (G.fas === 'fest') return 'fest';
      return G.fas;
    },
    rensar: function (A) { return rensar(A); },
    dbg: function () {
      return {
        gy: Math.round(L.gy), ks: Math.round(L.ks), tx: Math.round(L.tx), lx: Math.round(L.lx),
        bx0: Math.round(L.bx0), bx1: Math.round(L.bx1), aNeed: Math.round(L.aNeed),
        marginalNeed: Math.round(marginal(L.aNeed)), marginalHalf: Math.round(marginal(L.aNeed * 0.5))
      };
    }
  };

  /* ---------------- start ---------------- */
  function storlek() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
    c.style.width = W + 'px'; c.style.height = H + 'px';
    layout();
  }
  window.addEventListener('resize', storlek);
  window.addEventListener('orientationchange', function () { setTimeout(storlek, 120); });
  storlek();
  G.kx = L.xs;
  G.fas = 'intro';

  var sist = performance.now();
  function varv(now) {
    var dt = Math.min(0.05, (now - sist) / 1000);
    sist = now;
    try {
      uppdatera(dt);
      rita();
    } catch (err) {
      window.__errs.push(String(err && err.message || err));
    }
    requestAnimationFrame(varv);
  }
  requestAnimationFrame(varv);
})();
