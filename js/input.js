/* OVERCLOCK SURVIVOR — keyboard + touch input */
(function () {
  'use strict';
  const NS = (window.NS = window.NS || {});

  class GameInput {
    constructor(game) {
      this.game = game;
      this.canvas = game.canvas;
      this.keys = Object.create(null);
      this.override = null;           // 테스트용 이동 벡터
      this.stick = { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0, mag: 0 };
      this.stickEl = document.getElementById('stick');
      this.knobEl = document.getElementById('stickKnob');
      this.dashBtn = document.getElementById('dashBtn');
      this.touchSeen = false;
      this.attach();
    }

    attach() {
      const self = this;
      window.addEventListener('keydown', function (e) {
        const c = e.code;
        if (c === 'Space' || c.indexOf('Arrow') === 0) e.preventDefault();
        if (e.repeat) {
          if (c === 'Space') return;
        }
        self.keys[c] = true;
        const g = self.game;
        if (c === 'Space') g.requestDash();
        else if (c === 'Escape' || c === 'KeyP') g.togglePause();
        else if (c === 'KeyM') g.toggleMute();
        else if (g.state === 'levelup') {
          if (c === 'Digit1') g.ui.pickCard(0);
          else if (c === 'Digit2') g.ui.pickCard(1);
          else if (c === 'Digit3') g.ui.pickCard(2);
        } else if (g.state === 'title' || g.state === 'dead' || g.state === 'victory') {
          if (c === 'Enter') g.startRun();
        }
      }, { passive: false });

      window.addEventListener('keyup', function (e) {
        self.keys[e.code] = false;
      });

      window.addEventListener('blur', function () {
        self.keys = Object.create(null);
        self.stick.active = false;
        self.stick.id = null;
        self.hideStick();
      });

      const cv = this.canvas;
      cv.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;
        if (self.stick.id !== null) return;
        if (self.game.state !== 'playing') return;
        self.touchSeen = true;
        document.body.classList.add('touch');
        self.stick.active = true;
        self.stick.id = e.pointerId;
        self.stick.ox = e.clientX;
        self.stick.oy = e.clientY;
        self.stick.dx = 0; self.stick.dy = 0; self.stick.mag = 0;
        self.showStick(e.clientX, e.clientY, 0, 0);
        if (cv.setPointerCapture) { try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
        e.preventDefault();
      }, { passive: false });

      window.addEventListener('pointermove', function (e) {
        if (!self.stick.active || e.pointerId !== self.stick.id) return;
        let dx = e.clientX - self.stick.ox;
        let dy = e.clientY - self.stick.oy;
        const max = 58;
        const len = Math.hypot(dx, dy);
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        self.stick.dx = dx; self.stick.dy = dy;
        self.stick.mag = Math.min(1, Math.hypot(dx, dy) / max);
        self.showStick(self.stick.ox, self.stick.oy, dx, dy);
        e.preventDefault();
      }, { passive: false });

      const endStick = function (e) {
        if (e.pointerId !== self.stick.id) return;
        self.stick.active = false;
        self.stick.id = null;
        self.stick.mag = 0;
        self.stick.dx = 0; self.stick.dy = 0;
        self.hideStick();
      };
      window.addEventListener('pointerup', endStick);
      window.addEventListener('pointercancel', endStick);

      if (this.dashBtn) {
        this.dashBtn.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          self.touchSeen = true;
          document.body.classList.add('touch');
          self.game.requestDash();
        }, { passive: false });
      }
    }

    showStick(x, y, dx, dy) {
      if (!this.stickEl) return;
      this.stickEl.style.display = 'block';
      this.stickEl.style.left = x + 'px';
      this.stickEl.style.top = y + 'px';
      if (this.knobEl) {
        this.knobEl.style.transform = 'translate(-50%,-50%) translate(' + dx + 'px,' + dy + 'px)';
      }
    }

    hideStick() {
      if (this.stickEl) this.stickEl.style.display = 'none';
    }

    hasTouch() {
      return this.touchSeen || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    }

    getMove() {
      if (this.override) return { x: this.override.x, y: this.override.y, mag: Math.min(1, Math.hypot(this.override.x, this.override.y)) };
      let x = 0, y = 0;
      const k = this.keys;
      if (k['ArrowLeft'] || k['KeyA']) x -= 1;
      if (k['ArrowRight'] || k['KeyD']) x += 1;
      if (k['ArrowUp'] || k['KeyW']) y -= 1;
      if (k['ArrowDown'] || k['KeyS']) y += 1;
      let mag = Math.hypot(x, y);
      if (mag > 1) { x /= mag; y /= mag; mag = 1; }
      if (mag < 0.01 && this.stick.active && this.stick.mag > 0.12) {
        const len = Math.hypot(this.stick.dx, this.stick.dy) || 1;
        x = this.stick.dx / len;
        y = this.stick.dy / len;
        mag = this.stick.mag;
        const scaled = Math.min(1, mag);
        x *= scaled; y *= scaled;
        mag = scaled;
      }
      return { x: x, y: y, mag: mag };
    }
  }

  NS.GameInput = GameInput;
})();
