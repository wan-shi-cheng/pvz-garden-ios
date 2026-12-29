/* 植物大战僵尸 · 花园保卫战（iOS 触屏版 / Capacitor WKWebView 内核）
 * 画面与音效全部由 Canvas 2D + WebAudio 程序化绘制，不依赖外部素材。 */
(function () {
  'use strict';

  // ================= 基础常量 =================
  var VW = 1280, VH = 720;
  var GRID = { x: 192, y: 168, cols: 9, rows: 5, cw: 96, ch: 96 };
  GRID.w = GRID.cols * GRID.cw;
  GRID.h = GRID.rows * GRID.ch;
  GRID.r = GRID.x + GRID.w;
  GRID.b = GRID.y + GRID.h;
  var TAU = Math.PI * 2;
  var FONT = '-apple-system, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); }
  function hash(n) { var s = Math.sin(n) * 43758.5453; return s - Math.floor(s); }
  function colX(c) { return GRID.x + c * GRID.cw + GRID.cw / 2; }
  function rowY(r) { return GRID.y + r * GRID.ch + GRID.ch / 2; }
  function groundY(r) { return GRID.y + r * GRID.ch + 78; }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    roundRectPath(ctx, x, y, w, h, r);
  }
  function fillRound(ctx, x, y, w, h, r, fill, stroke, lw) {
    ctx.beginPath();
    roundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 2;
      ctx.stroke();
    }
  }
  function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  // ================= HUD 布局（舞台坐标 1280x720） =================
  var HUD = {
    sun: { x: 16, y: 14, w: 156, h: 108 },
    cardsX: 186, cardsY: 22, cardW: 96, cardH: 100, cardGap: 8,
    shovel: { x: 814, y: 20, w: 84, h: 104 },
    bar: { x: 922, y: 68, w: 238, h: 18 },
    pause: { x: 1208, y: 26, w: 56, h: 56 }
  };
  function cardRect(i) {
    return { x: HUD.cardsX + i * (HUD.cardW + HUD.cardGap), y: HUD.cardsY, w: HUD.cardW, h: HUD.cardH };
  }

  // ================= 数值定义 =================
  var DIFFS = {
    easy: { label: '简单', hp: 0.8, speed: 0.9, eat: 0.82, sunStart: 200, skySun: 6.5, firstSun: 3.5, zombieGap: 1.12 },
    normal: { label: '普通', hp: 1.0, speed: 1.0, eat: 1.0, sunStart: 150, skySun: 8.0, firstSun: 4.5, zombieGap: 1.0 },
    hard: { label: '困难', hp: 1.3, speed: 1.08, eat: 1.15, sunStart: 100, skySun: 9.5, firstSun: 5.5, zombieGap: 0.9 }
  };

  var PLANTS = {
    sunflower: { name: '向日葵', cost: 50, cd: 7, hp: 300, kind: 'sun', produce: 8.5, first: 5 },
    peashooter: { name: '豌豆射手', cost: 100, cd: 7, hp: 300, kind: 'shooter', dmg: 20, rate: 1.4 },
    wallnut: { name: '坚果墙', cost: 50, cd: 20, hp: 4000, kind: 'wall' },
    snowpea: { name: '寒冰射手', cost: 175, cd: 9, hp: 300, kind: 'shooter', dmg: 20, rate: 1.4, ice: true },
    repeater: { name: '双发射手', cost: 200, cd: 10, hp: 300, kind: 'shooter', dmg: 20, rate: 1.5, double: true },
    cherry: { name: '樱桃炸弹', cost: 150, cd: 24, hp: 9999, kind: 'bomb', fuse: 0.9, boom: 1800 }
  };
  var CARD_ORDER = ['sunflower', 'peashooter', 'wallnut', 'snowpea', 'repeater', 'cherry'];

  var ZOMBIES = {
    normal: { name: '普通僵尸', hp: 200, armor: 0, speed: 21, eat: 100 },
    cone: { name: '路障僵尸', hp: 200, armor: 370, speed: 21, eat: 100 },
    bucket: { name: '铁桶僵尸', hp: 200, armor: 1100, speed: 19, eat: 100 },
    fast: { name: '疾行僵尸', hp: 160, armor: 0, speed: 46, eat: 120 }
  };

  function buildWaves() {
    return [
      { t: 20, spawns: [{ type: 'normal', n: 1 }] },
      { t: 40, spawns: [{ type: 'normal', n: 2, gap: 2.4 }] },
      { t: 60, spawns: [{ type: 'normal', n: 2, gap: 2.0 }, { type: 'cone', n: 1, at: 1.4 }] },
      { t: 82, spawns: [{ type: 'normal', n: 3, gap: 1.6 }, { type: 'cone', n: 1, at: 2.4 }] },
      { t: 104, big: true, spawns: [{ type: 'normal', n: 3, gap: 1.2 }, { type: 'cone', n: 2, gap: 1.6, at: 2.2 }] },
      { t: 128, spawns: [{ type: 'normal', n: 2, gap: 1.8 }, { type: 'fast', n: 2, gap: 2.0, at: 3.2 }] },
      { t: 152, spawns: [{ type: 'normal', n: 2, gap: 1.8 }, { type: 'cone', n: 2, gap: 1.8, at: 1.6 }, { type: 'bucket', n: 1, at: 3.6 }] },
      { t: 178, spawns: [{ type: 'cone', n: 3, gap: 1.4 }, { type: 'fast', n: 2, gap: 1.4, at: 2.6 }, { type: 'normal', n: 2, gap: 1.2, at: 4.8 }] },
      { t: 204, big: true, spawns: [{ type: 'cone', n: 3, gap: 1.3 }, { type: 'bucket', n: 2, gap: 1.8, at: 2.2 }, { type: 'fast', n: 2, gap: 1.6, at: 4.8 }, { type: 'normal', n: 2, gap: 1.2, at: 1.0 }] },
      { t: 236, final: true, spawns: [{ type: 'normal', n: 5, gap: 0.6 }, { type: 'cone', n: 4, gap: 0.75, at: 1.3 }, { type: 'bucket', n: 2, gap: 1.1, at: 2.8 }, { type: 'fast', n: 3, gap: 0.9, at: 4.2 }] }
    ];
  }

  // ================= 音效（WebAudio 合成） =================
  var Sfx = (function () {
    var ac = null, master = null, noiseBuf = null, on = true, last = {};
    try { on = localStorage.getItem('pvzios.mute') !== '1'; } catch (e) {}

    function ensure() {
      if (ac) return true;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.5;
        master.connect(ac.destination);
        var len = Math.floor(ac.sampleRate * 1.2);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        var d = noiseBuf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (e2) { ac = null; return false; }
      return true;
    }
    function unlock() {
      if (!ensure()) return;
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    }
    function ok(key, gap) {
      if (!on || !ensure()) return false;
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
      var now = (window.performance && performance.now()) ? performance.now() : Date.now();
      if (key && gap && last[key] && now - last[key] < gap) return false;
      if (key) last[key] = now;
      return true;
    }
    function tone(freq, dur, type, vol, slideTo, delay) {
      if (!ok()) return;
      try {
        var t0 = ac.currentTime + (delay || 0);
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t0);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + dur + 0.04);
      } catch (e) {}
    }
    function noise(dur, vol, freq, q, delay) {
      if (!ok()) return;
      try {
        var t0 = ac.currentTime + (delay || 0);
        var src = ac.createBufferSource(); src.buffer = noiseBuf;
        var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq || 800, t0); f.Q.value = q || 0.7;
        var g = ac.createGain();
        g.gain.setValueAtTime(vol || 0.3, t0);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(f); f.connect(g); g.connect(master);
        src.start(t0, Math.random() * 0.3); src.stop(t0 + dur + 0.04);
      } catch (e3) {}
    }
    var api = {
      unlock: unlock,
      toggle: function () {
        on = !on;
        try { localStorage.setItem('pvzios.mute', on ? '0' : '1'); } catch (e) {}
        if (on) unlock();
        return on;
      },
      select: function () { if (ok('sel', 40)) tone(660, 0.07, 'triangle', 0.16, 880); },
      deny: function () { if (ok('deny', 120)) tone(180, 0.14, 'sawtooth', 0.12, 120); },
      plant: function () { if (ok('plant', 60)) { tone(300, 0.09, 'sine', 0.24, 520); tone(520, 0.12, 'sine', 0.18, 700, 0.06); } },
      shovel: function () { if (ok('shovel', 60)) tone(420, 0.1, 'triangle', 0.16, 180); },
      shoot: function () { if (ok('shoot', 55)) tone(760, 0.09, 'square', 0.045, 360); },
      hit: function () { if (ok('hit', 45)) noise(0.06, 0.16, 1400, 1); },
      sun: function () { if (ok('sun', 50)) { tone(880, 0.1, 'sine', 0.2, 1320); tone(1320, 0.16, 'sine', 0.14, 1760, 0.07); } },
      eat: function () { if (ok('eat', 220)) noise(0.12, 0.1, 500, 2); },
      boom: function () { if (ok('boom', 100)) { noise(0.55, 0.55, 700, 0.6); tone(160, 0.5, 'sine', 0.4, 40); } },
      zombieDie: function () { if (ok('die', 70)) tone(220, 0.2, 'sawtooth', 0.09, 90); },
      mower: function () { if (ok('mower', 300)) { tone(120, 0.5, 'sawtooth', 0.14, 260); noise(0.5, 0.1, 900, 1); } },
      wave: function () { if (ok('wave', 600)) { tone(196, 0.5, 'sawtooth', 0.16, 185); tone(147, 0.6, 'sawtooth', 0.14, 139, 0.28); } },
      win: function () { if (ok('win', 500)) { var a = [523, 659, 784, 1047]; for (var i = 0; i < 4; i++) tone(a[i], 0.28, 'triangle', 0.22, null, i * 0.13); } },
      lose: function () { if (ok('lose', 500)) { var a = [392, 330, 262, 196]; for (var i = 0; i < 4; i++) tone(a[i], 0.34, 'sawtooth', 0.14, a[i] * 0.94, i * 0.17); } }
    };
    Object.defineProperty(api, 'on', { get: function () { return on; } });
    return api;
  })();

  var Save = {
    best: (function () { try { return JSON.parse(localStorage.getItem('pvzios.best') || '{}') || {}; } catch (e) { return {}; } })(),
    save: function () { try { localStorage.setItem('pvzios.best', JSON.stringify(this.best)); } catch (e) {} },
    setBest: function (diffKey, time) { this.best[diffKey] = { time: time, date: Date.now() }; this.save(); }
  };

  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  // ================= 画布与视口适配 =================
  var canvas = null, ctx2d = null, bgCanvas = null;
  var view = { cssW: 1, cssH: 1, dpr: 1, scale: 1, tx: 0, ty: 0, lw: 1280, lh: 720 };

  function readSafe() {
    var cs = getComputedStyle(document.documentElement);
    function px(name) { var v = parseFloat(cs.getPropertyValue(name)); return isFinite(v) ? v : 0; }
    return { t: px('--sat'), r: px('--sar'), b: px('--sab'), l: px('--sal') };
  }

  function computeView() {
    if (!canvas) return;
    var w = Math.max(1, window.innerWidth || 1), h = Math.max(1, window.innerHeight || 1);
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    var s = readSafe();
    var aw = Math.max(1, w - s.l - s.r), ah = Math.max(1, h - s.t - s.b);
    var scale = Math.min(aw / VW, ah / VH);
    // 舞台 1280x720 居中放进安全区
    var tx = s.l + (aw - VW * scale) / 2;
    var ty = s.t + (ah - VH * scale) / 2;
    view.cssW = w; view.cssH = h; view.dpr = dpr; view.scale = scale; view.tx = tx; view.ty = ty;
    view.lw = w / scale; view.lh = h / scale;
    var pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  }

  // ================= 游戏状态 =================
  var G = null;

  function newState(diffKey) {
    var key = DIFFS[diffKey] ? diffKey : 'normal';
    var diff = DIFFS[key];
    var st = {
      scene: 'playing', diffKey: key, diff: diff,
      time: 0, sun: diff.sunStart, sunShown: diff.sunStart,
      grid: [], plants: [], zombies: [], peas: [], suns: [], parts: [], mowers: [],
      waves: buildWaves(), waveIdx: 0, spawnQueue: [],
      cds: {}, selected: null, denyCard: null, denyT: 0,
      skySunT: diff.firstSun, banner: null, shake: 0, overT: 0,
      stats: { kills: 0, planted: 0, collected: 0 },
      nextId: 1, waveProg: 0
    };
    for (var r = 0; r < GRID.rows; r++) {
      st.grid.push(new Array(GRID.cols).fill(null));
      st.mowers.push({ row: r, x: GRID.x - 44, state: 'idle', t: 0 });
    }
    for (var i = 0; i < CARD_ORDER.length; i++) st.cds[CARD_ORDER[i]] = 0;
    return st;
  }

  function aliveZombies() {
    var n = 0;
    for (var i = 0; i < G.zombies.length; i++) if (G.zombies[i].state !== 'die') n++;
    return n;
  }

  // ---------- 波次与刷怪 ----------
  function pickRow() {
    var counts = [0, 0, 0, 0, 0], i;
    for (i = 0; i < G.spawnQueue.length; i++) counts[G.spawnQueue[i].row] += 1;
    for (i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      if (z.state !== 'die' && z.x > GRID.r - 20) counts[z.row] += 2;
    }
    var min = counts[0];
    for (i = 1; i < 5; i++) if (counts[i] < min) min = counts[i];
    var cands = [];
    for (i = 0; i < 5; i++) if (counts[i] <= min + 1) cands.push(i);
    return cands[randi(0, cands.length - 1)];
  }

  function launchWave(i) {
    var w = G.waves[i];
    if (!w) return;
    for (var s = 0; s < w.spawns.length; s++) {
      var sp = w.spawns[s];
      for (var k = 0; k < sp.n; k++) {
        var gap = sp.gap == null ? 1.0 : sp.gap;
        G.spawnQueue.push({ t: G.time + (sp.at || 0) + k * gap * G.diff.zombieGap, type: sp.type, row: pickRow() });
      }
    }
    G.waveIdx = i + 1;
    if (w.final) G.banner = { text: '最后一波僵尸来袭！', t: 0, dur: 2.6 };
    else if (w.big) G.banner = { text: '一大波僵尸正在靠近！', t: 0, dur: 2.4 };
    Sfx.wave();
  }

  function spawnZombie(type, row, x) {
    var def = ZOMBIES[type] || ZOMBIES.normal;
    var d = G.diff;
    var hp = Math.max(1, Math.round(def.hp * d.hp));
    var armor = Math.round(def.armor * d.hp);
    var z = {
      id: G.nextId++, type: type, row: row, x: x == null ? 1290 : x,
      hp: hp, maxHp: hp, armor: armor, maxArmor: armor,
      speed: def.speed * d.speed, eatDps: def.eat * d.eat,
      state: 'walk', target: null, slowT: 0, hitT: 0, deadT: 0, seed: rand(0, 10)
    };
    G.zombies.push(z);
    return z;
  }

  function damageZombie(z, dmg, opts) {
    if (!z || z.state === 'die') return;
    opts = opts || {};
    z.hitT = 0.14;
    if (opts.slow && z.armor <= 0 && z.hp > 0) z.slowT = Math.max(z.slowT, 3.2);
    else if (opts.slow) z.slowT = Math.max(z.slowT, 3.2);
    if (z.armor > 0) {
      var a = Math.min(z.armor, dmg);
      z.armor -= a;
      dmg -= a;
      if (z.armor <= 0) {
        for (var k = 0; k < 6; k++) {
          G.parts.push({
            x: z.x + rand(-10, 10), y: groundY(z.row) - rand(72, 96), vx: rand(-70, 50), vy: rand(-150, -40), g: 420,
            life: rand(0.4, 0.7), maxLife: 0.7, size: rand(4, 7), rot: rand(0, TAU), vr: rand(-8, 8),
            color: z.type === 'bucket' ? '#b9c3cc' : '#f08a2c', kind: 'debris'
          });
        }
      }
    }
    if (dmg > 0) z.hp -= dmg;
    if (z.hp <= 0) killZombie(z, false);
  }

  function killZombie(z, silent) {
    if (!z || z.state === 'die') return;
    z.state = 'die';
    z.deadT = 0;
    z.target = null;
    z.hp = 0;
    z.slowT = 0;
    G.stats.kills++;
    for (var k = 0; k < 8; k++) {
      G.parts.push({
        x: z.x + rand(-14, 14), y: groundY(z.row) - rand(24, 78), vx: rand(-45, 45), vy: rand(-110, -25), g: 130,
        life: rand(0.35, 0.6), maxLife: 0.6, size: rand(3, 6), color: k % 2 ? '#8fbf7a' : '#5a6a7c', kind: 'dot'
      });
    }
    if (!silent) Sfx.zombieDie();
  }

  // ---------- 植物 ----------
  function plantAt(row, col, type) {
    var def = PLANTS[type];
    if (!def) return null;
    var p = {
      id: G.nextId++, type: type, row: row, col: col, x: colX(col), y: groundY(row),
      hp: def.hp, maxHp: def.hp, t: 0, shootT: 0.25, sunT: def.first || 0, recoil: 0,
      pending: [], fuse: def.fuse || 0, hitT: 0, dead: false
    };
    G.grid[row][col] = p;
    G.plants.push(p);
    puff(p.x, p.y, '#a97b48', 7);
    return p;
  }

  function removePlant(p) {
    if (!p || p.dead) return;
    p.dead = true;
    if (G.grid[p.row][p.col] === p) G.grid[p.row][p.col] = null;
    var idx = G.plants.indexOf(p);
    if (idx >= 0) G.plants.splice(idx, 1);
    for (var i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      if (z.target === p) { z.target = null; if (z.state === 'eat') z.state = 'walk'; }
    }
  }

  function puff(x, y, color, n) {
    for (var i = 0; i < (n || 6); i++) {
      var a = rand(0, TAU), sp = rand(20, 70);
      G.parts.push({
        x: x + rand(-12, 12), y: y - rand(0, 8), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - 20, g: 20,
        life: rand(0.3, 0.5), maxLife: 0.5, size: rand(4, 8), color: color, kind: 'dust'
      });
    }
  }

  function firePea(p) {
    var def = PLANTS[p.type];
    G.peas.push({ x: p.x + 44, y: p.y - 52, row: p.row, dmg: def.dmg, ice: !!def.ice, t: 0 });
    Sfx.shoot();
  }

  function explodeCherry(p) {
    var def = PLANTS[p.type];
    G.shake = Math.max(G.shake, 0.5);
    for (var i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      if (z.state === 'die') continue;
      if (Math.abs(z.row - p.row) <= 1 && Math.abs(z.x - p.x) < GRID.cw * 1.6) damageZombie(z, def.boom);
    }
    var ex = p.x, ey = p.y - 40;
    var cols = ['#ffd23f', '#ff8a2c', '#ff5233', '#fff1a8'];
    for (var k = 0; k < 28; k++) {
      var a = rand(0, TAU), sp = rand(50, 280);
      G.parts.push({
        x: ex, y: ey, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, g: 190,
        life: rand(0.3, 0.65), maxLife: 0.65, size: rand(4, 9), color: cols[k % 4], kind: 'dot'
      });
    }
    G.parts.push({ x: ex, y: ey, vx: 0, vy: 0, g: 0, life: 0.42, maxLife: 0.42, size: GRID.cw * 1.7, color: '#ffd86b', kind: 'ring' });
    G.parts.push({ x: ex, y: ey, vx: 0, vy: 0, g: 0, life: 0.55, maxLife: 0.55, size: GRID.cw * 1.15, color: '#ff7b3a', kind: 'ring2' });
    removePlant(p);
    Sfx.boom();
  }

  function updatePlants(dt) {
    for (var i = G.plants.length - 1; i >= 0; i--) {
      var p = G.plants[i];
      if (p.dead) continue;
      p.t += dt;
      if (p.hitT > 0) p.hitT -= dt;
      if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 6);
      var def = PLANTS[p.type];
      if (def.kind === 'sun') {
        p.sunT -= dt;
        if (p.sunT <= 0) {
          p.sunT = def.produce + rand(-0.6, 0.6);
          p.recoil = 1;
          spawnPlantSun(p);
        }
      } else if (def.kind === 'shooter') {
        if (p.pending.length) {
          for (var k = p.pending.length - 1; k >= 0; k--) {
            p.pending[k] -= dt;
            if (p.pending[k] <= 0) { p.pending.splice(k, 1); firePea(p); }
          }
        }
        p.shootT -= dt;
        if (p.shootT <= 0) {
          var has = false;
          for (var j = 0; j < G.zombies.length; j++) {
            var z = G.zombies[j];
            if (z.state !== 'die' && z.row === p.row && z.x > p.x - 6 && z.x < 1340) { has = true; break; }
          }
          if (has) {
            firePea(p);
            p.shootT = def.rate;
            p.recoil = 1;
            if (def.double) p.pending.push(0.17);
          } else {
            p.shootT = 0.08;
          }
        }
      } else if (def.kind === 'bomb') {
        p.fuse -= dt;
        if (p.fuse <= 0) explodeCherry(p);
      }
    }
  }

  // ---------- 阳光 ----------
  function spawnSkySun() {
    var x = GRID.x + rand(30, GRID.w - 30);
    G.suns.push({
      id: G.nextId++, x: x, y: 150, sx: x, sy: 150, tx: x, ty: rand(GRID.y + 60, GRID.b - 56),
      state: 'fall', t: 0, age: 0, life: 10, value: 25, rot: rand(0, TAU)
    });
  }

  function spawnPlantSun(p) {
    G.suns.push({
      id: G.nextId++, x: p.x, y: p.y - 54, sx: p.x, sy: p.y - 54,
      tx: p.x + rand(-31, 31), ty: p.y + rand(2, 22),
      state: 'jump', t: 0, age: 0, life: 10, value: 25, rot: rand(0, TAU)
    });
  }

  function collectSun(s) {
    if (!s || s.state === 'collect' || s.state === 'fall' || s.state === 'jump') return;
    s.state = 'collect';
    s.t = 0;
    s.cx = s.x;
    s.cy = s.y;
    Sfx.sun();
  }

  function updateSuns(dt) {
    for (var i = G.suns.length - 1; i >= 0; i--) {
      var s = G.suns[i];
      s.t += dt;
      if (s.state === 'fall') {
        s.y += 56 * dt;
        if (s.y >= s.ty) { s.y = s.ty; s.state = 'idle'; s.age = 0; }
      } else if (s.state === 'jump') {
        var k = Math.min(1, s.t / 0.55);
        s.x = lerp(s.sx, s.tx, k);
        s.y = lerp(s.sy, s.ty, k) - Math.sin(Math.PI * k) * 30;
        if (k >= 1) { s.state = 'idle'; s.age = 0; }
      } else if (s.state === 'idle') {
        s.age += dt;
        if (s.age > s.life) { G.suns.splice(i, 1); continue; }
      } else if (s.state === 'collect') {
        var kk = Math.min(1, s.t / 0.42);
        var e = kk * kk;
        s.x = lerp(s.cx, 100, e);
        s.y = lerp(s.cy, 68, e) - Math.sin(Math.PI * kk) * 26 * (1 - kk);
        if (kk >= 1) {
          G.sun += s.value;
          G.stats.collected += s.value;
          G.parts.push({
            x: 112, y: 58, vx: 0, vy: -42, g: 0, life: 0.7, maxLife: 0.7, size: 22,
            color: '#ffe36e', kind: 'text', text: '+' + s.value
          });
          G.suns.splice(i, 1);
        }
      }
    }
  }

  // ---------- 子弹 ----------
  function updatePeas(dt) {
    for (var i = G.peas.length - 1; i >= 0; i--) {
      var b = G.peas[i];
      b.t += dt;
      b.x += 440 * dt;
      if (b.x > 1340) { G.peas.splice(i, 1); continue; }
      var target = null;
      for (var j = 0; j < G.zombies.length; j++) {
        var z = G.zombies[j];
        if (z.state === 'die' || z.row !== b.row) continue;
        if (b.x + 8 >= z.x - 22 && b.x - 8 <= z.x + 22) {
          if (!target || z.x < target.x) target = z;
        }
      }
      if (target) {
        damageZombie(target, b.dmg, { slow: b.ice });
        for (var k = 0; k < 4; k++) {
          var a = rand(-1.2, 1.2);
          G.parts.push({
            x: b.x, y: b.y, vx: Math.cos(a) * rand(30, 90) - 20, vy: Math.sin(a) * rand(30, 90), g: 180,
            life: rand(0.2, 0.35), maxLife: 0.35, size: rand(2.5, 4.5), color: b.ice ? '#9fe2fa' : '#8fdb5a', kind: 'dot'
          });
        }
        Sfx.hit();
        G.peas.splice(i, 1);
      }
    }
  }

  // ---------- 僵尸 ----------
  function updateZombies(dt) {
    for (var i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      z.seed += 0;
      if (z.hitT > 0) z.hitT -= dt;
      if (z.state === 'die') { z.deadT += dt; continue; }
      if (z.slowT > 0) z.slowT -= dt;

      if (z.state === 'eat') {
        if (!z.target || z.target.dead || z.target.hp <= 0 || z.target === null) {
          z.state = 'walk'; z.target = null;
        } else {
          z.target.hp -= z.eatDps * dt;
          z.target.hitT = 0.12;
          if (Math.random() < dt * 1.4) Sfx.eat();
          if (z.target.hp <= 0) {
            puff(z.target.x, z.target.y - 20, '#8fbf7a', 5);
            removePlant(z.target);
            z.target = null;
            z.state = 'walk';
          }
        }
      }

      if (z.state === 'walk') {
        var tgt = null;
        for (var c = GRID.cols - 1; c >= 0; c--) {
          var p = G.grid[z.row][c];
          if (!p || p.dead) continue;
          if (p.x <= z.x + 4 && p.x >= z.x - 52) { tgt = p; break; }
        }
        if (tgt) {
          z.state = 'eat'; z.target = tgt;
        } else {
          var sp = z.speed * (z.slowT > 0 ? 0.45 : 1);
          z.x -= sp * dt;
        }
      }

      // 割草机 / 房子
      var m = G.mowers[z.row];
      if (m.state === 'idle' && z.x - 24 <= m.x + 36) {
        m.state = 'run';
        m.t = 0;
        Sfx.mower();
      } else if (m.state === 'gone' && z.x - 24 <= GRID.x - 12) {
        loseGame();
        return;
      }
    }
  }

  function updateMowers(dt) {
    for (var i = 0; i < G.mowers.length; i++) {
      var m = G.mowers[i];
      if (m.state !== 'run') continue;
      m.t += dt;
      m.x += 540 * dt;
      for (var j = 0; j < G.zombies.length; j++) {
        var z = G.zombies[j];
        if (z.state !== 'die' && z.row === m.row && z.x <= m.x + 52 && z.x >= m.x - 110) killZombie(z, true);
      }
      if (Math.random() < dt * 26) {
        G.parts.push({
          x: m.x - 24, y: groundY(m.row) + 2, vx: rand(-70, -25), vy: rand(-42, -6), g: 50,
          life: 0.4, maxLife: 0.4, size: rand(3, 6), color: '#cfbd98', kind: 'dust'
        });
      }
      if (m.x > 1360) m.state = 'gone';
    }
  }

  function updateParts(dt) {
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.life -= dt;
      if (p.life <= 0) { G.parts.splice(i, 1); continue; }
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      p.vy = (p.vy || 0) + (p.g || 0) * dt;
      if (p.vr) p.rot = (p.rot || 0) + p.vr * dt;
    }
  }

  // ---------- 主更新 ----------
  function update(dt) {
    if (!G || G.scene !== 'playing') return;
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.4);
    G.sunShown += (G.sun - G.sunShown) * Math.min(1, dt * 9);
    if (Math.abs(G.sun - G.sunShown) < 0.4) G.sunShown = G.sun;
    if (G.banner) { G.banner.t += dt; if (G.banner.t > G.banner.dur) G.banner = null; }
    for (var k = 0; k < CARD_ORDER.length; k++) {
      var id = CARD_ORDER[k];
      if (G.cds[id] > 0) G.cds[id] = Math.max(0, G.cds[id] - dt);
    }
    if (G.denyT > 0) G.denyT = Math.max(0, G.denyT - dt);
    var progTarget = Math.min(1, G.waveIdx / G.waves.length);
    G.waveProg += (progTarget - G.waveProg) * Math.min(1, dt * 3);

    // 天空阳光
    G.skySunT -= dt;
    if (G.skySunT <= 0) {
      G.skySunT = G.diff.skySun + rand(-0.8, 0.8);
      spawnSkySun();
    }

    // 波次
    while (G.waveIdx < G.waves.length && G.time >= G.waves[G.waveIdx].t) launchWave(G.waveIdx);

    // 出怪队列
    for (var i = G.spawnQueue.length - 1; i >= 0; i--) {
      var q = G.spawnQueue[i];
      if (G.time >= q.t) { spawnZombie(q.type, q.row); G.spawnQueue.splice(i, 1); }
    }

    // 提前到来的下一波：场上清空时缩短等待
    if (G.waveIdx > 0 && G.waveIdx < G.waves.length && G.spawnQueue.length === 0 && aliveZombies() === 0) {
      if (G.waves[G.waveIdx].t - G.time > 4.5) G.waves[G.waveIdx].t = G.time + 4.5;
    }

    updatePlants(dt);
    updatePeas(dt);
    updateZombies(dt);
    if (!G || G.scene !== 'playing') return;
    updateMowers(dt);
    updateSuns(dt);
    updateParts(dt);

    // 清理尸体
    for (var j = G.zombies.length - 1; j >= 0; j--) {
      if (G.zombies[j].state === 'die' && G.zombies[j].deadT > 0.8) G.zombies.splice(j, 1);
    }

    // 胜利判定
    if (G.waveIdx >= G.waves.length && G.spawnQueue.length === 0) {
      if (aliveZombies() === 0) {
        G.overT += dt;
        if (G.overT >= 1.1) winGame();
      } else {
        G.overT = 0;
      }
    }
  }

  // ---------- 流程 ----------
  function startGame(diffKey) {
    chosenDiff = DIFFS[diffKey] ? diffKey : 'normal';
    G = newState(chosenDiff);
    G.banner = { text: '准备迎战！', t: 0, dur: 2.1 };
    hideEl(UI.menu); hideEl(UI.pause); hideEl(UI.result);
    Sfx.unlock();
    lastFrame = (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function pauseGame() {
    if (!G || G.scene !== 'playing') return;
    G.scene = 'paused';
    showEl(UI.pause);
    refreshMenu();
  }

  function resumeGame() {
    if (!G || G.scene !== 'paused') return;
    G.scene = 'playing';
    hideEl(UI.pause);
    lastFrame = (window.performance && performance.now) ? performance.now() : Date.now();
    Sfx.unlock();
  }

  function restartGame() {
    startGame(G ? G.diffKey : chosenDiff);
  }

  function backToMenu() {
    G = null;
    hideEl(UI.pause); hideEl(UI.result);
    showEl(UI.menu);
    refreshMenu();
  }

  function loseGame() {
    if (!G || G.scene !== 'playing') return;
    G.scene = 'lost';
    Sfx.lose();
    var g = G;
    setTimeout(function () { if (G === g && G.scene === 'lost') showResult(false, false); }, 650);
  }

  function winGame() {
    if (!G || G.scene !== 'playing') return;
    G.scene = 'won';
    var isNew = false;
    var b = Save.best[G.diffKey];
    if (!b || G.time < b.time) { isNew = true; Save.setBest(G.diffKey, G.time); }
    Sfx.win();
    var g = G;
    setTimeout(function () { if (G === g && G.scene === 'won') showResult(true, isNew); }, 800);
  }

  // ================= 输入 =================
  function deny(id) {
    G.denyCard = id;
    G.denyT = 0.3;
    Sfx.deny();
  }

  function handleTap(lx, ly) {
    if (!G || G.scene !== 'playing') return;
    var i;
    // 1) 收阳光（优先，判定范围放宽）
    for (i = G.suns.length - 1; i >= 0; i--) {
      var s = G.suns[i];
      if (s.state === 'collect' || s.state === 'fall' || s.state === 'jump') continue;
      var dx = lx - s.x, dy = ly - s.y;
      if (dx * dx + dy * dy <= 56 * 56) { collectSun(s); return; }
    }
    // 2) HUD
    if (inRect(lx, ly, HUD.pause)) { pauseGame(); return; }
    if (inRect(lx, ly, HUD.shovel)) {
      G.selected = G.selected === 'shovel' ? null : 'shovel';
      Sfx.select();
      return;
    }
    for (i = 0; i < CARD_ORDER.length; i++) {
      if (inRect(lx, ly, cardRect(i))) {
        var id = CARD_ORDER[i], def = PLANTS[id];
        if (G.selected === id) { G.selected = null; Sfx.select(); return; }
        if (G.cds[id] > 0) { deny(id); return; }
        if (G.sun < def.cost) { deny(id); return; }
        G.selected = id;
        Sfx.select();
        return;
      }
    }
    // 3) 草坪格子
    var c = Math.floor((lx - GRID.x) / GRID.cw);
    var r = Math.floor((ly - GRID.y) / GRID.ch);
    if (c >= 0 && c < GRID.cols && r >= 0 && r < GRID.rows) {
      if (G.selected === 'shovel') {
        var tp = G.grid[r][c];
        if (tp) { removePlant(tp); Sfx.shovel(); puff(tp.x, tp.y, '#cdbb96', 8); }
        G.selected = null;
        return;
      }
      if (G.selected && PLANTS[G.selected]) {
        var cid = G.selected, cdef = PLANTS[cid];
        if (G.grid[r][c]) { deny(cid); return; }
        if (G.cds[cid] > 0) { deny(cid); return; }
        if (G.sun < cdef.cost) { deny(cid); return; }
        plantAt(r, c, cid);
        G.sun -= cdef.cost;
        G.cds[cid] = cdef.cd;
        G.selected = null;
        G.stats.planted++;
        Sfx.plant();
      }
    }
  }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== undefined) return;
    if (e.cancelable) e.preventDefault();
    Sfx.unlock();
    if (!G || G.scene !== 'playing' || !canvas) return;
    var rect = canvas.getBoundingClientRect();
    var lx = (e.clientX - rect.left - view.tx) / view.scale;
    var ly = (e.clientY - rect.top - view.ty) / view.scale;
    handleTap(lx, ly);
  }

  function onKey(e) {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (!G) return;
      if (G.scene === 'playing') pauseGame();
      else if (G.scene === 'paused') resumeGame();
    } else if (e.key === 'm' || e.key === 'M') {
      Sfx.toggle();
      refreshMenu();
    }
  }

  // ================= 绘制：舞台外背景 =================
  function drawOuter(ctx, L, T, R, B) {
    var g = ctx.createLinearGradient(0, T, 0, B);
    g.addColorStop(0, '#1c3d21');
    g.addColorStop(1, '#0f2214');
    ctx.fillStyle = g;
    ctx.fillRect(L, T, R - L, B - T);
    for (var i = 0; i < 90; i++) {
      var x = L + hash(i * 3.17) * (R - L), y = T + hash(i * 7.73) * (B - T);
      if (x > -30 && x < VW + 30 && y > -30 && y < VH + 30) continue;
      ctx.fillStyle = i % 3 === 0 ? '#1b3b22' : (i % 3 === 1 ? '#27492c' : '#173420');
      ctx.beginPath();
      ctx.arc(x, y, 34 + (i % 6) * 13, 0, TAU);
      ctx.fill();
    }
  }

  // ================= 绘制：静态背景（缓存） =================
  function buildBackground() {
    var S = 1.5;
    var cv = document.createElement('canvas');
    cv.width = Math.round(VW * S);
    cv.height = Math.round(VH * S);
    var ctx = cv.getContext('2d');
    ctx.scale(S, S);

    // 草地底色
    var base = ctx.createLinearGradient(0, 0, 0, VH);
    base.addColorStop(0, '#7fc653');
    base.addColorStop(1, '#5fae42');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, VW, VH);

    // 顶部树篱（吸引页/无 HUD 时可见）
    for (var hx = -20; hx < VW + 40; hx += 46) {
      var hr = 28 + hash(hx * 1.7) * 16;
      ctx.fillStyle = hash(hx * 0.7) > 0.5 ? '#2f7d3a' : '#358a41';
      ctx.beginPath(); ctx.arc(hx, 6, hr, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.beginPath(); ctx.arc(hx - 6, 0, hr * 0.5, 0, TAU); ctx.fill();
    }

    // 草坪格子
    for (var r = 0; r < GRID.rows; r++) {
      for (var c = 0; c < GRID.cols; c++) {
        var x = GRID.x + c * GRID.cw, y = GRID.y + r * GRID.ch;
        var light = (r + c) % 2 === 0;
        var tg = ctx.createLinearGradient(x, y, x, y + GRID.ch);
        if (light) { tg.addColorStop(0, '#97db65'); tg.addColorStop(1, '#84cb55'); }
        else { tg.addColorStop(0, '#78c24d'); tg.addColorStop(1, '#69b143'); }
        roundRect(ctx, x + 2, y + 2, GRID.cw - 4, GRID.ch - 4, 12);
        ctx.fillStyle = tg; ctx.fill();
        // 草簇
        for (var k = 0; k < 5; k++) {
          var a1 = hash(r * 91 + c * 17 + k * 3.7), a2 = hash(r * 53 + c * 29 + k * 5.1);
          var tx = x + 12 + a1 * (GRID.cw - 24), ty = y + 16 + a2 * (GRID.ch - 30);
          ctx.strokeStyle = light ? 'rgba(58,128,48,0.5)' : 'rgba(48,108,40,0.5)';
          ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx, ty); ctx.lineTo(tx - 3, ty - 7);
          ctx.moveTo(tx, ty); ctx.lineTo(tx + 3, ty - 8);
          ctx.moveTo(tx, ty); ctx.lineTo(tx, ty - 9);
          ctx.stroke();
        }
        // 小花
        var fh = hash(r * 7.3 + c * 13.9);
        if (fh < 0.16) {
          var fx = x + 18 + hash(fh * 91) * (GRID.cw - 36);
          var fy = y + 18 + hash(fh * 37) * (GRID.ch - 36);
          ctx.fillStyle = 'rgba(255,250,220,0.78)';
          for (var pp = 0; pp < 5; pp++) {
            var pa = (pp / 5) * TAU;
            ctx.beginPath(); ctx.arc(fx + Math.cos(pa) * 4, fy + Math.sin(pa) * 4, 2.6, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = '#ffd23f';
          ctx.beginPath(); ctx.arc(fx, fy, 2.4, 0, TAU); ctx.fill();
        }
      }
    }

    drawHouse(ctx);
    drawRightForest(ctx);

    // 暗角
    var vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.38, VW / 2, VH / 2, VW * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,30,10,0.26)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);

    bgCanvas = cv;
  }

  function drawHouse(ctx) {
    // 墙面
    var wall = ctx.createLinearGradient(0, 0, 128, 0);
    wall.addColorStop(0, '#f5e7cb');
    wall.addColorStop(1, '#e3cda6');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 128, VH);
    // 砖缝
    ctx.strokeStyle = 'rgba(160, 128, 88, 0.25)';
    ctx.lineWidth = 1.5;
    for (var y = 40; y < VH; y += 44) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
      for (var x = (Math.floor(y / 44) % 2 ? 0 : 32); x < 128; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 44); ctx.stroke();
      }
    }
    // 屋檐
    ctx.fillStyle = '#b5503c';
    ctx.fillRect(0, 0, 128, 46);
    ctx.fillStyle = '#8f3b2c';
    ctx.fillRect(0, 40, 128, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (var rx = 8; rx < 120; rx += 28) ctx.fillRect(rx, 8, 14, 24);

    // 窗户
    ctx.fillStyle = '#8a5a30';
    roundRect(ctx, 16, 184, 82, 110, 8); ctx.fill();
    var wg = ctx.createLinearGradient(0, 192, 0, 286);
    wg.addColorStop(0, '#c9ecf5'); wg.addColorStop(1, '#8fd0e6');
    ctx.fillStyle = wg;
    ctx.fillRect(24, 192, 66, 94);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(24, 192); ctx.lineTo(52, 192); ctx.lineTo(24, 240); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a30';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(57, 192); ctx.lineTo(57, 286);
    ctx.moveTo(24, 239); ctx.lineTo(90, 239);
    ctx.stroke();
    // 花箱
    ctx.fillStyle = '#9a5f2e';
    roundRect(ctx, 20, 294, 74, 16, 5); ctx.fill();
    var fcols = ['#ff6b6b', '#ffd23f', '#ff9f43', '#ff6b9d', '#ffd23f'];
    for (var i = 0; i < 5; i++) {
      ctx.fillStyle = '#3f9d3f';
      ctx.fillRect(30 + i * 14, 290, 3, 8);
      ctx.fillStyle = fcols[i];
      ctx.beginPath(); ctx.arc(31 + i * 14, 287, 7, 0, TAU); ctx.fill();
    }

    // 拱门
    ctx.fillStyle = '#9a5f2e';
    ctx.strokeStyle = '#5e3818';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(34, 618);
    ctx.lineTo(34, 412);
    ctx.arc(70, 412, 36, Math.PI, 0);
    ctx.lineTo(106, 618);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b0743b';
    fillRound(ctx, 46, 420, 48, 80, 10, '#b0743b', '#7a4e22', 2.5);
    fillRound(ctx, 46, 512, 48, 86, 10, '#b0743b', '#7a4e22', 2.5);
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(96, 520, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
    // 门垫
    ctx.fillStyle = 'rgba(160, 120, 70, 0.55)';
    ctx.beginPath(); ctx.ellipse(70, 634, 48, 10, 0, 0, TAU); ctx.fill();

    // 石板路
    var pg = ctx.createLinearGradient(128, 0, 192, 0);
    pg.addColorStop(0, '#d9c8a4');
    pg.addColorStop(1, '#c3ae88');
    ctx.fillStyle = pg;
    ctx.fillRect(128, 0, 64, VH);
    ctx.strokeStyle = 'rgba(120, 96, 60, 0.35)';
    ctx.lineWidth = 2;
    for (var ty = 0; ty < VH; ty += 48) {
      ctx.beginPath(); ctx.moveTo(128, ty); ctx.lineTo(192, ty); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(160, 0); ctx.lineTo(160, VH); ctx.stroke();
    // 草坪边缘阴影
    var es = ctx.createLinearGradient(192, 0, 210, 0);
    es.addColorStop(0, 'rgba(30, 60, 20, 0.30)');
    es.addColorStop(1, 'rgba(30, 60, 20, 0)');
    ctx.fillStyle = es;
    ctx.fillRect(192, 0, 18, VH);
  }

  function drawRightForest(ctx) {
    var fg = ctx.createLinearGradient(1056, 0, 1280, 0);
    fg.addColorStop(0, 'rgba(20, 48, 26, 0)');
    fg.addColorStop(0.28, 'rgba(20, 48, 26, 0.55)');
    fg.addColorStop(1, 'rgba(12, 30, 18, 0.96)');
    ctx.fillStyle = fg;
    ctx.fillRect(1056, 0, 224, VH);
    // 栅栏桩
    for (var fy = 150; fy < 700; fy += 108) {
      ctx.fillStyle = 'rgba(24, 34, 22, 0.55)';
      ctx.fillRect(1064, fy, 9, 72);
      ctx.beginPath(); ctx.moveTo(1064, fy); ctx.lineTo(1068.5, fy - 12); ctx.lineTo(1073, fy); ctx.closePath(); ctx.fill();
    }
    // 灌木丛
    for (var i = 0; i < 16; i++) {
      var bx = 1070 + hash(i * 5.3) * 186;
      var by = 96 + i * 40 + hash(i * 2.9) * 22;
      var br = 34 + hash(i * 1.9) * 26;
      ctx.fillStyle = i % 2 ? '#1b4026' : '#16361f';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120, 190, 110, 0.10)';
      ctx.beginPath(); ctx.arc(bx - br * 0.25, by - br * 0.3, br * 0.55, 0, TAU); ctx.fill();
    }
  }

  // ================= 绘制：植物 =================
  function leaf(ctx, x, y, rot, rx, ry, c1, c2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = c1;
    ctx.beginPath(); ctx.ellipse(rx * 0.55, 0, rx, ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = c2; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(rx * 1.3, 0); ctx.stroke();
    ctx.restore();
  }

  function drawSunflower(ctx, t, o) {
    var sway = Math.sin(t * 2.2) * 0.07;
    var pop = o.recoil ? Math.sin(o.recoil * Math.PI) * 0.08 : 0;
    ctx.strokeStyle = '#3f9d3f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 30, -22, sway * 16, -40);
    ctx.stroke();
    leaf(ctx, -4, -10, -0.55, 26, 11, '#49ad4a', '#6bcf67');
    leaf(ctx, 4, -8, 0.5, 24, 10, '#3f9d3f', '#5bc25b');
    ctx.save();
    ctx.translate(sway * 16, -44);
    ctx.rotate(sway * 0.8);
    ctx.scale(1 + pop, 1 + pop);
    var hx = 0, hy = -16;
    var spin = Math.sin(t * 1.3) * 0.08;
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * TAU + spin;
      ctx.save();
      ctx.translate(hx + Math.cos(a) * 25, hy + Math.sin(a) * 25);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = i % 2 ? '#ffc531' : '#ffd84d';
      ctx.beginPath(); ctx.ellipse(0, 0, 7.5, 14, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath(); ctx.ellipse(-1.5, -2, 3.6, 8, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    var fg = ctx.createRadialGradient(hx - 6, hy - 7, 2, hx, hy, 18);
    fg.addColorStop(0, '#a8703a');
    fg.addColorStop(1, '#72411a');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(hx, hy, 17.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a1f0d';
    ctx.beginPath(); ctx.ellipse(hx - 6.5, hy - 2.5, 2.6, 3.4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 6.5, hy - 2.5, 2.6, 3.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(hx - 7.2, hy - 3.6, 0.9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 5.8, hy - 3.6, 0.9, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3a1f0d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(hx, hy + 2, 6, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    ctx.fillStyle = 'rgba(230,130,80,0.5)';
    ctx.beginPath(); ctx.arc(hx - 10, hy + 4, 3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 10, hy + 4, 3, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawShooter(ctx, t, o, isDouble, isIce) {
    var sway = Math.sin(t * 2.6) * 0.05;
    var rc = (o.recoil || 0) * 6;
    var col = isIce
      ? { a: '#d5f6ff', b: '#63c7ef', c: '#2f8fc4', dark: '#1f6f9e', stem: '#3f9a6a' }
      : { a: '#a9ef7e', b: '#58bd45', c: '#2f8a34', dark: '#226b28', stem: '#3f9d3f' };
    var headX = 2 - rc, headY = -52 - Math.abs(sway) * 8;
    ctx.strokeStyle = col.stem; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2, -20, -1, -38);
    ctx.stroke();
    leaf(ctx, -3, -11, -0.5, 25, 11, isIce ? '#4aa7c4' : '#49ad4a', isIce ? '#8fd8ee' : '#6bcf67');
    leaf(ctx, 3, -9, 0.5, 23, 10, isIce ? '#3f97b3' : '#3f9d3f', isIce ? '#7ccfe8' : '#5bc25b');
    leaf(ctx, headX - 12, headY + 2, 0.75, 16, 8, col.c, col.dark);
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(sway * 0.6);
    var spouts = isDouble ? [-8, 8] : [-2];
    for (var i = 0; i < spouts.length; i++) {
      var dy = spouts[i];
      ctx.fillStyle = col.b;
      roundRect(ctx, 10, dy - 7, 30, 14, 7); ctx.fill();
      ctx.strokeStyle = col.dark; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = col.dark;
      ctx.beginPath(); ctx.ellipse(38, dy, 4.2, 6.4, 0, 0, TAU); ctx.fill();
    }
    var hg = ctx.createRadialGradient(-7, -9, 3, 0, 0, 24);
    hg.addColorStop(0, col.a);
    hg.addColorStop(0.6, col.b);
    hg.addColorStop(1, col.c);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.fill();
    ctx.strokeStyle = col.dark; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-8, -9, 6, 4, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#15240f';
    ctx.beginPath(); ctx.ellipse(7, -4, 3.4, 4.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(8, -5.6, 1.2, 0, TAU); ctx.fill();
    if (isIce) {
      var sp = (t * 1.6) % 1;
      ctx.save();
      ctx.globalAlpha *= (1 - sp);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(15 - sp * 28, -17 + Math.sin(sp * 7) * 4, 2.4, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawWallnut(ctx, t, ratio) {
    var wob = Math.sin(t * 1.8) * 0.025;
    ctx.save();
    ctx.translate(0, -42);
    ctx.rotate(wob);
    var g = ctx.createRadialGradient(-9, -12, 4, 0, 0, 46);
    g.addColorStop(0, '#e7b676');
    g.addColorStop(0.65, '#c98f4e');
    g.addColorStop(1, '#9c6a30');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 41, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7c5222'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.ellipse(-11, -17, 8, 13, -0.35, 0, TAU); ctx.fill();
    // 眼睛
    var worried = ratio < 0.66;
    ctx.fillStyle = '#33200f';
    ctx.beginPath(); ctx.ellipse(-9.5, -3, 3.3, worried ? 3.8 : 4.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9.5, -3, 3.3, worried ? 3.8 : 4.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-8.5, -4.5, 1.1, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(10.5, -4.5, 1.1, 0, TAU); ctx.fill();
    // 嘴
    ctx.strokeStyle = '#33200f'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath();
    if (ratio > 0.66) ctx.arc(0, 8, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (ratio > 0.33) { ctx.moveTo(-6, 12); ctx.quadraticCurveTo(0, 9, 6, 12); }
    else { ctx.moveTo(-6, 13); ctx.quadraticCurveTo(0, 8, 6, 13); }
    ctx.stroke();
    // 裂纹
    ctx.strokeStyle = 'rgba(80,48,18,0.75)'; ctx.lineWidth = 2;
    if (ratio <= 0.66) {
      ctx.beginPath();
      ctx.moveTo(18, -28); ctx.lineTo(11, -16); ctx.lineTo(18, -8); ctx.lineTo(12, 4);
      ctx.stroke();
    }
    if (ratio <= 0.33) {
      ctx.beginPath();
      ctx.moveTo(-20, -20); ctx.lineTo(-13, -8); ctx.lineTo(-20, 2); ctx.lineTo(-12, 14);
      ctx.moveTo(0, 20); ctx.lineTo(4, 28); ctx.lineTo(-2, 34);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCherry(ctx, t, o) {
    var k = o.pulse == null ? 0 : o.pulse;
    var sc = 1 + 0.1 * Math.sin(t * (10 + k * 16)) * (0.4 + k * 0.6);
    ctx.save();
    ctx.translate(0, -34);
    ctx.scale(sc, sc);
    ctx.translate(0, 34);
    // 果柄
    ctx.strokeStyle = '#4c9a3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.quadraticCurveTo(-4, -70, 2, -76); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -42); ctx.quadraticCurveTo(12, -66, 2, -76); ctx.stroke();
    leaf(ctx, 2, -76, -0.5, 16, 7, '#5cbf4a', '#2f7d2a');
    // 两颗樱桃
    function ball(bx, by, br) {
      var g = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.15, bx, by, br);
      g.addColorStop(0, '#ff7a66');
      g.addColorStop(0.55, '#e5322b');
      g.addColorStop(1, '#b21b1b');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a1414'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(bx - br * 0.38, by - br * 0.45, br * 0.28, br * 0.16, -0.6, 0, TAU); ctx.fill();
    }
    function face(bx, by, br) {
      var e = br * 0.26;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(bx - e, by - br * 0.12, e * 0.82, e, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx + e, by - br * 0.12, e * 0.82, e, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a0d0d';
      ctx.beginPath(); ctx.arc(bx - e * 1.1, by - br * 0.08, e * 0.42, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + e * 0.9, by - br * 0.08, e * 0.42, 0, TAU); ctx.fill();
      // 怒眉
      ctx.strokeStyle = '#3a0d0d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - e * 1.9, by - br * 0.5); ctx.lineTo(bx - e * 0.4, by - br * 0.34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + e * 1.9, by - br * 0.5); ctx.lineTo(bx + e * 0.4, by - br * 0.34); ctx.stroke();
      // 嘴
      ctx.fillStyle = '#3a0d0d';
      ctx.beginPath(); ctx.ellipse(bx, by + br * 0.34, e * 0.9, e * 0.55, 0, 0, TAU); ctx.fill();
    }
    ball(15, -32, 16);
    ball(-9, -36, 20);
    face(-9, -38, 20);
    face(15, -33, 16);
    // 引信火花
    ctx.fillStyle = '#ffe36e';
    ctx.beginPath(); ctx.arc(2, -78 + Math.sin(t * 22) * 1.5, 3.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,140,50,0.8)';
    ctx.beginPath(); ctx.arc(5, -81 - Math.sin(t * 18) * 1.5, 1.8, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawPlant(ctx, type, x, y, t, o) {
    o = o || {};
    var s = o.scale || 1;
    var ratio = o.hpRatio == null ? 1 : o.hpRatio;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // 影子
    ctx.fillStyle = 'rgba(20, 40, 10, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 30, 9, 0, 0, TAU); ctx.fill();
    ctx.save();
    if (o.pop) {
      var k = Math.sin(o.pop * Math.PI);
      ctx.scale(1 + 0.12 * k, 1 + 0.12 * k);
    }
    if (type === 'sunflower') drawSunflower(ctx, t, o);
    else if (type === 'peashooter') drawShooter(ctx, t, o, false, false);
    else if (type === 'snowpea') drawShooter(ctx, t, o, false, true);
    else if (type === 'repeater') drawShooter(ctx, t, o, true, false);
    else if (type === 'wallnut') drawWallnut(ctx, t, ratio);
    else if (type === 'cherry') drawCherry(ctx, t, o);
    ctx.restore();
    if (o.hit) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.ellipse(0, -46, 30, 40, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ================= 绘制：僵尸 =================
  function drawZombie(ctx, z, t) {
    var gy = groundY(z.row) + 2;
    var dying = z.state === 'die';
    var k = dying ? Math.min(1, z.deadT / 0.8) : 0;
    var alpha = dying ? 1 - k * 0.92 : 1;
    ctx.save();
    ctx.globalAlpha *= alpha;
    if (!dying) {
      ctx.fillStyle = 'rgba(15, 35, 10, 0.25)';
      ctx.beginPath(); ctx.ellipse(z.x, gy + 2, 25, 8, 0, 0, TAU); ctx.fill();
    }
    ctx.translate(z.x, gy);
    if (dying) { ctx.rotate(-k * 1.35); ctx.translate(-k * 10, 0); }

    var fast = z.type === 'fast';
    var eating = z.state === 'eat';
    var seed = z.seed || 0;
    var sp = eating ? 10 : (fast ? 12 : 5.5);
    var bob = dying ? 0 : Math.sin(t * sp + seed) * (eating ? 1.5 : 2);
    var lean = fast ? -0.14 : (eating ? 0.05 + Math.sin(t * 10 + seed) * 0.04 : 0);
    ctx.rotate(lean);
    ctx.translate(0, bob * 0.5);
    var step = dying ? 0 : Math.sin(t * sp + seed);

    // 腿
    fillRound(ctx, -10, -32 + Math.max(0, step) * 1.5, 12, 33 - Math.max(0, step) * 3, 5, '#39465a', '#232a36', 2);
    fillRound(ctx, -1, -32 + Math.max(0, -step) * 1.5, 12, 33 - Math.max(0, -step) * 3, 5, '#43516a', '#232a36', 2);
    ctx.fillStyle = '#22252c';
    ctx.beginPath(); ctx.ellipse(-7, -2, 10, 5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(7, -2, 10, 5, 0, 0, TAU); ctx.fill();

    // 身体
    var bg = ctx.createLinearGradient(0, -72, 0, -28);
    bg.addColorStop(0, '#5a6178');
    bg.addColorStop(1, '#3a3f52');
    fillRound(ctx, -21, -72, 40, 44, 13, bg, '#232838', 2.5);
    // 衬衫与领带
    ctx.fillStyle = '#ece8dc';
    ctx.beginPath(); ctx.moveTo(-16, -72); ctx.lineTo(-4, -72); ctx.lineTo(-11, -52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93a3a';
    ctx.beginPath(); ctx.moveTo(-12, -66); ctx.lineTo(-6, -66); ctx.lineTo(-7, -50); ctx.lineTo(-11, -50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(2, -52, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(2, -40, 2.2, 0, TAU); ctx.fill();

    // 伸出的手
    var reach = eating ? Math.sin(t * 10 + seed) * 4 : Math.sin(t * sp + seed) * 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#414760'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-10, -64); ctx.lineTo(-28 - reach, -58); ctx.stroke();
    ctx.strokeStyle = '#4c5370'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-8, -56); ctx.lineTo(-36 - reach, -50); ctx.stroke();
    ctx.fillStyle = '#8fb17c'; ctx.strokeStyle = '#4e6b45'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-31 - reach, -57, 6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-39 - reach, -49, 6, 0, TAU); ctx.fill(); ctx.stroke();

    // 头
    var hx = -11, hy = -86;
    var hg = ctx.createRadialGradient(hx - 5, hy - 6, 2, hx, hy, 21);
    hg.addColorStop(0, '#b1d79c');
    hg.addColorStop(0.65, '#8eb67b');
    hg.addColorStop(1, '#6f9760');
    ctx.fillStyle = hg; ctx.strokeStyle = '#46603f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(hx, hy, 18, 17, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // 耳朵
    ctx.fillStyle = '#8fb17c';
    ctx.beginPath(); ctx.arc(hx + 17, hy + 1, 4.5, 0, TAU); ctx.fill(); ctx.stroke();
    // 头发
    ctx.strokeStyle = '#2f3a2a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx + 6, hy - 16); ctx.lineTo(hx + 11, hy - 22);
    ctx.moveTo(hx + 11, hy - 14); ctx.lineTo(hx + 17, hy - 18);
    ctx.stroke();
    // 眼睛
    ctx.fillStyle = '#f4f2e4';
    ctx.beginPath(); ctx.ellipse(hx - 8, hy - 3, 5.2, 6, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 4, hy - 4, 5.2, 6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath(); ctx.arc(hx - 9.5, hy - 2.5, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 2.5, hy - 3.5, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(hx - 10.3, hy - 3.4, 0.8, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 1.7, hy - 4.4, 0.8, 0, TAU); ctx.fill();
    // 眉毛
    ctx.strokeStyle = '#33402c'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy - 10); ctx.lineTo(hx - 4, hy - 8);
    ctx.moveTo(hx + 9, hy - 10); ctx.lineTo(hx, hy - 8.5);
    ctx.stroke();
    // 嘴
    var jaw = eating ? 3 + Math.sin(t * 10 + seed) * 1.5 : 0;
    ctx.fillStyle = '#3a1f1f';
    ctx.beginPath(); ctx.ellipse(hx - 3, hy + 8 + jaw * 0.5, 8.5, 3.4 + jaw * 0.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8e8';
    ctx.fillRect(hx - 8, hy + 6, 3, 3);
    ctx.fillRect(hx - 2, hy + 6, 3, 3);

    // 头饰
    if (z.type === 'cone' && z.armor > 0) {
      ctx.save();
      ctx.translate(hx, hy - 14);
      ctx.rotate(-0.06);
      var cg = ctx.createLinearGradient(0, -36, 0, 0);
      cg.addColorStop(0, '#ffb347'); cg.addColorStop(1, '#e0701c');
      ctx.fillStyle = cg; ctx.strokeStyle = '#9c4710'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(0, -36); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.moveTo(-4, -12); ctx.lineTo(0, -26); ctx.lineTo(4, -12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(0, -10, 12, 2.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    } else if (z.type === 'bucket' && z.armor > 0) {
      ctx.save();
      ctx.translate(hx, hy - 12);
      var bgd = ctx.createLinearGradient(-16, 0, 16, 0);
      bgd.addColorStop(0, '#e3e9ee'); bgd.addColorStop(0.5, '#c2ccd5'); bgd.addColorStop(1, '#8d99a5');
      ctx.fillStyle = bgd; ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-19, 4); ctx.lineTo(-15, -26); ctx.quadraticCurveTo(0, -31, 15, -26); ctx.lineTo(19, 4); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-6, -14, 2.5, 10, 0.08, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-20, -10); ctx.quadraticCurveTo(0, 4, 20, -10); ctx.stroke();
      ctx.restore();
    } else if (fast) {
      ctx.fillStyle = '#d63c3c'; ctx.strokeStyle = '#7e1f1f'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx - 18, hy - 10); ctx.lineTo(hx + 18, hy - 12); ctx.lineTo(hx + 18, hy - 5); ctx.lineTo(hx - 18, hy - 4); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx + 16, hy - 9); ctx.lineTo(hx + 31, hy - 13 + Math.sin(t * 14 + seed) * 2); ctx.lineTo(hx + 18, hy - 5); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // 疾行残影线
    if (fast && !dying && !eating) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      var o = (t * 60 + seed * 10) % 18;
      for (var i = 0; i < 3; i++) {
        var yy = -30 - i * 22, xx = 26 + ((o + i * 7) % 18);
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 16, yy); ctx.stroke();
      }
    }
    ctx.restore();

    // 受击 / 减速覆盖
    if (!dying) {
      if (z.hitT > 0) {
        ctx.save();
        ctx.globalAlpha *= Math.min(1, z.hitT / 0.14) * 0.4;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(z.x - 4, gy - 55, 30, 44, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      if (z.slowT > 0) {
        ctx.save();
        ctx.globalAlpha *= 0.35;
        ctx.fillStyle = '#7fd4ff';
        ctx.beginPath(); ctx.ellipse(z.x - 4, gy - 55, 30, 46, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }
  }

  // ================= 绘制：其他实体 =================
  function drawSun(ctx, x, y, r, t, alpha) {
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    var g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.9);
    g.addColorStop(0, 'rgba(255,236,120,0.55)');
    g.addColorStop(1, 'rgba(255,220,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 1.9, 0, TAU); ctx.fill();
    ctx.rotate(t * 0.6);
    ctx.fillStyle = 'rgba(255,214,64,0.95)';
    for (var i = 0; i < 12; i++) {
      ctx.rotate(TAU / 12);
      ctx.beginPath();
      ctx.moveTo(-r * 0.16, -r * 1.05);
      ctx.lineTo(r * 0.16, -r * 1.05);
      ctx.lineTo(0, -r * 1.62);
      ctx.closePath();
      ctx.fill();
    }
    ctx.rotate(-t * 0.6);
    var c = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    c.addColorStop(0, '#fff7b8');
    c.addColorStop(0.55, '#ffe03a');
    c.addColorStop(1, '#ffab1a');
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.restore();
  }

  function drawSunEntity(ctx, s, t) {
    var x = s.x, y = s.y, r = 26, a = 1;
    if (s.state === 'idle') {
      y += Math.sin(t * 3 + s.id) * 3;
      if (s.age > s.life - 1.2) a = Math.max(0, (s.life - s.age) / 1.2);
    } else if (s.state === 'collect') {
      var k = Math.min(1, s.t / 0.42);
      r = 26 * (1 - 0.45 * k);
    }
    ctx.save();
    ctx.globalAlpha *= a;
    drawSun(ctx, x, y, r, t + s.rot, 1);
    ctx.restore();
  }

  function drawPea(ctx, b, t) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(20,40,10,0.14)';
    ctx.beginPath(); ctx.ellipse(-4, 36, 7, 3, 0, 0, TAU); ctx.fill();
    var g = ctx.createRadialGradient(-3, -3, 1, 0, 0, 9);
    if (b.ice) {
      g.addColorStop(0, '#e6fbff'); g.addColorStop(0.6, '#79d3f2'); g.addColorStop(1, '#3fa7d8');
    } else {
      g.addColorStop(0, '#c8f78a'); g.addColorStop(0.6, '#6fc447'); g.addColorStop(1, '#3f9a2f');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = b.ice ? '#2a86b3' : '#2f7d27'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath(); ctx.arc(-3, -3, 2.2, 0, TAU); ctx.fill();
    ctx.fillStyle = b.ice ? 'rgba(160,225,250,0.6)' : 'rgba(130,215,90,0.6)';
    ctx.beginPath(); ctx.ellipse(-10 - ((b.t * 30) % 5), 0, 4, 3, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawMower(ctx, m, t) {
    if (m.state === 'gone') return;
    ctx.save();
    ctx.translate(m.x, groundY(m.row) + 2);
    if (m.state === 'run') ctx.translate(0, Math.sin(t * 50) * 1.5);
    ctx.fillStyle = 'rgba(15,35,10,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 2, 26, 8, 0, 0, TAU); ctx.fill();
    // 推杆
    ctx.strokeStyle = '#8a8f99'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, -24); ctx.lineTo(-30, -54); ctx.stroke();
    ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-35, -58); ctx.lineTo(-26, -50); ctx.stroke();
    // 引擎
    fillRound(ctx, -10, -38, 24, 16, 5, '#9aa1ab', '#4f5560', 2);
    ctx.fillStyle = '#4f5560';
    ctx.beginPath(); ctx.arc(-2, -40, 4, 0, TAU); ctx.fill();
    // 机身
    var bg = ctx.createLinearGradient(0, -28, 0, -2);
    bg.addColorStop(0, '#ef5a4a'); bg.addColorStop(1, '#b52a20');
    fillRound(ctx, -24, -26, 48, 22, 8, bg, '#7c1c14', 2.5);
    fillRound(ctx, -18, -23, 22, 5, 3, 'rgba(255,255,255,0.35)');
    // 轮子
    ctx.fillStyle = '#23262c';
    ctx.beginPath(); ctx.arc(-14, 0, 9, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(15, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#aab1ba';
    ctx.beginPath(); ctx.arc(-14, 0, 3.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(15, 0, 3.5, 0, TAU); ctx.fill();
    if (m.state === 'run') {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(26 + i * 8, -20 + i * 8); ctx.lineTo(40 + i * 8, -20 + i * 8); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParts(ctx) {
    for (var i = 0; i < G.parts.length; i++) {
      var p = G.parts[i];
      var k = 1 - p.life / p.maxLife;
      var a = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      if (p.kind === 'text') {
        ctx.globalAlpha *= Math.min(1, a * 1.6);
        ctx.font = '900 ' + p.size + 'px ' + FONT;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(80,45,10,0.85)'; ctx.lineWidth = 5;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      } else if (p.kind === 'ring' || p.kind === 'ring2') {
        ctx.globalAlpha *= a * (p.kind === 'ring' ? 0.9 : 0.75);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = (p.kind === 'ring' ? 7 : 17) * a + 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.25 + 0.75 * k), 0, TAU); ctx.stroke();
      } else if (p.kind === 'debris') {
        ctx.globalAlpha *= a;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      } else {
        ctx.globalAlpha *= a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'dust' ? (0.6 + k * 0.9) : 1), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ================= 绘制：世界 =================
  function drawWorld(ctx, t) {
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);

    // 可种/可铲提示
    if (G.selected) {
      var isShovel = G.selected === 'shovel';
      for (var r = 0; r < GRID.rows; r++) {
        for (var c = 0; c < GRID.cols; c++) {
          var occ = !!G.grid[r][c];
          if (isShovel ? occ : !occ) {
            var x = GRID.x + c * GRID.cw, y = GRID.y + r * GRID.ch;
            roundRect(ctx, x + 5, y + 5, GRID.cw - 10, GRID.ch - 10, 12);
            ctx.fillStyle = isShovel ? 'rgba(255,190,90,0.16)' : 'rgba(255,255,230,0.14)';
            ctx.fill();
            ctx.strokeStyle = isShovel ? 'rgba(255,200,110,0.65)' : 'rgba(255,255,230,0.5)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([8, 6]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }
    }

    var i;
    for (i = 0; i < G.mowers.length; i++) drawMower(ctx, G.mowers[i], t);

    for (i = 0; i < G.plants.length; i++) {
      var p = G.plants[i];
      var def = PLANTS[p.type];
      var pop = p.t < 0.25 ? p.t / 0.25 : 0;
      drawPlant(ctx, p.type, p.x, p.y, p.t, {
        recoil: p.recoil,
        hpRatio: p.hp / p.maxHp,
        pulse: def.kind === 'bomb' ? 1 - p.fuse / def.fuse : 0,
        hit: p.hitT > 0,
        pop: pop > 0 ? pop : null
      });
    }

    for (i = 0; i < G.peas.length; i++) drawPea(ctx, G.peas[i], t);

    for (r = 0; r < GRID.rows; r++) {
      for (i = 0; i < G.zombies.length; i++) {
        if (G.zombies[i].row === r) drawZombie(ctx, G.zombies[i], t);
      }
    }

    drawParts(ctx);

    for (i = 0; i < G.suns.length; i++) {
      if (G.suns[i].state !== 'collect') drawSunEntity(ctx, G.suns[i], t);
    }
  }

  // ================= 绘制：HUD =================
  function drawHUD(ctx, t) {
    ctx.save();
    // 木质托盘
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    var tray = ctx.createLinearGradient(0, 6, 0, 130);
    tray.addColorStop(0, '#b07c4e');
    tray.addColorStop(1, '#85552f');
    roundRect(ctx, 8, 6, 1264, 124, 24);
    ctx.fillStyle = tray; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#573516'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 224, 170, 0.35)'; ctx.lineWidth = 2;
    roundRect(ctx, 15, 13, 1250, 110, 19); ctx.stroke();
    ctx.strokeStyle = 'rgba(60, 34, 12, 0.16)'; ctx.lineWidth = 2;
    for (var i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(40 + i * 310, 20 + (i % 2) * 6);
      ctx.bezierCurveTo(140 + i * 310, 14 + (i % 2) * 6, 240 + i * 310, 30, 300 + i * 310, 22 + (i % 2) * 6);
      ctx.stroke();
    }

    // 阳光计数器
    var sc = HUD.sun;
    var sg = ctx.createLinearGradient(0, sc.y, 0, sc.y + sc.h);
    sg.addColorStop(0, '#fff8dc');
    sg.addColorStop(1, '#f0dcae');
    roundRect(ctx, sc.x, sc.y, sc.w, sc.h, 18);
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = '#6b4720'; ctx.lineWidth = 3.5; ctx.stroke();
    drawSun(ctx, sc.x + 46, sc.y + 54, 23, t, 1);
    ctx.font = '900 36px ' + FONT;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    var sunTxt = String(Math.round(G.sunShown));
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.strokeText(sunTxt, sc.x + sc.w - 14, sc.y + sc.h / 2 + 2);
    ctx.fillStyle = '#4a2c10';
    ctx.fillText(sunTxt, sc.x + sc.w - 14, sc.y + sc.h / 2 + 2);

    // 植物卡片
    for (var ci = 0; ci < CARD_ORDER.length; ci++) {
      var id = CARD_ORDER[ci], def = PLANTS[id];
      var cr = cardRect(ci);
      var x = cr.x, y = cr.y, w = cr.w, h = cr.h;
      var selected = G.selected === id;
      var cd = G.cds[id];
      var afford = G.sun >= def.cost;
      var dx = 0, dy = 0;
      if (G.denyCard === id && G.denyT > 0) dx = Math.sin(t * 55) * 5 * (G.denyT / 0.3);
      if (selected) dy = -7;
      x += dx; y += dy;
      ctx.save();
      ctx.translate(x + w / 2, y + h / 2);
      if (selected) ctx.scale(1.04, 1.04);
      ctx.translate(-(x + w / 2), -(y + h / 2));
      // 阴影
      ctx.fillStyle = 'rgba(30, 16, 4, 0.35)';
      roundRect(ctx, x + 3, y + 5, w, h, 14); ctx.fill();
      // 卡包
      var pg = ctx.createLinearGradient(0, y, 0, y + h);
      pg.addColorStop(0, '#fffaea');
      pg.addColorStop(0.7, '#f6e3ba');
      pg.addColorStop(1, '#e9cd98');
      roundRect(ctx, x, y, w, h, 14);
      ctx.fillStyle = pg; ctx.fill();
      ctx.strokeStyle = selected ? '#ffcf3a' : '#6e4a22';
      ctx.lineWidth = selected ? 5 : 3;
      ctx.stroke();
      if (selected) {
        ctx.strokeStyle = 'rgba(255, 240, 160, 0.5)';
        ctx.lineWidth = 9;
        roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 11); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(140, 100, 50, 0.35)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 9); ctx.stroke();
      // 植物图标
      drawPlant(ctx, id, x + w / 2, y + 72, t, { scale: 0.64 });
      // 价格
      var costTxt = String(def.cost);
      ctx.font = '900 19px ' + FONT;
      var tw = ctx.measureText(costTxt).width;
      var total = 16 + tw;
      var cxs = x + w / 2 - total / 2;
      var cy2 = y + h - 14;
      ctx.fillStyle = '#ffb81f';
      ctx.beginPath(); ctx.arc(cxs + 6, cy2, 7, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#b97a10'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = afford ? '#4a2c10' : '#b3261e';
      ctx.fillText(costTxt, cxs + 16, cy2 + 1);
      // 冷却 / 买不起
      if (cd > 0) {
        var frac = Math.min(1, cd / def.cd);
        ctx.save();
        roundRect(ctx, x, y, w, h, 14); ctx.clip();
        ctx.fillStyle = 'rgba(20, 14, 8, 0.62)';
        ctx.fillRect(x, y, w, h * frac);
        ctx.restore();
        if (cd > 0.25) {
          ctx.font = '900 28px ' + FONT;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(30, 18, 8, 0.8)';
          ctx.strokeText(Math.ceil(cd), x + w / 2, y + 40);
          ctx.fillStyle = '#fff4d6';
          ctx.fillText(Math.ceil(cd), x + w / 2, y + 40);
        }
      } else if (!afford) {
        ctx.save();
        roundRect(ctx, x, y, w, h, 14); ctx.clip();
        ctx.fillStyle = 'rgba(40, 40, 40, 0.42)';
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      }
      ctx.restore();
    }

    // 铲子
    var sv = HUD.shovel;
    var selShovel = G.selected === 'shovel';
    ctx.save();
    ctx.translate(0, selShovel ? -6 : 0);
    ctx.fillStyle = 'rgba(30, 16, 4, 0.35)';
    roundRect(ctx, sv.x + 3, sv.y + 5, sv.w, sv.h, 16); ctx.fill();
    var shg = ctx.createLinearGradient(0, sv.y, 0, sv.y + sv.h);
    shg.addColorStop(0, '#d29a62');
    shg.addColorStop(1, '#a2683a');
    roundRect(ctx, sv.x, sv.y, sv.w, sv.h, 16);
    ctx.fillStyle = shg; ctx.fill();
    ctx.strokeStyle = selShovel ? '#ffcf3a' : '#5c3a1c';
    ctx.lineWidth = selShovel ? 5 : 3;
    ctx.stroke();
    var icx = sv.x + sv.w / 2, icy = sv.y;
    ctx.strokeStyle = '#7a4e22'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(icx - 12, icy + 20); ctx.lineTo(icx + 6, icy + 48); ctx.stroke();
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(icx - 20, icy + 14); ctx.lineTo(icx - 9, icy + 25); ctx.stroke();
    ctx.save();
    ctx.translate(icx + 10, icy + 44);
    ctx.rotate(0.72);
    var blg = ctx.createLinearGradient(-12, 0, 12, 0);
    blg.addColorStop(0, '#eef2f5'); blg.addColorStop(0.5, '#c2cbd4'); blg.addColorStop(1, '#8d99a5');
    ctx.fillStyle = blg; ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.lineTo(13, 22);
    ctx.quadraticCurveTo(13, 40, 0, 46);
    ctx.quadraticCurveTo(-13, 40, -13, 22);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
    if (!selShovel) {
      ctx.font = '800 15px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 240, 210, 0.9)';
      ctx.fillText('铲子', sv.x + sv.w / 2, sv.y + sv.h - 13);
    }
    ctx.restore();

    // 波次进度
    var bar = HUD.bar;
    ctx.font = '800 19px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText('波次 ' + Math.min(G.waveIdx, G.waves.length) + ' / ' + G.waves.length, bar.x + bar.w / 2, bar.y - 22);
    roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 9);
    ctx.fillStyle = 'rgba(20, 14, 8, 0.55)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 235, 190, 0.45)'; ctx.lineWidth = 2; ctx.stroke();
    var frac2 = Math.max(0, Math.min(1, G.waveProg));
    if (frac2 > 0.001) {
      ctx.save();
      roundRect(ctx, bar.x, bar.y, bar.w, bar.h, 9); ctx.clip();
      var fgd = ctx.createLinearGradient(bar.x, 0, bar.x + bar.w, 0);
      fgd.addColorStop(0, '#8ee05a');
      fgd.addColorStop(0.6, '#ffd85c');
      fgd.addColorStop(1, '#ff6b4a');
      ctx.fillStyle = fgd;
      ctx.fillRect(bar.x, bar.y, bar.w * frac2, bar.h);
      ctx.restore();
    }
    for (var mi = 1; mi < G.waves.length; mi++) {
      var mx = bar.x + bar.w * (mi / G.waves.length);
      ctx.fillStyle = 'rgba(20, 14, 8, 0.35)';
      ctx.fillRect(mx - 1, bar.y + 2, 2, bar.h - 4);
    }
    // 小旗
    var fx = bar.x + bar.w + 14;
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx, bar.y - 22); ctx.lineTo(fx, bar.y + 26); ctx.stroke();
    ctx.fillStyle = '#e6483a';
    ctx.beginPath(); ctx.moveTo(fx, bar.y - 22); ctx.lineTo(fx + 26, bar.y - 14); ctx.lineTo(fx, bar.y - 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120,20,10,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();

    // 暂停按钮
    var pcx = HUD.pause.x + HUD.pause.w / 2, pcy = HUD.pause.y + HUD.pause.h / 2;
    ctx.beginPath(); ctx.arc(pcx, pcy, 25, 0, TAU);
    ctx.fillStyle = 'rgba(40, 24, 10, 0.55)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255, 235, 190, 0.75)'; ctx.lineWidth = 2.5; ctx.stroke();
    fillRound(ctx, pcx - 8, pcy - 10, 6, 20, 2, '#ffe9b8');
    fillRound(ctx, pcx + 2, pcy - 10, 6, 20, 2, '#ffe9b8');

    ctx.restore();
  }

  function drawBanner(ctx, t) {
    if (!G.banner) return;
    var b = G.banner;
    var a = 1, sc = 1;
    if (b.t < 0.25) {
      var u = b.t / 0.25;
      a = u;
      sc = 0.72 + 0.28 * u;
    } else if (b.t > b.dur - 0.4) {
      a = Math.max(0, (b.dur - b.t) / 0.4);
    }
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(640, 330);
    ctx.scale(sc, sc);
    ctx.font = '900 56px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    var tw = ctx.measureText(b.text).width;
    fillRound(ctx, -tw / 2 - 34, -46, tw + 68, 92, 24, 'rgba(30, 16, 8, 0.42)');
    ctx.strokeStyle = '#5e1f0c'; ctx.lineWidth = 13;
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = '#ffe36e';
    ctx.fillText(b.text, 0, 0);
    ctx.restore();
  }

  // 主菜单背景（吸引页）
  function drawAttract(ctx, t) {
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);
    drawPlant(ctx, 'sunflower', colX(1), groundY(1), t, {});
    drawPlant(ctx, 'peashooter', colX(2), groundY(2), t, {});
    drawPlant(ctx, 'wallnut', colX(2), groundY(3), t, {});
    drawPlant(ctx, 'snowpea', colX(3), groundY(1), t, {});
    drawPlant(ctx, 'repeater', colX(3), groundY(3), t, {});
    drawPlant(ctx, 'cherry', colX(4), groundY(2), t, {});
    var zx = 690 + ((t * 16) % 420);
    var types = ['normal', 'cone', 'bucket'];
    var ztype = types[Math.floor(t / 9) % 3];
    var fake = {
      row: 2, x: zx, type: ztype, state: 'walk', armor: 100, hitT: 0, slowT: 0, seed: 1, deadT: 0
    };
    drawZombie(ctx, fake, t);
    ctx.fillStyle = 'rgba(10, 20, 10, 0.32)';
    ctx.fillRect(0, 0, VW, VH);
  }

  // ================= 渲染入口 =================
  function render(now) {
    var ctx = ctx2d;
    if (!ctx) return;
    var t = now / 1000;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = '#101f0e';
    ctx.fillRect(0, 0, view.cssW, view.cssH);
    ctx.save();
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.scale, view.scale);
    var L = -view.tx / view.scale, T = -view.ty / view.scale;
    var R = L + view.cssW / view.scale, B = T + view.cssH / view.scale;
    drawOuter(ctx, L, T, R, B);
    if (!G) {
      drawAttract(ctx, t);
    } else {
      ctx.save();
      if (G.shake > 0) {
        var s = G.shake * 9;
        ctx.translate(rand(-s, s), rand(-s, s) * 0.6);
      }
      drawWorld(ctx, t);
      ctx.restore();
      drawHUD(ctx, t);
      for (var i = 0; i < G.suns.length; i++) {
        if (G.suns[i].state === 'collect') drawSunEntity(ctx, G.suns[i], t);
      }
      drawBanner(ctx, t);
    }
    ctx.restore();
  }

  // ================= DOM UI =================
  function $(id) { return document.getElementById(id); }
  function showEl(el) { if (el) el.classList.remove('hidden'); }
  function hideEl(el) { if (el) el.classList.add('hidden'); }

  var UI = {};
  var chosenDiff = 'normal';

  function refreshMenu() {
    if (UI.bestLine) {
      var b = Save.best[chosenDiff];
      UI.bestLine.textContent = '最佳纪录（' + DIFFS[chosenDiff].label + '）：' + (b ? fmtTime(b.time) : '暂无');
    }
    var label = '音效：' + (Sfx.on ? '开' : '关');
    if (UI.btnSound) UI.btnSound.textContent = label;
    if (UI.btnPauseSound) UI.btnPauseSound.textContent = label;
  }

  function showResult(win, isNew) {
    if (!G) return;
    var diff = G.diff;
    if (UI.resTitle) {
      UI.resTitle.textContent = win ? '防守成功！' : '花园失守…';
      UI.resTitle.style.color = win ? '#2f6d20' : '#8a2a1e';
    }
    if (UI.resSub) UI.resSub.textContent = win ? '僵尸全部被挡在了花园之外' : '僵尸闯进了房子，再试一次吧';
    if (UI.resStats) {
      UI.resStats.innerHTML =
        '<div class="stat"><b>' + diff.label + '</b><i>难度</i></div>' +
        '<div class="stat"><b>' + fmtTime(G.time) + '</b><i>用时</i></div>' +
        '<div class="stat"><b>' + G.stats.kills + '</b><i>击杀</i></div>' +
        '<div class="stat"><b>' + Math.min(G.waveIdx, G.waves.length) + '/' + G.waves.length + '</b><i>波次</i></div>';
    }
    if (UI.resRecord) {
      var b = Save.best[G.diffKey];
      UI.resRecord.textContent = win ? (isNew ? '新纪录！' : '最佳纪录 ' + fmtTime(b ? b.time : G.time)) : '';
    }
    showEl(UI.result);
  }

  function bindUI() {
    UI.menu = $('menu');
    UI.pause = $('pause');
    UI.result = $('result');
    UI.bestLine = $('bestLine');
    UI.tipsBox = $('tipsBox');
    UI.btnSound = $('btnSound');
    UI.btnTips = $('btnTips');
    UI.btnPauseSound = $('btnPauseSound');
    UI.resTitle = $('resTitle');
    UI.resSub = $('resSub');
    UI.resStats = $('resStats');
    UI.resRecord = $('resRecord');

    var diffBtns = Array.prototype.slice.call(document.querySelectorAll('.diff-btn'));
    diffBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        chosenDiff = b.getAttribute('data-diff') || 'normal';
        diffBtns.forEach(function (x) { x.classList.toggle('active', x === b); });
        refreshMenu();
        Sfx.unlock(); Sfx.select();
      });
    });
    var on = function (id, fn) {
      var el = $(id);
      if (el) el.addEventListener('click', function (ev) { ev.preventDefault(); Sfx.unlock(); fn(); });
    };
    on('btnStart', function () { Sfx.select(); startGame(chosenDiff); });
    on('btnSound', function () { Sfx.toggle(); refreshMenu(); });
    on('btnTips', function () { if (UI.tipsBox) UI.tipsBox.classList.toggle('hidden'); Sfx.select(); });
    on('btnResume', function () { Sfx.select(); resumeGame(); });
    on('btnRestart', function () { Sfx.select(); restartGame(); });
    on('btnPauseSound', function () { Sfx.toggle(); refreshMenu(); });
    on('btnQuit', function () { Sfx.select(); backToMenu(); });
    on('btnAgain', function () { Sfx.select(); restartGame(); });
    on('btnBackMenu', function () { Sfx.select(); backToMenu(); });
  }

  // ================= 主循环 =================
  var lastFrame = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (window.innerWidth !== view.cssW || window.innerHeight !== view.cssH ||
        Math.min(window.devicePixelRatio || 1, 3) !== view.dpr) {
      computeView();
    }
    if (G && G.scene === 'playing') update(dt);
    render(now);
  }

  function init() {
    canvas = document.getElementById('game');
    if (!canvas) return;
    ctx2d = canvas.getContext('2d', { alpha: false });
    bindUI();
    computeView();
    buildBackground();
    refreshMenu();

    window.addEventListener('resize', computeView);
    window.addEventListener('orientationchange', function () { setTimeout(computeView, 150); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', computeView);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pauseGame();
    });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
    window.addEventListener('pointerdown', function () { Sfx.unlock(); }, true);
    window.addEventListener('keydown', onKey);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      window.addEventListener('load', function () {
        try { navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) {}
      });
    }

    lastFrame = (window.performance && performance.now) ? performance.now() : Date.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 调试 / 自动化测试接口
  window.__PVZ = {
    get state() { return G; },
    startGame: startGame,
    pauseGame: pauseGame,
    resumeGame: resumeGame,
    restartGame: restartGame,
    backToMenu: backToMenu,
    plantAt: plantAt,
    spawnZombie: spawnZombie,
    launchWave: launchWave,
    explodeCherry: explodeCherry,
    collectSun: collectSun,
    handleTap: handleTap,
    update: update,
    render: function () { render((window.performance && performance.now) ? performance.now() : Date.now()); },
    addSun: function (n) { if (G) G.sun += n; },
    tick: function (dt) { update(dt); },
    forceWin: function () { if (G && G.scene === 'playing') winGame(); },
    forceLose: function () { if (G && G.scene === 'playing') loseGame(); },
    colX: colX, rowY: rowY, groundY: groundY,
    GRID: GRID, HUD: HUD, PLANTS: PLANTS, ZOMBIES: ZOMBIES, DIFFS: DIFFS, CARD_ORDER: CARD_ORDER,
    get view() { return view; }
  };
})();
