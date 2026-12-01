/* OVERCLOCK SURVIVOR — canvas renderer */
(function () {
  'use strict';
  const NS = (window.NS = window.NS || {});

  const TAU = Math.PI * 2;

  const R = {
    poly(ctx, n, r, rot, squash) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * (squash || 1);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    },

    world(ctx, g, vw, vh) {
      const cam = g.cam;
      const left = cam.x - vw / 2;
      const top = cam.y - vh / 2;
      const step = 80;
      const x0 = Math.floor(left / step) * step;
      const y0 = Math.floor(top / step) * step;

      ctx.save();
      ctx.lineWidth = 1;
      // fine grid
      ctx.strokeStyle = 'rgba(64, 226, 255, 0.055)';
      ctx.beginPath();
      for (let x = x0; x < left + vw + step; x += step) {
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + vh);
      }
      for (let y = y0; y < top + vh + step; y += step) {
        ctx.moveTo(left, y);
        ctx.lineTo(left + vw, y);
      }
      ctx.stroke();

      // major grid
      const major = 400;
      ctx.strokeStyle = 'rgba(120, 92, 255, 0.10)';
      ctx.beginPath();
      for (let x = Math.floor(left / major) * major; x < left + vw + major; x += major) {
        ctx.moveTo(x, top); ctx.lineTo(x, top + vh);
      }
      for (let y = Math.floor(top / major) * major; y < top + vh + major; y += major) {
        ctx.moveTo(left, y); ctx.lineTo(left + vw, y);
      }
      ctx.stroke();

      // arena border
      const w = NS.CONFIG.worldW, h = NS.CONFIG.worldH;
      ctx.strokeStyle = 'rgba(255, 61, 154, 0.45)';
      ctx.lineWidth = 3;
      ctx.shadowColor = 'rgba(255,61,154,0.8)';
      ctx.shadowBlur = 18;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.shadowBlur = 0;

      // decor
      const decor = g.decor;
      for (let i = 0; i < decor.length; i++) {
        const d = decor[i];
        if (d.x < left - 200 || d.x > left + vw + 200 || d.y < top - 200 || d.y > top + vh + 200) continue;
        ctx.strokeStyle = d.c;
        ctx.lineWidth = d.w;
        ctx.beginPath();
        if (d.t === 0) {
          ctx.arc(d.x, d.y, d.r, 0, TAU);
        } else if (d.t === 1) {
          ctx.moveTo(d.x - d.r, d.y);
          ctx.lineTo(d.x + d.r, d.y);
          ctx.moveTo(d.x, d.y - d.r);
          ctx.lineTo(d.x, d.y + d.r);
        } else {
          ctx.moveTo(d.x, d.y - d.r);
          ctx.lineTo(d.x + d.r, d.y + d.r);
          ctx.lineTo(d.x - d.r, d.y + d.r);
          ctx.closePath();
        }
        ctx.stroke();
      }
      ctx.restore();
    },

    gems(ctx, g) {
      const t = g.time;
      ctx.save();
      for (let i = 0; i < g.gems.length; i++) {
        const gm = g.gems[i];
        if (gm.heal) {
          const s = 7 + Math.sin(t * 7 + gm.seed) * 1.2;
          ctx.save();
          ctx.translate(gm.x, gm.y);
          ctx.shadowColor = '#7dffc4';
          ctx.shadowBlur = 12;
          ctx.fillStyle = '#0d2a20';
          ctx.strokeStyle = '#7dffc4';
          ctx.lineWidth = 2;
          ctx.fillRect(-s, -s, s * 2, s * 2);
          ctx.strokeRect(-s, -s, s * 2, s * 2);
          ctx.fillStyle = '#7dffc4';
          ctx.fillRect(-2.5, -s * 0.62, 5, s * 1.24);
          ctx.fillRect(-s * 0.62, -2.5, s * 1.24, 5);
          ctx.restore();
          continue;
        }
        const s = gm.r * (1 + Math.sin(t * 8 + gm.seed) * 0.12);
        ctx.save();
        ctx.translate(gm.x, gm.y);
        ctx.rotate(t * 2 + gm.seed);
        ctx.fillStyle = gm.big ? '#ffd166' : '#4dfcff';
        ctx.shadowColor = gm.big ? '#ffb03a' : '#24d9ff';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.72, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.72, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    },

    fields(ctx, g) {
      for (let i = 0; i < g.fields.length; i++) {
        const f = g.fields[i];
        const k = Math.min(1, f.life / f.maxLife);
        const grad = ctx.createRadialGradient(f.x, f.y, f.r * 0.1, f.x, f.y, f.r);
        grad.addColorStop(0, 'rgba(92,255,177,' + (0.22 * k).toFixed(3) + ')');
        grad.addColorStop(0.7, 'rgba(92,255,177,' + (0.10 * k).toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(92,255,177,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,255,210,' + (0.5 * k).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (1 - 0.08 * Math.sin(g.time * 6)), 0, TAU);
        ctx.stroke();
      }
    },

    enemies(ctx, g) {
      const t = g.time;
      for (let i = 0; i < g.enemies.length; i++) {
        const e = g.enemies[i];
        if (e.dead) continue;
        ctx.save();
        ctx.translate(e.x, e.y);
        const flash = e.flash > 0;
        const body = flash ? '#ffffff' : e.color;
        const dark = flash ? '#ffffff' : e.color2 || '#0a0b16';
        // 저비용 네온 헤일로
        ctx.globalAlpha = 0.085;
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 1.85, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        if (e.kind === 'boss') {
          this.boss(ctx, e, t, body);
        } else if (e.kind === 'tank') {
          ctx.rotate(t * 0.6);
          ctx.fillStyle = dark;
          R.poly(ctx, 6, e.r, 0, 1);
          ctx.fill();
          ctx.strokeStyle = body;
          ctx.lineWidth = 2.5;
          ctx.stroke();
          ctx.strokeStyle = flash ? '#fff' : 'rgba(190,150,255,0.55)';
          ctx.lineWidth = 2;
          R.poly(ctx, 6, e.r * 0.55, t * 1.2, 1);
          ctx.stroke();
          ctx.fillStyle = body;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.22, 0, TAU);
          ctx.fill();
        } else if (e.kind === 'shooter') {
          const ang = Math.atan2(e.y - g.player.y, e.x - g.player.x);
          ctx.rotate(ang);
          ctx.strokeStyle = body;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, e.r + 4, -0.9, 0.9);
          ctx.stroke();
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.arc(0, 0, e.r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = body;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = body;
          ctx.beginPath();
          ctx.moveTo(e.r * 0.9, 0);
          ctx.lineTo(0, -e.r * 0.45);
          ctx.lineTo(0, e.r * 0.45);
          ctx.closePath();
          ctx.fill();
        } else if (e.kind === 'rusher') {
          const ang = Math.atan2(e.vy, e.vx) || 0;
          ctx.rotate(ang);
          ctx.fillStyle = dark;
          ctx.beginPath();
          ctx.moveTo(e.r * 1.5, 0);
          ctx.lineTo(-e.r, e.r * 0.9);
          ctx.lineTo(-e.r * 0.4, 0);
          ctx.lineTo(-e.r, -e.r * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = body;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          // drone
          const ang = t * 3 + e.seed;
          ctx.rotate(ang);
          ctx.fillStyle = dark;
          ctx.strokeStyle = body;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -e.r);
          ctx.lineTo(e.r, 0);
          ctx.lineTo(0, e.r);
          ctx.lineTo(-e.r, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = body;
          ctx.beginPath();
          ctx.arc(0, 0, e.r * 0.3, 0, TAU);
          ctx.fill();
        }
        ctx.restore();

        // elite hp bar
        if (e.elite && e.hp < e.maxHp) {
          const w = e.r * 2.4;
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(e.x - w / 2, e.y - e.r - 11, w, 4);
          ctx.fillStyle = e.color;
          ctx.fillRect(e.x - w / 2, e.y - e.r - 11, w * Math.max(0, e.hp / e.maxHp), 4);
        }
      }
    },

    boss(ctx, e, t, body) {
      const pulse = 1 + Math.sin(t * 4) * 0.05;
      ctx.save();
      ctx.rotate(t * 0.35);
      ctx.strokeStyle = body;
      ctx.lineWidth = 3;
      ctx.shadowColor = body;
      ctx.shadowBlur = 22;
      R.poly(ctx, 8, e.r * 1.18 * pulse, 0, 1);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.rotate(-t * 0.8);
      ctx.fillStyle = 'rgba(10,6,24,0.9)';
      R.poly(ctx, 6, e.r * 0.95, 0, 1);
      ctx.fill();
      ctx.strokeStyle = body;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();

      // core
      const cr = e.r * (0.36 + Math.sin(t * 7) * 0.05);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, cr * 2.2);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, body);
      grad.addColorStop(1, 'rgba(255,0,120,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, cr * 2.2, 0, TAU);
      ctx.fill();

      // spikes
      ctx.strokeStyle = body;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = t * 1.6 + (i / 6) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * e.r * 1.05, Math.sin(a) * e.r * 1.05);
        ctx.lineTo(Math.cos(a) * e.r * 1.45, Math.sin(a) * e.r * 1.45);
        ctx.stroke();
      }
    },

    player(ctx, g) {
      const p = g.player;
      const t = g.time;
      // 바닥 발광
      const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 52);
      gg.addColorStop(0, 'rgba(51,230,255,0.20)');
      gg.addColorStop(1, 'rgba(51,230,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 52, 0, TAU);
      ctx.fill();
      // magnet ring
      if (p.magnetR > 0) {
        ctx.strokeStyle = 'rgba(64,226,255,0.10)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.magnetR, 0, TAU);
        ctx.stroke();
      }
      // trail
      for (let i = 0; i < p.trail.length; i++) {
        const tr = p.trail[i];
        const a = (1 - i / p.trail.length) * 0.35;
        ctx.fillStyle = 'rgba(90,240,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, p.r * (1 - i / p.trail.length) * 0.9, 0, TAU);
        ctx.fill();
      }

      const blink = p.invuln > 0 && Math.floor(t * 20) % 2 === 0;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.face);
      ctx.globalAlpha = blink ? 0.45 : 1;
      ctx.shadowColor = p.dashTime > 0 ? '#ffffff' : '#33e6ff';
      ctx.shadowBlur = 18;
      const grad = ctx.createLinearGradient(-p.r, 0, p.r * 1.4, 0);
      grad.addColorStop(0, '#0b3a4a');
      grad.addColorStop(0.55, '#2ee6ff');
      grad.addColorStop(1, '#e9ffff');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(p.r * 1.45, 0);
      ctx.lineTo(-p.r * 0.85, p.r * 0.92);
      ctx.lineTo(-p.r * 0.35, 0);
      ctx.lineTo(-p.r * 0.85, -p.r * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#bffaff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, p.r * 0.26, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    blades(ctx, g) {
      for (let i = 0; i < g.bladeViz.length; i++) {
        const b = g.bladeViz[i];
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.a);
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 14;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-b.len * 0.5, 0);
        ctx.lineTo(b.len * 0.5, 0);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-b.len * 0.35, 0);
        ctx.lineTo(b.len * 0.4, 0);
        ctx.stroke();
        ctx.restore();
      }
    },

    bullets(ctx, g) {
      for (let i = 0; i < g.bullets.length; i++) {
        const b = g.bullets[i];
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.atan2(b.vy, b.vx));
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = b.color;
        const len = b.r * (b.kind === 'missile' ? 3.2 : 2.6);
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(-len * 0.4, b.r);
        ctx.lineTo(-len, 0);
        ctx.lineTo(-len * 0.4, -b.r);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.5, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    },

    enemyBullets(ctx, g) {
      for (let i = 0; i < g.ebullets.length; i++) {
        const b = g.ebullets[i];
        ctx.save();
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    },

    telegraphs(ctx, g) {
      for (let i = 0; i < g.enemies.length; i++) {
        const e = g.enemies[i];
        if (e.kind !== 'boss' || e.mode !== 'windup') continue;
        const a = e.aimX != null ? Math.atan2(e.aimY - e.y, e.aimX - e.x) : 0;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.rotate(a);
        const w = 26 + Math.sin(g.time * 30) * 6;
        const grad = ctx.createLinearGradient(0, 0, 620, 0);
        grad.addColorStop(0, 'rgba(255,56,96,0.55)');
        grad.addColorStop(1, 'rgba(255,56,96,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, -w / 2, 620, w);
        ctx.restore();
      }
    },

    effects(ctx, g) {
      for (let i = 0; i < g.effects.length; i++) {
        const e = g.effects[i];
        const k = e.life / e.maxLife;
        if (e.type === 'ring') {
          const r = e.r0 + (e.r1 - e.r0) * (1 - k);
          ctx.strokeStyle = e.color;
          ctx.globalAlpha = Math.max(0, k) * 0.9;
          ctx.lineWidth = e.w * k + 0.5;
          ctx.beginPath();
          ctx.arc(e.x, e.y, r, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (e.type === 'bolt') {
          ctx.strokeStyle = '#fff6b0';
          ctx.globalAlpha = Math.max(0, k);
          ctx.lineWidth = 3;
          ctx.shadowColor = '#ffe066';
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.moveTo(e.pts[0].x, e.pts[0].y);
          for (let j = 1; j < e.pts.length; j += 2) {
            const mid = e.pts[j];
            const end = e.pts[Math.min(j + 1, e.pts.length - 1)];
            ctx.lineTo(mid.x, mid.y);
            ctx.lineTo(end.x, end.y);
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1;
        } else if (e.type === 'spark') {
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = e.color;
          ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);
          ctx.globalAlpha = 1;
        } else if (e.type === 'shock') {
          ctx.globalAlpha = Math.max(0, k) * 0.7;
          const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r);
          grad.addColorStop(0, 'rgba(255,255,255,0.9)');
          grad.addColorStop(0.4, e.color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(e.x, e.y, e.r, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    },

    popups(ctx, g) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < g.popups.length; i++) {
        const p = g.popups[i];
        const k = p.life / p.maxLife;
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.font = (p.big ? '700 20px ' : '600 14px ') + 'ui-monospace, "Courier New", monospace';
        ctx.fillStyle = p.color;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 4;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    },

    vignette(ctx, g, vw, vh) {
      if (!g.vignette) {
        const grad = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.35, vw / 2, vh / 2, Math.max(vw, vh) * 0.72);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, 'rgba(0,0,6,0.62)');
        g.vignette = grad;
      }
      ctx.fillStyle = g.vignette;
      ctx.fillRect(0, 0, vw, vh);
    }
  };

  NS.Render = R;
})();
