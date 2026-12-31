/* Switchback — game simulation, boost, scoring, collisions and persistence */
(function (SB) {
  'use strict';

  var U = SB.utils;
  var K = SB.consts;
  var L = K.SEG_LEN;
  var DEMO_SPEED = 3600;
  var LIMIT_X = 0.87;

  var G = {};

  function currentKm(st) {
    return st.distance * K.KM_FACTOR;
  }

  function ensureTrack(st) {
    var need = Math.ceil((st.posZ + K.PLAYER_Z) / L) + K.DRAW_DIST + 4;
    SB.track.ensure(need);
  }

  function resetRunFields(st) {
    st.posZ = K.START_Z;
    st.prevZ = K.START_Z;
    st.speed = 0;
    st.playerX = 0;
    st.steer = 0;
    st.steerVisual = 0;
    st.curveVisual = 0;
    st.boost = 100;
    st.boosting = false;
    st.invuln = 0;
    st.shake = 0;
    st.runTime = 0;
    st.topSpeed = 0;
    st.cells = 0;
    st.cores = K.MAX_CORES;
    st.lastPersist = 0;
    st.newBest = false;
    st.startBest = st.highScore;
    st.score = 0;
    st.distance = 0;
    st.events = [];
  }

  function persistNow(st, addRun) { if(st.practice)return;
    var cleanHigh = Math.max(Math.floor(st.highScore), Math.floor(st.score));
    var cleanKm = U.round2(Math.max(st.bestKm, currentKm(st)));
    var cleanRuns = st.runs + (addRun ? 1 : 0);
    SB.saveProgress({
      version: K.STORAGE_VERSION,
      highScore: cleanHigh,
      bestKm: cleanKm,
      runs: cleanRuns
    });
    st.highScore = cleanHigh;
    st.bestKm = cleanKm;
    st.runs = cleanRuns;
  }

  function endRun(st) {
    st.mode = 'gameover';
    SB.input.reset();
    st.boosting = false;
    st.speed = 0;
    st.steer = 0;
    st.steerVisual = 0;
    st.invuln = 0;
    st.shake = Math.max(st.shake, 18);

    st.finalScore = Math.floor(st.score);
    st.finalKm = U.round2(currentKm(st));
    st.finalTopKmh = Math.round(st.topSpeed * K.SPEED_TO_KMH);
    st.finalCells = st.cells;
    st.isNewBest = st.finalScore > 0 && st.finalScore > st.startBest;

    persistNow(st, true);
    st.events.push({ type: 'gameover' });
  }

  G.enterDemo = function () {
    var st = SB.state;
    SB.input.reset();
    var seed = ((Date.now() & 0xffffffff) ^ 0x9e3779b9) >>> 0;
    SB.track.reset(seed || 0x51f15e, { hazards: false });
    resetRunFields(st);
    st.mode = 'menu';
    st.demoT = 0;
    st.speed = DEMO_SPEED;
    st.boost = 100;
    st.score = 0;
    st.distance = 0;
    ensureTrack(st);
  };

  G.startRun = function (practice) { SB.state.practice=!!practice;
    var st = SB.state;
    SB.input.reset();
    var seed = (((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 0x51f15e;
    SB.track.reset(practice?1234:seed, { hazards: !practice });
    resetRunFields(st);
    st.mode = 'running';
    st.speed = 1400;
    st.startBest = st.highScore;
    ensureTrack(st);
  };

  G.pause = function () {
    var st = SB.state;
    if (st.mode !== 'running') return;
    st.mode = 'paused';
    persistNow(st, false);
    st.boosting = false;
    st.steer = 0;
    st.steerVisual = 0;
    SB.input.reset();
  };

  G.resume = function () {
    var st = SB.state;
    if (st.mode !== 'paused') return;
    st.mode = 'running';
    SB.input.reset();
  };

  G.togglePause = function () {
    var st = SB.state;
    if (st.mode === 'running') G.pause();
    else if (st.mode === 'paused') G.resume();
  };

  G.abandonRun = function () {
    var st = SB.state;
    if (st.mode === 'paused') persistNow(st, true);
    G.enterDemo();
  };

  G.consumeEvents = function () {
    var st = SB.state;
    var list = st.events;
    st.events = [];
    return list;
  };

  function checkCollisions(st, prevZ) {
    var from = Math.max(0, Math.floor((prevZ - 180) / L));
    var to = Math.floor((st.posZ + 180) / L);

    for (var i = from; i <= to; i++) {
      var seg = SB.track.get(i);

      for (var o = 0; o < seg.objects.length; o++) {
        var ob = seg.objects[o];
        if (ob.hit) continue;
        var oz = i * L + ob.t * L;
        if (oz < prevZ - 150 || oz > st.posZ + 150) continue;
        if (Math.abs(ob.u - st.playerX) > K.OBSTACLE_HALF + K.PLAYER_HALF) continue;

        ob.hit = true;
        if (st.invuln > 0) {
          st.events.push({ type: 'phase' });
          continue;
        }

        st.cores = Math.max(0, st.cores - 1);
        st.speed *= 0.42;
        st.boosting = false;
        st.invuln = 1.8;
        st.shake = Math.max(st.shake, 18);
        st.events.push({ type: 'hit', cores: st.cores });

        if (st.cores <= 0) {
          endRun(st);
          return;
        }
      }

      for (var p = 0; p < seg.pickups.length; p++) {
        var pickup = seg.pickups[p];
        if (pickup.taken) continue;
        var pz = i * L + pickup.t * L;
        if (pz < prevZ - 150 || pz > st.posZ + 150) continue;
        if (Math.abs(pickup.u - st.playerX) > K.PICKUP_HALF + K.PLAYER_HALF) continue;

        pickup.taken = true;
        var before = st.boost;
        var gain = pickup.type === 'big' ? 30 : 18;
        st.boost = Math.min(100, st.boost + gain);
        var bonus = Math.round((pickup.type === 'big' ? 250 : 150) * (st.boosting ? 2 : 1));
        st.score += bonus;
        st.cells += 1;
        if (!st.practice && st.score > st.highScore) st.highScore = st.score;
        st.events.push({
          type: 'pickup',
          bonus: bonus,
          gain: Math.round(st.boost - before),
          big: pickup.type === 'big'
        });
      }
    }
  }

  function updateDemo(st, dt) {
    st.demoT += dt;
    st.speed = DEMO_SPEED;
    st.posZ += st.speed * dt;
    st.steerVisual = U.clamp(
      0.72 * Math.cos(st.demoT * 0.55) + 0.16 * Math.cos(st.demoT * 0.23 + 1.1),
      -1,
      1
    );
    st.playerX = 0.36 * Math.sin(st.demoT * 0.55) + 0.09 * Math.sin(st.demoT * 0.23 + 1.1);
    st.curveVisual += (SB.track.curveAt(st.posZ) - st.curveVisual) * Math.min(1, dt * 3);
    st.boosting = false;
    st.boost = 100;
    st.invuln = 0;
    st.shake = 0;
    ensureTrack(st);
  }

  G.update = function (dt, now) {
    var st = SB.state;
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;

    st.time += dt;

    if (st.mode === 'menu') {
      updateDemo(st, dt);
      return;
    }
    if (st.mode !== 'running') {
      st.shake = Math.max(0, st.shake - dt * 40);
      return;
    }

    st.runTime += dt;
    if (st.invuln > 0) st.invuln = Math.max(0, st.invuln - dt);

    var steerInput = SB.input.getSteer(dt);
    st.steer += (steerInput - st.steer) * Math.min(1, dt * 12);

    var speedRatio = U.clamp(st.speed / K.MAX_SPEED, 0, 1.2);
    var boostHeld = SB.input.isBoost();
    var wasBoosting = st.boosting;
    st.boosting = boostHeld && st.boost > 0.4;

    if (st.boosting) {
      if (!wasBoosting) st.events.push({ type: 'boost-start' });
      st.boost = Math.max(0, st.boost - K.BOOST_DRAIN * dt);
      if (st.boost < 0.4) st.boost = 0;
    } else {
      if (wasBoosting) st.events.push({ type: 'boost-end' });
      st.boost = Math.min(100, st.boost + K.BOOST_REGEN * dt);
    }

    var maxSpeed = st.boosting ? K.BOOST_SPEED : K.MAX_SPEED;
    if (st.speed < maxSpeed) {
      st.speed = Math.min(maxSpeed, st.speed + (st.boosting ? K.BOOST_ACCEL : K.ACCEL) * dt);
    } else {
      st.speed = Math.max(maxSpeed, st.speed - 2800 * dt);
    }
    if (st.speed > st.topSpeed) st.topSpeed = st.speed;

    var curve = SB.track.curveAt(st.posZ);
    st.curveVisual += (curve - st.curveVisual) * Math.min(1, dt * 3.2);

    var response = 0.5 + 0.5 * Math.min(1, st.speed / K.MAX_SPEED);
    var centrifugal = curve * Math.min(1.15, st.speed / K.MAX_SPEED) * K.CENTRIFUGAL;
    st.playerX += (st.steer * K.STEER_RATE * response - centrifugal) * dt;

    if (st.playerX > LIMIT_X) {
      st.playerX = LIMIT_X;
      if (st.steer > 0.25 && st.speed > 2500) {
        st.speed = Math.max(1800, st.speed - 900 * dt);
        if (Math.random() < dt * 20) st.events.push({ type: 'edge', side: 1 });
      }
    } else if (st.playerX < -LIMIT_X) {
      st.playerX = -LIMIT_X;
      if (st.steer < -0.25 && st.speed > 2500) {
        st.speed = Math.max(1800, st.speed - 900 * dt);
        if (Math.random() < dt * 20) st.events.push({ type: 'edge', side: -1 });
      }
    }

    st.steerVisual += (st.steer - st.steerVisual) * Math.min(1, dt * 9);

    var prevZ = st.posZ;
    st.prevZ = prevZ;
    st.posZ += st.speed * dt;
    st.distance += st.speed * dt;
    st.score += st.speed * dt * K.SCORE_RATE * (st.boosting ? 2 : 1);

    if (!st.practice && st.score > st.highScore) {
      if (!st.newBest) {
        st.newBest = true;
        st.events.push({ type: 'new-best' });
      }
      st.highScore = st.score;
    }

    ensureTrack(st);
    checkCollisions(st, prevZ);
    if (st.mode !== 'running') return;

    st.shake = Math.max(0, st.shake - dt * 42);

    if (st.newBest && st.runTime - st.lastPersist > 2.5) {
      st.lastPersist = st.runTime;
      persistNow(st, false);
    }
  };

  G.currentKm = currentKm;

  SB.game = G;
})(window.Switchback = window.Switchback || {});
