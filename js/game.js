/* OVERCLOCK SURVIVOR — core game loop, systems, boot */
(function () {
  'use strict';
  const NS = window.NS;
  const C = NS.CONFIG;
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const lerp = (a, b, t) => a + (b - a) * t;

  function nearestIn(list, x, y, maxR, exclude) {
    let best = null, bd = maxR * maxR;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) continue;
      if (exclude && exclude.has(e)) continue;
      const dx = e.x - x, dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = e; }
    }
    return best;
  }

  class Game {
    constructor() {
      this.canvas = document.getElementById('game');
      this.ctx = this.canvas.getContext('2d');
      this.audio = new NS.GameAudio();
      this.best = this.loadBest();
      this.ui = new NS.UI(this);
      this.input = new NS.GameInput(this);
      this.reset();
      this.resize();
      this.devPaused = false;
      this.last = performance.now();
      this.frame = this.frame.bind(this);

      const self = this;
      window.addEventListener('resize', function () { self.resize(); });
      window.addEventListener('orientationchange', function () { setTimeout(function () { self.resize(); }, 150); });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden && self.state === 'playing') self.togglePause();
      });

      this.ui.setHudVisible(false);
      this.ui.showTitle();
      this.ui.refreshMute();
      requestAnimationFrame(this.frame);
    }

    /* ── setup ───────────────────────────────────────── */
    loadBest() {
      try {
        const raw = localStorage.getItem('ns_best');
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return { time: 0, kills: 0, level: 1 };
    }

    saveBest() {
      const cur = this.best || { time: 0, kills: 0, level: 1 };
      if (this.time > (cur.time || 0)) {
        this.best = { time: this.time, kills: this.kills, level: this.level };
        try { localStorage.setItem('ns_best', JSON.stringify(this.best)); } catch (e) {}
      }
    }

    reset() {
      const p = {
        x: C.worldW / 2, y: C.worldH / 2, hp: C.playerHp, maxHp: C.playerHp,
        r: C.playerR, face: 0, invuln: 0, dashTime: 0, dashCd: 0, dashCdMax: C.dashCd,
        dashDir: { x: 1, y: 0 }, trail: [], magnetR: C.magnetR
      };
      this.player = p;
      this.weapons = [];
      this.enemies = [];
      this.bullets = [];
      this.ebullets = [];
      this.gems = [];
      this.effects = [];
      this.popups = [];
      this.fields = [];
      this.bladeViz = [];
      this.passives = {};
      this.stats = { dmg: 1, atkSpeed: 1, moveSpeed: C.playerSpeed, magnet: C.magnetR, armor: 0, crit: 0, xp: 1 };
      this.time = 0;
      this.kills = 0;
      this.level = 1;
      this.xp = 0;
      this.xpNext = 6;
      this.pendingLevels = 0;
      this.phaseIdx = -1;
      this.phase = null;
      this.spawnT = 0;
      this.boss = null;
      this.bossLog = [];
      this.endTimer = 0;
      this.shake = 0;
      this.hurtFlash = 0;
      this.dashQueued = false;
      this.godMode = false;
      this.state = 'title';
      this.grid = new Map();
      this.cam = { x: p.x, y: p.y };
      this.decor = this.makeDecor();
      this.vignette = null;
    }

    makeDecor() {
      const out = [];
      let seed = 20261201;
      const rnd = function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
      for (let i = 0; i < 46; i++) {
        const x = 140 + rnd() * (C.worldW - 280);
        const y = 140 + rnd() * (C.worldH - 280);
        const t = Math.floor(rnd() * 3);
        out.push({
          x: x, y: y, r: 40 + rnd() * 170, t: t,
          c: t === 0 ? 'rgba(88,150,255,0.07)' : t === 1 ? 'rgba(255,61,154,0.06)' : 'rgba(64,255,196,0.05)',
          w: 1 + Math.round(rnd() * 2)
        });
      }
      return out;
    }

    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth, h = window.innerHeight;
      this.dpr = dpr;
      this.vw = w;
      this.vh = h;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      const g = this.ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#04050c');
      g.addColorStop(0.5, '#070a1a');
      g.addColorStop(1, '#0b0518');
      this.bgGrad = g;
      this.vignette = null;
      document.body.classList.toggle('touch', this.input.hasTouch());
    }

    /* ── state transitions ───────────────────────────── */
    startRun() {
      this.reset();
      this.state = 'playing';
      this.audio.resume();
      this.audio.bossMode = false;
      this.audio.startBGM();
      this.ui.hideOverlay();
      this.ui.setHudVisible(true);
      this.ui.refreshMute();
      this.addWeapon('pulse');
      this.spawnT = 1.1;
      this.cam.x = this.player.x;
      this.cam.y = this.player.y;
      this.ui.update();
      this.ui.announce('PHASE 01', '드론 편대 접근');
      this.last = performance.now();
    }

    toTitle() {
      this.audio.stopBGM();
      this.reset();
      this.ui.setHudVisible(false);
      this.ui.showTitle();
    }

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.ui.showPause();
        this.audio.stopBGM();
      } else if (this.state === 'paused') {
        this.resume();
      }
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.ui.hideOverlay();
      this.audio.resume();
      this.audio.startBGM();
      this.last = performance.now();
    }

    toggleMute() {
      const m = this.audio.toggleMute();
      this.ui.refreshMute();
      if (this.state === 'paused') this.ui.showPause();
      return m;
    }

    requestDash() {
      if (this.state === 'playing') this.dashQueued = true;
    }

    /* ── loop ────────────────────────────────────────── */
    frame(ts) {
      const dt = clamp((ts - this.last) / 1000, 0, 0.05);
      this.last = ts;
      if (!this.devPaused) {
        if (this.state === 'playing') this.update(dt);
        else this.updateIdle(dt);
      }
      this.render();
      requestAnimationFrame(this.frame);
    }

    updateIdle(dt) {
      this.shake = Math.max(0, this.shake - dt * 24);
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        e.life -= dt * 0.35;
        if (e.life <= 0) this.effects.splice(i, 1);
      }
    }

    update(dt) {
      this.time += dt;
      this.updatePhase();
      this.updatePlayer(dt);
      this.updateWeapons(dt);
      this.buildGrid();
      this.updateEnemies(dt);
      this.updateBullets(dt);
      this.updateEBullets(dt);
      this.updateGems(dt);
      this.updateFields(dt);
      this.updateEffects(dt);
      this.spawnLogic(dt);
      this.updateCamera(dt);
      this.shake = Math.max(0, this.shake - dt * 24);
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2);

      if (this.endTimer > 0) {
        this.endTimer -= dt;
        if (this.endTimer <= 0) this.win();
      }
      if (this.player.hp <= 0) this.die();
      this.ui.update();
    }

    /* ── phases & waves ──────────────────────────────── */
    updatePhase() {
      while (this.phaseIdx + 1 < NS.PHASES.length && this.time >= NS.PHASES[this.phaseIdx + 1].at) {
        this.phaseIdx++;
        const ph = NS.PHASES[this.phaseIdx];
        this.phase = ph;
        this.spawnT = Math.min(this.spawnT, 0.6);
        if (ph.boss) {
          if (!this.boss) this.spawnBoss(ph.boss);
          this.audio.bossWarn();
          this.ui.announce('WARNING', ph.sub + ' — ' + (NS.BOSSES[ph.boss].name));
        } else {
          this.ui.announce(ph.name, ph.sub);
        }
      }
    }

    pickWeighted(weights) {
      let total = 0;
      for (const k in weights) total += weights[k];
      let r = Math.random() * total;
      for (const k in weights) {
        r -= weights[k];
        if (r <= 0) return k;
      }
      return Object.keys(weights)[0];
    }

    spawnLogic(dt) {
      if (this.enemies.length >= C.enemyCap) return;
      this.spawnT -= dt;
      if (this.spawnT > 0) return;
      const ph = this.phase || NS.PHASES[0];
      const ramp = Math.max(0.55, 1 - this.time / 620);
      this.spawnT = ph.rate * rand(0.8, 1.2) * ramp * (this.boss ? 1.5 : 1);
      if (!ph.w) return;
      const n = randi(ph.batch[0], ph.batch[1]);
      for (let i = 0; i < n; i++) {
        if (this.enemies.length >= C.enemyCap) break;
        const type = this.pickWeighted(ph.w);
        this.spawnEnemy(type);
      }
    }

    spawnPos() {
      const R = Math.hypot(this.vw, this.vh) * 0.5 + 90;
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * TAU;
        const x = clamp(this.player.x + Math.cos(a) * R, 70, C.worldW - 70);
        const y = clamp(this.player.y + Math.sin(a) * R, 70, C.worldH - 70);
        const dx = x - this.player.x, dy = y - this.player.y;
        if (dx * dx + dy * dy > Math.pow(R * 0.75, 2)) return { x: x, y: y };
      }
      const a2 = Math.random() * TAU;
      return {
        x: clamp(this.player.x + Math.cos(a2) * R, 70, C.worldW - 70),
        y: clamp(this.player.y + Math.sin(a2) * R, 70, C.worldH - 70)
      };
    }

    spawnEnemy(type, pos) {
      const d = NS.ENEMIES[type];
      if (!d) return null;
      const p = pos || this.spawnPos();
      const hpScale = 1 + this.time * C.hpScale;
      const dmgScale = 1 + this.time * C.dmgScale;
      const e = {
        kind: type, ai: d.ai, name: d.name,
        x: p.x, y: p.y, vx: 0, vy: 0,
        hp: d.hp * hpScale, maxHp: d.hp * hpScale,
        dmg: d.dmg * dmgScale,
        speed: d.speed * (1 + Math.min(0.35, this.time * 0.0009)),
        r: d.r, xp: d.xp, color: d.color, elite: !!d.elite,
        seed: Math.random() * 10, flash: 0, bladeCd: 0, slow: 0,
        ivx: 0, ivy: 0, fireT: rand(1.4, 3.0), dead: false
      };
      this.enemies.push(e);
      return e;
    }

    spawnEnemyAt(type, x, y) {
      return this.spawnEnemy(type, {
        x: clamp(x, 60, C.worldW - 60),
        y: clamp(y, 60, C.worldH - 60)
      });
    }

    spawnBoss(key) {
      const d = NS.BOSSES[key];
      const a = Math.random() * TAU;
      const dist = Math.min(460, Math.max(this.vw, this.vh) * 0.55);
      const p = {
        x: clamp(this.player.x + Math.cos(a) * dist, 120, C.worldW - 120),
        y: clamp(this.player.y + Math.sin(a) * dist, 120, C.worldH - 120)
      };
      const e = {
        kind: 'boss', bossKey: key, name: d.name,
        x: p.x, y: p.y, vx: 0, vy: 0,
        hp: d.hp, maxHp: d.hp, dmg: d.dmg, speed: d.speed, r: d.r,
        xp: d.xp, color: d.color, elite: false, seed: Math.random() * 10,
        flash: 0, bladeCd: 0, slow: 0, ivx: 0, ivy: 0,
        mode: 'idle', modeT: 1.6, atk: -1, sub: 0, waves: 0,
        spiralA: 0, spiralT: 0.6, summonT: 7, t: 0, dead: false
      };
      this.enemies.push(e);
      this.boss = e;
      this.bossLog.push(d.name);
      this.ui.announce('BOSS', d.name);
      return e;
    }

    /* ── player ──────────────────────────────────────── */
    updatePlayer(dt) {
      const p = this.player, m = this.input.getMove();
      p.dashCd = Math.max(0, p.dashCd - dt);

      if (this.dashQueued) {
        this.dashQueued = false;
        if (p.dashCd <= 0 && p.dashTime <= 0 && this.state === 'playing') this.startDash(m);
      }

      if (p.dashTime > 0) {
        p.dashTime -= dt;
        p.x += p.dashDir.x * C.dashSpeed * dt;
        p.y += p.dashDir.y * C.dashSpeed * dt;
        p.invuln = Math.max(p.invuln, 0.1);
        p.face = Math.atan2(p.dashDir.y, p.dashDir.x);
        if (Math.random() < 0.7) {
          this.effects.push({
            type: 'spark', x: p.x, y: p.y, vx: rand(-40, 40), vy: rand(-40, 40),
            life: 0.3, maxLife: 0.3, color: '#7df9ff', size: rand(2, 4)
          });
        }
      } else if (m.mag > 0.06) {
        const sp = this.stats.moveSpeed * Math.min(1, m.mag);
        p.x += m.x * sp * dt;
        p.y += m.y * sp * dt;
        p.face = Math.atan2(m.y, m.x);
      }

      p.x = clamp(p.x, 22, C.worldW - 22);
      p.y = clamp(p.y, 22, C.worldH - 22);
      p.invuln = Math.max(0, p.invuln - dt);
      p.magnetR = this.stats.magnet;

      p.trail.unshift({ x: p.x, y: p.y });
      if (p.trail.length > 7) p.trail.pop();
    }

    startDash(m) {
      const p = this.player;
      let dx = m.x, dy = m.y;
      if (Math.hypot(dx, dy) < 0.2) { dx = Math.cos(p.face); dy = Math.sin(p.face); }
      const len = Math.hypot(dx, dy) || 1;
      p.dashDir = { x: dx / len, y: dy / len };
      p.dashTime = C.dashTime;
      p.dashCd = p.dashCdMax;
      p.invuln = Math.max(p.invuln, C.dashTime + 0.14);
      this.audio.dash();
      this.shake = Math.max(this.shake, 3);
      this.effects.push({ type: 'ring', x: p.x, y: p.y, r0: 8, r1: 46, life: 0.32, maxLife: 0.32, color: '#7df9ff', w: 4 });
    }

    /* ── weapons ─────────────────────────────────────── */
    addWeapon(id) {
      const d = NS.WEAPONS[id];
      this.weapons.push({ id: id, level: 1, t: 0.25, evo: false, ang: Math.random() * TAU });
    }

    getWeapon(id) {
      for (let i = 0; i < this.weapons.length; i++) if (this.weapons[i].id === id) return this.weapons[i];
      return null;
    }

    updateWeapons(dt) {
      this.bladeViz.length = 0;
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        const d = NS.WEAPONS[w.id];
        const s = w.evo ? d.evo : d.lv[w.level - 1];
        if (w.id === 'blades') {
          this.updateBlades(w, d, s, dt);
          continue;
        }
        w.t -= dt * this.stats.atkSpeed;
        if (w.t > 0) continue;
        if (w.id === 'pulse') this.firePulse(w, s);
        else if (w.id === 'chain') this.fireChain(w, s);
        else if (w.id === 'gravity') this.fireGravity(w, s);
        else if (w.id === 'missile') this.fireMissiles(w, s);
      }
    }

    updateBlades(w, d, s, dt) {
      const p = this.player;
      w.ang += s.spin * dt;
      const len = w.evo ? 34 : 24;
      const color = w.evo ? '#fff04d' : '#c79bff';
      for (let i = 0; i < s.count; i++) {
        const a = w.ang + (i / s.count) * TAU;
        const x = p.x + Math.cos(a) * s.radius;
        const y = p.y + Math.sin(a) * s.radius;
        this.bladeViz.push({ x: x, y: y, a: a + Math.PI / 2, len: len, color: color });
        for (let j = 0; j < this.enemies.length; j++) {
          const e = this.enemies[j];
          if (e.dead || e.bladeCd > 0) continue;
          const rr = e.r + 13;
          const dx = e.x - x, dy = e.y - y;
          if (dx * dx + dy * dy < rr * rr) {
            this.damageEnemy(e, s.dmg * this.stats.dmg, { color: color });
            e.bladeCd = s.hitCd;
          }
        }
      }
    }

    firePulse(w, s) {
      const p = this.player;
      const tgt = nearestIn(this.enemies, p.x, p.y, 1000);
      if (!tgt) { w.t = 0.18; return; }
      // 이동 예측 조준 (투사체 비행 시간만큼 적의 이동을 앞질러 조준)
      const dist = Math.hypot(tgt.x - p.x, tgt.y - p.y);
      const flight = Math.min(1.2, dist / s.speed);
      const leadX = tgt.x + (tgt.vx || 0) * flight;
      const leadY = tgt.y + (tgt.vy || 0) * flight;
      const base = Math.atan2(leadY - p.y, leadX - p.x);
      p.face = base;
      const n = s.count;
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * s.spread;
        this.bullets.push({
          kind: 'pulse', x: p.x + Math.cos(a) * (p.r + 6), y: p.y + Math.sin(a) * (p.r + 6),
          vx: Math.cos(a) * s.speed, vy: Math.sin(a) * s.speed,
          r: w.evo ? 8 : 6.5, dmg: s.dmg * this.stats.dmg,
          pierce: s.pierce, life: 1.5, color: w.evo ? '#9dfcff' : '#4fe9ff', hit: new Set()
        });
      }
      this.audio.shoot();
      this.shake = Math.max(this.shake, 1.2);
      w.t = s.cd;
    }

    fireChain(w, s) {
      const p = this.player;
      const first = nearestIn(this.enemies, p.x, p.y, s.range);
      if (!first) { w.t = 0.22; return; }
      const hit = new Set();
      let src = { x: p.x, y: p.y };
      let dmg = s.dmg * this.stats.dmg;
      const pts = [{ x: p.x, y: p.y }];
      for (let i = 0; i < s.chains; i++) {
        const e = nearestIn(this.enemies, src.x, src.y, s.range, hit);
        if (!e) break;
        hit.add(e);
        pts.push({ x: (src.x + e.x) / 2 + rand(-16, 16), y: (src.y + e.y) / 2 + rand(-16, 16) });
        pts.push({ x: e.x, y: e.y });
        this.damageEnemy(e, dmg, { color: '#ffe066' });
        if (s.slow) e.slow = Math.max(e.slow, 1.1);
        src = e;
        dmg *= 0.88;
      }
      this.effects.push({ type: 'bolt', pts: pts, life: 0.18, maxLife: 0.18 });
      this.audio.shootHeavy();
      w.t = s.cd;
    }

    fireGravity(w, s) {
      const p = this.player;
      this.effects.push({
        type: 'ring', x: p.x, y: p.y, r0: 12, r1: s.radius,
        life: 0.42, maxLife: 0.42, color: w.evo ? '#9dffd0' : '#5cffb1', w: w.evo ? 9 : 6
      });
      this.shake = Math.max(this.shake, w.evo ? 7 : 4);
      this.audio.explode();
      this.damageInRadius(p.x, p.y, s.radius, s.dmg * this.stats.dmg, { color: '#5cffb1', pull: w.evo ? 240 : 160 });
      if (w.evo) {
        this.fields.push({ x: p.x, y: p.y, r: s.radius, life: s.field, maxLife: s.field, tick: 0, dmg: s.dmg * this.stats.dmg * 0.3 });
      }
      w.t = s.cd;
    }

    fireMissiles(w, s) {
      const p = this.player;
      const list = [];
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        list.push({ e: e, d: dx * dx + dy * dy });
      }
      list.sort(function (a, b) { return a.d - b.d; });
      const n = s.count;
      for (let i = 0; i < n; i++) {
        const tgt = list.length ? list[i % list.length].e : null;
        const a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) + rand(-0.5, 0.5) : p.face + rand(-0.4, 0.4);
        this.bullets.push({
          kind: 'missile', x: p.x, y: p.y,
          vx: Math.cos(a) * s.speed * 0.55, vy: Math.sin(a) * s.speed * 0.55,
          r: 5, dmg: s.dmg * this.stats.dmg, pierce: 0, life: 2.6,
          color: '#ff7bd5', target: tgt, speed: s.speed, aoe: s.aoe || 0, hit: new Set()
        });
      }
      this.audio.shoot();
      w.t = s.cd;
    }

    /* ── enemies ─────────────────────────────────────── */
    buildGrid() {
      this.grid.clear();
      const cell = 56;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        const k = (Math.floor(e.x / cell) * 4096) + Math.floor(e.y / cell);
        let arr = this.grid.get(k);
        if (!arr) { arr = []; this.grid.set(k, arr); }
        arr.push(e);
      }
    }

    separate(e) {
      const cell = 56;
      const cx = Math.floor(e.x / cell), cy = Math.floor(e.y / cell);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const arr = this.grid.get(((cx + ox) * 4096) + (cy + oy));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const o = arr[i];
            if (o === e || o.dead) continue;
            const dx = e.x - o.x, dy = e.y - o.y;
            const rr = e.r + o.r;
            const d2 = dx * dx + dy * dy;
            if (d2 > 0.01 && d2 < rr * rr) {
              const d = Math.sqrt(d2);
              const push = (rr - d) * 0.5;
              e.x += (dx / d) * push;
              e.y += (dy / d) * push;
            }
          }
        }
      }
    }

    updateEnemies(dt) {
      const p = this.player;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.dead) { this.enemies.splice(i, 1); continue; }
        e.flash = Math.max(0, e.flash - dt);
        e.bladeCd = Math.max(0, e.bladeCd - dt);
        if (e.slow > 0) e.slow -= dt;
        const slowMul = e.slow > 0 ? 0.55 : 1;

        let dx = p.x - e.x, dy = p.y - e.y;
        let d = Math.hypot(dx, dy) || 1;
        const ux = dx / d, uy = dy / d;

        if (e.kind === 'boss') {
          this.bossAI(e, dt, ux, uy, d);
        } else {
          let vx = ux, vy = uy;
          if (e.ai === 'ranged') {
            const want = 235;
            let mv = d > want + 40 ? 1 : d < want - 70 ? -1 : 0;
            vx = ux * mv - uy * 0.55;
            vy = uy * mv + ux * 0.55;
            e.fireT -= dt;
            if (e.fireT <= 0 && d < 560) { this.enemyShoot(e); e.fireT = rand(2.1, 3.1); }
          } else if (e.ai === 'zigzag') {
            const w = Math.sin(this.time * 5 + e.seed) * 0.9;
            vx = ux - uy * w;
            vy = uy + ux * w;
          }
          const len = Math.hypot(vx, vy) || 1;
          const sp = e.speed * slowMul;
          e.vx = (vx / len) * sp;
          e.vy = (vy / len) * sp;
          e.x += e.vx * dt + e.ivx * dt;
          e.y += e.vy * dt + e.ivy * dt;
        }
        e.ivx *= Math.exp(-5 * dt);
        e.ivy *= Math.exp(-5 * dt);

        if (e.kind !== 'boss') this.separate(e);
        e.x = clamp(e.x, 14, C.worldW - 14);
        e.y = clamp(e.y, 14, C.worldH - 14);

        dx = p.x - e.x; dy = p.y - e.y;
        const rr = e.r + p.r;
        if (dx * dx + dy * dy < rr * rr) this.damagePlayer(e.dmg);
      }
    }

    enemyShoot(e) {
      const p = this.player;
      const base = Math.atan2(p.y - e.y, p.x - e.x);
      for (let i = -1; i <= 1; i++) {
        const a = base + i * 0.16;
        this.ebullets.push({
          x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r,
          vx: Math.cos(a) * 235, vy: Math.sin(a) * 235,
          r: 6, dmg: e.dmg * 0.85, life: 5, color: '#ff4d6d'
        });
      }
      this.audio.tone(320, 0.08, 'square', 0.03, null, 180);
    }

    bossShoot(e, angle, speed, dmg, color) {
      this.ebullets.push({
        x: e.x + Math.cos(angle) * e.r * 0.85,
        y: e.y + Math.sin(angle) * e.r * 0.85,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        r: 7.5, dmg: dmg, life: 7, color: color || '#ff2b6d'
      });
    }

    bossAI(e, dt, ux, uy, d) {
      e.t += dt;
      const enraged = e.hp < e.maxHp * 0.4;
      if (e.bossKey === 'boss1') {
        if (e.mode !== 'lunge') {
          const sp = e.speed * (enraged ? 1.25 : 0.9);
          e.x += ux * sp * dt;
          e.y += uy * sp * dt;
        }
        e.modeT -= dt;
        if (e.mode === 'idle') {
          if (e.modeT <= 0) {
            e.atk = ((e.atk || 0) + 1) % 3;
            if (e.atk === 0) { e.mode = 'ring'; e.modeT = 1.4; e.sub = 0; e.waves = 0; }
            else if (e.atk === 1) { e.mode = 'windup'; e.modeT = 0.75; e.aimX = this.player.x; e.aimY = this.player.y; }
            else { e.mode = 'summon'; e.modeT = 0.45; }
          }
        } else if (e.mode === 'ring') {
          e.sub -= dt;
          if (e.sub <= 0) {
            const n = 14;
            const off = e.t * 0.8;
            for (let i = 0; i < n; i++) this.bossShoot(e, off + (i / n) * TAU, 195, e.dmg * 0.5, '#ff2b6d');
            this.audio.shootHeavy();
            e.sub = 0.36;
            e.waves++;
            if (e.waves >= 3) { e.mode = 'idle'; e.modeT = enraged ? 0.9 : 1.5; }
          }
        } else if (e.mode === 'windup') {
          e.aimX = this.player.x;
          e.aimY = this.player.y;
          if (e.modeT <= 0) {
            e.mode = 'lunge';
            e.modeT = 0.45;
            const a = Math.atan2(e.aimY - e.y, e.aimX - e.x);
            e.lvx = Math.cos(a) * 580;
            e.lvy = Math.sin(a) * 580;
            this.audio.dash();
          }
        } else if (e.mode === 'lunge') {
          e.x += e.lvx * dt;
          e.y += e.lvy * dt;
          if (Math.random() < 0.6) this.spawnParticles(e.x, e.y, '#ff3860', 2);
          if (e.modeT <= 0) { e.mode = 'idle'; e.modeT = enraged ? 0.8 : 1.2; }
        } else if (e.mode === 'summon') {
          if (e.modeT <= 0) {
            for (let i = 0; i < 4; i++) this.spawnEnemyAt('drone', e.x + rand(-100, 100), e.y + rand(-100, 100));
            for (let i = 0; i < 2; i++) this.spawnEnemyAt('rusher', e.x + rand(-100, 100), e.y + rand(-100, 100));
            e.mode = 'idle';
            e.modeT = 1.6;
          }
        }
      } else {
        // 오메가 코어 — 거리가 벌어지면 가속해 파고든다
        let sp = e.speed * (enraged ? 1.4 : 1);
        if (d > 420) sp *= Math.min(2.8, 1 + (d - 420) / 240);
        e.x += ux * sp * dt;
        e.y += uy * sp * dt;
        e.spiralT -= dt;
        if (e.spiralT <= 0) {
          const base = e.spiralA;
          for (let k = 0; k < 2; k++) this.bossShoot(e, base + (k * TAU) / 2, 175, e.dmg * 0.4, '#ff00c8');
          e.spiralA += 0.27;
          e.spiralT = enraged ? 0.12 : 0.19;
        }
        e.modeT -= dt;
        if (e.modeT <= 0) {
          e.modeT = enraged ? 3.2 : 4.8;
          const n = 22;
          for (let i = 0; i < n; i++) this.bossShoot(e, (i / n) * TAU + Math.random() * 0.2, 225, e.dmg * 0.5, '#ff4dcf');
          this.audio.shootHeavy();
          this.shake = Math.max(this.shake, 4);
        }
        e.summonT -= dt;
        if (e.summonT <= 0) {
          e.summonT = 9;
          for (let i = 0; i < 5; i++) this.spawnEnemyAt('rusher', e.x + rand(-130, 130), e.y + rand(-130, 130));
        }
      }
      e.x = clamp(e.x, 70, C.worldW - 70);
      e.y = clamp(e.y, 70, C.worldH - 70);
    }

    /* ── damage ──────────────────────────────────────── */
    damageEnemy(e, dmg, opts) {
      if (e.dead) return;
      opts = opts || {};
      const crit = Math.random() < this.stats.crit;
      const d = dmg * (crit ? 2 : 1);
      e.hp -= d;
      e.flash = 0.1;
      this.addPopup(e.x + rand(-8, 8), e.y - e.r - 6,
        (crit ? '✦' : '') + Math.round(d), crit ? '#ffe066' : (opts.color || '#ffffff'), crit);
      if (Math.random() < 0.3) this.audio.hit();
      if (e.hp <= 0) this.killEnemy(e);
    }

    damageInRadius(x, y, radius, dmg, opts) {
      opts = opts || {};
      const r2 = radius * radius;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead) continue;
        const dx = e.x - x, dy = e.y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r2) {
          this.damageEnemy(e, dmg, opts);
          if (opts.pull && e.kind !== 'boss') {
            const d = Math.sqrt(d2) || 1;
            e.ivx -= (dx / d) * opts.pull;
            e.ivy -= (dy / d) * opts.pull;
          }
        }
      }
    }

    explodeAt(x, y, radius, dmg) {
      this.effects.push({ type: 'shock', x: x, y: y, r: radius, life: 0.3, maxLife: 0.3, color: '#ff9ad5' });
      this.effects.push({ type: 'ring', x: x, y: y, r0: 4, r1: radius, life: 0.3, maxLife: 0.3, color: '#ff9ad5', w: 5 });
      this.damageInRadius(x, y, radius, dmg, { color: '#ff9ad5' });
      this.spawnParticles(x, y, '#ffbfe6', 8);
      this.audio.explode();
      this.shake = Math.max(this.shake, 4);
    }

    killEnemy(e) {
      if (e.dead) return;
      e.dead = true;
      if (e.kind === 'boss') {
        this.onBossDeath(e);
        return;
      }
      this.kills++;
      this.spawnParticles(e.x, e.y, e.color, e.elite ? 12 : 5);
      this.effects.push({ type: 'shock', x: e.x, y: e.y, r: e.r * 2.2, life: 0.26, maxLife: 0.26, color: e.color });
      if (e.elite) this.audio.explode();
      if (e.kind === 'tank' && Math.random() < 0.16) {
        this.gems.push({ x: e.x, y: e.y, heal: 25, v: 0, r: 7, seed: Math.random() * 10, big: false, age: 0 });
      }
      this.dropXp(e.x, e.y, e.xp);
    }

    onBossDeath(e) {
      this.kills++;
      this.boss = null;
      this.audio.bossDown();
      this.audio.bossMode = false;
      this.audio.bigExplode();
      this.shake = 22;
      this.effects.push({ type: 'shock', x: e.x, y: e.y, r: 320, life: 0.7, maxLife: 0.7, color: e.color });
      this.effects.push({ type: 'ring', x: e.x, y: e.y, r0: 10, r1: 520, life: 0.8, maxLife: 0.8, color: e.color, w: 10 });
      this.spawnParticles(e.x, e.y, e.color, 60);
      this.ebullets.length = 0;
      this.dropXp(e.x, e.y, e.xp);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
      this.addPopup(this.player.x, this.player.y - 34, '+30', '#7dffc4', true);
      if (e.bossKey === 'boss2') {
        this.endTimer = 1.7;
        this.ui.announce('SYSTEM PURGED', '오메가 코어 침묵');
      } else {
        this.ui.announce('GUARDIAN DOWN', '다음 웨이브까지 버텨라');
      }
    }

    damagePlayer(dmg) {
      const p = this.player;
      if (this.godMode) return;
      if (p.invuln > 0 || p.dashTime > 0 || this.state !== 'playing') return;
      const d = Math.max(1, dmg - this.stats.armor);
      p.hp -= d;
      p.invuln = C.invulnTime;
      this.shake = 11;
      this.hurtFlash = 0.7;
      this.audio.hurt();
      this.addPopup(p.x, p.y - 26, '-' + Math.round(d), '#ff5c7a', true);
      this.spawnParticles(p.x, p.y, '#ff5c7a', 10);
      // 피격 시 주변 적을 밀쳐내 포위에서 탈출할 틈을 준다
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (e.dead || e.kind === 'boss') continue;
        const dx = e.x - p.x, dy = e.y - p.y;
        const dd = Math.hypot(dx, dy);
        if (dd < 150 && dd > 0.1) {
          e.ivx += (dx / dd) * 320;
          e.ivy += (dy / dd) * 320;
        }
      }
      this.effects.push({ type: 'ring', x: p.x, y: p.y, r0: 12, r1: 150, life: 0.3, maxLife: 0.3, color: '#ff5c7a', w: 6 });
      if (p.hp <= 0) this.die();
    }

    die() {
      if (this.state !== 'playing') return;
      this.player.hp = 0;
      this.state = 'dead';
      this.audio.stopBGM();
      this.audio.gameover();
      this.saveBest();
      this.ui.showResult(false);
    }

    win() {
      if (this.state !== 'playing') return;
      this.state = 'victory';
      this.audio.stopBGM();
      this.audio.victory();
      this.saveBest();
      this.ui.showResult(true);
    }

    /* ── projectiles ─────────────────────────────────── */
    updateBullets(dt) {
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (b.kind === 'missile') this.steerMissile(b, dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        let gone = b.life <= 0 || b.x < -60 || b.x > C.worldW + 60 || b.y < -60 || b.y > C.worldH + 60;

        if (!gone) {
          for (let j = 0; j < this.enemies.length; j++) {
            const e = this.enemies[j];
            if (e.dead || b.hit.has(e)) continue;
            const rr = e.r + b.r;
            const dx = e.x - b.x, dy = e.y - b.y;
            if (dx * dx + dy * dy < rr * rr) {
              b.hit.add(e);
              this.damageEnemy(e, b.dmg, { color: b.color });
              if (b.aoe) this.explodeAt(b.x, b.y, b.aoe, b.dmg * 0.7);
              this.spawnParticles(b.x, b.y, b.color, 4);
              if (b.pierce > 0) { b.pierce--; }
              else { gone = true; }
              break;
            }
          }
        }
        if (gone) this.bullets.splice(i, 1);
      }
    }

    steerMissile(b, dt) {
      let tgt = b.target;
      if (!tgt || tgt.dead) {
        tgt = nearestIn(this.enemies, b.x, b.y, 620);
        b.target = tgt;
      }
      if (!tgt) return;
      const ang = Math.atan2(tgt.y - b.y, tgt.x - b.x);
      const cur = Math.atan2(b.vy, b.vx);
      let diff = ang - cur;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      const step = Math.min(Math.abs(diff), 8 * dt) * Math.sign(diff);
      const na = cur + step;
      const sp = Math.min(b.speed, Math.hypot(b.vx, b.vy) + 900 * dt);
      b.vx = Math.cos(na) * sp;
      b.vy = Math.sin(na) * sp;
      if (Math.random() < 0.45) {
        this.effects.push({
          type: 'spark', x: b.x, y: b.y, vx: rand(-20, 20), vy: rand(-20, 20),
          life: 0.25, maxLife: 0.25, color: '#ff9ad5', size: 2.5
        });
      }
    }

    updateEBullets(dt) {
      const p = this.player;
      for (let i = this.ebullets.length - 1; i >= 0; i--) {
        const b = this.ebullets[i];
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt;
        let gone = b.life <= 0 || b.x < -60 || b.x > C.worldW + 60 || b.y < -60 || b.y > C.worldH + 60;
        if (!gone) {
          const rr = p.r + b.r - 2;
          const dx = p.x - b.x, dy = p.y - b.y;
          if (dx * dx + dy * dy < rr * rr) {
            this.damagePlayer(b.dmg);
            gone = true;
          }
        }
        if (gone) this.ebullets.splice(i, 1);
      }
    }

    /* ── pickups ─────────────────────────────────────── */
    dropXp(x, y, total) {
      const n = Math.min(6, Math.max(1, Math.round(total)));
      const val = total / n;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const r = n > 1 ? rand(6, 26) : 0;
        this.gems.push({
          x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
          v: val, r: total >= 5 ? 7 : 4.5, seed: Math.random() * 10,
          big: total >= 5, age: 0
        });
      }
    }

    updateGems(dt) {
      const p = this.player;
      for (let i = this.gems.length - 1; i >= 0; i--) {
        const g = this.gems[i];
        g.age = (g.age || 0) + dt;
        const dx = p.x - g.x, dy = p.y - g.y;
        const d2 = dx * dx + dy * dy;
        const pr = p.magnetR;
        if (d2 < pr * pr) {
          const d = Math.sqrt(d2) || 1;
          const sp = 240 + (pr - d) * 3.4;
          g.x += (dx / d) * sp * dt;
          g.y += (dy / d) * sp * dt;
        } else if (g.age > 7) {
          // 오래된 젬은 놓치지 않도록 천천히 플레이어 쪽으로 흘러온다
          const d = Math.sqrt(d2) || 1;
          const sp = 60 + Math.min(120, (g.age - 7) * 12);
          g.x += (dx / d) * sp * dt;
          g.y += (dy / d) * sp * dt;
        }
        if (d2 < C.pickupR * C.pickupR) {
          if (g.heal) {
            const p2 = this.player;
            p2.hp = Math.min(p2.maxHp, p2.hp + g.heal);
            this.addPopup(p2.x, p2.y - 30, '+' + g.heal, '#7dffc4', true);
            this.audio.levelup();
          } else {
            this.gainXp(g.v);
          }
          this.audio.pickup();
          this.gems.splice(i, 1);
        }
      }
    }

    gainXp(v) {
      this.xp += v * this.stats.xp;
      let leveled = false;
      while (this.xp >= this.xpNext) {
        this.xp -= this.xpNext;
        this.level++;
        this.xpNext = Math.round(this.xpNext * 1.15 + 3);
        this.pendingLevels++;
        leveled = true;
      }
      if (leveled) {
        this.audio.levelup();
        this.effects.push({ type: 'ring', x: this.player.x, y: this.player.y, r0: 10, r1: 120, life: 0.5, maxLife: 0.5, color: '#ffe066', w: 5 });
        this.openLevelUp();
      }
    }

    /* ── level up cards ──────────────────────────────── */
    openLevelUp() {
      if (this.state !== 'playing') return;
      this.state = 'levelup';
      this.ui.showLevelUp(this.rollCards());
    }

    rollCards() {
      const pool = [];
      for (let i = 0; i < this.weapons.length; i++) {
        const w = this.weapons[i];
        const d = NS.WEAPONS[w.id];
        if (!w.evo && w.level >= d.max) pool.push({ type: 'evo', weapon: w.id, weight: 8 });
        else if (!w.evo) pool.push({ type: 'up', weapon: w.id, level: w.level, weight: 5 });
      }
      if (this.weapons.length < C.maxWeapons) {
        for (let i = 0; i < NS.WEAPON_ORDER.length; i++) {
          const id = NS.WEAPON_ORDER[i];
          if (!this.getWeapon(id)) pool.push({ type: 'new', weapon: id, weight: 4 });
        }
      }
      for (const id in NS.PASSIVES) {
        const d = NS.PASSIVES[id];
        const lv = this.passives[id] || 0;
        if (lv < d.max) pool.push({ type: 'passive', passive: id, weight: 3 });
      }

      const picked = [];
      const copy = pool.slice();
      while (picked.length < 3 && copy.length) {
        let total = 0;
        for (let i = 0; i < copy.length; i++) total += copy[i].weight;
        let r = Math.random() * total;
        let idx = copy.length - 1;
        for (let i = 0; i < copy.length; i++) { r -= copy[i].weight; if (r <= 0) { idx = i; break; } }
        picked.push(copy.splice(idx, 1)[0]);
      }
      while (picked.length < 3) picked.push({ type: 'heal', weight: 1 });

      const self = this;
      return picked.map(function (c) { return self.cardFrom(c); });
    }

    weaponSummary(id, level) {
      const d = NS.WEAPONS[id];
      const s = d.lv[Math.min(d.lv.length - 1, level - 1)];
      if (id === 'pulse') return '피해 ' + s.dmg + ' · ' + s.count + '발 · ' + s.cd.toFixed(2) + 's';
      if (id === 'blades') return '피해 ' + s.dmg + ' · 칼날 ' + s.count + '개';
      if (id === 'chain') return '피해 ' + s.dmg + ' · ' + s.chains + '연쇄';
      if (id === 'gravity') return '피해 ' + s.dmg + ' · 범위 ' + s.radius;
      if (id === 'missile') return '피해 ' + s.dmg + ' · ' + s.count + '발';
      return '';
    }

    cardFrom(c) {
      if (c.type === 'new') {
        const d = NS.WEAPONS[c.weapon];
        return {
          type: 'new', weapon: c.weapon, name: d.name, desc: d.desc,
          icon: d.icon, color: d.color, max: d.max
        };
      }
      if (c.type === 'up') {
        const d = NS.WEAPONS[c.weapon];
        return {
          type: 'up', weapon: c.weapon, from: c.level, max: d.max,
          name: d.name + ' 강화',
          desc: '다음 단계 → ' + this.weaponSummary(c.weapon, c.level + 1),
          icon: d.icon, color: d.color
        };
      }
      if (c.type === 'evo') {
        const d = NS.WEAPONS[c.weapon];
        return {
          type: 'evo', weapon: c.weapon, from: d.max, max: d.max,
          name: d.evo.name, desc: d.evo.desc,
          icon: d.evo.icon, color: '#fff04d'
        };
      }
      if (c.type === 'passive') {
        const d = NS.PASSIVES[c.passive];
        return {
          type: 'passive', passive: c.passive, from: c.level || 0, max: d.max,
          name: d.name, desc: d.desc, icon: d.icon, color: d.color
        };
      }
      return { type: 'heal', name: '긴급 수리', desc: '체력 +40 즉시 회복', icon: '✚', color: '#ff5c7a', from: 0, max: 0 };
    }

    applyCard(c) {
      if (!c) return;
      const p = this.player;
      if (c.type === 'new') {
        this.addWeapon(c.weapon);
      } else if (c.type === 'up') {
        const w = this.getWeapon(c.weapon);
        if (w) { w.level = Math.min(NS.WEAPONS[w.id].max, w.level + 1); w.t = Math.min(w.t, 0.12); }
      } else if (c.type === 'evo') {
        const w = this.getWeapon(c.weapon);
        if (w) { w.evo = true; w.t = Math.min(w.t, 0.12); }
      } else if (c.type === 'passive') {
        const id = c.passive;
        this.passives[id] = (this.passives[id] || 0) + 1;
        if (id === 'vit') { p.maxHp += 15; p.hp = Math.min(p.maxHp, p.hp + 15); }
        this.recomputeStats();
      } else if (c.type === 'heal') {
        p.hp = Math.min(p.maxHp, p.hp + 40);
      }
      this.audio.uiClick();
      this.pendingLevels = Math.max(0, this.pendingLevels - 1);
      if (this.pendingLevels > 0) {
        this.ui.showLevelUp(this.rollCards());
      } else {
        this.state = 'playing';
        this.ui.hideOverlay();
        this.last = performance.now();
      }
      this.ui.update();
    }

    recomputeStats() {
      const pv = this.passives;
      this.stats.dmg = 1 + 0.12 * (pv.power || 0);
      this.stats.atkSpeed = 1 + 0.10 * (pv.haste || 0);
      this.stats.moveSpeed = C.playerSpeed * (1 + 0.08 * (pv.move || 0));
      this.stats.magnet = C.magnetR * (1 + 0.30 * (pv.magnet || 0));
      this.stats.armor = 1.5 * (pv.armor || 0);
      this.stats.crit = 0.08 * (pv.crit || 0);
      this.stats.xp = 1 + 0.15 * (pv.xp || 0);
      this.player.magnetR = this.stats.magnet;
      this.player.dashCdMax = C.dashCd * (1 - 0.12 * (pv.dash || 0));
    }

    /* ── fx ──────────────────────────────────────────── */
    addPopup(x, y, text, color, big) {
      this.popups.push({ x: x, y: y, text: String(text), color: color || '#fff', big: !!big, life: 0.75, maxLife: 0.75 });
      if (this.popups.length > 70) this.popups.shift();
    }

    spawnParticles(x, y, color, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU;
        const sp = rand(30, 190);
        this.effects.push({
          type: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: rand(0.25, 0.65), maxLife: 0.65, color: color, size: rand(2, 4.5)
        });
      }
    }

    updateEffects(dt) {
      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        e.life -= dt;
        if (e.type === 'spark') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.vx *= 0.96;
          e.vy *= 0.96;
        }
        if (e.life <= 0) this.effects.splice(i, 1);
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.life -= dt;
        p.y -= 46 * dt;
        if (p.life <= 0) this.popups.splice(i, 1);
      }
    }

    updateFields(dt) {
      for (let i = this.fields.length - 1; i >= 0; i--) {
        const f = this.fields[i];
        f.life -= dt;
        f.tick -= dt;
        if (f.tick <= 0) {
          f.tick = 0.25;
          this.damageInRadius(f.x, f.y, f.r, f.dmg, { color: '#9dffd0', pull: 90 });
        }
        if (f.life <= 0) this.fields.splice(i, 1);
      }
    }

    updateCamera(dt) {
      const k = 1 - Math.pow(0.0001, dt);
      this.cam.x = lerp(this.cam.x, this.player.x, k);
      this.cam.y = lerp(this.cam.y, this.player.y, k);
      const hw = this.vw / 2, hh = this.vh / 2;
      this.cam.x = C.worldW <= this.vw ? C.worldW / 2 : clamp(this.cam.x, hw, C.worldW - hw);
      this.cam.y = C.worldH <= this.vh ? C.worldH / 2 : clamp(this.cam.y, hh, C.worldH - hh);
    }

    /* ── render ──────────────────────────────────────── */
    render() {
      const ctx = this.ctx;
      const vw = this.vw, vh = this.vh;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = this.bgGrad || '#05060f';
      ctx.fillRect(0, 0, vw, vh);

      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;
      ctx.save();
      ctx.translate(Math.round(-this.cam.x + vw / 2 + sx), Math.round(-this.cam.y + vh / 2 + sy));

      NS.Render.world(ctx, this, vw, vh);
      NS.Render.fields(ctx, this);
      NS.Render.gems(ctx, this);
      NS.Render.telegraphs(ctx, this);
      NS.Render.enemies(ctx, this);
      NS.Render.blades(ctx, this);
      NS.Render.player(ctx, this);
      NS.Render.bullets(ctx, this);
      NS.Render.enemyBullets(ctx, this);
      NS.Render.effects(ctx, this);
      NS.Render.popups(ctx, this);
      ctx.restore();

      NS.Render.vignette(ctx, this, vw, vh);

      if (this.hurtFlash > 0) {
        ctx.fillStyle = 'rgba(255,40,80,' + (this.hurtFlash * 0.28).toFixed(3) + ')';
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    /* ── dev hooks (used by the automated verifier) ──── */
  }

  NS.Game = Game;

  function boot() {
    try {
      const game = new Game();
      NS.dev = {
        game: game,
        manual: function (on) { game.devPaused = !!on; },
        move: function (x, y) { game.input.override = { x: x, y: y }; },
        clearMove: function () { game.input.override = null; },
        step: function (seconds, auto) {
          const n = Math.max(0, Math.round(seconds * 60));
          for (let i = 0; i < n; i++) {
            if (auto) autoMove(game);
            if (game.state === 'levelup') {
              const cards = game.ui.cards || [];
              let idx = 0;
              const order = ['evo', 'up', 'new', 'passive', 'heal'];
              for (let k = 0; k < order.length; k++) {
                const found = cards.findIndex(function (c) { return c.type === order[k]; });
                if (found >= 0) { idx = found; break; }
              }
              game.ui.pickCard(idx);
            }
            else if (game.state === 'playing') game.update(1 / 60);
            else break;
          }
          return { state: game.state, time: game.time, kills: game.kills, level: game.level, hp: game.player.hp, enemies: game.enemies.length, weapons: game.weapons.length };
        },
        summary: function () {
          return {
            state: game.state, time: game.time, kills: game.kills, level: game.level,
            hp: Math.round(game.player.hp), enemies: game.enemies.length,
            weapons: game.weapons.map(function (w) { return w.id + ':' + w.level + (w.evo ? ':evo' : ''); }),
            boss: game.boss ? { name: game.boss.name, hp: Math.round(game.boss.hp) } : null,
            bossLog: game.bossLog.slice(),
            effects: game.effects.length, popups: game.popups.length, gems: game.gems.length
          };
        }
      };

      function autoMove(g) {
        const p = g.player;
        let nearest = null, nd = 1e9;
        for (let i = 0; i < g.enemies.length; i++) {
          const e = g.enemies[i];
          if (e.dead) continue;
          const dx = e.x - p.x, dy = e.y - p.y;
          const d = dx * dx + dy * dy;
          if (d < nd) { nd = d; nearest = e; }
        }
        let vx = Math.cos(g.time * 0.7), vy = Math.sin(g.time * 0.9);
        if (nearest && nd < 300 * 300) {
          const d = Math.sqrt(nd) || 1;
          const ax = (p.x - nearest.x) / d, ay = (p.y - nearest.y) / d;
          // 도망 + 회전(카이팅)
          vx = ax * 0.75 - ay * 0.66;
          vy = ay * 0.75 + ax * 0.66;
          if (nd < 95 * 95 && p.dashCd <= 0) game.requestDash();
        } else if (g.gems.length) {
          let best = null, bd = 1e9;
          for (let i = 0; i < g.gems.length; i++) {
            const gm = g.gems[i];
            const d = (gm.x - p.x) * (gm.x - p.x) + (gm.y - p.y) * (gm.y - p.y);
            if (d < bd) { bd = d; best = gm; }
          }
          if (best) { vx = best.x - p.x; vy = best.y - p.y; }
        }
        const len = Math.hypot(vx, vy) || 1;
        g.input.override = { x: vx / len, y: vy / len };
      }
    } catch (err) {
      if (window.console && console.error) console.error('[OVERCLOCK] boot failed', err);
      const el = document.getElementById('overlay');
      if (el) {
        el.className = 'overlay show';
        el.innerHTML = '<div class="screen pause"><div class="pt">ERROR</div><p class="tag">게임 초기화 실패</p></div>';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
