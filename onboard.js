/* ZIC Analysis · onboard.html：three.js 由中心线生成 3D 赛道带 + 第一人称/追尾自动跑圈
 * 3D 由中心线示意生成，非真实地形/坡度；速度来自参考模型。
 */
(function () {
  var G = window.ZIC_GEO, Z = window.ZIC;
  var sim = window.ZIC_SIM.build();
  var METERS = sim.meters;
  var $ = function (s) { return document.querySelector(s); };
  var wrap = $('#obwrap'), msg = $('#obmsg'), canvas = $('#obcanvas');

  function fail(text) {
    if (msg) { msg.innerHTML = text; msg.hidden = false; }
    if (canvas) canvas.style.display = 'none';
  }
  if (!window.THREE) { fail('three.js 没加载成功（assets/vendor/three.min.js），3D 视图不可用；<a href="data.html">去看 2D 速度曲线</a>。'); return; }

  var renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    if (!renderer || !renderer.getContext()) renderer = null;
  } catch (e) { renderer = null; }
  if (!renderer) {
    fail('当前浏览器无法创建 WebGL 上下文（可能是无 GPU / 关闭了硬件加速），3D 视图不可用。可以打开硬件加速后重试，或 <a href="data.html">去看 2D 速度曲线</a>。');
    return;
  }

  function fmtLap(s, hundredths) {
    s = Math.max(0, s);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(hundredths ? 2 : 1);
  }

  /* ---------- 场景 ---------- */
  var BG = 0x14263a;
  var scene = new THREE.Scene();
  // 屏幕空间渐变天空（上深下亮，地平线处淡蓝雾）
  (function () {
    var cv = document.createElement('canvas');
    cv.width = 4; cv.height = 256;
    var g = cv.getContext('2d');
    var gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#04070c');
    gr.addColorStop(0.34, '#0a1420');
    gr.addColorStop(0.5, '#14263a');
    gr.addColorStop(1, '#14263a');
    g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    var t = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
  })();
  scene.fog = new THREE.Fog(BG, 150, 1100);
  var camera = new THREE.PerspectiveCamera(72, 1, 0.1, 5000);

  scene.add(new THREE.HemisphereLight(0xa9c8e8, 0x0a1018, 1.15));
  var sun = new THREE.DirectionalLight(0xffffff, 0.9);
  sun.position.set(120, 220, 90);
  scene.add(sun);

  // 地面 + 网格
  var ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshBasicMaterial({ color: 0x101d2b })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  scene.add(ground);
  var grid = new THREE.GridHelper(3200, 320, 0x5a9ad6, 0x33648c);
  grid.position.y = -0.01;
  scene.add(grid);

  /* ---------- 中心线 → CatmullRom 闭合曲线（米） ---------- */
  var scale = METERS / G.totalPx;         // ≈ 0.934 m/px
  var cx = 0, cy = 0;
  G.pts.forEach(function (p) { cx += p[0]; cy += p[1]; });
  cx /= G.pts.length; cy /= G.pts.length;
  var pts3 = G.pts.map(function (p) {
    return new THREE.Vector3((p[0] - cx) * scale, 0, (p[1] - cy) * scale);
  });
  var curve = new THREE.CatmullRomCurve3(pts3, true, 'centripetal', 0.5);
  var curveLen = curve.getLength();
  var UP = new THREE.Vector3(0, 1, 0);

  // 圈距（米）→ 曲线参数 u（按弧长）
  function uAtDist(d) {
    var u = d / curveLen;
    return ((u % 1) + 1) % 1;
  }
  function pointAtDist(d) { return curve.getPointAt(uAtDist(d)); }
  function tangentAtDist(d) { return curve.getTangentAt(uAtDist(d)).normalize(); }
  /* ---------- 推荐走线（外—内—外）：lateral offset（米，+ = 行进方向右侧） ---------- */
  var RL = window.ZIC_RACING || null;
  function racingOffset(d) {
    if (!RL) return 0;
    var x = ((d / RL.step) % RL.n + RL.n) % RL.n;
    var i0 = Math.floor(x), i1 = (i0 + 1) % RL.n, f = x - i0;
    return RL.offsets[i0] * (1 - f) + RL.offsets[i1] * f;
  }
  function pointOnLine(d) {
    var p = pointAtDist(d).clone();
    var tg = tangentAtDist(d);
    var off = racingOffset(d);
    p.x += -tg.z * off;
    p.z += tg.x * off;
    return p;
  }
  function fracToDist(frac) { return frac * METERS; }

  /* ---------- 赛道带 / 白线 / 起终点格纹 ---------- */
  var HALF_W = 6;                          // 12 m 宽
  var SEG = 720;
  function ribbon(offsetL, offsetR, y, color, opts) {
    opts = opts || {};
    var pos = [], idx = [], uv = [];
    for (var i = 0; i <= SEG; i++) {
      var u = (i % SEG) / SEG;
      var p = curve.getPointAt(u);
      var tg = curve.getTangentAt(u).normalize();
      var n = new THREE.Vector3().crossVectors(tg, UP).normalize();
      var l = p.clone().addScaledVector(n, offsetL);
      var r = p.clone().addScaledVector(n, offsetR);
      pos.push(l.x, y, l.z, r.x, y, r.z);
      var vv = i / SEG * (opts.vRepeat || 1);
      uv.push(0, vv, 1, vv);
    }
    for (i = 0; i < SEG; i++) {
      var a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    var mat = opts.map
      ? new THREE.MeshBasicMaterial({ map: opts.map, side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ color: color, side: THREE.DoubleSide, emissive: opts.emissive || 0x000000 });
    return new THREE.Mesh(geo, mat);
  }

  // 柏油带
  var track = ribbon(HALF_W, -HALF_W, 0.03, 0x2a3442, { emissive: 0x0c1219 });
  scene.add(track);
  // 两侧白线（宽 0.3 m，靠内侧 0.5 m）
  scene.add(ribbon(HALF_W - 0.35, HALF_W - 0.65, 0.05, 0xdbe7f3));
  scene.add(ribbon(-HALF_W + 0.65, -HALF_W + 0.35, 0.05, 0xdbe7f3));

  // 推荐走线（外—内—外）：路面上的细黄线，车沿它跑
  (function () {
    if (!window.ZIC_RACING) return;
    var N = 600, pos = [], idx = [];
    for (var i = 0; i <= N; i++) {
      var d = METERS * i / N;
      var p = pointOnLine(d), tg = tangentAtDist(d);
      var n = new THREE.Vector3().crossVectors(tg, UP).normalize();
      var y = 0.06, hw = 0.16;
      var a = p.clone().addScaledVector(n, hw), b = p.clone().addScaledVector(n, -hw);
      pos.push(a.x, y, a.z, b.x, y, b.z);
    }
    for (i = 0; i < N; i++) { var a0 = i * 2, b0 = a0 + 1, c0 = a0 + 2, d0 = a0 + 3; idx.push(a0, c0, b0, b0, c0, d0); }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })));
  })();

  // 路边标杆（每 40 m 一根，红白相间）：给第一人称提供速度参照
  (function () {
    var step = 40, list = [];
    for (var d = 0; d < METERS; d += step) {
      var p = pointAtDist(d), tg = tangentAtDist(d);
      var n = new THREE.Vector3().crossVectors(tg, UP).normalize();
      for (var s = -1; s <= 1; s += 2) list.push({ q: p.clone().addScaledVector(n, s * (HALF_W + 1.8)), d: d });
    }
    var mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.45, 1.5, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }), list.length);
    var dummy = new THREE.Object3D(), col = new THREE.Color();
    list.forEach(function (it, k) {
      dummy.position.set(it.q.x, 0.75, it.q.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      col.setHex((Math.round(it.d / step) % 2 === 0) ? 0xf2f7ff : 0xff4d6d);
      mesh.setColorAt(k, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  })();

  // 起终点格纹（横跨 12 m，长 2.4 m）
  (function () {
    var cv = document.createElement('canvas');
    cv.width = 192; cv.height = 48;
    var g = cv.getContext('2d');
    for (var r = 0; r < 3; r++) for (var c = 0; c < 12; c++) {
      g.fillStyle = ((r + c) % 2) ? '#0a0f16' : '#e6eef8';
      g.fillRect(c * 16, r * 16, 16, 16);
    }
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    var p = curve.getPointAt(0);
    var tg = curve.getTangentAt(0).normalize();
    var n = new THREE.Vector3().crossVectors(tg, UP).normalize();
    var L = 2.4, y = 0.07;
    var a = p.clone().addScaledVector(n, HALF_W).addScaledVector(tg, -L / 2);
    var b = p.clone().addScaledVector(n, -HALF_W).addScaledVector(tg, -L / 2);
    var c2 = p.clone().addScaledVector(n, -HALF_W).addScaledVector(tg, L / 2);
    var d = p.clone().addScaledVector(n, HALF_W).addScaledVector(tg, L / 2);
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([a.x, y, a.z, b.x, y, b.z, c2.x, y, c2.z, d.x, y, d.z], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    var m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    scene.add(m);
  })();

  /* ---------- 弯号 Sprite 标签 ---------- */
  function shortName(c) {
    var s = String(c.title || '').replace(/^T\d+\s*([–\-]\s*T\d+)?\s*/, '').trim();
    if (!s) s = c.type || '';
    return s.slice(0, 7);
  }
  function makeLabel(id, sub) {
    var cv = document.createElement('canvas');
    cv.width = 256; cv.height = 128;
    var g = cv.getContext('2d');
    g.fillStyle = 'rgba(10,15,22,0.82)';
    g.beginPath();
    if (g.roundRect) g.roundRect(8, 8, 240, 112, 22); else g.rect(8, 8, 240, 112);
    g.fill();
    g.strokeStyle = '#ffb020'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#e6eef8'; g.textAlign = 'center';
    g.font = 'bold 56px "WenQuanYi Zen Hei","PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(id, 128, 62);
    g.fillStyle = '#9fc0e0';
    g.font = '26px "WenQuanYi Zen Hei","PingFang SC","Microsoft YaHei",sans-serif';
    g.fillText(sub, 128, 100);
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: true }));
    sp.scale.set(11, 5.5, 1);
    return sp;
  }
  sim.corners.forEach(function (c) {
    var zc = Z.corners[c.n - 1] || {};
    var sp = makeLabel(c.id, shortName(zc));
    var p = pointAtDist(c.dist);
    sp.position.set(p.x, 5.8, p.z);
    scene.add(sp);
  });

  /* ---------- 车（追尾视角可见） ---------- */
  var car = new THREE.Group();
  var body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 4.3), new THREE.MeshLambertMaterial({ color: 0xd93a55, emissive: 0x3a0c14 }));
  body.position.y = 0.55;
  var cabin = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 1.9), new THREE.MeshLambertMaterial({ color: 0x1b2634, emissive: 0x0a1018 }));
  cabin.position.set(0, 1.0, -0.35);
  var wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 0.5), new THREE.MeshLambertMaterial({ color: 0xffb020 }));
  wing.position.set(0, 1.1, -1.9);
  car.add(body, cabin, wing);
  scene.add(car);

  /* ---------- 状态与 HUD ---------- */
  var state = { playing: false, t: 0, speed: 1, view: 'tv', started: false };
  var obCorner = $('#obCorner'), obSpeed = $('#obSpeed'), obDist = $('#obDist'), obTime = $('#obTime'), obPlay = $('#obPlay');
  var obLap = $('#obLap');
  if (obLap) obLap.textContent = fmtLap(sim.lap);

  function setPlayLabel() {
    obPlay.textContent = state.playing ? '⏸ 暂停' : (state.started && state.t > 0 && state.t < sim.lap ? '▶ 继续' : '▶ 开始');
  }
  function updateHud() {
    var s = sim.atTime(state.t);
    obCorner.textContent = s.corner;
    obSpeed.textContent = Math.round(s.v);
    obDist.textContent = Math.round(s.dist) + ' m';
    obTime.textContent = fmtLap(state.t) + ' / ' + fmtLap(sim.lap);
  }

  function updateCamera() {
    var d = sim.atTime(state.t).dist;
    var p = pointOnLine(d);
    var wantFov = state.view === 'fp' ? 72 : (state.view === 'chase' ? 66 : 60);
    if (Math.abs(camera.fov - wantFov) > 0.01) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
    if (state.view === 'chase') {
      var pb = pointOnLine(d - 7);
      camera.position.set(pb.x, 3.0, pb.z);
      var la = pointOnLine(d + 8);
      camera.lookAt(la.x, 1.1, la.z);
      car.visible = true;
      car.position.set(p.x, 0.03, p.z);
      var tg = tangentAtDist(d);
      car.lookAt(p.x + tg.x, 0.03, p.z + tg.z);
    } else if (state.view === 'tv') {
      /* 第三人称：高位跟随（相当于赛道转播机位），看得见车与整段弯道 */
      var back = 16, side = 5, high = 5.0;
      var pb2 = pointOnLine(d - back);
      var tb = tangentAtDist(d - back);
      var nx = -tb.z, nz = tb.x;
      camera.position.set(pb2.x + nx * side, high, pb2.z + nz * side);
      var la2 = pointOnLine(d + 16);
      camera.lookAt(la2.x, 0.6, la2.z);
      car.visible = true;
      car.position.set(p.x, 0.03, p.z);
      var tg2 = tangentAtDist(d);
      car.lookAt(p.x + tg2.x, 0.03, p.z + tg2.z);
    } else {
      camera.position.set(p.x, 1.2, p.z);
      var lk = pointOnLine(d + 25);
      camera.lookAt(lk.x, 1.05, lk.z);
      car.visible = false;
    }
  }

  function resize() {
    var w = wrap.clientWidth || 800, h = wrap.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  /* ---------- 循环 ---------- */
  var last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min(0.1, Math.max(0, (ts - last) / 1000));
    last = ts;
    if (state.playing) {
      state.t += dt * state.speed;
      if (state.t >= sim.lap) { state.t = sim.lap; state.playing = false; setPlayLabel(); }
    }
    updateCamera();
    updateHud();
    audioUpdate();
    renderer.render(scene, camera);
  }

  /* ---------- 音效（Web Audio 合成，无外部音频文件） ---------- */
  var audio = { ctx: null, on: false };
  function initAudio() {
    if (audio.ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    var ctx = audio.ctx = new AC();
    var master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // 引擎：锯齿 + 方波 → 低通
    var o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    var o2 = ctx.createOscillator(); o2.type = 'square';
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 1.1;
    var eg = ctx.createGain(); eg.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(eg); eg.connect(master);
    o1.start(); o2.start();
    // 胎噪：白噪声 → 带通
    var len = (ctx.sampleRate * 1.5) | 0;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    var bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 5;
    var ng = ctx.createGain(); ng.gain.value = 0;
    noise.connect(bp); bp.connect(ng); ng.connect(master); noise.start();
    audio.master = master; audio.o1 = o1; audio.o2 = o2; audio.lp = lp; audio.eg = eg; audio.ng = ng; audio.bp = bp;
    return true;
  }
  function audioUpdate() {
    if (!audio.ctx) return;
    var t = audio.ctx.currentTime;
    var s = sim.atTime(state.t);
    var v = s.v / 3.6;                       // m/s
    var on = audio.on && state.playing;
    audio.master.gain.setTargetAtTime(on ? 0.45 : 0, t, 0.1);
    if (!on) { audio.ng.gain.setTargetAtTime(0, t, 0.05); return; }
    var f = 44 + v * 1.55;                    // Hz
    audio.o1.frequency.setTargetAtTime(f, t, 0.04);
    audio.o2.frequency.setTargetAtTime(f * 2.01, t, 0.04);
    audio.lp.frequency.setTargetAtTime(420 + v * 20, t, 0.1);
    audio.eg.gain.setTargetAtTime(0.13 + Math.min(0.16, v / 320), t, 0.1);
    // 横向 G：用前后切线的夹角估曲率
    var t1 = tangentAtDist(s.dist - 6), t2 = tangentAtDist(s.dist + 6);
    var ang = Math.acos(Math.max(-1, Math.min(1, t1.dot(t2))));
    var kappa = ang / 12;                     // 1/m
    var latG = v * v * kappa / 9.81;
    var sq = Math.max(0, Math.min(1, (latG - 0.85) / 0.9));
    audio.ng.gain.setTargetAtTime(sq * 0.22, t, 0.06);
    audio.bp.frequency.setTargetAtTime(950 + sq * 500, t, 0.15);
  }
  var obSound = $('#obSound');
  function setSoundUi() {
    if (!obSound) return;
    obSound.textContent = audio.on ? '🔊 音效开' : '🔇 音效';
    obSound.setAttribute('aria-pressed', audio.on ? 'true' : 'false');
    obSound.classList.toggle('primary', false);
  }
  if (obSound) obSound.addEventListener('click', function () {
    audio.on = !audio.on;
    if (audio.on) { if (initAudio() && audio.ctx.state === 'suspended') audio.ctx.resume(); }
    try { localStorage.setItem('zic_sound', audio.on ? '1' : '0'); } catch (e) {}
    setSoundUi();
  });
  try { if (localStorage.getItem('zic_sound') === '1') { audio.on = true; } } catch (e) {}
  setSoundUi();

  /* ---------- 按钮 ---------- */
  obPlay.addEventListener('click', function () {
    if (audio.on) { if (initAudio() && audio.ctx.state === 'suspended') audio.ctx.resume(); }
    if (state.playing) { state.playing = false; }
    else {
      if (state.t >= sim.lap) state.t = 0;
      state.playing = true; state.started = true;
    }
    setPlayLabel();
  });
  $('#obReset').addEventListener('click', function () {
    state.playing = false; state.t = 0; state.started = false;
    setPlayLabel(); updateCamera(); updateHud();
  });
  Array.prototype.forEach.call(document.querySelectorAll('#obView button'), function (b) {
    b.addEventListener('click', function () {
      var v = b.dataset.view;
      state.view = (v === 'chase' || v === 'fp' || v === 'tv') ? v : 'tv';
      Array.prototype.forEach.call(document.querySelectorAll('#obView button'), function (x) { x.classList.toggle('on', x === b); });
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('#obSpd button'), function (b) {
    b.addEventListener('click', function () {
      state.speed = +b.dataset.spd || 1;
      Array.prototype.forEach.call(document.querySelectorAll('#obSpd button'), function (x) { x.classList.toggle('on', x === b); });
    });
  });

  // 首帧先渲染，再进入循环
  updateCamera();
  updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);

  window.ZIC_ONBOARD = { state: state, sim: sim, renderer: renderer, scene: scene, camera: camera, curve: curve, curveLen: curveLen };
})();
