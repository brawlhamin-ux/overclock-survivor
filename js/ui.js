/* OVERCLOCK SURVIVOR — HUD & overlay UI */
(function () {
  'use strict';
  const NS = (window.NS = window.NS || {});

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function fmt(sec) {
    const s = Math.max(0, Math.floor(sec));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  class UI {
    constructor(game) {
      this.game = game;
      this.overlay = document.getElementById('overlay');
      this.hud = document.getElementById('hud');
      this.el = {
        lv: document.getElementById('hudLv'),
        hp: document.getElementById('hudHp'),
        hpText: document.getElementById('hudHpText'),
        time: document.getElementById('hudTime'),
        kills: document.getElementById('hudKills'),
        xp: document.getElementById('hudXp'),
        xpText: document.getElementById('hudXpText'),
        weapons: document.getElementById('hudWeapons'),
        bossbar: document.getElementById('bossbar'),
        bossName: document.getElementById('bossName'),
        bossFill: document.getElementById('bossFill'),
        dashBtn: document.getElementById('dashBtn'),
        dashRing: document.getElementById('dashRing'),
        dashState: document.getElementById('dashState'),
        mute: document.getElementById('btnMute'),
        pause: document.getElementById('btnPause'),
        banner: document.getElementById('banner')
      };
      this.cards = [];
      this._wpnSig = '';
      this._last = {};
      this.bannerTimer = null;
      this.bind();
    }

    bind() {
      const self = this;
      this.overlay.addEventListener('click', function (ev) {
        const t = ev.target.closest('[data-act]');
        if (!t) return;
        const act = t.getAttribute('data-act');
        const i = t.getAttribute('data-i');
        const g = self.game;
        if (act === 'start' || act === 'restart') { g.startRun(); }
        else if (act === 'resume') { g.resume(); }
        else if (act === 'pause') { g.togglePause(); }
        else if (act === 'mute') { g.toggleMute(); self.refreshMute(); }
        else if (act === 'card') { self.pickCard(parseInt(i, 10)); }
        else if (act === 'title') { g.toTitle(); }
      });
      if (this.el.pause) this.el.pause.addEventListener('click', function (e) { e.preventDefault(); self.game.togglePause(); });
      if (this.el.mute) this.el.mute.addEventListener('click', function (e) { e.preventDefault(); self.game.toggleMute(); self.refreshMute(); });
    }

    refreshMute() {
      const muted = this.game.audio.muted;
      if (this.el.mute) this.el.mute.classList.toggle('off', muted);
    }

    setHudVisible(v) {
      this.hud.classList.toggle('hidden', !v);
    }

    update() {
      const g = this.game;
      const p = g.player;
      const L = this._last;

      const hpPct = Math.max(0, p.hp / p.maxHp) * 100;
      if (L.hp !== hpPct) {
        this.el.hp.style.width = hpPct.toFixed(1) + '%';
        this.el.hp.style.background = hpPct > 55 ? 'linear-gradient(90deg,#2ef2ff,#7dffc4)'
          : hpPct > 28 ? 'linear-gradient(90deg,#ffd166,#ff9f43)'
          : 'linear-gradient(90deg,#ff3860,#ff7b9c)';
        L.hp = hpPct;
      }
      const hpTxt = Math.ceil(Math.max(0, p.hp)) + ' / ' + Math.round(p.maxHp);
      if (L.hpTxt !== hpTxt) { this.el.hpText.textContent = hpTxt; L.hpTxt = hpTxt; }

      const low = hpPct < 30;
      if (L.low !== low) { document.body.classList.toggle('lowhp', low); L.low = low; }
      if (L.lv !== g.level) { this.el.lv.textContent = g.level; L.lv = g.level; }
      if (L.time !== g.time) { this.el.time.textContent = fmt(g.time); L.time = g.time; }
      if (L.kills !== g.kills) { this.el.kills.textContent = g.kills; L.kills = g.kills; }

      const xpPct = Math.max(0, Math.min(100, (g.xp / g.xpNext) * 100));
      this.el.xp.style.width = xpPct.toFixed(1) + '%';
      const xpTxt = 'LV ' + g.level + ' · ' + Math.floor(g.xp) + ' / ' + g.xpNext;
      if (L.xpTxt !== xpTxt) { this.el.xpText.textContent = xpTxt; L.xpTxt = xpTxt; }

      // weapons
      const sig = g.weapons.map(function (w) { return w.id + w.level + (w.evo ? 'e' : ''); }).join('|');
      if (sig !== this._wpnSig) {
        this._wpnSig = sig;
        let html = '';
        for (let i = 0; i < g.weapons.length; i++) {
          const w = g.weapons[i];
          const d = NS.WEAPONS[w.id];
          const icon = w.evo ? d.evo.icon : d.icon;
          const color = w.evo ? '#fff04d' : d.color;
          let pips = '';
          for (let k = 0; k < d.max; k++) pips += '<i class="' + (k < w.level ? 'on' : '') + '"></i>';
          html += '<div class="wpn' + (w.evo ? ' evo' : '') + '" style="--c:' + color + '">' +
            '<span class="wi">' + icon + '</span>' +
            '<span class="wn">' + esc(w.evo ? d.evo.name : d.name) + '</span>' +
            '<span class="pips">' + pips + '</span></div>';
        }
        this.el.weapons.innerHTML = html;
      }

      // dash
      const cd = p.dashCd;
      const maxCd = p.dashCdMax;
      const ready = cd <= 0;
      const pct = ready ? 100 : Math.max(0, Math.min(100, (1 - cd / maxCd) * 100));
      if (L.dashPct !== pct || L.dashReady !== ready) {
        this.el.dashRing.style.background =
          'conic-gradient(from -90deg, ' + (ready ? 'rgba(46,242,255,0.95)' : 'rgba(255,56,96,0.85)') + ' ' + pct + '%, rgba(255,255,255,0.07) 0)';
        this.el.dashBtn.classList.toggle('ready', ready);
        this.el.dashState.textContent = ready ? 'READY' : cd.toFixed(1);
        L.dashPct = pct; L.dashReady = ready;
      }

      // boss bar
      const boss = g.boss;
      if (boss && !boss.dead) {
        this.el.bossbar.classList.remove('hidden');
        const bp = Math.max(0, boss.hp / boss.maxHp) * 100;
        this.el.bossFill.style.width = bp.toFixed(1) + '%';
        if (L.bossName !== boss.name) { this.el.bossName.textContent = boss.name; L.bossName = boss.name; }
      } else if (!this.el.bossbar.classList.contains('hidden')) {
        this.el.bossbar.classList.add('hidden');
      }
    }

    announce(title, sub) {
      const b = this.el.banner;
      if (!b) return;
      b.innerHTML = '<b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '');
      b.classList.remove('show');
      void b.offsetWidth;
      b.classList.add('show');
      clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(function () { b.classList.remove('show'); }, 2200);
    }

    hideOverlay() {
      this.overlay.className = 'overlay hidden';
      this.overlay.innerHTML = '';
      this.cards = [];
    }

    showTitle() {
      const g = this.game;
      const best = g.best;
      const bestTxt = best && best.time
        ? '최고 기록 · ' + fmt(best.time) + ' 생존 · ' + best.kills + ' 킬 · LV ' + best.level
        : '아직 기록이 없습니다 — 첫 런을 시작하세요';
      this.overlay.className = 'overlay show';
      this.overlay.innerHTML =
        '<div class="screen title">' +
        '<div class="logo"><span class="l1">OVERCLOCK</span><span class="l2">SURVIVOR</span></div>' +
        '<p class="tag">네온 도시의 회로가 타오른다. 버텨라.</p>' +
        '<button class="cta" data-act="start">SYSTEM START</button>' +
        '<div class="keys">' +
        '<span><b>이동</b> WASD / 방향키 · 모바일 화면 드래그</span>' +
        '<span><b>대시</b> SPACE / 우측 DASH 버튼</span>' +
        '<span><b>일시정지</b> ESC · P &nbsp; <b>음소거</b> M</span>' +
        '</div>' +
        '<div class="best">' + esc(bestTxt) + '</div>' +
        '<div class="ver">v1.0 · 무기 5종 + 오버클럭 진화 5종 · 보스 2종</div>' +
        '</div>';
    }

    showLevelUp(cards) {
      this.cards = cards;
      const g = this.game;
      let html = '<div class="screen levelup">' +
        '<div class="lu-head"><span class="lu-t">LEVEL UP</span><b>LV ' + g.level + '</b></div>' +
        '<div class="cards">';
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        let kindTxt = 'PASSIVE';
        if (c.type === 'new') kindTxt = 'NEW WEAPON';
        else if (c.type === 'up') kindTxt = 'WEAPON UPGRADE';
        else if (c.type === 'evo') kindTxt = 'OVERCLOCK';
        else if (c.type === 'heal') kindTxt = 'REPAIR';
        let foot = '';
        if (c.type === 'new') foot = 'NEW · LV 1';
        else if (c.type === 'up') foot = 'LV ' + c.from + ' → ' + (c.from + 1) + ' / ' + c.max;
        else if (c.type === 'evo') foot = 'MAX → 오버클럭';
        else if (c.type === 'passive') foot = 'LV ' + c.from + ' → ' + (c.from + 1) + ' / ' + c.max;
        else foot = '즉시 적용';
        html += '<button class="card' + (c.type === 'evo' ? ' evo' : '') + '" data-act="card" data-i="' + i + '" style="--c:' + c.color + '">' +
          '<span class="ci">' + c.icon + '</span>' +
          '<span class="ck">' + kindTxt + '</span>' +
          '<span class="cn">' + esc(c.name) + '</span>' +
          '<span class="cd">' + esc(c.desc) + '</span>' +
          '<span class="cf">' + esc(foot) + '</span>' +
          '<span class="num">' + (i + 1) + '</span>' +
          '</button>';
      }
      html += '</div><div class="hint">카드를 터치하거나 <b>1 · 2 · 3</b> 키</div></div>';
      this.overlay.className = 'overlay show levelup-on';
      this.overlay.innerHTML = html;
    }

    pickCard(i) {
      if (this.game.state !== 'levelup') return;
      const c = this.cards[i];
      if (!c) return;
      this.game.applyCard(c);
    }

    showPause() {
      this.overlay.className = 'overlay show';
      this.overlay.innerHTML =
        '<div class="screen pause">' +
        '<div class="pt">PAUSED</div>' +
        '<div class="pstat"><span>생존 <b>' + fmt(this.game.time) + '</b></span><span>킬 <b>' + this.game.kills + '</b></span><span>LV <b>' + this.game.level + '</b></span></div>' +
        '<div class="pbtns">' +
        '<button class="cta" data-act="resume">RESUME</button>' +
        '<button class="ghost" data-act="restart">RESTART</button>' +
        '<button class="ghost" data-act="mute">' + (this.game.audio.muted ? 'SOUND ON' : 'MUTE') + '</button>' +
        '</div>' +
        '<div class="keys"><span><b>이동</b> WASD / 방향키</span><span><b>대시</b> SPACE</span><span><b>재개</b> ESC · P</span></div>' +
        '</div>';
    }

    showResult(victory) {
      const g = this.game;
      const t = g.time;
      const best = g.best || { time: 0, kills: 0, level: 1 };
      const isBest = t > (best.time || 0);
      const title = victory ? 'SYSTEM PURGED' : 'SYSTEM FAILURE';
      const sub = victory ? '오메가 코어가 침묵했다. 네온 도시는 아직 살아있다.' : '회로가 타버렸다. 다시 연결하라.';
      const stats = [
        ['생존 시간', fmt(t)],
        ['처치', g.kills + ' KILL'],
        ['레벨', 'LV ' + g.level],
        ['무기', g.weapons.length + ' / 6'],
        ['최고 기록', isBest ? '★ NEW RECORD' : fmt(best.time) + ' · ' + best.kills + ' KILL']
      ];
      let rows = '';
      for (let i = 0; i < stats.length; i++) {
        rows += '<div class="row"><span>' + stats[i][0] + '</span><b>' + esc(stats[i][1]) + '</b></div>';
      }
      const wpns = g.weapons.map(function (w) {
        const d = NS.WEAPONS[w.id];
        return '<span class="rw">' + (w.evo ? d.evo.icon : d.icon) + ' ' + esc(w.evo ? d.evo.name : d.name) + '</span>';
      }).join('');

      this.overlay.className = 'overlay show';
      this.overlay.innerHTML =
        '<div class="screen result ' + (victory ? 'win' : 'lose') + '">' +
        '<div class="rt">' + title + '</div>' +
        '<div class="rs">' + sub + '</div>' +
        '<div class="stats">' + rows + '</div>' +
        '<div class="runw">' + wpns + '</div>' +
        '<div class="pbtns"><button class="cta" data-act="restart">RETRY</button><button class="ghost" data-act="title">TITLE</button></div>' +
        '</div>';
    }

    showFatal() {
      this.overlay.className = 'overlay show';
      this.overlay.innerHTML = '<div class="screen pause"><div class="pt">ERROR</div><p class="tag">게임을 불러오지 못했습니다.</p></div>';
    }
  }

  NS.UI = UI;
  NS.fmtTime = fmt;
})();
