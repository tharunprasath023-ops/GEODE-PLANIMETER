(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  class GameEngine {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');

      this.state = 'idle'; // 'idle' | 'playing' | 'paused' | 'victory' | 'gameover'
      this.levelIndex = 0;
      this.level = null;
      this.grid = null;
      this.hazards = null;

      this.activeChute = 'A'; // 'A' | 'B'
      this.score = 0;
      this.shields = 3;
      this.timeLeft = 120;
      this.elapsedTime = 0;

      // Tracing & Cursor
      this.cursor = { c: 0, r: 0 };
      this.isTracing = false;
      this.pointerDown = false;
      this.trace = [];
      this.traceStartedAnchored = false;
      this.invulnTimer = 0;

      // Camera shake
      this.shakeEnabled = true;
      this.shakeTime = 0;
      this.shakeMag = 0;

      // Loop
      this.rafId = null;
      this.lastTs = 0;

      // Callbacks to UI
      this.onHudUpdate = null;
      this.onGameEnd = null;

      this.bindInputs();
      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
      if (!this.canvas) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));

      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.viewW = w;
      this.viewH = h;

      if (this.grid) {
        this.grid.resize(w, h);
      }
    }

    startLevel(levelIdx) {
      this.levelIndex = levelIdx;
      this.level = GeodeApp.LEVELS[levelIdx];
      this.grid = new GeodeApp.GeodeGrid(this.level);
      this.hazards = new GeodeApp.HazardManager(this.level);
      GeodeApp.particles.clear();

      this.activeChute = 'A';
      this.score = 0;
      this.shields = 3;
      this.timeLeft = this.level.timeLimit;
      this.elapsedTime = 0;
      this.isTracing = false;
      this.pointerDown = false;
      this.trace = [];
      this.invulnTimer = 0;
      this.shakeTime = 0;
      this.cursor = { c: 0, r: 0 };

      this.resizeCanvas();
      this.state = 'playing';
      this.notifyHud();

      if (!this.rafId) {
        this.lastTs = performance.now();
        this.rafId = requestAnimationFrame((ts) => this.loop(ts));
      }
    }

    pause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        this.cancelTrace();
      }
    }

    resume() {
      if (this.state === 'paused') {
        this.state = 'playing';
        this.lastTs = performance.now();
      }
    }

    stop() {
      this.state = 'idle';
      this.cancelTrace();
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    toggleChute(forceChute = null) {
      if (this.state !== 'playing') return;
      this.activeChute = forceChute ? forceChute : this.activeChute === 'A' ? 'B' : 'A';
      GeodeApp.audio.playChuteSwitch(this.activeChute);
      this.notifyHud();
    }

    triggerShake(mag = 7, duration = 0.25) {
      if (!this.shakeEnabled) return;
      this.shakeMag = mag;
      this.shakeTime = duration;
    }

    /* ---------- Tracing Logic ---------- */
    startTraceAt(c, r) {
      if (this.state !== 'playing' || !this.grid.isPassable(c, r)) return;
      this.cursor = { c, r };
      this.isTracing = true;
      this.trace = [{ c, r }];
      this.traceStartedAnchored = this.grid.isAnchor(c, r);
      GeodeApp.audio.playStep(1);
      this.notifyHud();
    }

    cancelTrace() {
      this.isTracing = false;
      this.pointerDown = false;
      this.trace = [];
      this.notifyHud();
    }

    stepTraceTo(targetC, targetR) {
      if (!this.grid.isPassable(targetC, targetR)) return;
      this.cursor = { c: targetC, r: targetR };

      if (!this.isTracing || this.trace.length === 0) return;

      const last = this.trace[this.trace.length - 1];
      if (last.c === targetC && last.r === targetR) return;

      // Interpolate orthogonal steps if cursor jumped diagonally or multiple cells
      const steps = this.interpolateOrthogonal(last.c, last.r, targetC, targetR);
      for (const step of steps) {
        if (!this.isTracing) break;
        if (!this.grid.isPassable(step.c, step.r)) break;
        this.processSingleTraceStep(step.c, step.r);
      }
      this.notifyHud();
    }

    interpolateOrthogonal(c0, r0, c1, r1) {
      const out = [];
      let cc = c0;
      let cr = r0;
      let guard = 0;
      while ((cc !== c1 || cr !== r1) && guard++ < 40) {
        const dc = c1 - cc;
        const dr = r1 - cr;
        if (Math.abs(dc) >= Math.abs(dr) && dc !== 0) {
          cc += Math.sign(dc);
        } else if (dr !== 0) {
          cr += Math.sign(dr);
        }
        out.push({ c: cc, r: cr });
      }
      return out;
    }

    processSingleTraceStep(c, r) {
      const len = this.trace.length;
      if (len === 0) return;

      // Backtrack 1 cell cleanly
      if (len >= 2 && this.trace[len - 2].c === c && this.trace[len - 2].r === r) {
        this.trace.pop();
        return;
      }

      // Check self-loop closure (requires at least 4 cells in loop)
      const hitIdx = this.trace.findIndex((p) => p.c === c && p.r === r);
      if (hitIdx !== -1) {
        if (len - hitIdx >= 4) {
          const loopTrace = this.trace.slice(hitIdx);
          this.completeEnclosure(loopTrace, 'loop');
        }
        return;
      }

      this.trace.push({ c, r });
      GeodeApp.audio.playStep(this.trace.length);

      // Check Anchor-to-Anchor closure
      if (this.traceStartedAnchored && this.grid.isAnchor(c, r)) {
        // Ensure at least 2 unclaimed cells were traversed
        let unclaimedCount = 0;
        for (const pt of this.trace) {
          if (this.grid.getCell(pt.c, pt.r) === GeodeApp.CELL.UNCLAIMED) {
            unclaimedCount++;
          }
        }
        if (unclaimedCount >= 2) {
          this.completeEnclosure(this.trace, 'anchor');
        }
      }
    }

    completeEnclosure(tracePoints, mode) {
      const enclosedIds = this.grid.computeEnclosure(tracePoints, mode);
      const shoelaceArea = this.grid.computeShoelaceArea(tracePoints);
      const { capturedCount, veinBonus } = this.grid.applyCapture(
        enclosedIds,
        this.activeChute,
        this.elapsedTime
      );

      if (capturedCount > 0) {
        const chuteColor = this.activeChute === 'A' ? '#38f6ff' : '#c56cff';
        const chutePos = this.grid.getChutePos(this.activeChute);

        // Compute centroid for FX
        let sumX = 0;
        let sumY = 0;
        for (const id of enclosedIds) {
          const cc = id % this.grid.cols;
          const cr = Math.floor(id / this.grid.cols);
          const center = this.grid.cellCenter(cc, cr);
          sumX += center.x;
          sumY += center.y;
        }
        const cx = sumX / enclosedIds.length;
        const cy = sumY / enclosedIds.length;

        // Score calculation: area + shoelace bonus + vein bonus
        const areaPoints = capturedCount * 25 + Math.round(shoelaceArea * 12) + veinBonus * 80;
        const sizeMultiplier = capturedCount >= 14 ? 1.5 : capturedCount >= 7 ? 1.25 : 1;
        const gained = Math.round(areaPoints * sizeMultiplier);
        this.score += gained;

        GeodeApp.audio.playCapture(capturedCount, this.activeChute);
        GeodeApp.particles.emitBurst(cx, cy, chuteColor, Math.min(28, 8 + capturedCount), 130);
        GeodeApp.particles.emitConduitStream(cx, cy, chutePos.x, chutePos.y, chuteColor, 12);
        GeodeApp.particles.emitRing(cx, cy, chuteColor, Math.min(110, 35 + capturedCount * 3), 0.5);
        GeodeApp.particles.emitPopup(cx, cy - 10, `+${gained}`, chuteColor);

        if (capturedCount >= 12) {
          this.triggerShake(5, 0.18);
        }
      }

      this.isTracing = false;
      this.pointerDown = false;
      this.trace = [];
      this.notifyHud();
      this.checkWinCondition();
    }

    checkWinCondition() {
      const stats = this.grid.getStats();
      if (stats.percent < this.level.targetPercent) return;

      const balance = this.computeBalance(stats);
      if (balance.isBalanced) {
        this.finishVictory(stats, balance);
      } else {
        const lagChute = stats.capturedA < stats.capturedB ? 'CHUTE A' : 'CHUTE B';
        const center = this.grid.cellCenter(
          Math.floor(this.grid.cols / 2),
          Math.floor(this.grid.rows / 2)
        );
        GeodeApp.particles.emitPopup(center.x, center.y, `Balance ${lagChute}!`, '#ffbe44');
      }
    }

    computeBalance(stats) {
      const total = stats.capturedA + stats.capturedB;
      if (total === 0) {
        return { shareA: 50, diff: 0, isBalanced: true, status: 'balanced' };
      }
      const shareA = (stats.capturedA / total) * 100;
      const diff = Math.abs(shareA - 50);
      const tol = this.level.balanceTolerance;
      const isBalanced = diff <= tol;
      let status = 'balanced';
      if (!isBalanced) status = 'critical';
      else if (diff >= tol * 0.72) status = 'warning';

      return { shareA, diff, isBalanced, status };
    }

    finishVictory(stats, balance) {
      this.state = 'victory';
      this.cancelTrace();

      // Time & balance bonus
      const timeBonus = Math.round(this.timeLeft * 15);
      const balanceBonus = Math.round((this.level.balanceTolerance - balance.diff) * 25);
      this.score += Math.max(0, timeBonus + balanceBonus);

      // Star rating (1-3)
      let stars = 1;
      if (this.shields >= 2 && this.timeLeft >= 25) stars = 2;
      if (this.shields === 3 && balance.diff <= this.level.balanceTolerance * 0.55) stars = 3;

      GeodeApp.audio.playVictory();
      if (this.onGameEnd) {
        this.onGameEnd({
          won: true,
          levelIndex: this.levelIndex,
          score: this.score,
          stars,
          areaPercent: stats.percent,
          balanceDiff: balance.diff,
          timeLeft: this.timeLeft
        });
      }
    }

    finishGameOver(reason) {
      this.state = 'gameover';
      this.cancelTrace();
      const stats = this.grid.getStats();
      GeodeApp.audio.playGameOver();
      if (this.onGameEnd) {
        this.onGameEnd({
          won: false,
          reason,
          levelIndex: this.levelIndex,
          score: this.score,
          areaPercent: stats.percent
        });
      }
    }

    /* ---------- Main Loop ---------- */
    loop(ts) {
      if (this.state === 'idle') return;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;

      if (this.state === 'playing') {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
    }

    update(dt) {
      this.elapsedTime += dt;
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

      if (this.timeLeft <= 0) {
        this.finishGameOver('Survey timer expired before cavern stabilization.');
        return;
      }

      this.hazards.update(dt, GeodeApp.audio.enabled);
      GeodeApp.particles.update(dt);

      // Stealth collision check: only vulnerable while actively tracing!
      if (this.isTracing && this.invulnTimer <= 0 && this.trace.length > 0) {
        const hit = this.hazards.checkTraceCollision(this.trace);
        if (hit) {
          this.handleHazardHit(hit);
        }
      }

      this.notifyHud();
    }

    handleHazardHit(hit) {
      this.shields -= 1;
      this.invulnTimer = 1.1;
      const pos = this.grid.cellCenter(hit.c, hit.r);

      GeodeApp.audio.playShatter();
      GeodeApp.particles.emitBurst(pos.x, pos.y, '#ff4d7a', 22, 160);
      GeodeApp.particles.emitRing(pos.x, pos.y, '#ff4d7a', 70, 0.4);
      GeodeApp.particles.emitPopup(pos.x, pos.y - 12, 'TRACE SHATTERED!', '#ff4d7a');
      this.triggerShake(9, 0.32);

      this.cancelTrace();

      if (this.shields <= 0) {
        this.finishGameOver('Your integrity shields were depleted by resonant crystal sweeps.');
      }
    }

    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.viewW, this.viewH);

      ctx.save();
      if (this.shakeTime > 0) {
        const dx = (Math.random() - 0.5) * this.shakeMag * 2;
        const dy = (Math.random() - 0.5) * this.shakeMag * 2;
        ctx.translate(dx, dy);
      }

      if (this.grid) {
        this.grid.render(
          ctx,
          this.elapsedTime,
          this.trace,
          this.cursor,
          this.activeChute,
          this.isTracing
        );
      }

      if (this.hazards && this.grid) {
        this.hazards.render(ctx, this.grid, this.elapsedTime);
      }

      GeodeApp.particles.render(ctx);
      ctx.restore();
    }

    notifyHud() {
      if (!this.onHudUpdate || !this.grid) return;
      const stats = this.grid.getStats();
      const balance = this.computeBalance(stats);
      const shoelace = this.isTracing ? this.grid.computeShoelaceArea(this.trace) : 0;

      this.onHudUpdate({
        level: this.level,
        stats,
        balance,
        score: this.score,
        timeLeft: this.timeLeft,
        shields: this.shields,
        activeChute: this.activeChute,
        isTracing: this.isTracing,
        traceLength: this.trace.length,
        shoelaceArea: shoelace
      });
    }

    /* ---------- Input Handling ---------- */
    bindInputs() {
      const getCanvasPos = (evt) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: evt.clientX - rect.left,
          y: evt.clientY - rect.top
        };
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        if (this.state !== 'playing') return;
        if (e.button === 2) {
          this.cancelTrace();
          return;
        }
        if (e.button !== 0) return;

        const pos = getCanvasPos(e);
        // Check if user clicked directly on Chute A or Chute B conduit
        const chuteA = this.grid.getChutePos('A');
        const chuteB = this.grid.getChutePos('B');
        if (Math.hypot(pos.x - chuteA.x, pos.y - chuteA.y) <= 26) {
          this.toggleChute('A');
          return;
        }
        if (Math.hypot(pos.x - chuteB.x, pos.y - chuteB.y) <= 26) {
          this.toggleChute('B');
          return;
        }

        const cell = this.grid.screenToCell(pos.x, pos.y);
        if (cell && this.grid.isPassable(cell.c, cell.r)) {
          this.pointerDown = true;
          this.startTraceAt(cell.c, cell.r);
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        if (this.state !== 'playing' || !this.grid) return;
        const pos = getCanvasPos(e);
        const cell = this.grid.screenToCell(pos.x, pos.y);
        if (!cell) return;

        if (this.pointerDown && this.isTracing) {
          this.stepTraceTo(cell.c, cell.r);
        } else if (!this.isTracing && this.grid.isPassable(cell.c, cell.r)) {
          this.cursor = cell;
        }
      });

      window.addEventListener('pointerup', () => {
        if (this.pointerDown) {
          this.pointerDown = false;
          if (this.isTracing) {
            this.cancelTrace();
          }
        }
      });

      this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

      window.addEventListener('keydown', (e) => {
        if (this.state !== 'playing') return;

        if (e.key === 'Tab' || e.key === 'q' || e.key === 'Q' || e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          this.toggleChute();
          return;
        }

        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (this.isTracing) {
            this.cancelTrace();
          } else {
            this.startTraceAt(this.cursor.c, this.cursor.r);
          }
          return;
        }

        let dc = 0;
        let dr = 0;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') dr = -1;
        else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') dr = 1;
        else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') dc = -1;
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') dc = 1;

        if (dc !== 0 || dr !== 0) {
          e.preventDefault();
          const nc = this.cursor.c + dc;
          const nr = this.cursor.r + dr;
          if (this.grid.isPassable(nc, nr)) {
            if (this.isTracing) {
              this.stepTraceTo(nc, nr);
            } else {
              this.cursor = { c: nc, r: nr };
            }
          }
        }
      });
    }
  }

  GeodeApp.GameEngine = GameEngine;
})(window);
