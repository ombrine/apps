/* Switchback — pseudo-3D canvas renderer, neon skyline, bike and particles */
(function (SB) {
  'use strict';

  var U = SB.utils;
  var K = SB.consts;
  var TAU = Math.PI * 2;
  var L = K.SEG_LEN;

  var canvas = null;
  var ctx = null;
  var W = 1;
  var H = 1;
  var dpr = 1;
  var horizon = 0;
  var groundY = 0;
  var bikeH = 100;
  var ready = false;

  var stars = [];
  var ridges = [];
  var particles = [];
  var exhaustAcc = 0;

  var C = {
    roadA: '#12102c',
    roadB: '#0d0b23',
    groundA: '#160b38',
    groundB: '#1d1045',
    shoulderA: 'rgba(106,58,200,.20)',
    shoulderB: 'rgba(84,44,176,.16)',
    cyan: '#3df5ff',
    pink: '#ff3ea5',
    violet: '#7c5cff',
    orange: '#ff9f43',
    gold: '#ffe66d',
    white: '#fff5ff'
  };

  function buildDecor() {
    var seed = 0x5eed1234;
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    stars = [];
    for (var i = 0; i < 120; i++) {
      var c = rnd();
      stars.push({
        x: rnd(),
        y: rnd(),
        r: 0.45 + Math.pow(rnd(), 2) * 1.45,
        phase: rnd() * TAU,
        twinkle: 0.6 + rnd() * 2.2,
        drift: 1 + rnd() * 3,
        color: c < 0.2 ? '#9fe9ff' : (c < 0.36 ? '#ffc9ee' : '#ffffff')
      });
    }

    ridges = [];
    var counts = [26, 24];
    for (var l = 0; l < 2; l++) {
      var heights = [];
      for (var j = 0; j < counts[l]; j++) {
        heights.push(0.2 + 0.8 * Math.pow(rnd(), 1.35));
      }
      ridges.push({ heights: heights });
    }
  }

  var lastViewW, lastViewH;
  function resize(clearParticles) {
    lastViewW=window.innerWidth; lastViewH=window.innerHeight;
    if (!canvas) return;
    var cw = canvas.clientWidth || window.innerWidth || 1;
    var ch = canvas.clientHeight || window.innerHeight || 1;
    W = Math.max(1, Math.floor(cw));
    H = Math.max(1, Math.floor(ch));

    // Keep projection and input in CSS pixels. Limit raster work on high-DPI screens.
    dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(270000 / (W * H)));
    skyCache = null;

    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));

    var portrait = H > W * 1.05 && W < 600;
    horizon = H * (portrait ? 0.40 : 0.43);
    groundY = horizon + (K.CAM_DEPTH / K.PLAYER_Z) * K.CAM_HEIGHT * H * 0.5;
    bikeH = U.clamp(H * 0.265, 86, 188);

    if (clearParticles !== false) particles.length = 0;
    exhaustAcc = 0;

    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function ensureSize() {
    if (!canvas) return;
    if (lastViewW !== window.innerWidth || lastViewH !== window.innerHeight) resize(true);
  }

  function init(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) ctx = canvas.getContext('2d');
    buildDecor();
    resize(true);
    window.addEventListener('resize', function () { resize(true); });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(function () { resize(true); }, 120);
    });
    ready = true;
  }

  function resetFx() {
    particles.length = 0;
    exhaustAcc = 0;
  }

  /* ---------- Particles ---------- */
  function addParticle(p) {
    if (particles.length > 260) particles.splice(0, particles.length - 259);
    if (!p.maxLife) p.maxLife = p.life;
    particles.push(p);
  }

  function addSpark(x, y, vx, vy, life, size, color, gravity, streak, drag) {
    addParticle({
      kind: 'spark', x: x, y: y, vx: vx, vy: vy, life: life, size: size, color: color,
      gravity: gravity || 0, drag: drag === undefined ? 1.8 : drag, streak: streak || 0.03
    });
  }

  function addRing(x, y, r0, r1, life, color, width, alpha) {
    addParticle({
      kind: 'ring', x: x, y: y, vx: 0, vy: 0, life: life, r0: r0, r1: r1,
      color: color, width: width, alpha: alpha === undefined ? 0.8 : alpha
    });
  }

  function emitPickupBurst(big) {
    var cx = W * 0.5;
    var cy = groundY - bikeH * 0.56;
    addRing(cx, cy, bikeH * 0.07, bikeH * (big ? 0.72 : 0.56), big ? 0.48 : 0.4, big ? '#ffe66d' : '#3df5ff', Math.max(2.5, bikeH * 0.024), 0.85);
    if (big) addRing(cx, cy, bikeH * 0.12, bikeH * 0.95, 0.58, '#ff9f43', 2, 0.55);
    var count = big ? 26 : 18;
    for (var i = 0; i < count; i++) {
      var a = Math.random() * TAU;
      var sp = 90 + Math.random() * (big ? 380 : 280);
      var color = big
        ? (Math.random() < 0.5 ? '#ffe66d' : (Math.random() < 0.6 ? '#fff8d8' : '#ff9f43'))
        : (Math.random() < 0.5 ? '#3df5ff' : (Math.random() < 0.6 ? '#e8ffff' : '#8a6cff'));
      addSpark(cx + (Math.random() * 2 - 1) * bikeH * 0.15, cy + (Math.random() * 2 - 1) * bikeH * 0.12,
        Math.cos(a) * sp, Math.sin(a) * sp - 60, 0.32 + Math.random() * 0.4,
        1.8 + Math.random() * 3.2, color, 110, 0.035);
    }
  }

  function emitHitBurst() {
    var cx = W * 0.5;
    var cy = groundY - bikeH * 0.38;
    addRing(cx, cy, bikeH * 0.08, bikeH * 0.95, 0.5, '#ff3ea5', Math.max(3, bikeH * 0.028), 0.9);
    addRing(cx, cy, bikeH * 0.04, bikeH * 0.65, 0.36, '#ffd166', 2.5, 0.8);
    for (var i = 0; i < 38; i++) {
      var a = Math.random() * TAU;
      var sp = 140 + Math.random() * 520;
      var col = Math.random() < 0.38 ? '#ff3ea5' : (Math.random() < 0.5 ? '#ffd166' : (Math.random() < 0.55 ? '#fff5ff' : '#ff7a3d'));
      addSpark(cx + (Math.random() * 2 - 1) * bikeH * 0.22, cy + (Math.random() * 2 - 1) * bikeH * 0.3,
        Math.cos(a) * sp, Math.sin(a) * sp - 100, 0.42 + Math.random() * 0.5,
        2 + Math.random() * 4.5, col, 240, 0.04);
    }
  }

  function emitEdgeBurst(side) {
    var x = W * 0.5 + side * W * 0.35;
    var y = groundY - 6 + Math.random() * 18;
    for (var i = 0; i < 8; i++) {
      var vx = side * (70 + Math.random() * 230);
      var vy = -(30 + Math.random() * 190);
      var col = Math.random() < 0.5 ? '#ffe66d' : (Math.random() < 0.6 ? '#3df5ff' : '#ff9f43');
      addSpark(x + (Math.random() * 2 - 1) * 16, y, vx, vy, 0.24 + Math.random() * 0.28,
        1.5 + Math.random() * 2.4, col, 340, 0.035);
    }
  }

  function emitBoostStart() {
    var cx = W * 0.5;
    var cy = groundY - bikeH * 0.2;
    addRing(cx, cy, bikeH * 0.06, bikeH * 0.52, 0.34, '#3df5ff', 2.5, 0.75);
    for (var i = 0; i < 10; i++) {
      addSpark(cx + (Math.random() * 2 - 1) * bikeH * 0.2, cy,
        (Math.random() * 2 - 1) * 120, 80 + Math.random() * 260, 0.2 + Math.random() * 0.25,
        1.6 + Math.random() * 2.4, Math.random() < 0.55 ? '#3df5ff' : '#ff3ea5', 0, 0.035, 2.2);
    }
  }

  function emitPhasePuff() {
    var cx = W * 0.5;
    var cy = groundY - bikeH * 0.45;
    for (var i = 0; i < 9; i++) {
      var a = Math.random() * TAU;
      addSpark(cx, cy, Math.cos(a) * 120, Math.sin(a) * 120, 0.22 + Math.random() * 0.2,
        1.4 + Math.random() * 2, '#b6fbff', 0, 0.03, 2.6);
    }
  }

  function processEvents(st, events) {
    if (!events || !events.length) return;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'pickup') emitPickupBurst(!!ev.big);
      else if (ev.type === 'hit') emitHitBurst();
      else if (ev.type === 'boost-start') emitBoostStart();
      else if (ev.type === 'edge') emitEdgeBurst(ev.side || 1);
      else if (ev.type === 'phase') emitPhasePuff();
    }
  }

  function updateParticles(dt) {
    if (!(dt > 0)) return;
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring') continue;
      var drag = Math.exp(-(p.drag || 0) * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + (p.gravity || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawParticles() {
    if (!particles.length) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var ratio = U.clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'ring') {
        var prog = 1 - ratio;
        var radius = U.lerp(p.r0, p.r1, 1 - Math.pow(1 - prog, 2));
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = ratio * (p.alpha || 0.8);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.8, U.lerp(p.width || 2, 0.6, prog));
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, TAU);
        ctx.stroke();
      } else {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = ratio;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.7, (p.size || 2) * (0.45 + 0.55 * ratio));
        var streak = p.streak || 0.03;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * streak, p.y - p.vy * streak);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function emitBoostExhaust(dt, st) {
    if (st.mode !== 'running' || !st.boosting || dt <= 0) {
      exhaustAcc = 0;
      return;
    }
    exhaustAcc += dt * 56;
    while (exhaustAcc >= 1) {
      exhaustAcc -= 1;
      var col = Math.random() < 0.48 ? '#3df5ff' : (Math.random() < 0.62 ? '#ff3ea5' : '#ffe66d');
      addSpark(
        W * 0.5 + (Math.random() * 2 - 1) * bikeH * 0.2,
        groundY - bikeH * 0.17 + Math.random() * bikeH * 0.08,
        (Math.random() * 2 - 1) * 70,
        120 + Math.random() * 240,
        0.22 + Math.random() * 0.3,
        1.6 + Math.random() * 2.6,
        col, 0, 0.038, 2.1
      );
    }
  }

  /* ---------- Sky, sun, mountains ---------- */
  function drawRidge(layerIndex, shift, baseOffset, amp, fillColor, lineColor, lineAlpha) {
    var heights = ridges[layerIndex].heights;
    var n = heights.length;
    var period = W * 1.5;
    var step = period / n;
    var offset = ((shift % period) + period) % period;
    var startX = offset - period;
    var count = Math.ceil((W + 2 * period) / step);

    ctx.beginPath();
    ctx.moveTo(startX - step, horizon + 50);
    var pts = [];
    for (var k = 0; k <= count; k++) {
      var x = startX + k * step;
      var hh = heights[((k % n) + n) % n];
      var y = horizon + baseOffset - hh * amp;
      pts.push({ x: x, y: y });
      ctx.lineTo(x, y);
    }
    ctx.lineTo(startX + (count + 1) * step, horizon + 50);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.beginPath();
    for (var s = 0; s < pts.length; s++) {
      if (s === 0) ctx.moveTo(pts[s].x, pts[s].y);
      else ctx.lineTo(pts[s].x, pts[s].y);
    }
    ctx.strokeStyle = lineColor;
    ctx.globalAlpha = lineAlpha;
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Build the gradient sky, sun and ridges once per viewport. Leave
  // enough overscan to pan the cached panorama on turns.
  // Render the scene offscreen. The HUD, sprites and controls stay in 2D.
  function sceneGL(vs,fs){
    var surface=document.createElement('canvas');
    var gl=surface.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
    if(!gl) return null;
    var program=gl.createProgram();
    function attach(type,src){
      var shader=gl.createShader(type);
      gl.shaderSource(shader,src); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vs);
    attach(gl.FRAGMENT_SHADER,'precision mediump float;\n'+fs);
    gl.bindAttribLocation(program,0,'pos'); gl.bindAttribLocation(program,1,'data');
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);
    return {gl:gl,canvas:surface,program:program,resize:function(w,h){
      if(surface.width!==w || surface.height!==h){
        surface.width=w; surface.height=h; gl.viewport(0,0,w,h);
      }
    }};
  }
  // Upload the panorama once. The entire highway is one dynamic mesh,
  // with road markings evaluated in projected track coordinates.
  var highway, slowFrames=0;
  function makeHighway(){
    var scene=sceneGL(`
      attribute vec3 pos,data;
      varying vec3 lane;
      varying vec2 uv;
      uniform float pan;
      void main(){
        gl_Position=vec4(pos.xy,0.0,1.0);
        lane=data;
        uv=vec2(0.5+(pos.x*0.5-pan)/1.2,0.5-pos.y*0.5);
      }`,`
      uniform sampler2D sky;
      varying vec3 lane;
      varying vec2 uv;
      void main(){
        if(lane.z<0.0){
          gl_FragColor=texture2D(sky,uv);
          return;
        }
        float x=abs(lane.x)/max(lane.y,0.0001);
        float i=lane.z;
        float band=step(2.0,mod(i,4.0));
        vec3 c=mix(vec3(0.11,0.065,0.27),vec3(0.09,0.04,0.22),band);
        if(x<1.36) c+=vec3(0.053,0.028,0.098);
        if(x<1.024) c=mix(vec3(0.05,0.044,0.14),vec3(0.07,0.065,0.17),band);
        if(x>1.045 && x<1.15)
          c=mix(vec3(0.20,0.80,0.87),vec3(0.85,0.21,0.59),step(3.0,mod(i,6.0)));
        if(abs(x-0.333)<0.015 && mod(i,8.0)<4.0 && lane.y>0.02) c=vec3(0.59,0.55,0.53);
        gl_FragColor=vec4(c,1.0);
      }`);
    if(!scene) return null;
    var gl=scene.gl,panLoc=gl.getUniformLocation(scene.program,'pan');
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    var uploaded=null,verts=new Float32Array(36*(K.DRAW_DIST+1)),k;
    function put(x,p,index){
      verts[k++]=x*2-1;
      verts[k++]=1-2*p.y/H;
      verts[k++]=0;
      verts[k++]=x-p.x/W;
      verts[k++]=p.w/W;
      verts[k++]=index;
    }
    function strip(a,b,index){
      put(0,a,index);put(1,a,index);put(1,b,index);
      put(0,a,index);put(1,b,index);put(0,b,index);
    }
    return function(strips,pan){
      if(gl.isContextLost()) throw Error('Road context lost');
      var warm=uploaded===skyCache;
      if(!warm){
        scene.resize(canvas.width,canvas.height);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,skyCache);
        if(gl.getError()!==gl.NO_ERROR) throw Error('Sky texture unavailable');
        uploaded=skyCache;
      }
      k=0;
      strip({x:0,w:1,y:H},{x:0,w:1,y:0},-1);
      for(var i=strips.length-1;i>=0;i--){
        var s=strips[i];
        strip(s.p1,s.p2,s.seg.index%24+0.25);
      }
      var start=performance.now();
      gl.uniform1f(panLoc,pan*0.42/W);
      gl.bufferData(gl.ARRAY_BUFFER,verts.subarray(0,k),gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES,0,k/6);
      ctx.drawImage(scene.canvas,0,0,W,H);
      if(warm){
        slowFrames=Math.max(0,slowFrames+(performance.now()-start>16?1:-1));
        if(slowFrames>=6){
          highway=null;
          scene.canvas.width=1;
          scene.canvas.height=1;
        }
      }
    };
  }

  var skyCache = null, skyPan=0;
  function drawSky(st, pan) {
    var pad = Math.ceil(canvas.width * 0.1);
    if (!skyCache) {
      var live = ctx, width = W;
      skyCache = document.createElement('canvas');
      skyCache.width = canvas.width + pad * 2;
      skyCache.height = canvas.height;
      ctx = skyCache.getContext('2d');
      ctx.setTransform(dpr,0,0,dpr,0,0);
      W = skyCache.width / dpr;
      paintSky(st, 0);
      W = width;
      ctx = live;
    }
    skyPan=pan;
    if(highway===undefined){
      try{highway=makeHighway();}catch(e){highway=null;console.warn(String(e));}
    }
    if(highway) return;
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.drawImage(skyCache, Math.round(pan * dpr * 0.42) - pad, 0);
    ctx.restore();
  }

  function paintSky(st, pan) {
    var hy = horizon;

    var sky = ctx.createLinearGradient(0, 0, 0, hy);
    sky.addColorStop(0, '#050216');
    sky.addColorStop(0.36, '#120a3b');
    sky.addColorStop(0.66, '#3a1363');
    sky.addColorStop(0.86, '#972478');
    sky.addColorStop(1, '#ff6a5e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, hy + 2);

    // Stars
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, hy * 0.9);
    ctx.clip();
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var sx = ((s.x * W + pan * 0.12 - st.time * s.drift) % W + W) % W;
      var sy = s.y * hy * 0.86;
      var tw = 0.5 + 0.5 * Math.sin(st.time * s.twinkle + s.phase);
      ctx.globalAlpha = 0.22 + 0.62 * tw;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Sun glow
    var r = U.clamp(Math.min(W, H) * 0.215, 62, 168);
    var cx = W * 0.5 + pan * 0.55 + W * 0.02;
    var cy = hy - r * 0.16;
    var glow = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 2.7);
    glow.addColorStop(0, 'rgba(255,110,120,.32)');
    glow.addColorStop(0.45, 'rgba(255,62,165,.16)');
    glow.addColorStop(1, 'rgba(255,62,165,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.7, 0, TAU);
    ctx.fill();

    // Striped synthwave sun
    var sunGrad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
    sunGrad.addColorStop(0, '#fff58a');
    sunGrad.addColorStop(0.32, '#ffc04d');
    sunGrad.addColorStop(0.62, '#ff5c75');
    sunGrad.addColorStop(1, '#d61cff');
    var bandY = cy - r;
    var safety = 0;
    while (bandY < cy + r && safety < 24) {
      safety += 1;
      var t = U.clamp((bandY - (cy - r)) / (2 * r), 0, 1);
      var bandH = r * U.lerp(0.27, 0.13, t);
      var gap = r * (0.014 + 0.14 * Math.pow(t, 1.35));
      var bandEnd = Math.min(cy + r, bandY + bandH);
      // Trace the circular edges directly, with no overlapping clip masks.
      ctx.beginPath();
      var a = Math.asin(U.clamp((bandY-cy)/r, -1, 1));
      var b = Math.asin(U.clamp((bandEnd-cy)/r, -1, 1));
      ctx.arc(cx,cy,r,a,b);
      ctx.arc(cx,cy,r,Math.PI-b,Math.PI-a);
      ctx.closePath();
      ctx.fillStyle = sunGrad;
      ctx.fill();
      bandY = bandEnd + gap;
    }

    // Far and near mountain silhouettes
    drawRidge(0, pan * 0.22, 2, H * 0.1, '#1c0b49', '#ff5c9e', 0.34);
    drawRidge(1, pan * 0.38, 5, H * 0.065, '#0d0731', '#45e8ff', 0.26);

    // Horizon haze
    var haze = ctx.createLinearGradient(0, hy - H * 0.05, 0, hy + H * 0.03);
    haze.addColorStop(0, 'rgba(255,90,140,0)');
    haze.addColorStop(0.55, 'rgba(255,110,150,.32)');
    haze.addColorStop(1, 'rgba(255,90,140,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, hy - H * 0.05, W, H * 0.08);

    // Ground base
    var ground = ctx.createLinearGradient(0, hy, 0, H);
    ground.addColorStop(0, '#2a105a');
    ground.addColorStop(0.35, '#150a35');
    ground.addColorStop(1, '#050214');
    ctx.fillStyle = ground;
    ctx.fillRect(0, hy, W, H - hy + 1);
  }

  /* ---------- Road strips and objects ---------- */
  function quadAdd(p1, p2, a, b, y1, y2) {
    ctx.moveTo(p1.x + a * p1.w, y1);
    ctx.lineTo(p1.x + b * p1.w, y1);
    ctx.lineTo(p2.x + b * p2.w, y2);
    ctx.lineTo(p2.x + a * p2.w, y2);
    ctx.closePath();
  }

  function quadPath(p1, p2, a, b, y1, y2) {
    ctx.beginPath();
    quadAdd(p1, p2, a, b, y1, y2);
  }

  function objectAt(p1, p2, t, u) {
    var w = U.lerp(p1.w, p2.w, t);
    return {
      x: U.lerp(p1.x, p2.x, t) + u * w,
      y: U.lerp(p1.y, p2.y, t),
      w: w,
      s: U.lerp(p1.scale, p2.scale, t)
    };
  }

  function drawPole(p1, p2, decor, st) {
    var o = objectAt(p1, p2, 0.25, decor.side * 1.58);
    if (o.w < 0.85 || o.y < -H * 0.25 || o.y > H + 70) return;
    var hgt = o.s * 760 * H * 0.5;
    if (hgt < 2) return;
    var top = o.y - hgt;
    var main = decor.color === 'cyan' ? '#3df5ff' : '#ff3ea5';
    var orbR = Math.max(1.4, o.w * 0.036);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = main;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = Math.max(2, o.w * 0.036);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x, top);
    ctx.stroke();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = decor.color === 'cyan' ? '#c8fcff' : '#ffd0eb';
    ctx.lineWidth = Math.max(1, o.w * 0.01);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x, top);
    ctx.stroke();

    ctx.globalAlpha = 0.22;
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(o.x, top, orbR * 2.6, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(o.x, top, orbR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = main;
    ctx.lineWidth = Math.max(1, orbR * 0.55);
    ctx.beginPath();
    ctx.moveTo(o.x - orbR * 1.6, o.y);
    ctx.lineTo(o.x + orbR * 1.6, o.y);
    ctx.stroke();
    ctx.restore();
  }

  function drawArch(p1, p2, decor, st) {
    var o = objectAt(p1, p2, 0.5, 0);
    if (o.w < 1.2 || o.y > H + 240) return;
    var halfSpan = 1.42 * o.w;
    var top = o.y - o.s * 1350 * H * 0.5;
    if (!(top < o.y)) return;
    var xL = o.x - halfSpan;
    var xR = o.x + halfSpan;
    var lift = Math.min(halfSpan * 0.25, Math.max(4, o.w * 0.15));
    var main = decor.color === 'cyan' ? '#3df5ff' : '#ff3ea5';
    var second = decor.color === 'cyan' ? '#8a6cff' : '#ff9f43';

    var grad = ctx.createLinearGradient(xL, 0, xR, 0);
    grad.addColorStop(0, main);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(1, second);

    function trace() {
      ctx.beginPath();
      ctx.moveTo(xL, o.y);
      ctx.lineTo(xL, top + lift);
      ctx.quadraticCurveTo(xL, top, xL + lift, top);
      ctx.lineTo(xR - lift, top);
      ctx.quadraticCurveTo(xR, top, xR, top + lift);
      ctx.lineTo(xR, o.y);
    }

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = main;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = Math.max(5, o.w * 0.09);
    trace();
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(2, o.w * 0.03);
    trace();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = Math.max(0.8, o.w * 0.008);
    trace();
    ctx.stroke();

    var lampR = Math.max(1.6, o.w * 0.04);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(o.x, top + lampR * 0.4, lampR, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(o.x, top + lampR * 0.4, lampR * 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPulse(ob, o, gy, st) {
    var halfW = Math.max(3, o.w * 0.16);
    var ppu = o.s * H * 0.5;
    var hgt = Math.max(3, ppu * 560);
    var top = gy - hgt;
    var rad = Math.max(1.5, halfW * 0.12);

    if (top > H + 20) return;

    ctx.save();

    // Soft outer glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var glow = ctx.createLinearGradient(0, top, 0, gy);
    glow.addColorStop(0, 'rgba(255,159,67,.10)');
    glow.addColorStop(1, 'rgba(255,62,165,.28)');
    ctx.fillStyle = glow;
    roundRect(o.x - halfW * 1.24, top - hgt * 0.07, halfW * 2.48, hgt * 1.1, Math.max(2, halfW * 0.2));
    ctx.fill();
    ctx.restore();

    // Panel body clipped for hazard stripes
    ctx.save();
    roundRect(o.x - halfW, top, halfW * 2, hgt, rad);
    ctx.clip();
    ctx.fillStyle = 'rgba(10,4,26,.78)';
    ctx.fillRect(o.x - halfW, top, halfW * 2, hgt);

    var sw = Math.max(2.5, halfW * 0.35);
    var period = sw * 2;
    var slant = hgt * 0.55;
    var shift = (st.time * 130 + (ob.seed || 0)) % period;
    if (shift < 0) shift += period;
    ctx.fillStyle = 'rgba(255,159,67,.74)';
    for (var sx = o.x - halfW - slant - period + shift; sx < o.x + halfW + sw; sx += period) {
      ctx.beginPath();
      ctx.moveTo(sx, gy);
      ctx.lineTo(sx + sw, gy);
      ctx.lineTo(sx + sw + slant, top);
      ctx.lineTo(sx + slant, top);
      ctx.closePath();
      ctx.fill();
    }

    var fade = ctx.createLinearGradient(0, top, 0, gy);
    fade.addColorStop(0, 'rgba(10,4,28,0)');
    fade.addColorStop(1, 'rgba(10,4,28,.55)');
    ctx.fillStyle = fade;
    ctx.fillRect(o.x - halfW, top, halfW * 2, hgt);
    ctx.restore();

    // Frame
    var frameGrad = ctx.createLinearGradient(o.x - halfW, 0, o.x + halfW, 0);
    frameGrad.addColorStop(0, '#ffd166');
    frameGrad.addColorStop(0.5, '#ff4d8d');
    frameGrad.addColorStop(1, '#b06bff');
    ctx.strokeStyle = frameGrad;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2, halfW * 0.17);
    ctx.beginPath();
    ctx.moveTo(o.x - halfW, gy);
    ctx.lineTo(o.x - halfW, top);
    ctx.lineTo(o.x + halfW, top);
    ctx.lineTo(o.x + halfW, gy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,240,235,.55)';
    ctx.lineWidth = Math.max(0.8, halfW * 0.045);
    roundRect(o.x - halfW, top, halfW * 2, hgt, rad);
    ctx.stroke();

    // Corner lamps
    var lamp = Math.max(1.4, halfW * 0.11);
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(o.x - halfW, top, lamp, 0, TAU);
    ctx.arc(o.x + halfW, top, lamp, 0, TAU);
    ctx.fill();

    // Warning emblem for nearby gates
    if (halfW > 9) {
      var cy = top + hgt * 0.52;
      var d = halfW * 0.3;
      ctx.save();
      ctx.translate(o.x, cy);
      ctx.rotate(Math.PI / 4);
      roundRect(-d * 0.66, -d * 0.66, d * 1.32, d * 1.32, d * 0.18);
      ctx.fillStyle = 'rgba(8,3,22,.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,235,.86)';
      ctx.lineWidth = Math.max(1, halfW * 0.055);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,230,150,.96)';
      ctx.lineWidth = Math.max(1.5, halfW * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(o.x, cy - d * 0.34);
      ctx.lineTo(o.x, cy + d * 0.05);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,230,150,.96)';
      ctx.beginPath();
      ctx.arc(o.x, cy + d * 0.34, Math.max(1, halfW * 0.052), 0, TAU);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawMine(ob, o, gy, st) {
    var r = o.w * 0.095;
    if (r < 1.25) return;
    var ppu = o.s * H * 0.5;
    var cy = gy - ppu * 350;
    if (cy - r * 2.5 > H + 20 || cy + r * 2.5 < -10) return;

    cy += Math.sin(st.time * 4 + (ob.seed || 0)) * r * 0.14;

    ctx.save();
    ctx.translate(o.x, cy);

    // Tether beam to the road
    ctx.strokeStyle = 'rgba(255,62,165,.22)';
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, r * 0.8);
    ctx.lineTo(0, gy - cy);
    ctx.stroke();

    // Halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.35);
    halo.addColorStop(0, 'rgba(255,62,120,.36)');
    halo.addColorStop(1, 'rgba(255,62,165,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.35, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Rotating spikes
    ctx.fillStyle = '#ff3f86';
    for (var i = 0; i < 8; i++) {
      var a = i * TAU / 8 + st.time * 0.9 + (ob.seed || 0);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a + 0.22) * r * 0.86, Math.sin(a + 0.22) * r * 0.86);
      ctx.lineTo(Math.cos(a) * r * 1.62, Math.sin(a) * r * 1.62);
      ctx.lineTo(Math.cos(a - 0.22) * r * 0.86, Math.sin(a - 0.22) * r * 0.86);
      ctx.closePath();
      ctx.fill();
    }

    // Orb
    var orb = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.05, 0, 0, r);
    orb.addColorStop(0, '#ff9a5a');
    orb.addColorStop(0.45, '#ff3e7a');
    orb.addColorStop(1, '#3a0c45');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,225,235,.8)';
    ctx.lineWidth = Math.max(1.2, r * 0.1);
    ctx.stroke();

    ctx.fillStyle = 'rgba(8,3,20,.84)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.17, 0, TAU);
    ctx.fill();

    ctx.restore();
  }

  function drawObstacle(seg, ob, p1, p2, st) {
    var o = objectAt(p1, p2, ob.t, ob.u);
    if (o.w < 1.2 || o.y < horizon - 4 || o.y > H + 140) return;
    if (o.x < -W * 0.3 || o.x > W * 1.3) return;
    if (ob.type === 'mine') drawMine(ob, o, o.y, st);
    else drawPulse(ob, o, o.y, st);
  }

  function drawPickup(pickup, p1, p2, seg, st) {
    var o = objectAt(p1, p2, pickup.t, pickup.u);
    if (o.w < 1.2 || o.y < horizon - 4 || o.y > H + 140) return;
    if (o.x < -W * 0.3 || o.x > W * 1.3) return;

    var big = pickup.type === 'big';
    var r = o.w * (big ? 0.115 : 0.088);
    if (r < 1.25) return;
    var ppu = o.s * H * 0.5;
    var cy = o.y - ppu * 300 + Math.sin(st.time * 3 + o.x * 0.01) * r * 0.14;
    if (cy + r * 2.4 < -10 || cy - r * 2.4 > H + 30) return;

    ctx.save();
    ctx.lineCap = 'round';

    // Light beam to the road
    ctx.strokeStyle = big ? 'rgba(255,230,109,.25)' : 'rgba(61,245,255,.22)';
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(o.x, cy);
    ctx.stroke();

    ctx.translate(o.x, cy);

    // Glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 2.2);
    if (big) {
      halo.addColorStop(0, 'rgba(255,230,109,.5)');
      halo.addColorStop(1, 'rgba(255,159,67,0)');
    } else {
      halo.addColorStop(0, 'rgba(61,245,255,.48)');
      halo.addColorStop(1, 'rgba(61,245,255,0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Orbit ring
    ctx.strokeStyle = big ? 'rgba(255,230,109,.46)' : 'rgba(61,245,255,.42)';
    ctx.lineWidth = Math.max(1, r * 0.11);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, TAU);
    ctx.stroke();

    // Spinning diamond
    ctx.save();
    ctx.rotate(Math.PI / 4 + Math.sin(st.time * 2.2 + o.x * 0.004) * 0.28);
    var side = r * 1.12;
    roundRect(-side / 2, -side / 2, side, side, r * 0.2);
    var gem = ctx.createLinearGradient(-side / 2, -side / 2, side / 2, side / 2);
    if (big) {
      gem.addColorStop(0, '#fffbe0');
      gem.addColorStop(0.45, '#ffe66d');
      gem.addColorStop(1, '#ff6a5e');
    } else {
      gem.addColorStop(0, '#f2ffff');
      gem.addColorStop(0.42, '#3df5ff');
      gem.addColorStop(1, '#7a5cff');
    }
    ctx.fillStyle = gem;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.stroke();

    var inner = side * 0.36;
    roundRect(-inner / 2, -inner / 2, inner, inner, r * 0.07);
    ctx.fillStyle = 'rgba(8,4,24,.5)';
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  function drawStrip(s, st, painted) {
    var seg = s.seg;
    var p1 = s.p1;
    var p2 = s.p2;
    var y1 = Math.min(p1.y, H + 180);
    var y2 = p2.y;
    if (!(y2 < y1)) return;

    if(!painted) drawAsphalt(seg,p1,p2,y1,y2);
    drawProps(s,st);
  }

  function drawAsphalt(seg,p1,p2,y1,y2){
    var band = Math.floor(seg.index / 2) % 2;

    // Alternating ground bands
    ctx.fillStyle = band ? C.groundA : C.groundB;
    ctx.fillRect(0, y2 - 0.6, W, (y1 - y2) + 1.6);

    // Shoulder glow strips
    ctx.fillStyle = band ? C.shoulderA : C.shoulderB;
    ctx.beginPath();
    quadAdd(p1, p2, -1.36, -1.04, y1, y2);
    quadAdd(p1, p2, 1.04, 1.36, y1, y2);
    ctx.fill();

    // Road surface
    ctx.fillStyle = band ? C.roadA : C.roadB;
    quadPath(p1, p2, -1.02, 1.02, y1, y2);
    ctx.fill();

    // Neon rumble strips, batched left and right
    var rumbleColor = Math.floor(seg.index / 3) % 2 === 0 ? C.cyan : C.pink;
    ctx.fillStyle = rumbleColor;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    quadAdd(p1, p2, -1.15, -1.048, y1, y2);
    quadAdd(p1, p2, 1.048, 1.15, y1, y2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Lane dashes
    if (seg.index % 8 < 4 && p1.w > 20) {
      ctx.fillStyle = 'rgba(255,240,214,.56)';
      ctx.beginPath();
      quadAdd(p1, p2, -1 / 3 - 0.015, -1 / 3 + 0.015, y1, y2);
      quadAdd(p1, p2, 1 / 3 - 0.015, 1 / 3 + 0.015, y1, y2);
      ctx.fill();
    }

  }

  function drawProps(s,st){
    var seg=s.seg, p1=s.objectBase, p2=s.p2;
    if (seg.decor && p1.w*dpr > 12) {
      if (seg.decor.type === 'arch') drawArch(p1, p2, seg.decor, st);
      else drawPole(p1, p2, seg.decor, st);
    }

    for (var o = 0; o < seg.objects.length; o++) {
      if (!seg.objects[o].hit) drawObstacle(seg, seg.objects[o], p1, p2, st);
    }
    for (var q = 0; q < seg.pickups.length; q++) {
      if (!seg.pickups[q].taken) drawPickup(seg.pickups[q], p1, p2, seg, st);
    }
  }

  function drawRoad(st) {
    var camZ = st.posZ - K.PLAYER_Z;
    var base = Math.floor(camZ / L);
    var basePercent = (camZ - base * L) / L;
    var camY = SB.track.yAt(st.posZ) + K.CAM_HEIGHT;
    var camX = st.playerX * K.ROAD_W;

    var x = 0;
    var dx = -(SB.track.get(Math.max(0, base)).curve * basePercent);
    var strips = [];

    // Distant strips project to fractions of a pixel beneath the fog.
    // Sample the track curvature at every segment, but merge small strips.
    var far = Math.min(K.DRAW_DIST, 76);
    var near = null;
    for (var n = 0; n < far; n++) {
      var idx = base + n;
      if (idx < 0) continue;
      var seg = SB.track.get(idx);

      var off1 = x - camX;
      var off2 = x + dx - camX;
      x += dx;
      dx += seg.curve;

      var z1 = idx * L - camZ;
      var z2 = z1 + L;
      if (z1 <= 1 || z2 <= 1) continue;

      var s1 = K.CAM_DEPTH / z1;
      var s2 = K.CAM_DEPTH / z2;
      var p1 = {
        x: W * 0.5 + s1 * off1 * W * 0.5,
        y: horizon - s1 * (seg.y1 - camY) * H * 0.5,
        w: s1 * K.ROAD_W * W * 0.5,
        scale: s1
      };
      var p2 = {
        x: W * 0.5 + s2 * off2 * W * 0.5,
        y: horizon - s2 * (seg.y2 - camY) * H * 0.5,
        w: s2 * K.ROAD_W * W * 0.5,
        scale: s2
      };

      if (p2.y > H + 36) continue;
      if (p2.y >= p1.y) { near = null; continue; }

      if (!near) near = p1;
      if ((near.y - p2.y)*dpr < 1.8 && n+1 < far &&
          !seg.objects.length && !seg.pickups.length) continue;
      strips.push({ seg: seg, p1: near, p2: p2, objectBase: p1 });
      near = null;
    }

    var painted=false;
    if(highway){
      try{highway(strips,skyPan);painted=true;}catch(e){highway=null;console.warn(String(e));drawSky(st,skyPan);}
    }
    for (var i = strips.length - 1; i >= 0; i--) drawStrip(strips[i], st, painted);
  }

  /* ---------- Atmosphere and speed streaks ---------- */
  function drawAtmosphere(st, boosting) {
    var fogEnd = horizon + H * 0.2;
    var fog = ctx.createLinearGradient(0, horizon - H * 0.012, 0, fogEnd);
    fog.addColorStop(0, 'rgba(70,22,104,.94)');
    fog.addColorStop(0.35, 'rgba(52,16,88,.5)');
    fog.addColorStop(1, 'rgba(30,10,60,0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizon - H * 0.012, W, H * 0.212);

    // Soft top shade keeps the HUD legible over bright skies
    var topH = Math.min(130, H * 0.22);
    var topShade = ctx.createLinearGradient(0, 0, 0, topH);
    topShade.addColorStop(0, 'rgba(4,1,16,.5)');
    topShade.addColorStop(1, 'rgba(4,1,16,0)');
    ctx.fillStyle = topShade;
    ctx.fillRect(0, 0, W, topH);

    if (boosting) {
      var strength = SB.reducedMotion ? 0.55 : 1;
      var bg = ctx.createRadialGradient(W * 0.5, H * 0.56, Math.min(W, H) * 0.28, W * 0.5, H * 0.56, Math.max(W, H) * 0.72);
      bg.addColorStop(0, 'rgba(61,245,255,0)');
      bg.addColorStop(0.72, 'rgba(61,245,255,' + (0.05 * strength).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(255,62,165,' + (0.2 * strength).toFixed(3) + ')');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawSpeedLines(st, speedRatio, boosting) {
    var intensity = U.clamp((speedRatio - 0.58) / 0.75, 0, 1);
    if (boosting) intensity = Math.max(intensity, 0.82);
    if (st.mode === 'menu') intensity *= 0.45;
    if (SB.reducedMotion) intensity *= 0.4;
    if (intensity <= 0.02) return;

    var span = Math.max(W, H);
    var cx = W * 0.5;
    var cy = horizon + H * 0.06;
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < 26; i++) {
      var angle = (i * 137.508 + 11) * Math.PI / 180;
      var ca = Math.cos(angle);
      var sa = Math.sin(angle);
      if (sa < -0.25) continue;
      var seed = (i * 0.6180339) % 1;
      var phase = (st.time * (0.5 + speedRatio * 0.6) + seed) % 1;
      if (phase < 0.18) continue;
      var r0 = (0.14 + phase * 0.9) * span;
      var len = (0.05 + 0.12 * phase) * span * (boosting ? 1.35 : 0.85);
      var x0 = cx + ca * r0;
      var y0 = cy + sa * r0 * 0.72;
      var x1 = cx + ca * (r0 + len);
      var y1 = cy + sa * (r0 + len) * 0.72;
      var a = intensity * (0.07 + 0.2 * phase) * (boosting ? 1.35 : 1);
      ctx.strokeStyle = boosting
        ? 'rgba(140,248,255,' + a.toFixed(3) + ')'
        : 'rgba(255,224,244,' + a.toFixed(3) + ')';
      ctx.lineWidth = (boosting ? 1.4 : 1) + phase * (boosting ? 1.2 : 0.4);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- Bike ---------- */
  function roundRect(x, y, w, h, r) {
    var rr = Math.min(Math.abs(r || 0), Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function drawBike(st, boosting) {
    var cx = W * 0.5;
    var gy = groundY;
    var h = bikeH;

    ctx.save();
    ctx.translate(cx, gy);

    // Ground glow
    var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.68);
    glow.addColorStop(0, boosting ? 'rgba(61,245,255,.46)' : 'rgba(255,62,165,.32)');
    glow.addColorStop(0.5, boosting ? 'rgba(124,92,255,.2)' : 'rgba(61,245,255,.12)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1, 0.34);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, h * 0.68, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Contact shadow
    ctx.fillStyle = 'rgba(3,1,12,.58)';
    ctx.beginPath();
    ctx.ellipse(0, 0, h * 0.35, h * 0.065, 0, 0, TAU);
    ctx.fill();

    var tilt = U.clamp(st.steerVisual * 0.28 + st.curveVisual * 0.012, -0.4, 0.4);
    if (st.mode === 'gameover') tilt += 0.46;
    ctx.rotate(tilt);

    var blink = st.invuln > 0 && Math.floor(st.time * 22) % 2 === 0;
    ctx.globalAlpha = blink ? 0.42 : 1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Exhaust flames (under everything else)
    if (boosting) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var side = -1; side <= 1; side += 2) {
        var fx = side * h * 0.185;
        var fy = -h * 0.27;
        var len = h * (0.17 + 0.05 * Math.sin(st.time * 38 + side * 1.6) + 0.025 * Math.sin(st.time * 61 + side * 0.7));
        var fg = ctx.createLinearGradient(0, fy, 0, fy + len);
        fg.addColorStop(0, 'rgba(255,255,255,.96)');
        fg.addColorStop(0.25, 'rgba(61,245,255,.92)');
        fg.addColorStop(0.68, 'rgba(124,92,255,.65)');
        fg.addColorStop(1, 'rgba(255,62,165,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.moveTo(fx - h * 0.045, fy);
        ctx.quadraticCurveTo(fx - h * 0.075, fy + len * 0.55, fx + side * h * 0.02, fy + len);
        ctx.quadraticCurveTo(fx + h * 0.07, fy + len * 0.55, fx + h * 0.045, fy);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Rear tire
    roundRect(-h * 0.105, -h * 0.35, h * 0.21, h * 0.35, h * 0.06);
    ctx.fillStyle = '#06040f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(61,245,255,.5)';
    ctx.lineWidth = Math.max(1, h * 0.009);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(61,245,255,.85)';
    ctx.lineWidth = Math.max(1, h * 0.014);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.175, h * 0.058, h * 0.135, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.2)';
    ctx.lineWidth = Math.max(1, h * 0.008);
    ctx.beginPath();
    ctx.moveTo(-h * 0.078, -h * 0.24);
    ctx.lineTo(h * 0.078, -h * 0.24);
    ctx.moveTo(-h * 0.084, -h * 0.13);
    ctx.lineTo(h * 0.084, -h * 0.13);
    ctx.stroke();

    // Fairing
    var bodyGrad = ctx.createLinearGradient(0, -h * 0.92, 0, -h * 0.15);
    bodyGrad.addColorStop(0, '#35257e');
    bodyGrad.addColorStop(0.45, '#170e3e');
    bodyGrad.addColorStop(1, '#080416');
    ctx.beginPath();
    ctx.moveTo(-h * 0.156, -h * 0.2);
    ctx.bezierCurveTo(-h * 0.25, -h * 0.35, -h * 0.23, -h * 0.55, -h * 0.17, -h * 0.66);
    ctx.lineTo(-h * 0.11, -h * 0.86);
    ctx.quadraticCurveTo(0, -h * 0.93, h * 0.11, -h * 0.86);
    ctx.lineTo(h * 0.17, -h * 0.66);
    ctx.bezierCurveTo(h * 0.23, -h * 0.55, h * 0.25, -h * 0.35, h * 0.156, -h * 0.2);
    ctx.quadraticCurveTo(0, -h * 0.14, -h * 0.156, -h * 0.2);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Center light stripe
    ctx.fillStyle = 'rgba(61,245,255,.72)';
    ctx.beginPath();
    ctx.moveTo(-h * 0.024, -h * 0.86);
    ctx.lineTo(h * 0.024, -h * 0.86);
    ctx.lineTo(h * 0.04, -h * 0.4);
    ctx.lineTo(-h * 0.04, -h * 0.4);
    ctx.closePath();
    ctx.fill();

    // Side accent panels
    ctx.fillStyle = 'rgba(61,245,255,.7)';
    ctx.beginPath();
    ctx.moveTo(-h * 0.198, -h * 0.54);
    ctx.lineTo(-h * 0.13, -h * 0.63);
    ctx.lineTo(-h * 0.112, -h * 0.58);
    ctx.lineTo(-h * 0.184, -h * 0.49);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,62,165,.82)';
    ctx.beginPath();
    ctx.moveTo(h * 0.198, -h * 0.54);
    ctx.lineTo(h * 0.13, -h * 0.63);
    ctx.lineTo(h * 0.112, -h * 0.58);
    ctx.lineTo(h * 0.184, -h * 0.49);
    ctx.closePath();
    ctx.fill();

    // Fairing outline
    var rimGrad = ctx.createLinearGradient(-h * 0.25, 0, h * 0.25, 0);
    rimGrad.addColorStop(0, 'rgba(61,245,255,.88)');
    rimGrad.addColorStop(0.5, 'rgba(150,130,255,.5)');
    rimGrad.addColorStop(1, 'rgba(255,62,165,.9)');
    ctx.strokeStyle = rimGrad;
    ctx.lineWidth = Math.max(1.2, h * 0.016);
    ctx.beginPath();
    ctx.moveTo(-h * 0.156, -h * 0.2);
    ctx.bezierCurveTo(-h * 0.25, -h * 0.35, -h * 0.23, -h * 0.55, -h * 0.17, -h * 0.66);
    ctx.lineTo(-h * 0.11, -h * 0.86);
    ctx.quadraticCurveTo(0, -h * 0.93, h * 0.11, -h * 0.86);
    ctx.lineTo(h * 0.17, -h * 0.66);
    ctx.bezierCurveTo(h * 0.23, -h * 0.55, h * 0.25, -h * 0.35, h * 0.156, -h * 0.2);
    ctx.quadraticCurveTo(0, -h * 0.14, -h * 0.156, -h * 0.2);
    ctx.closePath();
    ctx.stroke();

    // Exhaust pipes
    for (var e = -1; e <= 1; e += 2) {
      roundRect(e * h * 0.185 - h * 0.032, -h * 0.285, h * 0.064, h * 0.085, h * 0.028);
      ctx.fillStyle = '#0c0820';
      ctx.fill();
      ctx.strokeStyle = 'rgba(61,245,255,.6)';
      ctx.lineWidth = Math.max(1, h * 0.009);
      ctx.stroke();
    }

    // Emblem
    ctx.save();
    ctx.translate(0, -h * 0.505);
    ctx.rotate(Math.PI / 4);
    var es = h * 0.07;
    ctx.fillStyle = 'rgba(61,245,255,.92)';
    ctx.fillRect(-es / 2, -es / 2, es, es);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(-es * 0.2, -es * 0.2, es * 0.4, es * 0.4);
    ctx.restore();

    // Tail light
    ctx.save();
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = h * 0.16;
    roundRect(-h * 0.17, -h * 0.378, h * 0.34, h * 0.046, h * 0.022);
    ctx.fillStyle = '#ff3ea5';
    ctx.fill();
    ctx.restore();
    roundRect(-h * 0.12, -h * 0.37, h * 0.24, h * 0.017, h * 0.008);
    ctx.fillStyle = 'rgba(255,240,250,.92)';
    ctx.fill();

    // Rider torso
    var torso = ctx.createLinearGradient(0, -h * 0.88, 0, -h * 0.5);
    torso.addColorStop(0, '#2b2164');
    torso.addColorStop(1, '#0a0620');
    ctx.beginPath();
    ctx.moveTo(-h * 0.155, -h * 0.86);
    ctx.quadraticCurveTo(-h * 0.225, -h * 0.72, -h * 0.16, -h * 0.52);
    ctx.quadraticCurveTo(0, -h * 0.47, h * 0.16, -h * 0.52);
    ctx.quadraticCurveTo(h * 0.225, -h * 0.72, h * 0.155, -h * 0.86);
    ctx.closePath();
    ctx.fillStyle = torso;
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,140,255,.3)';
    ctx.lineWidth = Math.max(1, h * 0.008);
    ctx.stroke();

    // Spine light
    ctx.strokeStyle = 'rgba(61,245,255,.72)';
    ctx.lineWidth = Math.max(1.5, h * 0.018);
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.835);
    ctx.lineTo(0, -h * 0.54);
    ctx.stroke();

    // Handlebars and mirrors
    ctx.strokeStyle = '#0a0618';
    ctx.lineWidth = h * 0.035;
    ctx.beginPath();
    ctx.moveTo(-h * 0.3, -h * 0.675);
    ctx.lineTo(h * 0.3, -h * 0.675);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(234,252,255,.78)';
    ctx.lineWidth = h * 0.012;
    ctx.beginPath();
    ctx.moveTo(-h * 0.29, -h * 0.675);
    ctx.lineTo(-h * 0.225, -h * 0.675);
    ctx.moveTo(h * 0.225, -h * 0.675);
    ctx.lineTo(h * 0.29, -h * 0.675);
    ctx.stroke();

    for (var m = -1; m <= 1; m += 2) {
      ctx.strokeStyle = 'rgba(200,242,255,.6)';
      ctx.lineWidth = Math.max(1, h * 0.012);
      ctx.beginPath();
      ctx.moveTo(m * h * 0.22, -h * 0.69);
      ctx.lineTo(m * h * 0.255, -h * 0.79);
      ctx.stroke();
      ctx.fillStyle = 'rgba(10,6,26,.9)';
      ctx.strokeStyle = 'rgba(61,245,255,.65)';
      ctx.beginPath();
      ctx.ellipse(m * h * 0.258, -h * 0.805, h * 0.036, h * 0.024, m * -0.25, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }

    // Arms
    for (var a = -1; a <= 1; a += 2) {
      var sx = a * h * 0.15;
      var sy = -h * 0.83;
      var ex = a * h * 0.235;
      var ey = -h * 0.735;
      var hx = a * h * 0.275;
      var hy = -h * 0.675;
      ctx.strokeStyle = '#171034';
      ctx.lineWidth = h * 0.07;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = a < 0 ? 'rgba(255,62,165,.86)' : 'rgba(61,245,255,.86)';
      ctx.lineWidth = h * 0.018;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.fillStyle = '#0d0924';
      ctx.beginPath();
      ctx.arc(hx, hy, h * 0.042, 0, TAU);
      ctx.fill();
    }

    // Handlebar end lights
    for (var g = -1; g <= 1; g += 2) {
      ctx.save();
      ctx.shadowColor = g < 0 ? '#3df5ff' : '#ff3ea5';
      ctx.shadowBlur = h * 0.09;
      ctx.fillStyle = g < 0 ? '#c9fcff' : '#ffc4e5';
      ctx.beginPath();
      ctx.arc(g * h * 0.3, -h * 0.675, h * 0.02, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // Collar
    roundRect(-h * 0.085, -h * 0.928, h * 0.17, h * 0.07, h * 0.03);
    ctx.fillStyle = '#0c0722';
    ctx.fill();

    // Helmet
    var hr = h * 0.112;
    var hyc = -h * 1.005;
    var hel = ctx.createLinearGradient(-hr, hyc - hr, hr, hyc + hr);
    hel.addColorStop(0, '#4d3da6');
    hel.addColorStop(0.45, '#1e1550');
    hel.addColorStop(1, '#080416');
    ctx.beginPath();
    ctx.arc(0, hyc, hr, 0, TAU);
    ctx.fillStyle = hel;
    ctx.fill();
    ctx.strokeStyle = 'rgba(61,245,255,.74)';
    ctx.lineWidth = Math.max(1.2, h * 0.013);
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = h * 0.1;
    ctx.strokeStyle = '#ff7bc4';
    ctx.lineWidth = Math.max(1.4, h * 0.02);
    ctx.beginPath();
    ctx.moveTo(-hr * 0.52, hyc + hr * 0.05);
    ctx.quadraticCurveTo(0, hyc + hr * 0.25, hr * 0.52, hyc + hr * 0.05);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(255,255,255,.22)';
    ctx.beginPath();
    ctx.ellipse(-hr * 0.3, hyc - hr * 0.4, hr * 0.28, hr * 0.14, -0.6, 0, TAU);
    ctx.fill();

    // Core shield while invulnerable
    if (st.invuln > 0) {
      ctx.save();
      ctx.globalAlpha = 0.32 + 0.24 * Math.sin(st.time * 18);
      ctx.strokeStyle = '#3df5ff';
      ctx.lineWidth = Math.max(1.5, h * 0.012);
      if (ctx.setLineDash) ctx.setLineDash([h * 0.09, h * 0.06]);
      ctx.beginPath();
      ctx.arc(0, -h * 0.55, h * 0.7, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  /* ---------- Frame ---------- */
  function frame(st, dt, events) {
    if (!ready || !ctx) return;
    ensureSize();

    processEvents(st, events);
    emitBoostExhaust(dt, st);
    updateParticles(dt);

    var boosting = !!st.boosting;
    var speedRatio = st.mode === 'menu'
      ? DEMO_SPEED_RATIO
      : U.clamp(st.speed / K.MAX_SPEED, 0, 1.36);
    var pan = U.clamp(-(st.curveVisual * 0.018 + st.playerX * 0.045) * W, -W * 0.2, W * 0.2);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (st.shake > 0 && !SB.reducedMotion) {
      var sx = (Math.random() * 2 - 1) * st.shake;
      var sy = (Math.random() * 2 - 1) * st.shake * 0.7;
      ctx.translate(sx, sy);
    }

    drawSky(st, pan);
    drawRoad(st);
    drawAtmosphere(st, boosting);
    drawSpeedLines(st, speedRatio, boosting);
    drawBike(st, boosting);
    drawParticles();
  }

  var DEMO_SPEED_RATIO = 3600 / K.MAX_SPEED;

  SB.render = {
    init: init,
    frame: frame,
    resetFx: resetFx,
    resize: resize
  };
})(window.Switchback = window.Switchback || {});
