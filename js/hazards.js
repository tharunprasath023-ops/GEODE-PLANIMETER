(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  class HazardManager {
    constructor(levelData) {
      this.pulses = (levelData.pulses || []).map((p, idx) => ({
        c: p.c,
        r: p.r,
        radiusCells: p.radius || 3.6,
        period: p.period || 3.4,
        timer: (p.phase !== undefined ? p.phase : idx * 1.1) % (p.period || 3.4),
        waveActive: false,
        waveRadius: 0,
        waveSpeed: p.waveSpeed || 4.8
      }));

      this.sentinels = (levelData.sentinels || []).map((s) => {
        const wps = s.waypoints || [[s.c || 4, s.r || 4]];
        return {
          waypoints: wps,
          wpIndex: 0,
          c: wps[0][0],
          r: wps[0][1],
          speed: s.speed || 2.2,
          auraCells: s.aura || 0.72,
          angle: 0
        };
      });
    }

    update(dt, audioEnabled) {
      // Update Pulse Geodes
      for (const p of this.pulses) {
        p.timer += dt;
        if (!p.waveActive && p.timer >= p.period) {
          p.timer -= p.period;
          p.waveActive = true;
          p.waveRadius = 0.25;
          if (audioEnabled && GeodeApp.audio) {
            GeodeApp.audio.playPulse();
          }
        }
        if (p.waveActive) {
          p.waveRadius += p.waveSpeed * dt;
          if (p.waveRadius >= p.radiusCells) {
            p.waveActive = false;
            p.waveRadius = 0;
          }
        }
      }

      // Update Shard Sentinels
      for (const s of this.sentinels) {
        if (s.waypoints.length < 2) {
          s.angle += dt * 2.5;
          continue;
        }
        const nextIdx = (s.wpIndex + 1) % s.waypoints.length;
        const target = s.waypoints[nextIdx];
        const dx = target[0] - s.c;
        const dy = target[1] - s.r;
        const dist = Math.hypot(dx, dy);

        if (dist < 0.04) {
          s.c = target[0];
          s.r = target[1];
          s.wpIndex = nextIdx;
        } else {
          const step = Math.min(dist, s.speed * dt);
          s.c += (dx / dist) * step;
          s.r += (dy / dist) * step;
          s.angle = Math.atan2(dy, dx);
        }
      }
    }

    /**
     * Checks if any active hazard hits the player's exposed trace cells.
     * Returns { hit: true, x, y, source } in grid cell coords, or null.
     */
    checkTraceCollision(trace) {
      if (!trace || trace.length === 0) return null;

      // Check Pulse Geode active waves
      for (const p of this.pulses) {
        if (!p.waveActive) continue;
        for (const pt of trace) {
          const dist = Math.hypot(pt.c - p.c, pt.r - p.r);
          if (Math.abs(dist - p.waveRadius) <= 0.42) {
            return { c: pt.c, r: pt.r, type: 'pulse' };
          }
        }
      }

      // Check Shard Sentinels
      for (const s of this.sentinels) {
        for (const pt of trace) {
          const dist = Math.hypot(pt.c - s.c, pt.r - s.r);
          if (dist <= s.auraCells) {
            return { c: pt.c, r: pt.r, type: 'sentinel' };
          }
        }
      }

      return null;
    }

    render(ctx, grid, timeSec) {
      const cs = grid.cellSize;

      // Render Pulse Geodes
      for (const p of this.pulses) {
        const center = grid.cellCenter(p.c, p.r);
        const charge = p.timer / p.period;

        // Telegraph outer range ring
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 77, 122, 0.16)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(center.x, center.y, p.radiusCells * cs, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Telegraph charge indicator
        if (!p.waveActive && charge > 0.65) {
          const warnAlpha = (charge - 0.65) / 0.35;
          ctx.strokeStyle = `rgba(255, 190, 68, ${warnAlpha * 0.85})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(center.x, center.y, (1 - warnAlpha * 0.5) * cs * 0.65, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Expanding resonance wave
        if (p.waveActive) {
          const fade = Math.max(0, 1 - p.waveRadius / p.radiusCells);
          ctx.strokeStyle = `rgba(255, 77, 122, ${0.35 + fade * 0.65})`;
          ctx.lineWidth = 3.5;
          ctx.shadowColor = '#ff4d7a';
          ctx.shadowBlur = 14;
          ctx.beginPath();
          ctx.arc(center.x, center.y, p.waveRadius * cs, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Geode emitter core
        const corePulse = 1 + 0.12 * Math.sin(timeSec * 5 + p.c);
        ctx.translate(center.x, center.y);
        ctx.rotate(timeSec * 0.8);
        ctx.scale(corePulse, corePulse);
        ctx.fillStyle = '#ff4d7a';
        ctx.shadowColor = '#ff4d7a';
        ctx.shadowBlur = 14;

        const r = cs * 0.32;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffd5e0';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render Shard Sentinels
      for (const s of this.sentinels) {
        const cx = grid.originX + (s.c + 0.5) * cs;
        const cy = grid.originY + (s.r + 0.5) * cs;

        ctx.save();
        // Faint patrol path
        if (s.waypoints.length > 1) {
          ctx.strokeStyle = 'rgba(255, 190, 68, 0.14)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          s.waypoints.forEach((wp, idx) => {
            const wpx = grid.originX + (wp[0] + 0.5) * cs;
            const wpy = grid.originY + (wp[1] + 0.5) * cs;
            if (idx === 0) ctx.moveTo(wpx, wpy);
            else ctx.lineTo(wpx, wpy);
          });
          ctx.closePath();
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Resonance Aura
        ctx.fillStyle = 'rgba(255, 190, 68, 0.14)';
        ctx.strokeStyle = 'rgba(255, 190, 68, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, s.auraCells * cs, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Sentinel Diamond Body
        ctx.translate(cx, cy);
        ctx.rotate(s.angle);
        ctx.fillStyle = '#ffbe44';
        ctx.shadowColor = '#ffbe44';
        ctx.shadowBlur = 14;
        const sz = cs * 0.3;
        ctx.beginPath();
        ctx.moveTo(sz * 1.25, 0);
        ctx.lineTo(0, sz * 0.75);
        ctx.lineTo(-sz * 0.9, 0);
        ctx.lineTo(0, -sz * 0.75);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff8dc';
        ctx.beginPath();
        ctx.arc(sz * 0.25, 0, sz * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  GeodeApp.HazardManager = HazardManager;
})(window);
