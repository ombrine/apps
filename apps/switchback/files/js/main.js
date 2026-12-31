/* Switchback — boot, UI wiring and main loop */
(function (SB) {
  'use strict';

  var U = SB.utils;
  var K = SB.consts;
  var els = {};
  var coreEls = [];
  var lastTime = 0;
  var flashTimer = 0;
  var lastBoostPct = -1;
  var lastLostCores = -1;
  var raf = window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : function (cb) { return window.setTimeout(function () { cb(nowMs()); }, 16); };

  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  function $(id) {
    return document.getElementById(id);
  }

  function collectElements() {
    els.canvas = $('game-canvas');
    els.menuScreen = $('menu-screen');
    els.pauseScreen = $('pause-screen');
    els.gameoverScreen = $('gameover-screen');
    els.score = $('score');
    els.highScore = $('high-score');
    els.speed = $('speed');
    els.boostFill = $('boost-fill');
    els.boostValue = $('boost-value');
    els.boostTrack = $('boost-track');
    els.cores = $('cores');
    els.statusChip = $('status-chip');
    els.hudState = $('hud-state');
    els.eventFlash = $('event-flash');
    els.telemetry = $('telemetry');
    els.menuBest = $('menu-best');
    els.startBtn = $('start-btn');
    els.pauseBtn = $('pause-btn');
    els.resumeBtn = $('resume-btn');
    els.pauseRestartBtn = $('pause-restart-btn');
    els.pauseMenuBtn = $('pause-menu-btn');
    els.restartBtn = $('restart-btn');
    els.gameoverMenuBtn = $('gameover-menu-btn');
    els.finalScore = $('final-score');
    els.finalBest = $('final-best');
    els.finalDistance = $('final-distance');
    els.finalSpeed = $('final-speed');
    els.finalCells = $('final-cells');
    els.newBestBadge = $('new-best-badge');
    coreEls = Array.prototype.slice.call(document.querySelectorAll('#cores .core'));
  }

  function blurActive() {
    var active = document.activeElement;
    if (active && active !== document.body && typeof active.blur === 'function') {
      active.blur();
    }
  }

  function focusElement(el) {
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (err) {
      try { el.focus(); } catch (err2) { /* non-fatal */ }
    }
  }

  function hideFlash() {
    if (flashTimer) {
      window.clearTimeout(flashTimer);
      flashTimer = 0;
    }
    if (els.eventFlash) els.eventFlash.classList.remove('show');
  }

  function flash(message, kind, duration) {
    if (!els.eventFlash) return;
    if (flashTimer) window.clearTimeout(flashTimer);
    els.eventFlash.textContent = message;
    els.eventFlash.dataset.kind = kind || 'info';
    els.eventFlash.classList.add('show');
    flashTimer = window.setTimeout(function () {
      els.eventFlash.classList.remove('show');
      flashTimer = 0;
    }, duration || 950);
  }

  function syncHUD(st) {
    var scoreText = U.formatScore(st.score);
    if (els.score.textContent !== scoreText) els.score.textContent = scoreText;

    var bestText = U.formatScore(st.highScore);
    if (els.highScore.textContent !== bestText) els.highScore.textContent = bestText;

    var kmh = Math.round(st.speed * K.SPEED_TO_KMH);
    if (kmh > 999) kmh = 999;
    if (kmh < 0) kmh = 0;
    var speedText = String(kmh).padStart(3, '0');
    if (els.speed.textContent !== speedText) els.speed.textContent = speedText;

    var boostPct = Math.round(U.clamp(st.boost, 0, 100));
    if (boostPct !== lastBoostPct) {
      lastBoostPct = boostPct;
      els.boostFill.style.width = boostPct + '%';
      els.boostValue.textContent = String(boostPct);
      els.boostTrack.setAttribute('aria-valuenow', String(boostPct));
    }
    els.boostFill.classList.toggle('is-low', st.boost < 24);
    els.boostFill.classList.toggle('is-active', !!st.boosting);

    var lost = K.MAX_CORES - st.cores;
    if (lost !== lastLostCores) {
      lastLostCores = lost;
      for (var i = 0; i < coreEls.length; i++) {
        coreEls[i].classList.toggle('lost', i >= st.cores);
      }
      els.cores.setAttribute('aria-label', 'Core integrity: ' + st.cores + ' of ' + K.MAX_CORES);
    }

    var statusText = 'READY';
    var stateName = 'ready';
    if (st.mode === 'running') {
      if (st.boosting) {
        statusText = 'BOOSTING';
        stateName = 'boost';
      } else {
        statusText = 'RIDING';
        stateName = 'run';
      }
    } else if (st.mode === 'paused') {
      statusText = 'PAUSED';
      stateName = 'paused';
    } else if (st.mode === 'gameover') {
      statusText = 'WRECKED';
      stateName = 'over';
    }

    if (els.hudState.textContent !== statusText) els.hudState.textContent = statusText;
    if (els.statusChip.dataset.state !== stateName) els.statusChip.dataset.state = stateName;

    var boostingAttr = st.boosting ? 'true' : 'false';
    if (document.body.dataset.boosting !== boostingAttr) document.body.dataset.boosting = boostingAttr;
  }

  function updateMenuBest() {
    els.menuBest.textContent = U.formatScore(SB.state.highScore);
  }

  function applyMode(resetCaches) {
    var st = SB.state;
    var mode = st.mode;
    document.body.dataset.mode = mode;
    els.menuScreen.hidden = mode !== 'menu';
    els.pauseScreen.hidden = mode !== 'paused';
    els.gameoverScreen.hidden = mode !== 'gameover';
    if (resetCaches) {
      lastBoostPct = -1;
      lastLostCores = -1;
    }
    syncHUD(st);
    if (mode === 'menu') {
      updateMenuBest();
    } else if (mode === 'paused') {
      focusElement(els.resumeBtn);
    } else if (mode === 'gameover') {
      focusElement(els.restartBtn);
    }
  }

  function showGameOver() {
    var st = SB.state;
    els.finalScore.textContent = U.formatScore(st.finalScore);
    els.finalBest.textContent = U.formatScore(st.highScore);
    els.newBestBadge.hidden = !st.isNewBest;
    els.finalDistance.textContent = U.formatKm(st.finalKm);
    els.finalSpeed.textContent = String(st.finalTopKmh) + ' KM/H';
    els.finalCells.textContent = String(st.finalCells);
    hideFlash();
    applyMode(true);
  }

  function handleEvents(events) {
    if (!events || !events.length) return;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'pickup') {
        flash((ev.big ? 'OVERCHARGE' : 'ENERGY CELL') + '  +' + ev.bonus, 'pickup');
      } else if (ev.type === 'hit') {
        flash(ev.cores > 0 ? 'CORE HIT — ' + ev.cores + ' LEFT' : 'CORE BREACH', 'hit', 900);
      } else if (ev.type === 'boost-start') {
        flash('BOOST x2', 'boost', 760);
      } else if (ev.type === 'new-best') {
        if (SB.state.mode === 'running') flash('NEW HIGH SCORE', 'boost', 1100);
      } else if (ev.type === 'gameover') {
        showGameOver();
      }
    }
  }

  function startRun(training) {
    blurActive();
    hideFlash();
    SB.game.startRun(training===true);
    SB.render.resetFx();
    applyMode(true);
  }

  function togglePause() {
    var st = SB.state;
    if (st.mode !== 'running' && st.mode !== 'paused') return;
    blurActive();
    if (st.mode === 'running') hideFlash();
    SB.game.togglePause();
    if (st.mode === 'running') blurActive();
    applyMode(false);
  }

  function openMenu() {
    blurActive();
    hideFlash();
    if (SB.state.mode === 'paused') SB.game.abandonRun();
    else SB.game.enterDemo();
    SB.render.resetFx();
    applyMode(true);
  }

  function primaryAction() {
    var mode = SB.state.mode;
    if (mode === 'menu' || mode === 'gameover') startRun();
    else if (mode === 'paused') togglePause();
  }

  function bindUI() {
    $('practice').addEventListener('click', function(){startRun(true);flash('PRACTICE', 'boost', 1700)});els.startBtn.addEventListener('click', startRun);
    els.restartBtn.addEventListener('click', startRun);
    els.pauseRestartBtn.addEventListener('click', startRun);
    els.pauseBtn.addEventListener('click', togglePause);
    els.resumeBtn.addEventListener('click', togglePause);
    els.pauseMenuBtn.addEventListener('click', openMenu);
    els.gameoverMenuBtn.addEventListener('click', openMenu);

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && SB.state.mode === 'paused') {
        /* Input handles Escape through onTogglePause; this guard keeps focus state tidy. */
        blurActive();
      }
    }, { passive: true });
  }

  function loop(now) {
    raf(loop);

    var dt = (now - lastTime) / 1000;
    if (!(dt > 0)) dt = 1 / 60;
    if (dt > 0.05) dt = 0.05;
    lastTime = now;

    var st = SB.state;
    SB.game.update(dt, now);
    var events = SB.game.consumeEvents();
    SB.render.frame(st, dt, events);
    if (events.length) handleEvents(events);
    syncHUD(st);
  }

  function boot() {
    collectElements();
    SB.reducedMotion = false;
    try {
      SB.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (err) { /* default to full motion */ }

    var saved = SB.loadSave();
    var st = SB.state;
    st.highScore = saved.highScore;
    st.bestKm = saved.bestKm;
    st.runs = saved.runs;

    SB.render.init(els.canvas);
    bindUI();
    SB.input.init({
      onPrimary: primaryAction,
      notice: function(text){flash(text, 'boost', 1700)},
      onTogglePause: togglePause,
      onHidden: function () {
        if (SB.state.mode === 'running') togglePause();
      }
    });

    SB.game.enterDemo();
    applyMode(true);

    lastTime = nowMs();
    raf(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.Switchback = window.Switchback || {});
