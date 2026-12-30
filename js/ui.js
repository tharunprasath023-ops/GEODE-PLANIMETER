(function (global) {
  'use strict';

  const GeodeApp = (global.GeodeApp = global.GeodeApp || {});
  const STORAGE_KEY = 'geode_planimeter_save_v1';

  const defaultSave = {
    unlockedLevel: 0, // 0-indexed (Level 1 unlocked)
    stars: [0, 0, 0, 0, 0],
    bestScores: [0, 0, 0, 0, 0],
    settings: {
      sfx: true,
      volume: 70,
      shake: true,
      particles: true
    }
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultSave));
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: parsed.unlockedLevel ?? 0,
        stars: Array.isArray(parsed.stars) ? parsed.stars : [0, 0, 0, 0, 0],
        bestScores: Array.isArray(parsed.bestScores) ? parsed.bestScores : [0, 0, 0, 0, 0],
        settings: Object.assign({}, defaultSave.settings, parsed.settings || {})
      };
    } catch {
      return JSON.parse(JSON.stringify(defaultSave));
    }
  }

  function persistSave(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function initUI() {
    const save = loadSave();
    const engine = new GeodeApp.GameEngine();
    GeodeApp.engine = engine;

    // Screen elements
    const screens = {
      menu: document.getElementById('screen-menu'),
      levels: document.getElementById('screen-levels'),
      instructions: document.getElementById('screen-instructions'),
      settings: document.getElementById('screen-settings'),
      game: document.getElementById('screen-game')
    };

    const overlays = {
      pause: document.getElementById('overlay-pause'),
      victory: document.getElementById('overlay-victory'),
      gameover: document.getElementById('overlay-gameover')
    };

    let settingsReturnScreen = 'menu';

    function showScreen(name) {
      Object.values(screens).forEach((el) => el.classList.remove('active'));
      if (screens[name]) screens[name].classList.add('active');
    }

    function hideAllOverlays() {
      Object.values(overlays).forEach((el) => el.classList.add('hidden'));
    }

    function applySettings() {
      GeodeApp.audio.setEnabled(save.settings.sfx);
      GeodeApp.audio.setVolume(save.settings.volume / 100);
      engine.shakeEnabled = save.settings.shake;
      GeodeApp.particles.setHighDensity(save.settings.particles);

      document.getElementById('setting-sfx').checked = save.settings.sfx;
      document.getElementById('setting-volume').value = save.settings.volume;
      document.getElementById('setting-shake').checked = save.settings.shake;
      document.getElementById('setting-particles').checked = save.settings.particles;
    }

    function renderMenuSummary() {
      const totalStars = save.stars.reduce((acc, v) => acc + v, 0);
      document.getElementById('menu-progress-summary').textContent = `Total Stars: ${totalStars} / 15`;
    }

    function renderLevelCards() {
      const gridEl = document.getElementById('level-grid');
      gridEl.innerHTML = '';

      GeodeApp.LEVELS.forEach((lvl, idx) => {
        const locked = idx > save.unlockedLevel;
        const stars = save.stars[idx] || 0;
        const best = save.bestScores[idx] || 0;

        const card = document.createElement('button');
        card.className = `level-card${locked ? ' locked' : ''}`;
        card.disabled = locked;
        card.innerHTML = `
          <div class="level-card-top">
            <span>${lvl.tag}</span>
            <span class="level-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
          </div>
          <h3>${lvl.name}</h3>
          <p>${locked ? 'Complete previous cavern to unlock.' : lvl.subtitle}</p>
          <div class="level-meta">
            <span>Target: ${lvl.targetPercent}%</span>
            <span>Best: ${best}</span>
          </div>
        `;

        if (!locked) {
          card.addEventListener('click', () => {
            GeodeApp.audio.playClick();
            launchLevel(idx);
          });
        }
        gridEl.appendChild(card);
      });
    }

    function launchLevel(idx) {
      hideAllOverlays();
      showScreen('game');
      engine.startLevel(idx);
    }

    /* ---------- HUD & Game Callbacks ---------- */
    const hudLevelTag = document.getElementById('hud-level-tag');
    const hudLevelName = document.getElementById('hud-level-name');
    const hudAreaText = document.getElementById('hud-area-text');
    const hudAreaBar = document.getElementById('hud-area-bar');
    const hudAreaTargetMarker = document.getElementById('hud-area-target-marker');
    const hudChuteA = document.getElementById('hud-chute-a');
    const hudChuteB = document.getElementById('hud-chute-b');
    const hudBalanceStatus = document.getElementById('hud-balance-status');
    const hudBalanceSafe = document.getElementById('hud-balance-safe');
    const hudBalanceNeedle = document.getElementById('hud-balance-needle');
    const hudScore = document.getElementById('hud-score');
    const hudTimer = document.getElementById('hud-timer');
    const hudShields = document.getElementById('hud-shields');
    const btnChuteToggle = document.getElementById('btn-chute-toggle');
    const hudActiveChute = document.getElementById('hud-active-chute');
    const hudStealthState = document.getElementById('hud-stealth-state');
    const readoutBox = document.getElementById('planimeter-readout');
    const readoutPerim = document.getElementById('readout-perim');
    const readoutArea = document.getElementById('readout-area');
    const readoutChute = document.getElementById('readout-chute');

    engine.onHudUpdate = (data) => {
      const pct = Math.min(100, data.stats.percent);
      hudLevelTag.textContent = data.level.tag;
      hudLevelName.textContent = data.level.name;
      hudAreaText.textContent = `${pct.toFixed(1)}% / ${data.level.targetPercent}%`;
      hudAreaBar.style.width = `${pct}%`;
      hudAreaTargetMarker.style.left = `${data.level.targetPercent}%`;

      hudChuteA.textContent = data.stats.capturedA;
      hudChuteB.textContent = data.stats.capturedB;

      // Balance meter
      const tol = data.level.balanceTolerance;
      hudBalanceSafe.style.left = `${50 - tol}%`;
      hudBalanceSafe.style.width = `${tol * 2}%`;
      hudBalanceNeedle.style.left = `${Math.max(4, Math.min(96, data.balance.shareA))}%`;

      hudBalanceStatus.className = `balance-badge ${data.balance.status}`;
      hudBalanceStatus.textContent =
        data.balance.status === 'balanced'
          ? 'BALANCED'
          : data.balance.status === 'warning'
          ? 'DRIFTING'
          : 'IMBALANCED';

      hudScore.textContent = data.score;
      hudTimer.textContent = formatTime(data.timeLeft);
      hudTimer.style.color = data.timeLeft <= 20 ? '#ff4d7a' : '';
      hudShields.textContent = '◆'.repeat(Math.max(0, data.shields)) + '◇'.repeat(Math.max(0, 3 - data.shields));

      btnChuteToggle.className = `btn-chute ${data.activeChute === 'A' ? 'cyan' : 'amethyst'}`;
      hudActiveChute.textContent = `CHUTE ${data.activeChute}`;

      if (data.isTracing) {
        hudStealthState.className = 'stealth-pill exposed';
        hudStealthState.textContent = '▲ EXPOSED (TRACING)';
        readoutBox.classList.remove('hidden');
        readoutPerim.textContent = `${data.traceLength} cells`;
        readoutArea.textContent = `${data.shoelaceArea.toFixed(1)} u²`;
        readoutChute.textContent = `CHUTE ${data.activeChute}`;
      } else {
        hudStealthState.className = 'stealth-pill cloaked';
        hudStealthState.textContent = '● CLOAKED';
        readoutBox.classList.add('hidden');
      }
    };

    engine.onGameEnd = (res) => {
      if (res.won) {
        const idx = res.levelIndex;
        save.stars[idx] = Math.max(save.stars[idx] || 0, res.stars);
        save.bestScores[idx] = Math.max(save.bestScores[idx] || 0, res.score);
        if (idx + 1 > save.unlockedLevel && idx + 1 < GeodeApp.LEVELS.length) {
          save.unlockedLevel = idx + 1;
        }
        persistSave(save);
        renderMenuSummary();

        document.getElementById('victory-title').textContent =
          idx === GeodeApp.LEVELS.length - 1 ? 'All Caverns Stabilized!' : `${GeodeApp.LEVELS[idx].name} Complete`;
        document.getElementById('victory-stars').textContent = '★'.repeat(res.stars) + '☆'.repeat(3 - res.stars);
        document.getElementById('victory-score').textContent = res.score;
        document.getElementById('victory-area').textContent = `${res.areaPercent.toFixed(1)}%`;
        document.getElementById('victory-balance').textContent = `±${res.balanceDiff.toFixed(1)}%`;
        document.getElementById('victory-time').textContent = formatTime(res.timeLeft);

        const nextBtn = document.getElementById('btn-next-level');
        nextBtn.style.display = idx < GeodeApp.LEVELS.length - 1 ? 'inline-flex' : 'none';

        overlays.victory.classList.remove('hidden');
      } else {
        document.getElementById('gameover-reason').textContent = res.reason;
        document.getElementById('gameover-score').textContent = res.score;
        document.getElementById('gameover-area').textContent = `${res.areaPercent.toFixed(1)}%`;
        overlays.gameover.classList.remove('hidden');
      }
    };

    /* ---------- Button Bindings ---------- */
    document.getElementById('btn-play').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      launchLevel(save.unlockedLevel);
    });

    document.getElementById('btn-level-select').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      renderLevelCards();
      showScreen('levels');
    });

    document.getElementById('btn-levels-back').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      showScreen('menu');
    });

    document.getElementById('btn-instructions').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      showScreen('instructions');
    });

    document.getElementById('btn-instructions-back').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      showScreen('menu');
    });

    document.getElementById('btn-settings').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      settingsReturnScreen = 'menu';
      showScreen('settings');
    });

    document.getElementById('btn-settings-back').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      showScreen(settingsReturnScreen);
      if (settingsReturnScreen === 'game') {
        overlays.pause.classList.remove('hidden');
      }
    });

    // Settings inputs
    document.getElementById('setting-sfx').addEventListener('change', (e) => {
      save.settings.sfx = e.target.checked;
      applySettings();
      persistSave(save);
      GeodeApp.audio.playClick();
    });

    document.getElementById('setting-volume').addEventListener('input', (e) => {
      save.settings.volume = Number(e.target.value);
      applySettings();
      persistSave(save);
    });

    document.getElementById('setting-shake').addEventListener('change', (e) => {
      save.settings.shake = e.target.checked;
      applySettings();
      persistSave(save);
      GeodeApp.audio.playClick();
    });

    document.getElementById('setting-particles').addEventListener('change', (e) => {
      save.settings.particles = e.target.checked;
      applySettings();
      persistSave(save);
      GeodeApp.audio.playClick();
    });

    document.getElementById('btn-reset-progress').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      save.unlockedLevel = 0;
      save.stars = [0, 0, 0, 0, 0];
      save.bestScores = [0, 0, 0, 0, 0];
      persistSave(save);
      renderMenuSummary();
      renderLevelCards();
    });

    // HUD buttons
    btnChuteToggle.addEventListener('click', () => {
      engine.toggleChute();
    });

    function togglePause() {
      if (engine.state === 'playing') {
        engine.pause();
        overlays.pause.classList.remove('hidden');
      } else if (engine.state === 'paused') {
        overlays.pause.classList.add('hidden');
        engine.resume();
      }
    }

    document.getElementById('btn-pause').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      togglePause();
    });

    document.getElementById('btn-resume').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      overlays.pause.classList.add('hidden');
      engine.resume();
    });

    document.getElementById('btn-restart-pause').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      launchLevel(engine.levelIndex);
    });

    document.getElementById('btn-pause-settings').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      overlays.pause.classList.add('hidden');
      settingsReturnScreen = 'game';
      showScreen('settings');
    });

    document.getElementById('btn-pause-menu').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      hideAllOverlays();
      engine.stop();
      renderMenuSummary();
      showScreen('menu');
    });

    // Victory buttons
    document.getElementById('btn-next-level').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      const next = Math.min(GeodeApp.LEVELS.length - 1, engine.levelIndex + 1);
      launchLevel(next);
    });

    document.getElementById('btn-replay-victory').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      launchLevel(engine.levelIndex);
    });

    document.getElementById('btn-victory-menu').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      hideAllOverlays();
      engine.stop();
      renderMenuSummary();
      showScreen('menu');
    });

    // Game Over buttons
    document.getElementById('btn-retry').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      launchLevel(engine.levelIndex);
    });

    document.getElementById('btn-gameover-levels').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      hideAllOverlays();
      engine.stop();
      renderLevelCards();
      showScreen('levels');
    });

    document.getElementById('btn-gameover-menu').addEventListener('click', () => {
      GeodeApp.audio.playClick();
      hideAllOverlays();
      engine.stop();
      renderMenuSummary();
      showScreen('menu');
    });

    // Global Escape / P shortcut
    window.addEventListener('keydown', (e) => {
      if (e.key === 'p' || e.key === 'P') {
        if (engine.state === 'playing' || engine.state === 'paused') {
          togglePause();
        }
      } else if (e.key === 'Escape') {
        if (engine.state === 'playing') {
          if (engine.isTracing) {
            engine.cancelTrace();
          } else {
            togglePause();
          }
        } else if (engine.state === 'paused' && !overlays.pause.classList.contains('hidden')) {
          togglePause();
        }
      }
    });

    // Initialize
    applySettings();
    renderMenuSummary();
    renderLevelCards();
  }

  document.addEventListener('DOMContentLoaded', initUI);
})(window);
