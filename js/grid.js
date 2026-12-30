(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});

  // Cell states
  const CELL_UNCLAIMED = 0;
  const CELL_BEDROCK = 1;
  const CELL_CHUTE_A = 2;
  const CELL_CHUTE_B = 3;

  class GeodeGrid {
    constructor(levelData) {
      this.cols = levelData.cols;
      this.rows = levelData.rows;
      this.cells = new Uint8Array(this.cols * this.rows);
      this.veins = new Uint8Array(this.cols * this.rows); // 0 = none, 1 = quartz (+2), 2 = prism (+4)
      this.captureTime = new Float32Array(this.cols * this.rows);

      // Layout metrics (computed on resize)
      this.cellSize = 36;
      this.originX = 0;
      this.originY = 0;
      this.boardW = 0;
      this.boardH = 0;

      // Populate bedrock
      if (levelData.bedrock) {
        for (const [c, r] of levelData.bedrock) {
          if (this.inBounds(c, r)) {
            this.cells[this.idx(c, r)] = CELL_BEDROCK;
          }
        }
      }

      // Populate crystal veins
      if (levelData.veins) {
        for (const [c, r, tier] of levelData.veins) {
          if (this.inBounds(c, r) && this.cells[this.idx(c, r)] === CELL_UNCLAIMED) {
            this.veins[this.idx(c, r)] = tier || 1;
          }
        }
      }

      // Count total capturable cells
      this.totalOpenCells = 0;
      for (let i = 0; i < this.cells.length; i++) {
        if (this.cells[i] !== CELL_BEDROCK) this.totalOpenCells++;
      }
    }

    idx(c, r) {
      return r * this.cols + c;
    }

    inBounds(c, r) {
      return c >= 0 && c < this.cols && r >= 0 && r < this.rows;
    }

    getCell(c, r) {
      if (!this.inBounds(c, r)) return CELL_BEDROCK;
      return this.cells[this.idx(c, r)];
    }

    isPassable(c, r) {
      return this.inBounds(c, r) && this.cells[this.idx(c, r)] !== CELL_BEDROCK;
    }

    isCaptured(c, r) {
      const val = this.getCell(c, r);
      return val === CELL_CHUTE_A || val === CELL_CHUTE_B;
    }

    isRim(c, r) {
      return c === 0 || c === this.cols - 1 || r === 0 || r === this.rows - 1;
    }

    isAnchor(c, r) {
      return this.isCaptured(c, r) || this.isRim(c, r);
    }

    resize(canvasWidth, canvasHeight) {
      const padX = 110; // Space for Chute A (left) and Chute B (right) conduits
      const padY = 64;
      const availW = Math.max(260, canvasWidth - padX);
      const availH = Math.max(220, canvasHeight - padY);
      this.cellSize = Math.floor(Math.min(availW / this.cols, availH / this.rows));
      this.cellSize = Math.max(18, Math.min(52, this.cellSize));
      this.boardW = this.cols * this.cellSize;
      this.boardH = this.rows * this.cellSize;
      this.originX = Math.floor((canvasWidth - this.boardW) / 2);
      this.originY = Math.floor((canvasHeight - this.boardH) / 2) - 4;
    }

    screenToCell(px, py) {
      const c = Math.floor((px - this.originX) / this.cellSize);
      const r = Math.floor((py - this.originY) / this.cellSize);
      if (!this.inBounds(c, r)) return null;
      return { c, r };
    }

    cellCenter(c, r) {
      return {
        x: this.originX + (c + 0.5) * this.cellSize,
        y: this.originY + (r + 0.5) * this.cellSize
      };
    }

    getChutePos(chute) {
      if (chute === 'A') {
        return {
          x: this.originX - 34,
          y: this.originY + this.boardH * 0.35
        };
      }
      return {
        x: this.originX + this.boardW + 34,
        y: this.originY + this.boardH * 0.65
      };
    }

    /**
     * Shoelace formula (Green's Theorem planimeter) over grid cell centers.
     */
    computeShoelaceArea(points) {
      if (!points || points.length < 3) return 0;
      let sum = 0;
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        sum += a.c * b.r - b.c * a.r;
      }
      return Math.abs(sum) * 0.5;
    }

    /**
     * Computes which unclaimed cells are enclosed by a closed trace.
     * mode: 'loop' (self-closed polygon) or 'anchor' (anchored at start & end to captured/rim).
     */
    computeEnclosure(trace, mode) {
      const traceSet = new Set();
      for (const pt of trace) {
        traceSet.add(this.idx(pt.c, pt.r));
      }

      const enclosed = new Set();
      // Add unclaimed trace cells themselves
      for (const pt of trace) {
        const id = this.idx(pt.c, pt.r);
        if (this.cells[id] === CELL_UNCLAIMED) {
          enclosed.add(id);
        }
      }

      if (mode === 'loop') {
        // Padded (cols+2) x (rows+2) flood-fill from outside (0,0)
        const pw = this.cols + 2;
        const ph = this.rows + 2;
        const visited = new Uint8Array(pw * ph);
        const queue = [0];
        visited[0] = 1;

        let head = 0;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        while (head < queue.length) {
          const cur = queue[head++];
          const px = cur % pw;
          const py = Math.floor(cur / pw);

          for (const [dc, dr] of dirs) {
            const nx = px + dc;
            const ny = py + dr;
            if (nx < 0 || nx >= pw || ny < 0 || ny >= ph) continue;
            const nIdx = ny * pw + nx;
            if (visited[nIdx]) continue;

            const gc = nx - 1;
            const gr = ny - 1;
            if (this.inBounds(gc, gr) && traceSet.has(this.idx(gc, gr))) {
              continue; // Blocked by trace boundary
            }
            visited[nIdx] = 1;
            queue.push(nIdx);
          }
        }

        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const id = this.idx(c, r);
            if (this.cells[id] === CELL_UNCLAIMED) {
              const pIdx = (r + 1) * pw + (c + 1);
              if (!visited[pIdx]) {
                enclosed.add(id);
              }
            }
          }
        }
      } else {
        // 'anchor' mode: find connected components of unclaimed cells separated by trace + captured
        const visited = new Uint8Array(this.cols * this.rows);
        const components = [];
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const startId = this.idx(c, r);
            if (
              visited[startId] ||
              traceSet.has(startId) ||
              this.cells[startId] !== CELL_UNCLAIMED
            ) {
              continue;
            }

            const comp = [];
            const queue = [startId];
            visited[startId] = 1;
            let head = 0;

            while (head < queue.length) {
              const cur = queue[head++];
              comp.push(cur);
              const cc = cur % this.cols;
              const cr = Math.floor(cur / this.cols);

              for (const [dc, dr] of dirs) {
                const nc = cc + dc;
                const nr = cr + dr;
                if (!this.inBounds(nc, nr)) continue;
                const nId = this.idx(nc, nr);
                if (
                  visited[nId] ||
                  traceSet.has(nId) ||
                  this.cells[nId] !== CELL_UNCLAIMED
                ) {
                  continue;
                }
                visited[nId] = 1;
                queue.push(nId);
              }
            }
            components.push(comp);
          }
        }

        // If the trace split the unclaimed area into 2+ pockets, capture all pockets except the largest
        if (components.length > 1) {
          components.sort((a, b) => b.length - a.length);
          for (let i = 1; i < components.length; i++) {
            for (const id of components[i]) {
              enclosed.add(id);
            }
          }
        }
      }

      return Array.from(enclosed);
    }

    applyCapture(cellIndices, chute, nowSec) {
      const targetState = chute === 'A' ? CELL_CHUTE_A : CELL_CHUTE_B;
      let veinBonus = 0;
      let capturedCount = 0;

      for (const id of cellIndices) {
        if (this.cells[id] === CELL_UNCLAIMED) {
          this.cells[id] = targetState;
          this.captureTime[id] = nowSec;
          capturedCount++;
          if (this.veins[id] === 1) veinBonus += 2;
          else if (this.veins[id] === 2) veinBonus += 4;
        }
      }

      return { capturedCount, veinBonus };
    }

    getStats() {
      let capturedA = 0;
      let capturedB = 0;
      for (let i = 0; i < this.cells.length; i++) {
        if (this.cells[i] === CELL_CHUTE_A) capturedA++;
        else if (this.cells[i] === CELL_CHUTE_B) capturedB++;
      }
      const totalCaptured = capturedA + capturedB;
      const pct = this.totalOpenCells > 0 ? (totalCaptured / this.totalOpenCells) * 100 : 0;
      return {
        capturedA,
        capturedB,
        totalCaptured,
        totalOpenCells: this.totalOpenCells,
        percent: pct
      };
    }

    render(ctx, timeSec, trace, cursor, activeChute, isTracing) {
      const cs = this.cellSize;
      const ox = this.originX;
      const oy = this.originY;

      // Board outer glow frame
      ctx.save();
      ctx.strokeStyle = 'rgba(120, 210, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(ox - 2, oy - 2, this.boardW + 4, this.boardH + 4);

      // Render cells
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const id = this.idx(c, r);
          const state = this.cells[id];
          const x = ox + c * cs;
          const y = oy + r * cs;

          if (state === CELL_BEDROCK) {
            ctx.fillStyle = '#181f38';
            ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
            // Faceted bedrock highlight
            ctx.fillStyle = 'rgba(130, 160, 220, 0.14)';
            ctx.beginPath();
            ctx.moveTo(x + 3, y + 3);
            ctx.lineTo(x + cs - 4, y + 3);
            ctx.lineTo(x + cs * 0.5, y + cs * 0.5);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(110, 140, 200, 0.25)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2, y + 2, cs - 4, cs - 4);
          } else if (state === CELL_CHUTE_A || state === CELL_CHUTE_B) {
            const isA = state === CELL_CHUTE_A;
            const age = Math.min(1, Math.max(0, (timeSec - this.captureTime[id]) * 2.5));
            ctx.fillStyle = isA
              ? `rgba(56, 246, 255, ${0.18 + (1 - age) * 0.25})`
              : `rgba(197, 108, 255, ${0.18 + (1 - age) * 0.25})`;
            ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);

            // Inner quartz facet
            ctx.strokeStyle = isA ? 'rgba(56, 246, 255, 0.5)' : 'rgba(197, 108, 255, 0.5)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2.5, y + 2.5, cs - 5, cs - 5);
          } else {
            // Unclaimed cell
            ctx.fillStyle = (c + r) % 2 === 0 ? 'rgba(15, 22, 44, 0.72)' : 'rgba(19, 27, 52, 0.72)';
            ctx.fillRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
            ctx.strokeStyle = 'rgba(100, 150, 220, 0.08)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
          }

          // Render Crystal Veins on unclaimed or captured cells
          const vein = this.veins[id];
          if (vein > 0 && state === CELL_UNCLAIMED) {
            const cx = x + cs / 2;
            const cy = y + cs / 2;
            const pulse = 0.8 + 0.2 * Math.sin(timeSec * 4 + c + r);
            const rad = cs * (vein === 2 ? 0.3 : 0.22) * pulse;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(Math.PI / 4);
            ctx.fillStyle = vein === 2 ? '#ffbe44' : '#3df5a7';
            ctx.shadowColor = vein === 2 ? '#ffbe44' : '#3df5a7';
            ctx.shadowBlur = 10;
            ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
            ctx.restore();
          }
        }
      }

      // Render Chute A and Chute B Conduits on the sides
      this.renderChuteConduit(ctx, 'A', activeChute === 'A', timeSec);
      this.renderChuteConduit(ctx, 'B', activeChute === 'B', timeSec);

      // Render active trace path
      if (trace && trace.length > 0) {
        const traceColor = activeChute === 'A' ? '#38f6ff' : '#c56cff';
        ctx.save();
        ctx.strokeStyle = traceColor;
        ctx.lineWidth = Math.max(3, cs * 0.14);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = traceColor;
        ctx.shadowBlur = 14;

        ctx.beginPath();
        for (let i = 0; i < trace.length; i++) {
          const p = this.cellCenter(trace[i].c, trace[i].r);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();

        // Highlight start node
        const startP = this.cellCenter(trace[0].c, trace[0].r);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(startP.x, startP.y, cs * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render player planimeter cursor
      if (cursor && this.inBounds(cursor.c, cursor.r)) {
        const cp = this.cellCenter(cursor.c, cursor.r);
        const col = isTracing
          ? activeChute === 'A'
            ? '#38f6ff'
            : '#c56cff'
          : '#3df5a7';

        ctx.save();
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.shadowColor = col;
        ctx.shadowBlur = 12;

        const r = cs * 0.34;
        ctx.beginPath();
        ctx.moveTo(cp.x, cp.y - r);
        ctx.lineTo(cp.x + r, cp.y);
        ctx.lineTo(cp.x, cp.y + r);
        ctx.lineTo(cp.x - r, cp.y);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    }

    renderChuteConduit(ctx, chute, isActive, timeSec) {
      const pos = this.getChutePos(chute);
      const color = chute === 'A' ? '#38f6ff' : '#c56cff';
      const pulse = isActive ? 1 + 0.12 * Math.sin(timeSec * 6) : 1;

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.scale(pulse, pulse);

      ctx.fillStyle = isActive ? 'rgba(20, 32, 64, 0.95)' : 'rgba(12, 18, 36, 0.8)';
      ctx.strokeStyle = color;
      ctx.lineWidth = isActive ? 3 : 1.5;
      ctx.shadowColor = color;
      ctx.shadowBlur = isActive ? 18 : 6;

      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = '700 13px "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(chute, 0, 1);

      ctx.restore();
    }
  }

  GeodeApp.CELL = {
    UNCLAIMED: CELL_UNCLAIMED,
    BEDROCK: CELL_BEDROCK,
    CHUTE_A: CELL_CHUTE_A,
    CHUTE_B: CELL_CHUTE_B
  };
  GeodeApp.GeodeGrid = GeodeGrid;
})(window);
