/* Switchback — keyboard, mouse and touch input */
(function (SB) {
  'use strict';

  var state = {
    left: false,
    right: false,
    boost: false,
    leftTapUntil: 0,
    rightTapUntil: 0,
    boostTapUntil: 0
  };

  var elements = { left: null, right: null, boost: null };
  var handlers = {};
  var bound = false;

  function nowMs() {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  }

  var road, mouseBoost=false, delta=0, hadLock=false;
  function locked(){return document.pointerLockElement===road}
  function bindMouse(){
    road=document.getElementById('game-canvas');
    if(!road.requestPointerLock)return;
    function denied(){handlers.notice('Use A / D to steer')}
    road.addEventListener('pointerdown',function(e){
      if(SB.state.mode!=='running' || e.pointerType!=='mouse' || e.button!==0)return;
      if(locked()){mouseBoost=true;return}
      try{
        var request=road.requestPointerLock();
        if(request && request.catch)request.catch(denied);
      }catch(err){denied()}
    });
    road.addEventListener('mousemove',function(e){
      if(locked() && e.movementX)delta+=e.movementX;
    });
    road.addEventListener('mouseup',function(e){if(e.button===0)mouseBoost=false});
    document.addEventListener('pointerlockchange',function(){
      var lost=hadLock && !locked();
      hadLock=locked();
      if(SB.state.mode!=='running'){reset();return}
      if(lost)handlers.onTogglePause();
      if(hadLock)handlers.notice('Hold click to boost · Esc to pause');
    });
  }

  function getSteer(dt) {
    var now = nowMs();
    var left = state.left || now < state.leftTapUntil;
    var right = state.right || now < state.rightTapUntil;
    // Consume a bounded distance per frame, then let the bike straighten.
    var step=Math.max(1,dt*480);
    var steer=Math.max(-1,Math.min(1,delta/step));
    delta=Math.max(-90,Math.min(90,delta-steer*step));
    if(!left && !right && locked())return steer;
    delta=0;
    return (right ? 1 : 0) - (left ? 1 : 0);
  }

  function isBoost() {
    return mouseBoost || state.boost || nowMs() < state.boostTapUntil;
  }

  function isDown(name) {
    if (name === 'left') return state.left;
    if (name === 'right') return state.right;
    if (name === 'boost') return state.boost;
    return false;
  }

  function clearHeldVisuals() {
    ['left', 'right', 'boost'].forEach(function (name) {
      if (elements[name]) elements[name].classList.remove('is-held');
    });
  }

  function reset() {
    delta=0;
    mouseBoost=false;
    if(road && locked())document.exitPointerLock();
    state.left = false;
    state.right = false;
    state.boost = false;
    state.leftTapUntil = 0;
    state.rightTapUntil = 0;
    state.boostTapUntil = 0;
    clearHeldVisuals();
  }

  function bindHoldButton(el, name) {
    if (!el) return;
    var activePointer = null;
    var lastPointerDown = -10000;

    function pressDown(e) {
      if (SB.state.mode !== 'running') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      lastPointerDown = nowMs();
      if (activePointer !== null) return;
      activePointer = e.pointerId;
      try {
        if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
      } catch (err) { /* pointer capture is a convenience */ }
      state[name] = true;
      if (name === 'boost') state.boostTapUntil = nowMs() + SB.consts.BOOST_TAP_MS;
      el.classList.add('is-held');
    }

    function pressUp(e) {
      if (activePointer === null) return;
      if (e && e.pointerId !== undefined && e.pointerId !== activePointer) return;
      activePointer = null;
      state[name] = false;
      el.classList.remove('is-held');
    }

    el.addEventListener('pointerdown', pressDown);
    el.addEventListener('pointerup', pressUp);
    el.addEventListener('pointercancel', pressUp);
    el.addEventListener('lostpointercapture', function () {
      if (activePointer !== null) {
        activePointer = null;
        state[name] = false;
        el.classList.remove('is-held');
      }
    });

    /* Fallback for programmatic clicks and switch/assistive activation. */
    el.addEventListener('click', function (e) {
      if (SB.state.mode !== 'running') return;
      e.preventDefault();
      var now = nowMs();
      if (now - lastPointerDown < 600) return;
      if (name === 'boost') {
        state.boostTapUntil = now + SB.consts.BOOST_TAP_MS;
      } else if (name === 'left') {
        state.leftTapUntil = now + 240;
      } else if (name === 'right') {
        state.rightTapUntil = now + 240;
      }
      el.classList.add('is-held');
      window.setTimeout(function () { el.classList.remove('is-held'); }, name === 'boost' ? 260 : 200);
    });

    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  function onKeyDown(e) {
    var mode = SB.state.mode;
    var code = e.code || '';
    var key = e.key || '';
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var isEnter = code === 'Enter' || code === 'NumpadEnter' || key === 'Enter';
    var isSpace = code === 'Space' || key === ' ' || key === 'Spacebar';

    if (isEnter) {
      if (mode === 'menu' || mode === 'gameover' || mode === 'paused') {
        e.preventDefault();
        if (!e.repeat && handlers.onPrimary) handlers.onPrimary();
      }
      return;
    }

    if (isSpace) {
      if (mode !== 'running') {
        e.preventDefault();
        if (!e.repeat && handlers.onPrimary) handlers.onPrimary();
        return;
      }
      e.preventDefault();
      if (!e.repeat) {
        state.boost = true;
        state.boostTapUntil = nowMs() + 180;
      }
      return;
    }

    if (code === 'KeyP' || code === 'Escape' || key === 'p' || key === 'P' || key === 'Escape') {
      e.preventDefault();
      if (!e.repeat && handlers.onTogglePause) handlers.onTogglePause();
      return;
    }

    if (mode !== 'running') return;

    var action = null;
    if (code === 'ArrowLeft' || code === 'KeyA' || key === 'ArrowLeft' || key === 'a' || key === 'A') action = 'left';
    else if (code === 'ArrowRight' || code === 'KeyD' || key === 'ArrowRight' || key === 'd' || key === 'D') action = 'right';
    else if (code === 'ArrowUp' || code === 'KeyW' || key === 'ArrowUp' || key === 'w' || key === 'W' || code === 'ShiftLeft' || code === 'ShiftRight' || key === 'Shift' || code === 'KeyX' || key === 'x' || key === 'X') action = 'boost';

    if (action) {
      e.preventDefault();
      state[action] = true;
      if (action === 'boost') {
        state.boostTapUntil = 0;
      }
    }
  }

  function onKeyUp(e) {
    var code = e.code || '';
    var key = e.key || '';
    if (code === 'ArrowLeft' || code === 'KeyA' || key === 'ArrowLeft' || key === 'a' || key === 'A') state.left = false;
    if (code === 'ArrowRight' || code === 'KeyD' || key === 'ArrowRight' || key === 'd' || key === 'D') state.right = false;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'KeyX' || code === 'ShiftLeft' || code === 'ShiftRight' || key === ' ' || key === 'Spacebar' || key === 'Shift' || key === 'ArrowUp' || key === 'w' || key === 'W' || key === 'x' || key === 'X') {
      state.boost = false;
    }
  }

  function init(options) {
    handlers = options || {};

    elements.left = document.getElementById('steer-left');
    elements.right = document.getElementById('steer-right');
    elements.boost = document.getElementById('boost-btn');

    bindHoldButton(elements.left, 'left');
    bindHoldButton(elements.right, 'right');
    bindHoldButton(elements.boost, 'boost');

    if (bound) return;
    bound = true;
    bindMouse();

    document.addEventListener('keydown', onKeyDown, { passive: false });
    document.addEventListener('keyup', onKeyUp);

    window.addEventListener('blur', function () {
      reset();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        reset();
        if (handlers.onHidden) handlers.onHidden();
      }
    });
  }

  SB.input = {
    init: init,
    reset: reset,
    getSteer: getSteer,
    isBoost: isBoost,
    isDown: isDown
  };
})(window.Switchback = window.Switchback || {});
