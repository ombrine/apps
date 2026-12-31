/* Switchback — shared constants, utilities, save data and game state */
(function (SB) {
  'use strict';

  var STORAGE_KEY = 'switchback.save.v1';
  var STORAGE_VERSION = 1;

  var SEG_LEN = 200;
  var ROAD_W = 2000;
  var CAM_HEIGHT = 1150;
  var CAM_DEPTH = 0.84;
  var PLAYER_Z = 1400;
  var START_Z = PLAYER_Z + 600;
  var DRAW_DIST = 145;

  var MAX_SPEED = 7200;
  var BOOST_SPEED = 9800;
  var ACCEL = 3300;
  var BOOST_ACCEL = 4600;
  var STEER_RATE = 2.9;
  var CENTRIFUGAL = 0.075;

  var PLAYER_HALF = 0.085;
  var OBSTACLE_HALF = 0.175;
  var PICKUP_HALF = 0.19;
  var LANES = [-0.62, 0, 0.62];

  var MAX_CORES = 3;
  var BOOST_DRAIN = 30;
  var BOOST_REGEN = 10;
  var BOOST_TAP_MS = 1800;

  var SCORE_RATE = 0.012;
  var SPEED_TO_KMH = 0.026;
  var KM_FACTOR = SPEED_TO_KMH / 3600;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function round2(value) {
    return Math.round(value * 100) / 100;
  }

  function formatScore(value) {
    var n = Number(value);
    if (!isFinite(n) || n < 0) n = 0;
    n = Math.floor(n);
    if (n < 1000000) return String(n).padStart(6, '0');
    return n.toLocaleString('en-US');
  }

  function formatKm(km) {
    var n = Number(km);
    if (!isFinite(n) || n < 0) n = 0;
    return (Math.round(n * 100) / 100).toFixed(2) + ' KM';
  }

  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sanitizeSave(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var hs = Number(raw.highScore);
    if (!isFinite(hs) || hs < 0) hs = 0;
    hs = Math.floor(Math.min(hs, 999999999));
    var km = Number(raw.bestKm);
    if (!isFinite(km) || km < 0) km = 0;
    km = round2(Math.min(km, 99999));
    var runs = Number(raw.runs);
    if (!isFinite(runs) || runs < 0) runs = 0;
    runs = Math.floor(Math.min(runs, 9999999));
    return { version: STORAGE_VERSION, highScore: hs, bestKm: km, runs: runs };
  }

  var memorySave = { version: STORAGE_VERSION, highScore: 0, bestKm: 0, runs: 0 };
  var hasLoaded = false;

  function loadSave() {
    var raw = null;
    try {
      var text = window.localStorage.getItem(STORAGE_KEY);
      if (text) raw = JSON.parse(text);
    } catch (err) {
      raw = null;
    }
    var clean = sanitizeSave(raw);
    memorySave = clean;
    hasLoaded = true;
    return { highScore: clean.highScore, bestKm: clean.bestKm, runs: clean.runs };
  }

  /* Saves to localStorage when possible and always mirrors into memory. */
  function saveProgress(data) {
    var clean = sanitizeSave(data);
    memorySave = clean;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch (err) {
      return false;
    }
  }

  function getMemorySave() {
    return { highScore: memorySave.highScore, bestKm: memorySave.bestKm, runs: memorySave.runs };
  }

  function createState() {
    return {
      mode: 'menu',
      time: 0,
      runTime: 0,
      demoT: 0,
      posZ: START_Z,
      prevZ: START_Z,
      speed: 0,
      playerX: 0,
      steer: 0,
      steerVisual: 0,
      curveVisual: 0,
      boost: 100,
      boosting: false,
      score: 0,
      distance: 0,
      topSpeed: 0,
      cells: 0,
      cores: MAX_CORES,
      invuln: 0,
      shake: 0,
      startBest: 0,
      highScore: 0,
      bestKm: 0,
      runs: 0,
      newBest: false,
      lastPersist: 0,
      events: [],
      finalScore: 0,
      finalKm: 0,
      finalTopKmh: 0,
      finalCells: 0,
      isNewBest: false
    };
  }

  SB.consts = {
    STORAGE_KEY: STORAGE_KEY,
    STORAGE_VERSION: STORAGE_VERSION,
    SEG_LEN: SEG_LEN,
    ROAD_W: ROAD_W,
    CAM_HEIGHT: CAM_HEIGHT,
    CAM_DEPTH: CAM_DEPTH,
    PLAYER_Z: PLAYER_Z,
    START_Z: START_Z,
    DRAW_DIST: DRAW_DIST,
    MAX_SPEED: MAX_SPEED,
    BOOST_SPEED: BOOST_SPEED,
    ACCEL: ACCEL,
    BOOST_ACCEL: BOOST_ACCEL,
    STEER_RATE: STEER_RATE,
    CENTRIFUGAL: CENTRIFUGAL,
    PLAYER_HALF: PLAYER_HALF,
    OBSTACLE_HALF: OBSTACLE_HALF,
    PICKUP_HALF: PICKUP_HALF,
    LANES: LANES,
    MAX_CORES: MAX_CORES,
    BOOST_DRAIN: BOOST_DRAIN,
    BOOST_REGEN: BOOST_REGEN,
    BOOST_TAP_MS: BOOST_TAP_MS,
    SCORE_RATE: SCORE_RATE,
    SPEED_TO_KMH: SPEED_TO_KMH,
    KM_FACTOR: KM_FACTOR
  };

  SB.utils = {
    clamp: clamp,
    lerp: lerp,
    round2: round2,
    formatScore: formatScore,
    formatKm: formatKm,
    makeRng: makeRng
  };

  SB.loadSave = loadSave;
  SB.saveProgress = saveProgress;
  SB.getMemorySave = getMemorySave;
  SB.hasLoadedSave = function () { return hasLoaded; };
  SB.state = createState();
})(window.Switchback = window.Switchback || {});
