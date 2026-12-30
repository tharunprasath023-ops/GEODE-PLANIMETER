(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  class ParticleSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.highDensity = true;
    }

    setHighDensity(val) {
      this.highDensity = Boolean(val);
    }

    clear() {
      this.particles = [];
      this.rings = [];
      this.popups = [];
    }

    emitBurst(x, y, color, count = 14, speed = 110) {
      const actual = this.highDensity ? count : Math.max(4, Math.floor(count * 0.45));
      for (let i = 0; i < actual; i++) {
        const angle = (Math.PI * 2 * i) / actual + (Math.random() - 0.5) * 0.5;
        const mag = speed * (0.4 + Math.random() * 0.8);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * mag,
          vy: Math.sin(angle) * mag,
          size: 2.5 + Math.random() * 3.5,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          color,
          shape: Math.random() > 0.4 ? 'diamond' : 'circle',
          target: null
        });
      }
    }

    emitConduitStream(fromX, fromY, toX, toY, color, count = 10) {
      const actual = this.highDensity ? count : Math.max(3, Math.floor(count * 0.5));
      for (let i = 0; i < actual; i++) {
        this.particles.push({
          x: fromX + (Math.random() - 0.5) * 26,
          y: fromY + (Math.random() - 0.5) * 26,
          vx: (Math.random() - 0.5) * 60,
          vy: (Math.random() - 0.5) * 60,
          size: 3 + Math.random() * 2.5,
          life: 0.55 + Math.random() * 0.25,
          maxLife: 0.8,
          color,
          shape: 'diamond',
          target: { x: toX, y: toY }
        });
      }
    }

    emitRing(x, y, color, maxRadius = 60, duration = 0.45) {
      this.rings.push({
        x,
        y,
        color,
        radius: 6,
        maxRadius,
        life: duration,
        maxLife: duration
      });
    }

    emitPopup(x, y, text, color = '#38f6ff') {
      this.popups.push({
        x,
        y,
        text,
        color,
        life: 1.05,
        maxLife: 1.05
      });
    }

    update(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        if (p.target) {
          const dx = p.target.x - p.x;
          const dy = p.target.y - p.y;
          p.vx += dx * 8.5 * dt;
          p.vy += dy * 8.5 * dt;
          p.vx *= 0.92;
          p.vy *= 0.92;
        } else {
          p.vx *= 0.95;
          p.vy *= 0.95;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      for (let i = this.rings.length - 1; i >= 0; i--) {
        const r = this.rings[i];
        r.life -= dt;
        if (r.life <= 0) {
          this.rings.splice(i, 1);
          continue;
        }
        const t = 1 - r.life / r.maxLife;
        r.radius = 6 + (r.maxRadius - 6) * t;
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          this.popups.splice(i, 1);
          continue;
        }
        pop.y -= 28 * dt;
      }
    }

    render(ctx) {
      ctx.save();

      for (const r of this.rings) {
        const alpha = Math.max(0, r.life / r.maxLife);
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha * 0.75;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'diamond') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.font = '700 14px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      for (const pop of this.popups) {
        const alpha = Math.max(0, pop.life / pop.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#050814';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }

      ctx.restore();
    }
  }

  GeodeApp.particles = new ParticleSystem();
})(window);
