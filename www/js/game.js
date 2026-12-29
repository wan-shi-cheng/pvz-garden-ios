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
      nextId: 1, waveProg: 0, flash: 0, sunPulse: 0, decals: []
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
    if (w.final) G.banner = { text: '最后一波僵尸来袭！', t: 0, dur: 2.8, final: true };
    else if (w.big) G.banner = { text: '一大波僵尸正在靠近！', t: 0, dur: 2.5, big: true };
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
      state: 'walk', target: null, slowT: 0, hitT: 0, deadT: 0, seed: rand(0, 10),
      numT: 0, dmgAcc: 0, dmgIce: false
    };
    G.zombies.push(z);
    return z;
  }

  function damageZombie(z, dmg, opts) {
    if (!z || z.state === 'die') return;
    opts = opts || {};
    z.hitT = 0.16;
    if (opts.slow) z.slowT = Math.max(z.slowT, 3.2);
    // 伤害数字（节流累计）
    z.dmgAcc = (z.dmgAcc || 0) + dmg;
    if (opts.slow) z.dmgIce = true;
    z.numT = z.numT == null ? 0 : z.numT;
    // 命中火花
    var sx = z.x - 14, sy = groundY(z.row) - 58;
    for (var s = 0; s < 3; s++) {
      G.parts.push({
        x: sx + rand(-8, 10), y: sy + rand(-18, 16), vx: rand(-170, -30), vy: rand(-120, 40), g: 210, drag: 2.2,
        life: rand(0.12, 0.24), maxLife: 0.24, size: rand(5, 9), color: opts.slow ? '#c9f4ff' : '#e2ff9c', kind: 'spark'
      });
    }
    if (z.armor > 0) {
      var before = z.armor;
      var a = Math.min(z.armor, dmg);
      z.armor -= a;
      dmg -= a;
      // 金属火花
      for (var m = 0; m < 3; m++) {
        G.parts.push({
          x: sx, y: sy - 8 + rand(-8, 8), vx: rand(-40, 90), vy: rand(-150, -20), g: 320, drag: 1.2,
          life: rand(0.15, 0.3), maxLife: 0.3, size: rand(4, 8), color: m % 2 ? '#ffe9a8' : '#ffffff', kind: 'spark'
        });
      }
      if (before > 0 && z.armor <= 0) {
        G.parts.push({ x: sx, y: sy - 18, life: 0.34, maxLife: 0.34, size: 54, color: z.type === 'bucket' ? '#d7e2ec' : '#ffb04a', kind: 'ring' });
        G.parts.push({ x: sx, y: sy - 18, life: 0.22, maxLife: 0.22, size: 26, color: '#ffffff', kind: 'star' });
        G.shake = Math.max(G.shake, 0.22);
        for (var k = 0; k < 9; k++) {
          G.parts.push({
            x: z.x + rand(-10, 10), y: groundY(z.row) - rand(72, 96), vx: rand(-90, 70), vy: rand(-180, -50), g: 480, drag: 0.6,
            life: rand(0.45, 0.8), maxLife: 0.8, size: rand(4, 8), rot: rand(0, TAU), vr: rand(-9, 9),
            color: z.type === 'bucket' ? (k % 2 ? '#b9c3cc' : '#8e99a4') : (k % 2 ? '#f08a2c' : '#ffb347'), kind: 'debris'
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
    var gy = groundY(z.row) + 2;
    // 飞出去的头（带帽子）
    G.parts.push({
      x: z.x - 11, y: gy - 90, vx: rand(-30, 72), vy: rand(-290, -190), g: 640, drag: 0.35,
      life: 1.05, maxLife: 1.05, size: 17, rot: rand(-0.35, 0.35), vr: rand(-8, 8),
      color: z.type, kind: 'head'
    });
    // 尘土与碎叶
    for (var k = 0; k < 7; k++) {
      G.parts.push({
        x: z.x + rand(-16, 16), y: gy - rand(2, 16), vx: rand(-70, 70), vy: rand(-70, -14), g: -10, drag: 1.5,
        life: rand(0.35, 0.6), maxLife: 0.6, size: rand(7, 13), color: 'rgba(217,203,168,0.8)', kind: 'dust'
      });
    }
    for (var k2 = 0; k2 < 5; k2++) {
      G.parts.push({
        x: z.x + rand(-14, 14), y: gy - rand(26, 76), vx: rand(-45, 45), vy: rand(-120, -30), g: 150, drag: 0.8,
        life: rand(0.45, 0.7), maxLife: 0.7, size: rand(3, 5.5), color: k2 % 2 ? '#8fbf7a' : '#5a6a7c', kind: 'dot'
      });
    }
    G.parts.push({ x: z.x - 6, y: gy - 44, life: 0.3, maxLife: 0.3, size: 46, color: 'rgba(255,255,255,0.75)', kind: 'ring' });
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
    for (var lf = 0; lf < 5; lf++) {
      G.parts.push({
        x: p.x + rand(-16, 16), y: p.y - rand(2, 10), vx: rand(-70, 70), vy: rand(-150, -70), g: 320, drag: 0.8,
        life: rand(0.45, 0.7), maxLife: 0.7, size: rand(4, 6.5), rot: rand(0, TAU), vr: rand(-7, 7), color: lf % 2 ? '#7fd45f' : '#5fb548', kind: 'leaf'
      });
    }
    G.parts.push({ x: p.x, y: p.y - 4, life: 0.32, maxLife: 0.32, size: 34, color: 'rgba(255,255,220,0.7)', kind: 'ring' });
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
        x: x + rand(-12, 12), y: y - rand(0, 8), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.5 - 20, g: 20, drag: 0.8,
        life: rand(0.3, 0.5), maxLife: 0.5, size: rand(4, 8), color: color, kind: 'dust'
      });
    }
  }

  // ---------- 特效工具 ----------
  function sparkBurst(x, y, n, colors, speed, o) {
    o = o || {};
    for (var i = 0; i < n; i++) {
      var a = o.dir != null ? o.dir + rand(-(o.spread || 0.9), (o.spread || 0.9)) : rand(0, TAU);
      var sp = rand(speed * 0.45, speed);
      G.parts.push({
        x: x + rand(-3, 3), y: y + rand(-3, 3), vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
        g: o.g == null ? 220 : o.g, drag: o.drag == null ? 1.8 : o.drag,
        life: rand((o.life || 0.3) * 0.6, o.life || 0.3), maxLife: o.life || 0.3,
        size: rand((o.size || 7) * 0.6, o.size || 7), color: colors[i % colors.length], kind: 'spark'
      });
    }
  }
  function smokeFx(x, y, n, o) {
    o = o || {};
    for (var i = 0; i < n; i++) {
      G.parts.push({
        x: x + rand(-14, 14) * (o.spread || 1), y: y + rand(-10, 10) * (o.spread || 1),
        vx: rand((o.vx || -20) - 26, (o.vx || -20) + 26), vy: rand((o.vy || -50) - 26, (o.vy || -50) + 10),
        g: o.g == null ? -26 : o.g, drag: 1.1,
        life: rand((o.life || 0.8) * 0.6, o.life || 0.8), maxLife: o.life || 0.8,
        size: rand((o.size || 22) * 0.6, o.size || 22), color: o.color || 'rgba(154,154,154,0.55)', kind: 'smoke'
      });
    }
  }
  function leafBurst(x, y, n, colors) {
    for (var i = 0; i < n; i++) {
      var a = rand(-Math.PI, 0);
      G.parts.push({
        x: x + rand(-10, 10), y: y + rand(-16, 8), vx: Math.cos(a) * rand(40, 130), vy: Math.sin(a) * rand(50, 140),
        g: 130, drag: 1.3, life: rand(0.6, 1.1), maxLife: 1.1, size: rand(5, 8.5), rot: rand(0, TAU), vr: rand(-6, 6),
        color: colors[i % colors.length], kind: 'leaf'
      });
    }
  }
  function addDecal(x, y, r, color, life, kind) {
    if (G.decals.length > 60) G.decals.shift();
    G.decals.push({ x: x, y: y, r: r, color: color, life: life, maxLife: life, kind: kind || 'scorch' });
  }
  function drawStarShape(ctx, x, y, r, color, rot) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = i * Math.PI / 4;
      var rr = i % 2 === 0 ? r : r * 0.32;
      var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function firePea(p) {
    var def = PLANTS[p.type];
    var bx = p.x + 46, by = p.y - 52;
    G.peas.push({ x: bx, y: by, row: p.row, dmg: def.dmg, ice: !!def.ice, t: 0 });
    // 枪口闪光
    G.parts.push({ x: bx + 2, y: by, life: 0.12, maxLife: 0.12, size: 15, color: def.ice ? '#d9f7ff' : '#eaffb0', kind: 'star' });
    for (var i = 0; i < 2; i++) {
      G.parts.push({
        x: bx - 8, y: by + rand(-4, 4), vx: rand(-60, -20), vy: rand(-20, 10), g: -20, drag: 2,
        life: 0.3, maxLife: 0.3, size: rand(7, 11), color: def.ice ? 'rgba(200,240,255,0.6)' : 'rgba(230,250,200,0.5)', kind: 'smoke'
      });
    }
    Sfx.shoot();
  }

  function explodeCherry(p) {
    var def = PLANTS[p.type];
    G.shake = Math.max(G.shake, 0.95);
    G.flash = Math.max(G.flash, 0.5);
    for (var i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      if (z.state === 'die') continue;
      if (Math.abs(z.row - p.row) <= 1 && Math.abs(z.x - p.x) < GRID.cw * 1.6) damageZombie(z, def.boom);
    }
    var ex = p.x, ey = p.y - 40;
    // 爆炸核心
    G.parts.push({ x: ex, y: ey, life: 0.32, maxLife: 0.32, size: GRID.cw * 2.3, color: '#fff0a8', kind: 'flash' });
    G.parts.push({ x: ex, y: ey, life: 0.45, maxLife: 0.45, size: GRID.cw * 1.9, color: '#ffb43a', kind: 'flash' });
    // 冲击波
    G.parts.push({ x: ex, y: ey, life: 0.42, maxLife: 0.42, size: GRID.cw * 2.0, color: '#ffe27a', kind: 'ring' });
    G.parts.push({ x: ex, y: ey, life: 0.55, maxLife: 0.55, size: GRID.cw * 1.45, color: '#ff8a3a', kind: 'ring2' });
    // 火星
    for (var k = 0; k < 44; k++) {
      var a = rand(0, TAU), sp = rand(70, 420);
      G.parts.push({
        x: ex + rand(-12, 12), y: ey + rand(-12, 12), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, g: 260, drag: 1.5,
        life: rand(0.3, 0.75), maxLife: 0.75, size: rand(5, 12), kind: 'spark',
        color: ['#ffd23f', '#ff8a2c', '#ff5233', '#fff1a8'][k % 4]
      });
    }
    // 火球
    for (var f = 0; f < 8; f++) {
      G.parts.push({
        x: ex + rand(-42, 42), y: ey + rand(-34, 22), vx: rand(-50, 50), vy: rand(-110, -30), g: -40, drag: 1.6,
        life: rand(0.35, 0.6), maxLife: 0.6, size: rand(26, 44), color: f % 2 ? 'rgba(255,170,60,0.85)' : 'rgba(255,110,40,0.8)', kind: 'flash'
      });
    }
    smokeFx(ex, ey - 6, 14, { spread: 1.7, vx: -10, vy: -70, life: 1.0, size: 46, color: 'rgba(70,60,55,0.55)' });
    // 碎叶和碎片
    leafBurst(ex, ey, 12, ['#7fd45f', '#5fb548', '#4a9a3c']);
    for (var d = 0; d < 14; d++) {
      var da = rand(0, TAU), ds = rand(90, 330);
      G.parts.push({
        x: ex, y: ey, vx: Math.cos(da) * ds, vy: Math.sin(da) * ds - 140, g: 560, drag: 0.5,
        life: rand(0.5, 0.95), maxLife: 0.95, size: rand(4, 9), rot: rand(0, TAU), vr: rand(-12, 12),
        color: d % 2 ? '#4a3828' : '#7a2a1a', kind: 'debris'
      });
    }
    // 地面焦痕
    for (var rr = Math.max(0, p.row - 1); rr <= Math.min(GRID.rows - 1, p.row + 1); rr++) {
      for (var cc = 0; cc < GRID.cols; cc++) {
        var cx = colX(cc);
        if (Math.abs(cx - ex) < GRID.cw * 1.55) {
          addDecal(cx + rand(-14, 14), rowY(rr) + rand(4, 18), rand(18, 30), 'rgba(28, 20, 12, 1)', 6, 'scorch');
        }
      }
    }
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
    for (var i = 0; i < 5; i++) {
      var a = rand(0, TAU);
      G.parts.push({
        x: p.x + Math.cos(a) * 16, y: p.y - 78 + Math.sin(a) * 14, vx: Math.cos(a) * 42, vy: Math.sin(a) * 42 - 14,
        g: -18, drag: 1.4, life: rand(0.3, 0.5), maxLife: 0.5, size: rand(4, 7), color: '#ffe36e', kind: 'star'
      });
    }
  }

  function collectSun(s) {
    if (!s || s.state === 'collect' || s.state === 'fall' || s.state === 'jump') return;
    s.state = 'collect';
    s.t = 0;
    s.cx = s.x;
    s.cy = s.y;
    G.parts.push({ x: s.x, y: s.y, life: 0.3, maxLife: 0.3, size: 44, color: '#ffe36e', kind: 'ring' });
    for (var i = 0; i < 6; i++) {
      var a = rand(0, TAU), sp = rand(50, 120);
      G.parts.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0, drag: 2.6, life: rand(0.25, 0.4), maxLife: 0.4, size: rand(4, 7), color: '#fff1a0', kind: 'spark' });
    }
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
        if (Math.random() < dt * 70) {
          G.parts.push({ x: s.x + rand(-8, 8), y: s.y + rand(-8, 8), vx: rand(-18, 18), vy: rand(-26, 10), g: 0, drag: 1.5, life: rand(0.25, 0.45), maxLife: 0.45, size: rand(4, 8), color: '#ffe36e', kind: 'glow' });
        }
        if (kk >= 1) {
          G.sun += s.value;
          G.stats.collected += s.value;
          G.sunPulse = 1;
          G.parts.push({ x: 112, y: 58, vx: 0, vy: -42, g: 0, drag: 0.6, life: 0.8, maxLife: 0.8, size: 22, color: '#ffe36e', kind: 'text', text: '+' + s.value });
          G.parts.push({ x: 112, y: 58, life: 0.32, maxLife: 0.32, size: 56, color: '#fff1a0', kind: 'ring' });
          sparkBurst(112, 58, 8, ['#ffe36e', '#fff7c2', '#ffb84a'], 150, { g: 60, life: 0.45 });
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
        sparkBurst(b.x + 6, b.y, 5, b.ice ? ['#e6fbff', '#9fe2fa', '#ffffff'] : ['#d6ff8a', '#8fdb5a', '#5cae38'], 150, { dir: Math.PI, spread: 0.85, g: 260, life: 0.32, size: 8 });
        G.parts.push({ x: b.x + 4, y: b.y, life: 0.2, maxLife: 0.2, size: 16, color: b.ice ? '#bfefff' : '#c9f28f', kind: 'ring' });
        if (b.ice) {
          for (var c = 0; c < 3; c++) {
            G.parts.push({
              x: b.x + rand(-4, 8), y: b.y + rand(-8, 8), vx: rand(-40, 40), vy: rand(-60, 10), g: 120, drag: 1.5,
              life: rand(0.35, 0.55), maxLife: 0.55, size: rand(4, 7), rot: rand(0, TAU), vr: rand(-4, 4), color: '#d9f7ff', kind: 'crystal'
            });
          }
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
      if (z.hitT > 0) z.hitT -= dt;
      if (z.numT > 0) z.numT -= dt;
      if (z.state === 'die') { z.deadT += dt; continue; }
      if (z.slowT > 0) z.slowT -= dt;

      // 伤害数字（累计后节流弹出）
      if (z.dmgAcc > 0 && z.numT <= 0) {
        G.parts.push({
          x: z.x + rand(-8, 8), y: groundY(z.row) - rand(92, 108), vx: rand(-14, 14), vy: -62, g: 40, drag: 1.6,
          life: 0.62, maxLife: 0.62, size: z.dmgAcc >= 100 ? 25 : 18, kind: 'num',
          color: z.dmgIce ? '#bff0ff' : (z.dmgAcc >= 100 ? '#ffd84d' : '#fff6d8'), text: '-' + Math.round(z.dmgAcc)
        });
        z.dmgAcc = 0; z.dmgIce = false; z.numT = 0.26;
      }
      // 减速冰晶
      if (z.slowT > 0 && Math.random() < dt * 4) {
        G.parts.push({ x: z.x + rand(-20, 18), y: groundY(z.row) - rand(20, 88), vx: rand(-10, 10), vy: rand(-30, -6), g: -10, drag: 1, life: rand(0.4, 0.7), maxLife: 0.7, size: rand(3, 5.5), rot: rand(0, TAU), vr: rand(-2, 2), color: '#c9f4ff', kind: 'crystal' });
      }

      if (z.state === 'eat') {
        if (!z.target || z.target.dead || z.target.hp <= 0 || z.target === null) {
          z.state = 'walk'; z.target = null;
        } else {
          z.target.hp -= z.eatDps * dt;
          z.target.hitT = 0.12;
          if (Math.random() < dt * 1.4) Sfx.eat();
          if (Math.random() < dt * 9) {
            G.parts.push({ x: z.target.x + rand(6, 22), y: z.target.y - rand(28, 56), vx: rand(16, 74), vy: rand(-110, -36), g: 300, drag: 0.8, life: rand(0.3, 0.5), maxLife: 0.5, size: rand(2.5, 4.5), color: Math.random() < 0.3 ? '#d9c08a' : '#7fc659', kind: 'dot' });
          }
          if (z.target.hp <= 0) {
            leafBurst(z.target.x, z.target.y - 34, 8, ['#7fd45f', '#5fb548', '#93c04a']);
            puff(z.target.x, z.target.y - 20, '#8fbf7a', 6);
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
          // 脚步扬尘
          var dustRate = z.type === 'fast' ? 8 : 1.6;
          if (Math.random() < dt * dustRate) {
            G.parts.push({ x: z.x + rand(4, 16), y: groundY(z.row) - rand(0, 3), vx: rand(4, 34), vy: rand(-26, -6), g: 6, drag: 2.2, life: rand(0.3, 0.55), maxLife: 0.55, size: rand(5, 10), color: 'rgba(214,214,190,0.8)', kind: 'dust' });
          }
        }
      }

      // 割草机 / 房子
      var m = G.mowers[z.row];
      if (m.state === 'idle' && z.x - 24 <= m.x + 36) {
        m.state = 'run';
        m.t = 0;
        G.shake = Math.max(G.shake, 0.3);
        G.parts.push({ x: m.x + 10, y: groundY(z.row) - 30, life: 0.3, maxLife: 0.3, size: 46, color: '#ffffff', kind: 'star' });
        smokeFx(m.x - 14, groundY(z.row) - 22, 5, { vx: -30, vy: -50, life: 0.7, size: 24, color: 'rgba(120,120,120,0.5)' });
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
      var gy = groundY(m.row);
      // 草屑飞溅
      if (Math.random() < dt * 40) {
        G.parts.push({
          x: m.x + rand(-26, 10), y: gy - rand(2, 12), vx: rand(-150, -30), vy: rand(-170, -40), g: 460, drag: 0.7,
          life: rand(0.4, 0.7), maxLife: 0.7, size: rand(4, 7), rot: rand(0, TAU), vr: rand(-12, 12),
          color: Math.random() < 0.5 ? '#8ed35f' : '#6cb746', kind: 'leaf'
        });
      }
      // 尾气
      if (Math.random() < dt * 22) {
        G.parts.push({ x: m.x - 30, y: gy - 36, vx: rand(-70, -30), vy: rand(-40, -10), g: -20, drag: 1.2, life: rand(0.4, 0.7), maxLife: 0.7, size: rand(6, 11), color: 'rgba(90,90,95,0.55)', kind: 'smoke' });
      }
      // 地面尘土
      if (Math.random() < dt * 30) {
        G.parts.push({ x: m.x - 26, y: gy + 1, vx: rand(-90, -30), vy: rand(-34, -6), g: 0, drag: 1.8, life: 0.5, maxLife: 0.5, size: rand(8, 15), color: 'rgba(207,189,152,0.7)', kind: 'dust' });
      }
      if (m.x > 1360) m.state = 'gone';
    }
  }

  function updateParts(dt) {
    if (G.parts.length > 460) G.parts.splice(0, G.parts.length - 460);
    for (var i = G.parts.length - 1; i >= 0; i--) {
      var p = G.parts[i];
      p.life -= dt;
      if (p.life <= 0) { G.parts.splice(i, 1); continue; }
      p.x += (p.vx || 0) * dt;
      p.y += (p.vy || 0) * dt;
      p.vy = (p.vy || 0) + (p.g || 0) * dt;
      if (p.drag) {
        var d = Math.max(0, 1 - p.drag * dt);
        p.vx = (p.vx || 0) * d; p.vy = (p.vy || 0) * d;
      }
      if (p.vr) p.rot = (p.rot || 0) + p.vr * dt;
    }
  }

  // ---------- 主更新 ----------
  function update(dt) {
    if (!G || G.scene !== 'playing') return;
    G.time += dt;
    if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 2.4);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.8);
    if (G.sunPulse > 0) G.sunPulse = Math.max(0, G.sunPulse - dt * 3.2);
    for (var di = G.decals.length - 1; di >= 0; di--) {
      G.decals[di].life -= dt;
      if (G.decals[di].life <= 0) G.decals.splice(di, 1);
    }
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
    base.addColorStop(0, '#8ed35f');
    base.addColorStop(0.5, '#79c551');
    base.addColorStop(1, '#61b445');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, VW, VH);

    // 顶部树篱（两层叠加 + 小花）
    for (var layer = 0; layer < 2; layer++) {
      for (var hx = -20; hx < VW + 40; hx += 34) {
        var hr = (layer ? 22 : 32) + hash(hx * 1.7 + layer * 9) * 14;
        ctx.fillStyle = layer ? (hash(hx * 0.7) > 0.5 ? '#3a8f46' : '#2f7d3a') : (hash(hx * 0.9) > 0.5 ? '#2a7434' : '#2f7d3a');
        ctx.beginPath(); ctx.arc(hx, layer ? 4 : 0, hr, 0, TAU); ctx.fill();
        if (!layer) {
          ctx.fillStyle = 'rgba(190,235,150,0.14)';
          ctx.beginPath(); ctx.arc(hx - 8, -6, hr * 0.55, 0, TAU); ctx.fill();
        }
      }
    }
    for (var hf = 0; hf < 22; hf++) {
      var hfx = hash(hf * 4.3) * VW, hfy = 4 + hash(hf * 6.1) * 22;
      ctx.fillStyle = hf % 3 === 0 ? '#ffe07a' : (hf % 3 === 1 ? '#ff9fb8' : '#ffffff');
      ctx.beginPath(); ctx.arc(hfx, hfy, 2.4, 0, TAU); ctx.fill();
    }

    // 草坪格子
    for (var r = 0; r < GRID.rows; r++) {
      for (var c = 0; c < GRID.cols; c++) {
        var x = GRID.x + c * GRID.cw, y = GRID.y + r * GRID.ch;
        var light = (r + c) % 2 === 0;
        var tint = hash(r * 17.3 + c * 31.7);
        var tg = ctx.createLinearGradient(x, y, x, y + GRID.ch);
        if (light) {
          tg.addColorStop(0, tint > 0.5 ? '#9ee069' : '#99dc65');
          tg.addColorStop(1, '#86cd57');
        } else {
          tg.addColorStop(0, tint > 0.5 ? '#7bc64f' : '#76c04b');
          tg.addColorStop(1, '#69b243');
        }
        roundRect(ctx, x + 2, y + 2, GRID.cw - 4, GRID.ch - 4, 14);
        ctx.fillStyle = tg; ctx.fill();
        // 上缘高光 / 下缘阴影
        ctx.strokeStyle = light ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.09)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 14, y + 4.5); ctx.lineTo(x + GRID.cw - 14, y + 4.5); ctx.stroke();
        ctx.strokeStyle = 'rgba(20, 70, 20, 0.10)';
        ctx.beginPath(); ctx.moveTo(x + 14, y + GRID.ch - 4.5); ctx.lineTo(x + GRID.cw - 14, y + GRID.ch - 4.5); ctx.stroke();
        // 草簇
        ctx.lineCap = 'round';
        for (var k = 0; k < 7; k++) {
          var a1 = hash(r * 91 + c * 17 + k * 3.7), a2 = hash(r * 53 + c * 29 + k * 5.1);
          var tx = x + 10 + a1 * (GRID.cw - 20), ty = y + 18 + a2 * (GRID.ch - 30);
          var sw = (hash(k * 3.3 + r + c * 7) - 0.5) * 4;
          ctx.strokeStyle = light ? 'rgba(56,126,46,0.42)' : 'rgba(44,104,38,0.46)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx - 2 + sw, ty - 5, tx - 4 + sw, ty - 9);
          ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + 2 + sw, ty - 5, tx + 4 + sw, ty - 10);
          ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + sw, ty - 6, tx + sw * 0.6, ty - 11);
          ctx.stroke();
        }
        // 小石子
        var sh = hash(r * 3.1 + c * 9.7);
        if (sh < 0.12) {
          var sx = x + 16 + hash(sh * 77) * (GRID.cw - 32), sy = y + 20 + hash(sh * 41) * (GRID.ch - 36);
          ctx.fillStyle = 'rgba(160,160,140,0.45)';
          ctx.beginPath(); ctx.ellipse(sx, sy, 4.2, 2.8, hash(sh * 13) * 3, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath(); ctx.ellipse(sx - 1, sy - 1, 1.8, 1.1, 0, 0, TAU); ctx.fill();
        }
        // 小花
        var fh = hash(r * 7.3 + c * 13.9);
        if (fh < 0.2) {
          var fx = x + 18 + hash(fh * 91) * (GRID.cw - 36);
          var fy = y + 18 + hash(fh * 37) * (GRID.ch - 36);
          var fcol = fh < 0.06 ? '#ffe07a' : (fh < 0.13 ? '#ffffff' : '#ffb7cf');
          ctx.fillStyle = fcol;
          for (var pp = 0; pp < 5; pp++) {
            var pa = (pp / 5) * TAU + fh * 9;
            ctx.beginPath(); ctx.arc(fx + Math.cos(pa) * 4, fy + Math.sin(pa) * 4, 2.6, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = '#ffb81f';
          ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, TAU); ctx.fill();
        }
      }
    }

    // 草坪左缘阴影
    var edgeL = ctx.createLinearGradient(GRID.x, 0, GRID.x + 26, 0);
    edgeL.addColorStop(0, 'rgba(20, 50, 15, 0.28)');
    edgeL.addColorStop(1, 'rgba(20, 50, 15, 0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(GRID.x, 0, 26, VH);

    drawHouse(ctx);
    drawRightForest(ctx);

    // 暖阳光斑
    var sunPatch = ctx.createRadialGradient(GRID.x + 120, 180, 20, GRID.x + 120, 180, 520);
    sunPatch.addColorStop(0, 'rgba(255, 250, 190, 0.2)');
    sunPatch.addColorStop(0.5, 'rgba(255, 246, 170, 0.08)');
    sunPatch.addColorStop(1, 'rgba(255, 246, 170, 0)');
    ctx.fillStyle = sunPatch;
    ctx.fillRect(GRID.x, 120, 1000, 600);

    // 暗角
    var vg = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.42, VW / 2, VH / 2, VW * 0.74);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,30,10,0.3)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VW, VH);

    bgCanvas = cv;
  }

  function drawHouse(ctx) {
    // 墙面
    var wall = ctx.createLinearGradient(0, 0, 128, 0);
    wall.addColorStop(0, '#f7ecd4');
    wall.addColorStop(0.75, '#ecd8b4');
    wall.addColorStop(1, '#d8bf95');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, 128, VH);
    // 屋檐投影
    var eaveSh = ctx.createLinearGradient(0, 46, 0, 78);
    eaveSh.addColorStop(0, 'rgba(80,45,15,0.32)');
    eaveSh.addColorStop(1, 'rgba(80,45,15,0)');
    ctx.fillStyle = eaveSh;
    ctx.fillRect(0, 46, 128, 32);
    // 砖缝
    ctx.strokeStyle = 'rgba(160, 128, 88, 0.22)';
    ctx.lineWidth = 1.5;
    for (var y = 78; y < VH; y += 42) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
      for (var x = (Math.floor(y / 42) % 2 ? 0 : 32); x < 128; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 42); ctx.stroke();
      }
    }
    // 墙根青苔
    var grime = ctx.createLinearGradient(0, 560, 0, VH);
    grime.addColorStop(0, 'rgba(90, 110, 60, 0)');
    grime.addColorStop(1, 'rgba(90, 110, 60, 0.25)');
    ctx.fillStyle = grime;
    ctx.fillRect(0, 560, 128, VH - 560);

    // 屋顶
    var roof = ctx.createLinearGradient(0, 0, 0, 46);
    roof.addColorStop(0, '#c65a44');
    roof.addColorStop(1, '#a24433');
    ctx.fillStyle = roof;
    ctx.fillRect(0, 0, 128, 46);
    ctx.strokeStyle = 'rgba(90, 30, 20, 0.35)';
    ctx.lineWidth = 2;
    for (var ry = 14; ry < 46; ry += 14) {
      ctx.beginPath();
      for (var rx = 0; rx <= 128; rx += 16) {
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + 8, ry + 8, rx + 16, ry);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#8f3b2c';
    ctx.fillRect(0, 40, 128, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(0, 2, 128, 3);

    // 窗户
    ctx.fillStyle = '#8a5a30';
    roundRect(ctx, 14, 182, 86, 116, 9); ctx.fill();
    ctx.strokeStyle = '#5e3a18'; ctx.lineWidth = 2; ctx.stroke();
    var wg = ctx.createLinearGradient(0, 190, 0, 290);
    wg.addColorStop(0, '#d8f3fa');
    wg.addColorStop(0.55, '#a8dff0');
    wg.addColorStop(1, '#7fc3dd');
    ctx.fillStyle = wg;
    ctx.fillRect(23, 191, 68, 98);
    // 窗帘
    ctx.fillStyle = 'rgba(255, 246, 220, 0.78)';
    ctx.beginPath(); ctx.moveTo(23, 191); ctx.lineTo(38, 191); ctx.quadraticCurveTo(30, 230, 26, 260); ctx.lineTo(23, 289); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(91, 191); ctx.lineTo(76, 191); ctx.quadraticCurveTo(84, 230, 88, 260); ctx.lineTo(91, 289); ctx.closePath(); ctx.fill();
    // 玻璃反光
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath(); ctx.moveTo(42, 191); ctx.lineTo(66, 191); ctx.lineTo(36, 240); ctx.lineTo(23, 240); ctx.lineTo(23, 226); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a5a30';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(57, 191); ctx.lineTo(57, 289);
    ctx.moveTo(23, 240); ctx.lineTo(91, 240);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(55, 191); ctx.lineTo(55, 289); ctx.moveTo(23, 238); ctx.lineTo(91, 238); ctx.stroke();
    // 窗台
    ctx.fillStyle = '#a06838';
    roundRect(ctx, 10, 300, 94, 9, 4); ctx.fill();
    // 花箱
    ctx.fillStyle = '#9a5f2e';
    roundRect(ctx, 20, 298, 74, 17, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(24, 300, 66, 3);
    var fcols = ['#ff6b6b', '#ffd23f', '#ff9f43', '#ff6b9d', '#ffd23f', '#ff8f6b'];
    for (var i = 0; i < 6; i++) {
      var fx2 = 29 + i * 11.5;
      ctx.fillStyle = i % 2 ? '#3f9d3f' : '#4bb34a';
      ctx.beginPath(); ctx.ellipse(fx2 - 3, 296, 5, 2.5, -0.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(fx2 + 3, 296, 5, 2.5, 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = fcols[i];
      ctx.beginPath(); ctx.arc(fx2, 291, 6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(fx2, 291, 2, 0, TAU); ctx.fill();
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
    fillRound(ctx, 46, 420, 48, 80, 10, '#b0743b', '#7a4e22', 2.5);
    fillRound(ctx, 46, 512, 48, 86, 10, '#b0743b', '#7a4e22', 2.5);
    // 门板木纹
    ctx.strokeStyle = 'rgba(110, 66, 26, 0.45)'; ctx.lineWidth = 1.5;
    for (var dv = 0; dv < 3; dv++) {
      ctx.beginPath(); ctx.moveTo(56 + dv * 14, 428); ctx.lineTo(56 + dv * 14, 492); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(56 + dv * 14, 520); ctx.lineTo(56 + dv * 14, 590); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(ctx, 50, 424, 8, 70, 4); ctx.fill();
    // 门环
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(88, 522, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(87, 520.5, 4, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    // 门垫
    ctx.fillStyle = 'rgba(160, 120, 70, 0.55)';
    ctx.beginPath(); ctx.ellipse(70, 634, 48, 10, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 235, 200, 0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(70, 634, 38, 7, 0, 0, TAU); ctx.stroke();

    // 门边壁灯
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(118, 380, 4, 16);
    var lg = ctx.createRadialGradient(120, 404, 2, 120, 404, 30);
    lg.addColorStop(0, 'rgba(255, 230, 150, 0.75)');
    lg.addColorStop(1, 'rgba(255, 230, 150, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(120, 404, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    roundRect(ctx, 113, 394, 14, 20, 5); ctx.fill();
    ctx.strokeStyle = '#7a4e22'; ctx.lineWidth = 2;
    roundRect(ctx, 113, 394, 14, 20, 5); ctx.stroke();

    // 石板路
    var pg = ctx.createLinearGradient(128, 0, 192, 0);
    pg.addColorStop(0, '#e0d0ae');
    pg.addColorStop(0.5, '#d3c09a');
    pg.addColorStop(1, '#c0aa83');
    ctx.fillStyle = pg;
    ctx.fillRect(128, 0, 64, VH);
    for (var sy2 = 0; sy2 < VH; sy2 += 46) {
      for (var sx2 = 128; sx2 < 192; sx2 += 32) {
        var off = (Math.floor(sy2 / 46) % 2) * 16;
        var bx = sx2 + off;
        if (bx + 30 > 192) continue;
        ctx.fillStyle = hash(sx2 * 0.7 + sy2 * 1.3) > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(120,96,60,0.10)';
        roundRect(ctx, bx + 2, sy2 + 2, 28, 42, 6); ctx.fill();
        ctx.strokeStyle = 'rgba(120, 96, 60, 0.32)';
        ctx.lineWidth = 1.6;
        roundRect(ctx, bx + 2, sy2 + 2, 28, 42, 6); ctx.stroke();
      }
    }
    // 草坪边缘阴影
    var es = ctx.createLinearGradient(192, 0, 214, 0);
    es.addColorStop(0, 'rgba(30, 60, 20, 0.32)');
    es.addColorStop(1, 'rgba(30, 60, 20, 0)');
    ctx.fillStyle = es;
    ctx.fillRect(192, 0, 22, VH);
  }

  function drawRightForest(ctx) {
    var fg = ctx.createLinearGradient(1050, 0, 1280, 0);
    fg.addColorStop(0, 'rgba(20, 48, 26, 0)');
    fg.addColorStop(0.26, 'rgba(20, 48, 26, 0.5)');
    fg.addColorStop(1, 'rgba(12, 30, 18, 0.97)');
    ctx.fillStyle = fg;
    ctx.fillRect(1050, 0, 230, VH);
    // 远处树干
    for (var ti = 0; ti < 4; ti++) {
      var tx = 1104 + ti * 46 + hash(ti * 3.1) * 16;
      ctx.fillStyle = ti % 2 ? '#243020' : '#2b3926';
      ctx.beginPath();
      ctx.moveTo(tx - 9, 0); ctx.lineTo(tx + 9, 0); ctx.lineTo(tx + 13, VH); ctx.lineTo(tx - 13, VH); ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(tx - 3, 20); ctx.lineTo(tx - 5, VH * 0.5); ctx.stroke();
    }
    // 栅栏桩
    for (var fy = 150; fy < 700; fy += 108) {
      ctx.fillStyle = 'rgba(24, 34, 22, 0.6)';
      ctx.fillRect(1064, fy, 9, 72);
      ctx.beginPath(); ctx.moveTo(1064, fy); ctx.lineTo(1068.5, fy - 12); ctx.lineTo(1073, fy); ctx.closePath(); ctx.fill();
    }
    // 灌木丛
    for (var i = 0; i < 20; i++) {
      var bx = 1064 + hash(i * 5.3) * 196;
      var by = 60 + i * 33 + hash(i * 2.9) * 22;
      var br = 30 + hash(i * 1.9) * 28;
      ctx.fillStyle = i % 2 ? '#1d4429' : '#173a22';
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(130, 200, 110, 0.12)';
      ctx.beginPath(); ctx.arc(bx - br * 0.28, by - br * 0.3, br * 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(180, 230, 140, 0.1)';
      ctx.beginPath(); ctx.arc(bx - br * 0.42, by - br * 0.42, br * 0.2, 0, TAU); ctx.fill();
    }
    // 底部蕨叶
    for (var fi = 0; fi < 10; fi++) {
      var fx = 1080 + fi * 19 + hash(fi * 7.7) * 12;
      var fy2 = 690 + hash(fi * 2.3) * 26;
      ctx.strokeStyle = fi % 2 ? '#245a30' : '#2c6a39';
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fx, fy2); ctx.quadraticCurveTo(fx - 10, fy2 - 26, fx - 22 + hash(fi) * 16, fy2 - 40); ctx.stroke();
    }
  }

  // ================= 绘制：植物 =================
  function leaf(ctx, x, y, rot, rx, ry, c1, c2) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(rx * 0.5, -ry * 1.25, rx * 1.5, 0);
    ctx.quadraticCurveTo(rx * 0.5, ry * 1.25, 0, 0);
    ctx.fill();
    ctx.fillStyle = c2;
    ctx.globalAlpha *= 0.55;
    ctx.beginPath();
    ctx.ellipse(rx * 0.55, -ry * 0.3, rx * 0.5, ry * 0.32, -0.12, 0, TAU);
    ctx.fill();
    ctx.globalAlpha /= 0.55;
    ctx.strokeStyle = 'rgba(20, 70, 20, 0.35)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, 0); ctx.quadraticCurveTo(rx * 0.7, -ry * 0.2, rx * 1.32, 0); ctx.stroke();
    ctx.restore();
  }

  function drawSunflower(ctx, t, o) {
    var sway = Math.sin(t * 2.2 + (o.phase || 0)) * 0.08;
    var re = o.recoil || 0;
    var pop = re ? Math.sin(re * Math.PI) * 0.09 : 0;
    // 茎
    var sg = ctx.createLinearGradient(-4, 0, 4, 0);
    sg.addColorStop(0, '#2f8a34'); sg.addColorStop(0.5, '#54b84a'); sg.addColorStop(1, '#2f7d2f');
    ctx.strokeStyle = sg; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 34, -22, sway * 16, -40);
    ctx.stroke();
    // 叶
    leaf(ctx, -4, -10, -0.55 + sway * 0.5, 25, 10.5, '#52b953', '#8fe07a');
    leaf(ctx, 4, -8, 0.5 + sway * 0.5, 23, 9.5, '#43a144', '#7ed36a');
    ctx.save();
    ctx.translate(sway * 16, -44 - re * 2);
    ctx.rotate(sway * 0.8);
    ctx.scale(1 + pop, 1 + pop);
    var hx = 0, hy = -16;
    var spin = Math.sin(t * 1.3) * 0.1;
    // 产出光晕
    if (re > 0.02) {
      var hg0 = ctx.createRadialGradient(hx, hy, 8, hx, hy, 62);
      hg0.addColorStop(0, 'rgba(255, 232, 120, ' + (0.5 * re) + ')');
      hg0.addColorStop(1, 'rgba(255, 220, 90, 0)');
      ctx.fillStyle = hg0;
      ctx.beginPath(); ctx.arc(hx, hy, 62, 0, TAU); ctx.fill();
    }
    // 后层花瓣
    for (var b = 0; b < 14; b++) {
      var ba = (b / 14) * TAU - spin * 0.6 + 0.12;
      ctx.save();
      ctx.translate(hx + Math.cos(ba) * 25, hy + Math.sin(ba) * 25);
      ctx.rotate(ba + Math.PI / 2);
      ctx.fillStyle = '#f0a51f';
      ctx.beginPath(); ctx.ellipse(0, 2, 8.5, 15.5, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 前层花瓣
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * TAU + spin;
      var pl = 1 + Math.sin(t * 3 + i * 1.7) * 0.04;
      ctx.save();
      ctx.translate(hx + Math.cos(a) * 23.5, hy + Math.sin(a) * 23.5);
      ctx.rotate(a + Math.PI / 2);
      ctx.scale(pl, pl);
      ctx.fillStyle = i % 2 ? '#ffd84d' : '#ffc531';
      ctx.beginPath(); ctx.ellipse(0, 0, 7.6, 14.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(246, 165, 28, 0.55)';
      ctx.beginPath(); ctx.ellipse(0, 7, 5.6, 6.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255, 245, 190, 0.75)';
      ctx.beginPath(); ctx.ellipse(-1.6, -3, 3.2, 7.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 花盘
    var fg = ctx.createRadialGradient(hx - 6, hy - 7, 2, hx, hy, 19);
    fg.addColorStop(0, '#b47a40');
    fg.addColorStop(0.65, '#8a5525');
    fg.addColorStop(1, '#63380f');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(hx, hy, 17.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(70, 38, 10, 0.5)'; ctx.lineWidth = 1.5; ctx.stroke();
    // 花盘小点
    ctx.fillStyle = 'rgba(60, 30, 8, 0.25)';
    for (var d = 0; d < 6; d++) {
      var da = d * 1.05 + 0.3;
      ctx.beginPath(); ctx.arc(hx + Math.cos(da) * 11, hy + Math.sin(da) * 11, 1.3, 0, TAU); ctx.fill();
    }
    // 表情（眨眼）
    var blink = ((t + (o.id || 0) * 0.7) % 4.4) < 0.13 ? 0.12 : 1;
    ctx.fillStyle = '#3a1f0d';
    ctx.beginPath(); ctx.ellipse(hx - 6.5, hy - 2.5, 2.7, 3.5 * blink, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 6.5, hy - 2.5, 2.7, 3.5 * blink, 0, 0, TAU); ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(hx - 7.3, hy - 3.8, 1, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 5.7, hy - 3.8, 1, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#3a1f0d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(hx, hy + 2, 6, 0.18 * Math.PI, 0.82 * Math.PI); ctx.stroke();
    ctx.fillStyle = 'rgba(236, 128, 86, 0.55)';
    ctx.beginPath(); ctx.arc(hx - 10.5, hy + 4, 3.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + 10.5, hy + 4, 3.2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawShooter(ctx, t, o, isDouble, isIce) {
    var sway = Math.sin(t * 2.6 + (o.phase || 0)) * 0.05;
    var rc = o.recoil || 0;
    var col = isIce
      ? { a: '#e8fbff', b: '#7ad2f2', c: '#3aa2d4', dark: '#1f6f9e', stem: '#3f9a6a', leaf1: '#4aa7c4', leaf2: '#8fd8ee' }
      : { a: '#c3f79a', b: '#5cc248', c: '#2f8a34', dark: '#226b28', stem: '#3f9d3f', leaf1: '#49ad4a', leaf2: '#7dd873' };
    var headX = 2 - rc * 7, headY = -52 - Math.abs(sway) * 8;
    // 茎
    var sg = ctx.createLinearGradient(-4, 0, 4, 0);
    sg.addColorStop(0, col.dark); sg.addColorStop(0.55, col.stem); sg.addColorStop(1, col.dark);
    ctx.strokeStyle = sg; ctx.lineWidth = 7.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-2 - rc * 3, -20, -1, -38);
    ctx.stroke();
    leaf(ctx, -3, -11, -0.5, 25, 11, col.leaf1, col.leaf2);
    leaf(ctx, 3, -9, 0.5, 23, 10, col.leaf1, col.leaf2);
    leaf(ctx, headX - 12, headY + 2, 0.75, 16, 8, col.c, col.dark);
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(sway * 0.6 - rc * 0.06);
    var spouts = isDouble ? [-8.5, 8.5] : [-2];
    for (var i = 0; i < spouts.length; i++) {
      var dy = spouts[i];
      var pg = ctx.createLinearGradient(0, dy - 8, 0, dy + 8);
      pg.addColorStop(0, col.a); pg.addColorStop(0.5, col.b); pg.addColorStop(1, col.c);
      ctx.fillStyle = pg;
      roundRect(ctx, 9, dy - 7, 31, 14, 7); ctx.fill();
      ctx.strokeStyle = col.dark; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      roundRect(ctx, 13, dy - 5, 20, 3.2, 1.6); ctx.fill();
      ctx.fillStyle = col.dark;
      ctx.beginPath(); ctx.ellipse(39, dy, 4.6, 6.8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(39.6, dy, 2.6, 4.4, 0, 0, TAU); ctx.fill();
    }
    // 枪口闪光
    if (rc > 0.62) {
      var spIdx = isDouble ? (Math.sin(t * 40) > 0 ? 0 : 1) : 0;
      var fy = spouts[spIdx];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= Math.min(1, (rc - 0.62) / 0.25);
      var mg = ctx.createRadialGradient(46, fy, 1, 46, fy, 22);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.35, isIce ? 'rgba(150,230,255,0.9)' : 'rgba(200,255,120,0.9)');
      mg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.arc(46, fy, 22, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 头部
    var hg = ctx.createRadialGradient(-7, -9, 3, 0, 0, 24);
    hg.addColorStop(0, col.a);
    hg.addColorStop(0.55, col.b);
    hg.addColorStop(1, col.c);
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(0, 0, 21, 0, TAU); ctx.fill();
    ctx.strokeStyle = col.dark; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath(); ctx.ellipse(-8, -9, 6.5, 4, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath(); ctx.ellipse(-4, 10, 9, 3.5, 0.3, 0, TAU); ctx.fill();
    // 眼睛（眨眼）
    var blink = ((t + (o.id || 0) * 0.9) % 3.8) < 0.12 ? 0.14 : 1;
    ctx.fillStyle = '#15240f';
    ctx.beginPath(); ctx.ellipse(7, -4, 3.5, 4.8 * blink, 0, 0, TAU); ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(8, -5.8, 1.25, 0, TAU); ctx.fill();
    }
    // 腮红
    ctx.fillStyle = isIce ? 'rgba(120, 200, 240, 0.45)' : 'rgba(255, 150, 150, 0.4)';
    ctx.beginPath(); ctx.ellipse(-3, 6, 4, 2.4, 0, 0, TAU); ctx.fill();
    // 寒冰射手：飘雪与冰晶
    if (isIce) {
      for (var c = 0; c < 3; c++) {
        var sp = (t * 1.4 + c * 0.37) % 1;
        ctx.save();
        ctx.globalAlpha *= (1 - sp) * 0.85;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(14 - sp * 26, -18 + c * 4 + Math.sin(sp * 7 + c) * 4, 2.3, 0, TAU); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(225, 250, 255, 0.85)';
      ctx.beginPath(); ctx.moveTo(-6, -21); ctx.lineTo(-2, -30); ctx.lineTo(2, -21); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(3, -20); ctx.lineTo(6, -27); ctx.lineTo(9, -20); ctx.closePath(); ctx.fill();
    }
    // 双发的小怒眉
    if (isDouble) {
      ctx.strokeStyle = col.dark; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(2, -11); ctx.lineTo(11, -7); ctx.stroke();
    }
    ctx.restore();
  }

  function drawWallnut(ctx, t, ratio, o) {
    o = o || {};
    var wob = Math.sin(t * 1.8 + (o.phase || 0)) * 0.03 + (o.hit ? Math.sin(t * 46) * 0.05 : 0);
    ctx.save();
    ctx.translate(0, -42);
    ctx.rotate(wob);
    var g = ctx.createRadialGradient(-10, -14, 4, 0, 0, 48);
    g.addColorStop(0, '#f0c185');
    g.addColorStop(0.55, '#cf9552');
    g.addColorStop(1, '#9c6a30');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 41, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#7c5222'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(90, 54, 20, 0.22)';
    ctx.beginPath(); ctx.ellipse(2, 20, 24, 16, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.beginPath(); ctx.ellipse(-11, -17, 8, 13, -0.35, 0, TAU); ctx.fill();
    // 壳纹
    ctx.strokeStyle = 'rgba(120, 76, 30, 0.28)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, -32); ctx.quadraticCurveTo(18, -24, 20, -12);
    ctx.moveTo(-16, -26); ctx.quadraticCurveTo(-22, -14, -21, -2);
    ctx.stroke();
    // 眼睛
    var worried = ratio < 0.66;
    var blink = ((t + (o.id || 0) * 0.5) % 5.1) < 0.12 ? 0.14 : 1;
    ctx.fillStyle = '#33200f';
    ctx.beginPath(); ctx.ellipse(-9.5, -3, 3.4, (worried ? 3.6 : 4.6) * blink, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9.5, -3, 3.4, (worried ? 3.6 : 4.6) * blink, 0, 0, TAU); ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-8.5, -4.8, 1.15, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(10.5, -4.8, 1.15, 0, TAU); ctx.fill();
    }
    if (worried) {
      ctx.strokeStyle = '#4a2c12'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, -8); ctx.lineTo(-6, -11.5);
      ctx.moveTo(15, -8); ctx.lineTo(6, -11.5);
      ctx.stroke();
    }
    // 嘴
    ctx.strokeStyle = '#33200f'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath();
    if (ratio > 0.66) ctx.arc(0, 8, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    else if (ratio > 0.33) { ctx.moveTo(-6, 12); ctx.quadraticCurveTo(0, 9, 6, 12); }
    else { ctx.moveTo(-6, 13); ctx.quadraticCurveTo(0, 8, 6, 13); }
    ctx.stroke();
    // 裂纹
    ctx.strokeStyle = 'rgba(80,48,18,0.8)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    if (ratio <= 0.66) {
      ctx.beginPath();
      ctx.moveTo(19, -30); ctx.lineTo(11, -17); ctx.lineTo(18, -8); ctx.lineTo(12, 4);
      ctx.stroke();
    }
    if (ratio <= 0.33) {
      ctx.beginPath();
      ctx.moveTo(-20, -20); ctx.lineTo(-13, -8); ctx.lineTo(-20, 2); ctx.lineTo(-12, 14);
      ctx.moveTo(0, 20); ctx.lineTo(4, 28); ctx.lineTo(-2, 34);
      ctx.moveTo(14, 10); ctx.lineTo(8, 18); ctx.lineTo(15, 24);
      ctx.stroke();
      // 创可贴
      ctx.save();
      ctx.translate(-6, -26); ctx.rotate(-0.5);
      fillRound(ctx, -9, -3.5, 18, 7, 3.5, '#f4e2b8', '#b99a6a', 1.2);
      ctx.fillStyle = 'rgba(180, 140, 90, 0.5)';
      ctx.fillRect(-2, -3.5, 4, 7);
      ctx.restore();
    }
    // 汗滴
    if (ratio < 0.66) {
      var sp = (t * 0.8) % 1;
      ctx.save();
      ctx.globalAlpha *= Math.sin(sp * Math.PI);
      ctx.fillStyle = '#bfe9ff';
      ctx.strokeStyle = '#6fb8dd'; ctx.lineWidth = 1;
      var dx = 20, dy2 = -18 + sp * 16;
      ctx.beginPath();
      ctx.moveTo(dx, dy2 - 5);
      ctx.quadraticCurveTo(dx + 4, dy2, dx, dy2 + 4);
      ctx.quadraticCurveTo(dx - 4, dy2, dx, dy2 - 5);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCherry(ctx, t, o) {
    var k = o.pulse == null ? 0 : o.pulse;
    var sc = 1 + 0.1 * Math.sin(t * (10 + k * 16)) * (0.4 + k * 0.6);
    ctx.save();
    ctx.translate(0, -34);
    // 危险光晕
    if (k > 0.05) {
      var gl = ctx.createRadialGradient(0, -8, 6, 0, -8, 64);
      gl.addColorStop(0, 'rgba(255, 90, 60, ' + (0.42 * k) + ')');
      gl.addColorStop(1, 'rgba(255, 60, 40, 0)');
      ctx.fillStyle = gl;
      ctx.beginPath(); ctx.arc(0, -8, 64, 0, TAU); ctx.fill();
    }
    ctx.scale(sc, sc);
    ctx.translate(0, 34);
    // 果柄
    ctx.strokeStyle = '#4c9a3a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.quadraticCurveTo(-4, -70, 2, -76); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(14, -42); ctx.quadraticCurveTo(12, -66, 2, -76); ctx.stroke();
    leaf(ctx, 2, -76, -0.5, 16, 7, '#5cbf4a', '#9be27c');
    function ball(bx, by, br) {
      var g = ctx.createRadialGradient(bx - br * 0.35, by - br * 0.4, br * 0.15, bx, by, br);
      g.addColorStop(0, '#ff8a72');
      g.addColorStop(0.5, '#ea3a30');
      g.addColorStop(1, '#a81717');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(bx, by, br, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#8a1414'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(bx - br * 0.38, by - br * 0.45, br * 0.3, br * 0.17, -0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255, 160, 140, 0.35)';
      ctx.beginPath(); ctx.ellipse(bx + br * 0.3, by + br * 0.42, br * 0.36, br * 0.16, -0.5, 0, TAU); ctx.fill();
    }
    function face(bx, by, br) {
      var e = br * 0.26;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(bx - e, by - br * 0.12, e * 0.82, e, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bx + e, by - br * 0.12, e * 0.82, e, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a0d0d';
      ctx.beginPath(); ctx.arc(bx - e * 1.1, by - br * 0.08, e * 0.42, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(bx + e * 0.9, by - br * 0.08, e * 0.42, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#3a0d0d'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(bx - e * 1.9, by - br * 0.5); ctx.lineTo(bx - e * 0.4, by - br * 0.34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + e * 1.9, by - br * 0.5); ctx.lineTo(bx + e * 0.4, by - br * 0.34); ctx.stroke();
      ctx.fillStyle = '#3a0d0d';
      ctx.beginPath(); ctx.ellipse(bx, by + br * 0.34, e * 0.9, e * 0.55, 0, 0, TAU); ctx.fill();
    }
    ball(15, -32, 16);
    ball(-9, -36, 20);
    face(-9, -38, 20);
    face(15, -33, 16);
    // 引信火花
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var fg = ctx.createRadialGradient(2, -78, 1, 2, -78, 14 + k * 8);
    fg.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
    fg.addColorStop(0.4, 'rgba(255, 180, 70, 0.6)');
    fg.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(2, -78, 14 + k * 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(2, -78 + Math.sin(t * 22) * 1.5, 3 + k * 1.4, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,140,50,0.85)';
    ctx.beginPath(); ctx.arc(6, -82 - Math.sin(t * 18) * 1.5, 2 + k, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawPlant(ctx, type, x, y, t, o) {
    o = o || {};
    var s = o.scale || 1;
    var ratio = o.hpRatio == null ? 1 : o.hpRatio;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // 两层柔和影子
    ctx.fillStyle = 'rgba(20, 40, 10, 0.16)';
    ctx.beginPath(); ctx.ellipse(0, 3, 36, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(20, 40, 10, 0.24)';
    ctx.beginPath(); ctx.ellipse(0, 2, 27, 8, 0, 0, TAU); ctx.fill();
    ctx.save();
    if (o.pop) {
      var k = Math.sin(o.pop * Math.PI);
      ctx.scale(1 + 0.16 * k, 1 + 0.16 * k);
    }
    if (type === 'sunflower') drawSunflower(ctx, t, o);
    else if (type === 'peashooter') drawShooter(ctx, t, o, false, false);
    else if (type === 'snowpea') drawShooter(ctx, t, o, false, true);
    else if (type === 'repeater') drawShooter(ctx, t, o, true, false);
    else if (type === 'wallnut') drawWallnut(ctx, t, ratio, o);
    else if (type === 'cherry') drawCherry(ctx, t, o);
    ctx.restore();
    // 受击白光
    if (o.hit) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var hg = ctx.createRadialGradient(0, -46, 4, 0, -46, 46);
      hg.addColorStop(0, 'rgba(255,255,255,0.35)');
      hg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.ellipse(0, -46, 34, 44, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ================= 绘制：僵尸 =================
  function drawZombie(ctx, z, t) {
    var gy = groundY(z.row) + 2;
    var dying = z.state === 'die';
    var k = dying ? Math.min(1, z.deadT / 0.8) : 0;
    var alpha = dying ? 1 - k * 0.9 : 1;
    var fast = z.type === 'fast';
    var eating = z.state === 'eat';
    var seed = z.seed || 0;
    var sp = eating ? 10 : (fast ? 12 : 5.5);
    var step = dying ? 0 : Math.sin(t * sp + seed);
    var bob = dying ? 0 : Math.sin(t * sp * 2 + seed) * (eating ? 1.4 : 1.6);
    var lean = fast ? -0.16 : (eating ? 0.05 + Math.sin(t * 10 + seed) * 0.04 : Math.sin(t * sp + seed) * 0.025);
    ctx.save();
    ctx.globalAlpha *= alpha;
    // 影子
    if (!dying) {
      ctx.fillStyle = 'rgba(15, 35, 10, 0.16)';
      ctx.beginPath(); ctx.ellipse(z.x, gy + 3, 32, 11, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(15, 35, 10, 0.28)';
      ctx.beginPath(); ctx.ellipse(z.x, gy + 2, 24, 8, 0, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(15, 35, 10, ' + (0.24 * (1 - k)) + ')';
      ctx.beginPath(); ctx.ellipse(z.x, gy + 2, 26 - k * 8, 8 - k * 2, 0, 0, TAU); ctx.fill();
    }
    ctx.translate(z.x, gy);
    if (dying) { ctx.rotate(-k * 1.35); ctx.translate(-k * 12, 0); }
    ctx.rotate(lean);
    ctx.translate(0, -Math.abs(bob) * 0.4);

    // 后腿
    var liftA = Math.max(0, step), liftB = Math.max(0, -step);
    fillRound(ctx, -14, -34 + liftB * 2, 12, 34 - liftB * 4, 5, '#2f3a4c', '#1d2430', 2);
    ctx.fillStyle = '#1b1e24';
    ctx.beginPath(); ctx.ellipse(-9, -2 + liftB * 0.5, 11, 5.5, 0, 0, TAU); ctx.fill();
    // 前腿
    fillRound(ctx, -1, -34 + liftA * 2, 12, 34 - liftA * 4, 5, '#465670', '#232a36', 2);
    ctx.fillStyle = '#262b33';
    ctx.beginPath(); ctx.ellipse(7, -2 + liftA * 0.5, 11, 5.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.ellipse(7, -4 + liftA * 0.5, 7, 2.2, 0, 0, TAU); ctx.fill();

    // 身体（破旧西装）
    var bg = ctx.createLinearGradient(-20, -76, 22, -26);
    bg.addColorStop(0, '#666f88');
    bg.addColorStop(0.5, '#525a72');
    bg.addColorStop(1, '#343a4e');
    fillRound(ctx, -21, -74, 40, 46, 13, bg, '#232838', 2.5);
    // 衣服下摆破边
    ctx.fillStyle = '#343a4e';
    ctx.beginPath();
    ctx.moveTo(-20, -32); ctx.lineTo(-15, -25); ctx.lineTo(-9, -31); ctx.lineTo(-3, -24); ctx.lineTo(4, -31); ctx.lineTo(11, -25); ctx.lineTo(18, -32); ctx.lineTo(19, -29); ctx.lineTo(-20, -29); ctx.closePath();
    ctx.fill();
    // 衬衫与领带
    ctx.fillStyle = '#ece8dc';
    ctx.beginPath(); ctx.moveTo(-16, -74); ctx.lineTo(-4, -74); ctx.lineTo(-11, -52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93a3a';
    ctx.beginPath(); ctx.moveTo(-12, -68); ctx.lineTo(-6, -68); ctx.lineTo(-7, -51); ctx.lineTo(-11, -51); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.moveTo(-12, -62); ctx.lineTo(-7, -62); ctx.lineTo(-7, -60); ctx.lineTo(-12, -60); ctx.closePath(); ctx.fill();
    // 扣子与裂缝
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(3, -52, 2.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(3, -40, 2.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 24, 36, 0.4)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(13, -64); ctx.lineTo(10, -54); ctx.lineTo(14, -46); ctx.stroke();

    // 手臂（伸向花园）
    var reach = eating ? Math.sin(t * 10 + seed) * 5 : Math.sin(t * sp + seed) * 2.5;
    var armY = eating ? Math.sin(t * 10 + seed) * 2 : 0;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3a4058'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(-10, -66); ctx.lineTo(-27 - reach, -59 + armY); ctx.stroke();
    ctx.strokeStyle = '#4c5370'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(-8, -57); ctx.lineTo(-35 - reach, -50 - armY * 0.5); ctx.stroke();
    // 袖口
    ctx.strokeStyle = '#ece8dc'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-27 - reach, -63 + armY); ctx.lineTo(-28 - reach, -55 + armY); ctx.stroke();
    // 手
    ctx.fillStyle = '#93b680'; ctx.strokeStyle = '#4e6b45'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-31 - reach, -58 + armY, 6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(-39 - reach, -50 - armY * 0.5, 6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(-32.5 - reach, -60 + armY, 2, 0, TAU); ctx.fill();

    // 脖子
    ctx.fillStyle = '#7fa16d';
    fillRound(ctx, -15, -80, 9, 10, 3, '#7fa16d', '#46603f', 1.5);

    var hx = -11, hy = -88;
    if (!dying) {
      // 头
      var hg = ctx.createRadialGradient(hx - 6, hy - 7, 2, hx, hy, 22);
      hg.addColorStop(0, '#bde0a8');
      hg.addColorStop(0.6, '#93bb80');
      hg.addColorStop(1, '#6f9760');
      ctx.fillStyle = hg; ctx.strokeStyle = '#46603f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(hx, hy, 18, 17.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(hx - 6, hy - 8, 7, 4.5, -0.5, 0, TAU); ctx.fill();
      // 耳朵
      ctx.fillStyle = '#8fb17c'; ctx.strokeStyle = '#46603f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(hx + 17, hy + 1, 4.5, 0, TAU); ctx.fill(); ctx.stroke();
      // 头发
      ctx.strokeStyle = '#2f3a2a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx + 5, hy - 16); ctx.lineTo(hx + 10, hy - 23);
      ctx.moveTo(hx + 11, hy - 14); ctx.lineTo(hx + 18, hy - 19);
      ctx.moveTo(hx - 2, hy - 17); ctx.lineTo(hx + 1, hy - 22);
      ctx.stroke();
      // 眼睛（凹陷、血丝）
      ctx.fillStyle = '#f4f2e4';
      ctx.beginPath(); ctx.ellipse(hx - 8, hy - 3, 5.4, 6.2, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx + 4, hy - 4, 5.4, 6.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120, 70, 70, 0.35)';
      ctx.beginPath(); ctx.ellipse(hx - 8, hy - 1, 5.4, 2.6, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(hx + 4, hy - 2, 5.4, 2.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1c1c1c';
      ctx.beginPath(); ctx.arc(hx - 10, hy - 2.5, 2.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 2, hy - 3.5, 2.3, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(hx - 10.8, hy - 3.5, 0.85, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 1.2, hy - 4.5, 0.85, 0, TAU); ctx.fill();
      // 眉毛
      ctx.strokeStyle = '#33402c'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - 14, hy - 11); ctx.lineTo(hx - 4, hy - 8.5);
      ctx.moveTo(hx + 9, hy - 11); ctx.lineTo(hx, hy - 8.5);
      ctx.stroke();
      // 嘴
      var jaw = eating ? 3 + Math.sin(t * 10 + seed) * 2 : 0;
      ctx.fillStyle = '#3a1f1f';
      ctx.beginPath(); ctx.ellipse(hx - 3, hy + 8.5 + jaw * 0.5, 8.6, 3.6 + jaw * 0.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff8e8';
      ctx.fillRect(hx - 8, hy + 6 + jaw * 0.2, 3, 3);
      ctx.fillRect(hx - 2, hy + 6 + jaw * 0.2, 3, 3);
      if (eating) {
        ctx.strokeStyle = 'rgba(200, 235, 180, 0.75)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(hx - 7, hy + 11 + jaw); ctx.quadraticCurveTo(hx - 9, hy + 17 + jaw, hx - 7, hy + 21 + jaw); ctx.stroke();
      }

      // 头饰
      var dmgRatio = z.maxArmor > 0 ? Math.max(0, z.armor / z.maxArmor) : 1;
      if (z.type === 'cone' && z.armor > 0) {
        ctx.save();
        ctx.translate(hx, hy - 14);
        ctx.rotate(-0.06 - (1 - dmgRatio) * 0.12);
        var cg = ctx.createLinearGradient(-18, 2, 18, 2);
        cg.addColorStop(0, '#ffb347'); cg.addColorStop(0.55, '#f28a2a'); cg.addColorStop(1, '#d8641a');
        ctx.fillStyle = cg; ctx.strokeStyle = '#9c4710'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(0, -36); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.beginPath(); ctx.moveTo(-5, -10); ctx.lineTo(0, -27); ctx.lineTo(4.5, -10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.ellipse(0, -11, 12.5, 2.8, 0, 0, TAU); ctx.fill();
        if (dmgRatio < 0.6) {
          ctx.strokeStyle = 'rgba(90, 40, 10, 0.75)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(6, -24); ctx.lineTo(2, -16); ctx.lineTo(8, -9); ctx.stroke();
        }
        if (dmgRatio < 0.3) {
          ctx.strokeStyle = 'rgba(90, 40, 10, 0.75)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(-10, -18); ctx.lineTo(-5, -11); ctx.lineTo(-11, -4); ctx.stroke();
        }
        ctx.restore();
      } else if (z.type === 'bucket' && z.armor > 0) {
        ctx.save();
        ctx.translate(hx, hy - 12);
        ctx.rotate((1 - dmgRatio) * 0.08);
        var bgd = ctx.createLinearGradient(-18, 0, 18, 0);
        bgd.addColorStop(0, '#eef4f8'); bgd.addColorStop(0.35, '#ccd6df'); bgd.addColorStop(0.75, '#9aa6b2'); bgd.addColorStop(1, '#7b8793');
        ctx.fillStyle = bgd; ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-19, 4); ctx.lineTo(-15, -26); ctx.quadraticCurveTo(0, -32, 15, -26); ctx.lineTo(19, 4); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.ellipse(-7, -13, 2.8, 11, 0.08, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-20, -10); ctx.quadraticCurveTo(0, 4, 20, -10); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-14.5, -25); ctx.quadraticCurveTo(0, -30.5, 14.5, -25); ctx.stroke();
        if (dmgRatio < 0.66) {
          ctx.strokeStyle = 'rgba(60, 72, 84, 0.7)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(4, -8, 6, 0.2, 1.5); ctx.stroke();
        }
        if (dmgRatio < 0.33) {
          ctx.strokeStyle = 'rgba(60, 72, 84, 0.7)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(-3, -17, 5, 0.3, 1.7); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(8, -22); ctx.lineTo(5, -14); ctx.lineTo(10, -6); ctx.stroke();
        }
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
    } else {
      // 断颈
      ctx.fillStyle = '#5c7a50';
      ctx.beginPath(); ctx.ellipse(hx, hy + 8, 8, 5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7fa16d';
      ctx.beginPath(); ctx.ellipse(hx, hy + 10, 5, 3, 0, 0, TAU); ctx.fill();
    }

    // 疾行残影线
    if (fast && !dying && !eating) {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      var oo = (t * 60 + seed * 10) % 18;
      for (var i = 0; i < 4; i++) {
        var yy = -24 - i * 19, xx = 28 + ((oo + i * 7) % 18);
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 18, yy); ctx.stroke();
      }
    }
    ctx.restore();

    // 受击 / 减速
    if (!dying) {
      if (z.hitT > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= Math.min(1, z.hitT / 0.16) * 0.42;
        var hfg = ctx.createRadialGradient(z.x - 6, gy - 58, 6, z.x - 6, gy - 58, 42);
        hfg.addColorStop(0, 'rgba(255,255,255,0.85)');
        hfg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = hfg;
        ctx.beginPath(); ctx.ellipse(z.x - 6, gy - 58, 34, 46, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      if (z.slowT > 0) {
        ctx.save();
        ctx.globalAlpha *= 0.3;
        var ig = ctx.createLinearGradient(z.x - 28, 0, z.x + 24, 0);
        ig.addColorStop(0, '#aee8ff'); ig.addColorStop(0.5, '#6fcdf5'); ig.addColorStop(1, '#d9f6ff');
        ctx.fillStyle = ig;
        ctx.beginPath(); ctx.ellipse(z.x - 4, gy - 55, 31, 46, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(225, 250, 255, 0.9)';
        for (var ci = 0; ci < 4; ci++) {
          var ca = t * 1.5 + ci * Math.PI / 2;
          var cxp = z.x - 4 + Math.cos(ca) * 33, cyp = gy - 55 + Math.sin(ca) * 44;
          ctx.save();
          ctx.translate(cxp, cyp);
          ctx.rotate(ca);
          ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(2.2, 0); ctx.lineTo(0, 5); ctx.lineTo(-2.2, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    }
  }

  // ================= 绘制：其他实体 =================
  function drawSun(ctx, x, y, r, t, alpha) {
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    // 外层光晕（呼吸）
    var pulse = 1 + Math.sin(t * 2.4) * 0.06;
    var g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1 * pulse);
    g.addColorStop(0, 'rgba(255,240,140,0.6)');
    g.addColorStop(0.45, 'rgba(255,225,90,0.26)');
    g.addColorStop(1, 'rgba(255,220,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r * 2.1 * pulse, 0, TAU); ctx.fill();
    // 旋转光芒
    ctx.save();
    ctx.rotate(t * 0.55);
    ctx.fillStyle = 'rgba(255,214,64,0.92)';
    for (var i = 0; i < 16; i++) {
      ctx.rotate(TAU / 16);
      var long = i % 2 === 0;
      var len = r * (long ? 1.7 : 1.32);
      ctx.beginPath();
      ctx.moveTo(-r * (long ? 0.17 : 0.12), -r * 0.98);
      ctx.lineTo(r * (long ? 0.17 : 0.12), -r * 0.98);
      ctx.lineTo(0, -len);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.rotate(-t * 0.4);
    ctx.fillStyle = 'rgba(255, 240, 150, 0.75)';
    for (var j = 0; j < 8; j++) {
      ctx.rotate(TAU / 8);
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.9);
      ctx.lineTo(r * 0.1, -r * 0.9);
      ctx.lineTo(0, -r * 1.32);
      ctx.closePath();
      ctx.fill();
    }
    ctx.rotate(t * 0.4);
    // 核心
    var c = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r);
    c.addColorStop(0, '#fffbd4');
    c.addColorStop(0.45, '#ffe44a');
    c.addColorStop(1, '#ffa514');
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = Math.max(1.2, r * 0.09);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.72, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.32, r * 0.2, r * 0.13, -0.6, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawSunEntity(ctx, s, t) {
    var x = s.x, y = s.y, r = 27, a = 1;
    if (s.state === 'idle') {
      y += Math.sin(t * 3 + s.id) * 3.5;
      if (s.age > s.life - 1.2) a = Math.max(0, (s.life - s.age) / 1.2);
      // 落点光斑
      ctx.save();
      var gy = s.ty + 18;
      var sh = ctx.createRadialGradient(x, gy, 2, x, gy, 34);
      sh.addColorStop(0, 'rgba(255, 240, 140, ' + (0.28 * a) + ')');
      sh.addColorStop(1, 'rgba(255, 240, 140, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(x, gy, 34, 12, 0, 0, TAU); ctx.fill();
      ctx.restore();
      // 环绕小星
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= a;
      for (var i = 0; i < 3; i++) {
        var ang = t * 1.6 + i * TAU / 3 + s.rot;
        var sx = x + Math.cos(ang) * 33, sy = y + Math.sin(ang) * 22;
        var tw = 0.5 + 0.5 * Math.sin(t * 5 + i * 2);
        ctx.fillStyle = 'rgba(255, 250, 200, ' + (0.5 + 0.5 * tw) + ')';
        ctx.beginPath();
        ctx.moveTo(sx, sy - 4 - tw * 2); ctx.lineTo(sx + 1.6, sy); ctx.lineTo(sx, sy + 4 + tw * 2); ctx.lineTo(sx - 1.6, sy);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    } else if (s.state === 'collect') {
      var k = Math.min(1, s.t / 0.42);
      r = 27 * (1 - 0.45 * k);
    } else if (s.state === 'fall') {
      // 从天而降的光柱
      ctx.save();
      var beam = ctx.createLinearGradient(0, 0, 0, y + 20);
      beam.addColorStop(0, 'rgba(255, 245, 170, 0)');
      beam.addColorStop(0.6, 'rgba(255, 245, 170, 0.16)');
      beam.addColorStop(1, 'rgba(255, 240, 150, 0.35)');
      ctx.fillStyle = beam;
      var bw = 16 + Math.sin(t * 6 + s.id) * 3;
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.5, 120); ctx.lineTo(x + bw * 0.5, 120); ctx.lineTo(x + bw, y + 10); ctx.lineTo(x - bw, y + 10); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha *= a;
    drawSun(ctx, x, y, r, t + s.rot, 1);
    ctx.restore();
  }

  function drawPea(ctx, b, t) {
    ctx.save();
    ctx.translate(b.x, b.y);
    // 地面投影
    ctx.fillStyle = 'rgba(20,40,10,0.16)';
    ctx.beginPath(); ctx.ellipse(-6, 36, 8, 3.4, 0, 0, TAU); ctx.fill();
    // 拖尾
    for (var i = 1; i <= 3; i++) {
      var tx = -i * 9, ty = Math.sin(t * 20 + i) * 1.2 * i * 0.3;
      ctx.fillStyle = b.ice ? 'rgba(140, 220, 250, ' + (0.24 - i * 0.06) + ')' : 'rgba(150, 225, 100, ' + (0.26 - i * 0.065) + ')';
      ctx.beginPath(); ctx.arc(tx, ty, 8.5 - i * 1.6, 0, TAU); ctx.fill();
    }
    // 光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
    halo.addColorStop(0, b.ice ? 'rgba(150, 230, 255, 0.45)' : 'rgba(170, 255, 110, 0.4)');
    halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fill();
    ctx.restore();
    // 豆体
    var g = ctx.createRadialGradient(-3.2, -3.4, 1, 0, 0, 9.5);
    if (b.ice) {
      g.addColorStop(0, '#f0fdff'); g.addColorStop(0.55, '#84d8f4'); g.addColorStop(1, '#3fa7d8');
    } else {
      g.addColorStop(0, '#d6ff9a'); g.addColorStop(0.55, '#75c94b'); g.addColorStop(1, '#3f9a2f');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 8.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = b.ice ? '#2a86b3' : '#2f7d27'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(-3.2, -3.4, 2.6, 1.8, -0.6, 0, TAU); ctx.fill();
    // 冰豆星芒
    if (b.ice) {
      ctx.save();
      ctx.rotate(t * 4);
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.9)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(0, -8);
      ctx.moveTo(0, 8); ctx.lineTo(0, 12);
      ctx.moveTo(-12, 0); ctx.lineTo(-8, 0);
      ctx.moveTo(8, 0); ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawMower(ctx, m, t) {
    if (m.state === 'gone') return;
    var running = m.state === 'run';
    var vib = running ? Math.sin(t * 55) * 1.6 : Math.sin(t * 14 + m.row) * 0.3;
    ctx.save();
    ctx.translate(m.x, groundY(m.row) + 2);
    // 影子
    ctx.fillStyle = 'rgba(15,35,10,0.16)';
    ctx.beginPath(); ctx.ellipse(2, 4, 34, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(15,35,10,0.28)';
    ctx.beginPath(); ctx.ellipse(2, 3, 26, 8, 0, 0, TAU); ctx.fill();
    ctx.translate(0, vib);
    // 推杆
    ctx.strokeStyle = '#8a8f99'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-14, -24); ctx.quadraticCurveTo(-22, -40, -31, -54); ctx.stroke();
    ctx.strokeStyle = '#3a3f4a'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-36, -59); ctx.lineTo(-26, -49); ctx.stroke();
    // 发动机
    fillRound(ctx, -12, -40, 25, 17, 5, '#a8afb9', '#4f5560', 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(ctx, -9, -38, 12, 3, 1.5); ctx.fill();
    ctx.fillStyle = '#4f5560';
    ctx.beginPath(); ctx.arc(-2, -41, 4.2, 0, TAU); ctx.fill();
    // 排气管
    ctx.fillStyle = '#5b626d';
    roundRect(ctx, -22, -36, 9, 6, 3); ctx.fill();
    // 机身
    var bg = ctx.createLinearGradient(0, -28, 0, -2);
    bg.addColorStop(0, '#ff6a56'); bg.addColorStop(0.5, '#e9473a'); bg.addColorStop(1, '#ad261d');
    fillRound(ctx, -24, -27, 48, 23, 8, bg, '#7c1c14', 2.5);
    fillRound(ctx, -18, -24, 24, 5, 3, 'rgba(255,255,255,0.4)');
    // 前部刀罩
    ctx.fillStyle = '#3c434e';
    ctx.beginPath(); ctx.moveTo(22, -24); ctx.lineTo(32, -16); ctx.lineTo(32, -4); ctx.lineTo(22, -4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#232830'; ctx.lineWidth = 2; ctx.stroke();
    // 旋转刀片
    if (running) {
      ctx.save();
      ctx.strokeStyle = 'rgba(235, 240, 245, 0.8)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (var bl = 0; bl < 3; bl++) {
        var ba = t * 22 + bl * 2.1;
        ctx.beginPath();
        ctx.moveTo(28, -14);
        ctx.lineTo(28 + Math.cos(ba) * 15, -14 + Math.sin(ba) * 9);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(29, -14, 14, 8, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    // 轮子
    function wheel(wx, wy, wr) {
      ctx.fillStyle = '#20242b';
      ctx.beginPath(); ctx.arc(wx, wy, wr, 0, TAU); ctx.fill();
      ctx.fillStyle = '#39414c';
      ctx.beginPath(); ctx.arc(wx, wy, wr * 0.62, 0, TAU); ctx.fill();
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(running ? m.x * 0.16 : 0);
      ctx.strokeStyle = '#c7ced6'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
      for (var s = 0; s < 3; s++) {
        var sa = s * Math.PI / 3;
        ctx.beginPath(); ctx.moveTo(-Math.cos(sa) * wr * 0.55, -Math.sin(sa) * wr * 0.55); ctx.lineTo(Math.cos(sa) * wr * 0.55, Math.sin(sa) * wr * 0.55); ctx.stroke();
      }
      ctx.fillStyle = '#d9e0e8';
      ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, TAU); ctx.fill();
      ctx.restore();
    }
    wheel(-15, 1, 9.5);
    wheel(15, 1, 9.5);
    // 速度线
    if (running) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(30 + i * 8, -22 + i * 9); ctx.lineTo(46 + i * 8, -22 + i * 9); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawParts(ctx, t) {
    var i, p, k, a;
    function isAdd(kind) {
      return kind === 'flash' || kind === 'glow' || kind === 'spark' || kind === 'star' || kind === 'ring' || kind === 'ring2';
    }
    for (var pass = 0; pass < 2; pass++) {
      for (i = 0; i < G.parts.length; i++) {
        p = G.parts[i];
        var kind = p.kind || 'dot';
        if (isAdd(kind) !== (pass === 1)) continue;
        k = 1 - p.life / p.maxLife;
        a = Math.max(0, Math.min(1, p.life / p.maxLife));
        if (kind === 'smoke') {
          ctx.save();
          var sa = Math.min(1, a * 1.3) * 0.5;
          ctx.globalAlpha *= sa;
          var sr = p.size * (0.5 + k * 1.15);
          var sg = ctx.createRadialGradient(p.x, p.y, sr * 0.1, p.x, p.y, sr);
          sg.addColorStop(0, p.color);
          sg.addColorStop(1, 'rgba(120,120,120,0)');
          ctx.fillStyle = sg;
          ctx.beginPath(); ctx.arc(p.x, p.y, sr, 0, TAU); ctx.fill();
          ctx.restore();
          continue;
        }
        ctx.save();
        if (kind === 'text' || kind === 'num') {
          var pop = Math.min(1, (1 - a) * 8);
          var fs = p.size * (0.7 + 0.3 * pop);
          ctx.globalAlpha *= Math.min(1, a * 1.8);
          ctx.font = '900 ' + fs.toFixed(1) + 'px ' + FONT;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = kind === 'num' ? 'rgba(30, 24, 12, 0.85)' : 'rgba(80,45,10,0.85)';
          ctx.lineWidth = kind === 'num' ? 3.5 : 5;
          ctx.strokeText(p.text, p.x, p.y);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, p.x, p.y);
        } else if (kind === 'ring' || kind === 'ring2') {
          ctx.globalAlpha *= a * (kind === 'ring' ? 0.9 : 0.8);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = (kind === 'ring' ? 7 : 17) * a + 1.5;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.25 + 0.75 * k), 0, TAU); ctx.stroke();
        } else if (kind === 'flash') {
          ctx.globalCompositeOperation = 'lighter';
          var fr = p.size * (0.35 + 0.65 * Math.sqrt(k));
          ctx.globalAlpha *= Math.pow(a, 1.4);
          var fg = ctx.createRadialGradient(p.x, p.y, fr * 0.05, p.x, p.y, fr);
          fg.addColorStop(0, '#ffffff');
          fg.addColorStop(0.3, p.color);
          fg.addColorStop(1, 'rgba(255,180,60,0)');
          ctx.fillStyle = fg;
          ctx.beginPath(); ctx.arc(p.x, p.y, fr, 0, TAU); ctx.fill();
        } else if (kind === 'glow') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha *= a * 0.9;
          var gg = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.size * 2.2);
          gg.addColorStop(0, p.color);
          gg.addColorStop(1, 'rgba(255, 220, 90, 0)');
          ctx.fillStyle = gg;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2.2, 0, TAU); ctx.fill();
        } else if (kind === 'spark') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha *= Math.min(1, a * 1.6);
          var vx = p.vx || 0, vy = p.vy || 0;
          var sp = Math.sqrt(vx * vx + vy * vy) || 1;
          var len = Math.min(p.size * 2.2, sp * 0.05 + 3);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, p.size * 0.42 * a + 0.6);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - vx / sp * len, p.y - vy / sp * len);
          ctx.stroke();
        } else if (kind === 'star') {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha *= a;
          drawStarShape(ctx, p.x, p.y, p.size * (0.6 + 0.4 * (1 - a)), p.color, t * 1.6 + p.x * 0.02);
        } else if (kind === 'crystal') {
          ctx.globalAlpha *= a;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -p.size); ctx.lineTo(p.size * 0.45, 0); ctx.lineTo(0, p.size); ctx.lineTo(-p.size * 0.45, 0);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.beginPath(); ctx.moveTo(0, -p.size * 0.8); ctx.lineTo(p.size * 0.2, -p.size * 0.1); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
        } else if (kind === 'leaf') {
          ctx.globalAlpha *= Math.min(1, a * 1.5);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(-p.size, 0);
          ctx.quadraticCurveTo(0, -p.size * 0.85, p.size, 0);
          ctx.quadraticCurveTo(0, p.size * 0.85, -p.size, 0);
          ctx.fill();
          ctx.strokeStyle = 'rgba(20, 60, 20, 0.35)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(-p.size * 0.7, 0); ctx.lineTo(p.size * 0.7, 0); ctx.stroke();
        } else if (kind === 'head') {
          ctx.globalAlpha *= Math.min(1, a * 2);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          var hg = ctx.createRadialGradient(-5, -6, 2, 0, 0, 20);
          hg.addColorStop(0, '#bde0a8'); hg.addColorStop(0.6, '#93bb80'); hg.addColorStop(1, '#6f9760');
          ctx.fillStyle = hg; ctx.strokeStyle = '#46603f'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(0, 0, 17, 16.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-10, -2); ctx.lineTo(-4, -2);
          ctx.moveTo(2, -3); ctx.lineTo(8, -3);
          ctx.stroke();
          ctx.fillStyle = '#3a1f1f';
          ctx.beginPath(); ctx.ellipse(0, 8, 6, 2.6, 0, 0, TAU); ctx.fill();
          if (p.color === 'cone') {
            ctx.fillStyle = '#f08a2c'; ctx.strokeStyle = '#9c4710'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-16, -12); ctx.lineTo(0, -40); ctx.lineTo(16, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
          } else if (p.color === 'bucket') {
            ctx.fillStyle = '#c2ccd5'; ctx.strokeStyle = '#5b6672'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(-16, -12); ctx.lineTo(-13, -34); ctx.lineTo(13, -34); ctx.lineTo(16, -12); ctx.closePath(); ctx.fill(); ctx.stroke();
          } else {
            ctx.strokeStyle = '#2f3a2a'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.moveTo(4, -15); ctx.lineTo(9, -22); ctx.stroke();
          }
        } else if (kind === 'debris') {
          ctx.globalAlpha *= a;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        } else if (kind === 'dust') {
          ctx.globalAlpha *= a * 0.8;
          var dr = p.size * (0.6 + k * 0.9);
          var dg = ctx.createRadialGradient(p.x, p.y, dr * 0.15, p.x, p.y, dr);
          dg.addColorStop(0, p.color);
          dg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = dg;
          ctx.beginPath(); ctx.arc(p.x, p.y, dr, 0, TAU); ctx.fill();
        } else {
          ctx.globalAlpha *= a;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(0.5, p.size), 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  function drawDecals(ctx) {
    for (var i = 0; i < G.decals.length; i++) {
      var d = G.decals[i];
      var a = Math.min(1, d.life / 1.6);
      ctx.save();
      ctx.globalAlpha *= a * (d.kind === 'scorch' ? 0.34 : 0.4);
      var g = ctx.createRadialGradient(d.x, d.y, d.r * 0.15, d.x, d.y, d.r);
      if (d.kind === 'scorch') {
        g.addColorStop(0, 'rgba(36, 24, 12, 0.85)');
        g.addColorStop(0.5, 'rgba(52, 34, 16, 0.5)');
        g.addColorStop(1, 'rgba(70, 50, 22, 0)');
      } else {
        g.addColorStop(0, d.color);
        g.addColorStop(1, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r * 1.15, d.r * 0.62, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // 环境动态：斜射阳光、光尘、落叶、蝴蝶
  function drawAmbient(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 3; i++) {
      var sway = Math.sin(t * 0.22 + i * 1.9) * 60;
      var x0 = 280 + i * 270 + sway;
      var alpha = 0.045 + 0.018 * Math.sin(t * 0.5 + i * 2.1);
      var grad = ctx.createLinearGradient(x0, 130, x0 + 240, 720);
      grad.addColorStop(0, 'rgba(255, 248, 190, ' + alpha.toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255, 248, 190, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0 - 40, 120);
      ctx.lineTo(x0 + 120, 120);
      ctx.lineTo(x0 + 420, 720);
      ctx.lineTo(x0 + 140, 720);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 飘浮的光尘
    for (var m = 0; m < 18; m++) {
      var seed = m * 7.31;
      var raw = hash(seed) * GRID.w + t * (8 + (m % 4) * 3) * (m % 2 ? 1 : -1);
      var px = GRID.x + ((raw % GRID.w) + GRID.w) % GRID.w;
      var py = GRID.y + 20 + hash(seed + 3.3) * (GRID.h - 30) + Math.sin(t * 0.9 + m) * 14;
      var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + m * 1.7));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * tw;
      ctx.fillStyle = 'rgba(255, 250, 205, 0.8)';
      ctx.beginPath(); ctx.arc(px, py, 1.8 + tw * 1.4, 0, TAU); ctx.fill();
      ctx.restore();
    }

    // 飘落的叶子
    for (var l = 0; l < 3; l++) {
      var per = 13 + l * 4;
      var ph = ((t + l * 5.3) % per) / per;
      var lx = GRID.x + 40 + ((l * 0.37 + ph) * (GRID.w - 60));
      var ly = GRID.y - 10 + ph * (GRID.h + 60);
      var rot = Math.sin(t * 2.2 + l * 2) * 0.9 + ph * 5;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rot);
      ctx.globalAlpha = 0.75 * Math.sin(Math.PI * Math.min(1, ph * 1.05));
      ctx.fillStyle = l % 2 ? '#9bd45a' : '#c9e36a';
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.quadraticCurveTo(0, -6, 8, 0);
      ctx.quadraticCurveTo(0, 6, -8, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 100, 30, 0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.restore();
    }

    // 蝴蝶
    for (var b = 0; b < 2; b++) {
      var bx = GRID.x + 260 + b * 420 + Math.sin(t * 0.6 + b * 2.4) * 120 + Math.sin(t * 1.7 + b) * 22;
      var by = GRID.y + 150 + b * 190 + Math.cos(t * 0.8 + b * 1.7) * 70;
      var flap = Math.sin(t * 16 + b * 3) * 0.85;
      ctx.save();
      ctx.translate(bx, by + Math.sin(t * 3 + b) * 6);
      ctx.rotate(Math.sin(t * 1.2 + b) * 0.25);
      ctx.fillStyle = b ? 'rgba(255, 170, 90, 0.92)' : 'rgba(255, 246, 170, 0.92)';
      ctx.beginPath(); ctx.ellipse(-4 - Math.abs(flap) * 3, -2, 5 + Math.abs(flap) * 4, 6.5, -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(4 + Math.abs(flap) * 3, -2, 5 + Math.abs(flap) * 4, 6.5, 0.5, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(90, 60, 30, 0.85)';
      ctx.beginPath(); ctx.ellipse(0, 0, 1.6, 5, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  // 僵尸逼近时的红色危险晕影
  function drawThreat(ctx, t) {
    var minX = 1e9;
    for (var i = 0; i < G.zombies.length; i++) {
      var z = G.zombies[i];
      if (z.state !== 'die' && z.x < minX) minX = z.x;
    }
    if (minX > GRID.x + 290) return;
    var k = Math.max(0, Math.min(1, (GRID.x + 290 - minX) / 260));
    var beat = 0.62 + 0.38 * Math.sin(t * 6.2);
    var a = k * beat * 0.5;
    var g = ctx.createRadialGradient(VW / 2, VH / 2, VH * 0.38, VW / 2, VH / 2, VW * 0.72);
    g.addColorStop(0, 'rgba(190, 20, 10, 0)');
    g.addColorStop(1, 'rgba(190, 20, 10, ' + a.toFixed(3) + ')');
    ctx.save();
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }

  // ================= 绘制：世界 =================
  function drawWorld(ctx, t) {
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);

    drawDecals(ctx);

    // 可种/可铲提示（流动虚线）
    if (G.selected) {
      var isShovel = G.selected === 'shovel';
      for (var r = 0; r < GRID.rows; r++) {
        for (var c = 0; c < GRID.cols; c++) {
          var occ = !!G.grid[r][c];
          if (isShovel ? occ : !occ) {
            var x = GRID.x + c * GRID.cw, y = GRID.y + r * GRID.ch;
            var pulse2 = 0.5 + 0.5 * Math.sin(t * 3.2 + (r + c) * 0.5);
            roundRect(ctx, x + 5, y + 5, GRID.cw - 10, GRID.ch - 10, 13);
            ctx.fillStyle = isShovel ? 'rgba(255,190,90,' + (0.10 + 0.08 * pulse2).toFixed(3) + ')' : 'rgba(255,255,225,' + (0.10 + 0.08 * pulse2).toFixed(3) + ')';
            ctx.fill();
            ctx.strokeStyle = isShovel ? 'rgba(255,205,120,' + (0.5 + 0.35 * pulse2).toFixed(3) + ')' : 'rgba(255,255,235,' + (0.45 + 0.35 * pulse2).toFixed(3) + ')';
            ctx.lineWidth = 2.6;
            ctx.setLineDash([8, 6]);
            ctx.lineDashOffset = -t * 26;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.lineDashOffset = 0;
          }
        }
      }
    }

    var i, r;
    for (i = 0; i < G.mowers.length; i++) drawMower(ctx, G.mowers[i], t);

    for (i = 0; i < G.plants.length; i++) {
      var p = G.plants[i];
      var def = PLANTS[p.type];
      var pop = p.t < 0.28 ? p.t / 0.28 : 0;
      drawPlant(ctx, p.type, p.x, p.y, p.t, {
        recoil: p.recoil,
        hpRatio: p.hp / p.maxHp,
        pulse: def.kind === 'bomb' ? 1 - p.fuse / def.fuse : 0,
        hit: p.hitT > 0,
        pop: pop > 0 ? pop : null,
        id: p.id,
        phase: (p.id % 7) * 0.9
      });
    }

    for (i = 0; i < G.peas.length; i++) drawPea(ctx, G.peas[i], t);

    for (r = 0; r < GRID.rows; r++) {
      for (i = 0; i < G.zombies.length; i++) {
        if (G.zombies[i].row === r) drawZombie(ctx, G.zombies[i], t);
      }
    }

    drawParts(ctx, t);

    for (i = 0; i < G.suns.length; i++) {
      if (G.suns[i].state !== 'collect') drawSunEntity(ctx, G.suns[i], t);
    }

    drawAmbient(ctx, t);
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

    // 托盘铆钉
    ctx.fillStyle = 'rgba(255, 226, 170, 0.4)';
    for (var rv = 0; rv < 4; rv++) {
      ctx.beginPath(); ctx.arc(26 + rv * 409, 21, 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(26 + rv * 409, 115, 3, 0, TAU); ctx.fill();
    }

    // 阳光计数器
    var sc = HUD.sun;
    var sg = ctx.createLinearGradient(0, sc.y, 0, sc.y + sc.h);
    sg.addColorStop(0, '#fff8dc');
    sg.addColorStop(1, '#f0dcae');
    roundRect(ctx, sc.x, sc.y, sc.w, sc.h, 18);
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = '#6b4720'; ctx.lineWidth = 3.5; ctx.stroke();
    var sp2 = G.sunPulse || 0;
    var sxc = sc.x + sc.w / 2, syc = sc.y + sc.h / 2;
    ctx.save();
    ctx.translate(sxc, syc);
    ctx.scale(1 + sp2 * 0.05, 1 + sp2 * 0.05);
    ctx.translate(-sxc, -syc);
    drawSun(ctx, sc.x + 46, sc.y + 54, 23 + sp2 * 3, t, 1);
    ctx.font = '900 36px ' + FONT;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    var sunTxt = String(Math.round(G.sunShown));
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.strokeText(sunTxt, sc.x + sc.w - 14, sc.y + sc.h / 2 + 2);
    ctx.fillStyle = sp2 > 0.05 ? '#8a4208' : '#4a2c10';
    ctx.fillText(sunTxt, sc.x + sc.w - 14, sc.y + sc.h / 2 + 2);
    ctx.restore();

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
        var selPulse = 0.5 + 0.5 * Math.sin(t * 6);
        ctx.strokeStyle = 'rgba(255, 240, 160, ' + (0.32 + 0.38 * selPulse).toFixed(3) + ')';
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
      // 流动高光
      var shx = bar.x + ((t * 90) % (bar.w + 80)) - 40;
      var shg = ctx.createLinearGradient(shx - 30, 0, shx + 30, 0);
      shg.addColorStop(0, 'rgba(255,255,255,0)');
      shg.addColorStop(0.5, 'rgba(255,255,255,0.4)');
      shg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = shg;
      ctx.fillRect(shx - 30, bar.y, 60, bar.h);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(bar.x, bar.y + 1, bar.w * frac2, 3);
      ctx.restore();
    }
    for (var mi = 1; mi < G.waves.length; mi++) {
      var mx = bar.x + bar.w * (mi / G.waves.length);
      ctx.fillStyle = 'rgba(20, 14, 8, 0.35)';
      ctx.fillRect(mx - 1, bar.y + 2, 2, bar.h - 4);
    }
    // 进度小僵尸头像
    if (frac2 > 0.02) {
      var zx2 = bar.x + bar.w * frac2;
      ctx.fillStyle = '#9ac484'; ctx.strokeStyle = '#3f5a38'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(zx2, bar.y - 2, 9, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1c1c1c';
      ctx.beginPath(); ctx.arc(zx2 - 3.2, bar.y - 3, 1.8, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(zx2 + 3.2, bar.y - 3, 1.8, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#2f3a2a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(zx2 + 2, bar.y - 10); ctx.lineTo(zx2 + 5, bar.y - 14); ctx.stroke();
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
    if (b.t < 0.28) {
      var u = b.t / 0.28;
      a = u;
      sc = 0.7 + 0.36 * u - 0.06 * Math.sin(u * Math.PI);
    } else {
      sc = 1 + 0.02 * Math.sin((b.t - 0.28) * 5.2);
    }
    if (b.t > b.dur - 0.4) a = Math.max(0, (b.dur - b.t) / 0.4);
    var isFinal = b.final;
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.translate(640, 336);
    ctx.scale(sc, sc);
    ctx.font = '900 58px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    var tw = ctx.measureText(b.text).width;
    // 背后的深色飘带
    ctx.save();
    ctx.globalAlpha *= 0.85;
    var rw = tw / 2 + 82;
    var rg = ctx.createLinearGradient(0, -56, 0, 56);
    rg.addColorStop(0, 'rgba(52, 22, 10, 0.82)');
    rg.addColorStop(0.5, 'rgba(86, 30, 12, 0.86)');
    rg.addColorStop(1, 'rgba(40, 16, 8, 0.82)');
    roundRect(ctx, -rw, -50, rw * 2, 100, 26);
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = isFinal ? 'rgba(255,120,80,0.9)' : 'rgba(255, 208, 110, 0.85)';
    ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 240, 190, 0.22)'; ctx.lineWidth = 2;
    roundRect(ctx, -rw + 9, -41, rw * 2 - 18, 82, 19); ctx.stroke();
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.moveTo(-rw, -30); ctx.lineTo(-rw - 34, -14); ctx.lineTo(-rw, -4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(rw, -30); ctx.lineTo(rw + 34, -14); ctx.lineTo(rw, -4); ctx.closePath(); ctx.fill();
    ctx.restore();
    // 文字
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4;
    ctx.strokeStyle = isFinal ? '#4a0f08' : '#5e1f0c';
    ctx.lineWidth = 13;
    ctx.strokeText(b.text, 0, 0);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    var tg = ctx.createLinearGradient(0, -30, 0, 30);
    if (isFinal) { tg.addColorStop(0, '#fff0a0'); tg.addColorStop(0.5, '#ffb347'); tg.addColorStop(1, '#ff5a2a'); }
    else { tg.addColorStop(0, '#fffbd0'); tg.addColorStop(0.5, '#ffe36e'); tg.addColorStop(1, '#ffab2a'); }
    ctx.fillStyle = tg;
    ctx.fillText(b.text, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5;
    ctx.strokeText(b.text, 0, -1.5);
    ctx.restore();
  }

  // 主菜单背景（吸引页）
  // 主菜单背景（吸引页）
  function drawAttract(ctx, t) {
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, VW, VH);
    drawAmbient(ctx, t);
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
      row: 2, x: zx, type: ztype, state: 'walk', armor: 100, maxArmor: 100, hitT: 0, slowT: 0, seed: 1, deadT: 0
    };
    drawZombie(ctx, fake, t);
    ctx.fillStyle = 'rgba(10, 20, 10, 0.32)';
    ctx.fillRect(0, 0, VW, VH);
  }

  // ================= 渲染入口 =================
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
      drawThreat(ctx, t);
      // 爆炸白闪
      if (G.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255, 226, 150, ' + (G.flash * 0.42).toFixed(3) + ')';
        ctx.fillRect(0, 0, VW, VH);
        ctx.restore();
      }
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
