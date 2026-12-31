/* Switchback — infinite procedural road generator */
(function (SB) {
  'use strict';

  var U = SB.utils;
  var K = SB.consts;
  var L = K.SEG_LEN;

  var segments = [];
  var gen = null;
  var rng = null;

  function reset(seed, options) {
    options = options || {};
    segments = [];
    var safeSeed = (seed >>> 0) || 0x51f15e;
    rng = U.makeRng(safeSeed);
    var hazards = options.hazards !== false;

    gen = {
      index: 0,
      y: 0,
      slope: 0,
      targetSlope: 0,
      curve: 0,
      targetCurve: 0,
      sectionLeft: 18,
      lastCurveSign: 0,
      lastPatternCount: 0,
      lastPickupLane: 99,
      nextObstacle: hazards ? 40 + Math.floor(rng() * 8) : Infinity,
      nextPickup: hazards ? 26 + Math.floor(rng() * 8) : Infinity,
      hazards: hazards
    };

    ensure(24);
  }

  function chooseSection(index) {
    var diff = U.clamp((index - 30) / 1500, 0, 1);
    var roll = rng();

    if (roll < 0.12) {
      gen.targetCurve = 0;
    } else {
      var sign;
      if (gen.lastCurveSign !== 0 && rng() < 0.74) {
        sign = -gen.lastCurveSign;
      } else {
        sign = rng() < 0.5 ? -1 : 1;
      }
      var mags = index < 110 ? [2.6, 3.4, 4.2] : [2.4, 3.4, 4.4, 5.4];
      var mag = mags[Math.floor(rng() * mags.length)];
      var scale = (0.82 + 0.18 * diff) * (rng() < 0.18 ? 0.6 : 1);
      gen.targetCurve = sign * mag * scale;
      gen.lastCurveSign = sign;
    }

    var hills = [-0.042, -0.026, -0.012, 0.012, 0.026, 0.042];
    if (rng() < 0.22) gen.targetSlope = 0;
    else gen.targetSlope = hills[Math.floor(rng() * hills.length)] * (0.8 + 0.2 * diff);

    gen.sectionLeft = Math.floor(18 + rng() * (24 - 5 * diff));
  }

  function usedLanes(seg) {
    var used = {};
    for (var a = 0; a < seg.objects.length; a++) used[seg.objects[a].u] = true;
    for (var b = 0; b < seg.pickups.length; b++) used[seg.pickups[b].u] = true;
    return used;
  }

  function spawnPickupRow(seg, index) {
    var used = usedLanes(seg);
    var available = [];
    for (var i = 0; i < K.LANES.length; i++) {
      if (!used[K.LANES[i]]) available.push(K.LANES[i]);
    }
    if (!available.length) return false;

    var pick = available[Math.floor(rng() * available.length)];
    if (available.length > 1 && pick === gen.lastPickupLane) {
      var pos = available.indexOf(pick);
      pick = available[(pos + 1) % available.length];
    }
    gen.lastPickupLane = pick;
    seg.pickups.push({
      u: pick,
      t: 0.55,
      type: rng() < 0.2 ? 'big' : 'cell',
      taken: false
    });
    return true;
  }

  function spawnObstacleRow(seg, index) {
    var diff = U.clamp((index - 40) / 1500, 0, 1);
    var lanes = [0, 1, 2];
    for (var k = lanes.length - 1; k > 0; k--) {
      var j = Math.floor(rng() * (k + 1));
      var swap = lanes[k];
      lanes[k] = lanes[j];
      lanes[j] = swap;
    }

    var wantDouble = rng() < (0.2 + 0.3 * diff);
    if (index < 78 || gen.lastPatternCount === 2) wantDouble = false;
    var count = wantDouble ? 2 : 1;

    for (var c = 0; c < count; c++) {
      seg.objects.push({
        type: rng() < 0.5 ? 'pulse' : 'mine',
        u: K.LANES[lanes[c]],
        t: 0.55,
        hit: false,
        seed: Math.floor(rng() * 1000)
      });
    }
    gen.lastPatternCount = count;

    var gapBase = 31 - Math.round(diff * 6);
    var gapRange = 14 - Math.round(diff * 4);
    gen.nextObstacle = index + gapBase + Math.floor(rng() * gapRange);

    if (rng() < (count === 1 ? 0.6 : 0.72)) {
      if (spawnPickupRow(seg, index)) {
        gen.nextPickup = Math.max(gen.nextPickup, index + 9);
      }
    }
  }

  function createNext() {
    var i = gen.index;

    if (gen.sectionLeft <= 0) chooseSection(i);
    gen.sectionLeft -= 1;

    gen.curve += (gen.targetCurve - gen.curve) * 0.075;
    gen.slope += (gen.targetSlope - gen.slope) * 0.032;

    var y1 = gen.y;
    var y2 = y1 + gen.slope * L;
    gen.y = y2;

    var seg = {
      index: i,
      y1: y1,
      y2: y2,
      curve: gen.curve,
      objects: [],
      pickups: [],
      decor: null
    };

    if (i > 0) {
      if (i % 72 === 36) {
        seg.decor = { type: 'arch', color: Math.floor(i / 72) % 2 === 0 ? 'cyan' : 'pink' };
      } else if (i % 12 === 4) {
        var poleGroup = Math.floor(i / 12);
        seg.decor = {
          type: 'pole',
          side: poleGroup % 2 === 0 ? -1 : 1,
          color: poleGroup % 2 === 0 ? 'cyan' : 'pink'
        };
      }
    }

    if (gen.hazards && i >= gen.nextObstacle) spawnObstacleRow(seg, i);

    if (gen.hazards && i >= gen.nextPickup) {
      spawnPickupRow(seg, i);
      gen.nextPickup = i + 15 + Math.floor(rng() * 13);
    }

    segments[i] = seg;
    gen.index = i + 1;
  }

  function ensure(maxIndex) {
    if (!gen) return;
    var target = Math.floor(maxIndex);
    while (gen.index <= target) createNext();
  }

  function get(index) {
    if (!gen) reset(0x51f15e, {});
    if (index < 0) index = 0;
    ensure(index);
    return segments[index];
  }

  function curveAt(z) {
    var f = Math.max(0, z) / L;
    var i = Math.floor(f);
    var t = f - i;
    var a = get(i).curve;
    var b = get(i + 1).curve;
    return a + (b - a) * t;
  }

  function yAt(z) {
    var f = Math.max(0, z) / L;
    var i = Math.floor(f);
    var t = f - i;
    var a = get(i);
    var b = get(i + 1);
    return U.lerp(a.y1, b.y1, t);
  }

  SB.track = {
    reset: reset,
    ensure: ensure,
    get: get,
    curveAt: curveAt,
    yAt: yAt
  };
})(window.Switchback = window.Switchback || {});
