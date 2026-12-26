/* ZIC Analysis · data.html：D3 速度–距离曲线 + 跑一圈动画 */
(function () {
  var Z = window.ZIC, M = window.ZIC_MAP, G = window.ZIC_GEO, d3 = window.d3;
  var sim = window.ZIC_SIM.build();
  var METERS = sim.meters;
  var $ = function (s) { return document.querySelector(s); };

  var state = {
    mode: (function () { try { return localStorage.getItem('lm_mode') === 'pro' ? 'pro' : 'novice'; } catch (e) { return 'novice'; } })(),
    labels: true,
    speed: 1
  };
  document.body.classList.toggle('hide-pro', state.mode !== 'pro');

  function fmtLap(s, hundredths) {
    s = Math.max(0, s);
    var m = Math.floor(s / 60), r = s - m * 60;
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(hundredths ? 2 : 1);
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- KPI ---------- */
  $('#kpiLap').innerHTML = fmtLap(sim.lap) + '<small>估算</small>';
  $('#kpiTop').innerHTML = Math.round(sim.top) + '<small>km/h</small>';
  $('#kpiMin').innerHTML = Math.round(sim.min) + '<small>km/h</small>';
  $('#kpiAvg').innerHTML = Math.round(sim.avg) + '<small>km/h</small>';

  /* ---------- 赛道动画地图 ---------- */
  d3.select('#dmTrack').attr('d', M.d);
  var dmSpots = d3.select('#dmSpots');
  sim.corners.forEach(function (c) {
    var a = M.anchors[String(c.n)] || [0, 0];
    var g = dmSpots.append('g').attr('class', 'cspot' + (c.n >= 10 ? ' small' : '')).attr('transform', 'translate(' + a[0] + ',' + a[1] + ')');
    g.append('circle').attr('r', 22);
    g.append('text').text(c.n);
  });
  var dmDot = d3.select('#dmDot');

  function ptAt(px) {
    var cum = G.cum, pts = G.pts, n = pts.length, total = G.totalPx;
    px = ((px % total) + total) % total;
    if (px <= cum[n - 1]) {
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] <= px) lo = mid; else hi = mid; }
      var f = (px - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
      return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f];
    }
    var f2 = (px - cum[n - 1]) / ((total - cum[n - 1]) || 1);
    return [pts[n - 1][0] + (pts[0][0] - pts[n - 1][0]) * f2, pts[n - 1][1] + (pts[0][1] - pts[n - 1][1]) * f2];
  }
  function moveDot(dist) {
    var p = ptAt(dist / METERS * G.totalPx);
    dmDot.attr('transform', 'translate(' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ')');
  }

  /* ---------- 曲线 ---------- */
  var svg = d3.select('#chart');
  var wrap = $('#chartWrap');
  var tip = $('#tip');
  var chartState = { x: null, y: null, cursor: null, labels: null, W: 0, H: 0, mg: null };

  // 分段边界：S1/S2/S3 之间取相邻弯心中点
  function sectorBounds() {
    var secs = [1, 2, 3], bounds = [0];
    for (var k = 0; k < secs.length - 1; k++) {
      var lastIdx = -1, nextIdx = -1;
      Z.corners.forEach(function (c, i) {
        if (c.sector === secs[k]) lastIdx = i;
        if (c.sector === secs[k + 1] && nextIdx < 0) nextIdx = i;
      });
      bounds.push((sim.corners[lastIdx].dist + sim.corners[nextIdx].dist) / 2);
    }
    bounds.push(METERS);
    return bounds;
  }
  function sectorNames() {
    var out = {};
    Z.corners.forEach(function (c) {
      if (!out[c.sector]) out[c.sector] = { first: c.id, last: c.id };
      out[c.sector].last = c.id;
    });
    return out;
  }
  // 每个弯的刹车区起点 / 弯心 / 出弯加速终点（按模型曲线找坡度转折）
  function cornerProfile(c) {
    var idx = Math.min(Math.round(c.dist / sim.step), sim.dist.length - 1);
    var b = idx, e = idx, eps = 0.05;
    while (b > 0 && sim.v[b - 1] > sim.v[b] + eps) b--;
    while (e < sim.v.length - 1 && sim.v[e + 1] > sim.v[e] + eps) e++;
    return { brakeFrom: sim.dist[b], apex: sim.dist[idx], accelTo: sim.dist[e], modelKmh: sim.v[idx] };
  }

  function renderChart() {
    var W = Math.max(280, Math.floor(wrap.clientWidth || 700));
    var small = W < 620;
    var H = Math.round(Math.min(430, Math.max(240, W * 0.42)));
    var mg = { t: small ? 74 : 56, r: small ? 8 : 14, b: small ? 38 : 44, l: small ? 36 : 48 };
    svg.selectAll('*').remove();
    svg.attr('viewBox', '0 0 ' + W + ' ' + H).attr('width', W).attr('height', H);
    var x = d3.scaleLinear().domain([0, METERS]).range([mg.l, W - mg.r]);
    var y = d3.scaleLinear().domain([0, 270]).range([H - mg.b, mg.t]);
    chartState.x = x; chartState.y = y; chartState.W = W; chartState.H = H; chartState.mg = mg;

    var defs = svg.append('defs');
    var grad = defs.append('linearGradient').attr('id', 'vgrad').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 1);
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#59d3ff').attr('stop-opacity', 0.42);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#59d3ff').attr('stop-opacity', 0.02);

    // 分段底色
    var sb = sectorBounds(), sn = sectorNames();
    var secCol = { 1: '#59d3ff', 2: '#ffb020', 3: '#35d07f' };
    var sbands = svg.append('g').attr('class', 'sbands');
    [1, 2, 3].forEach(function (s, i) {
      var a = sb[i], b = sb[i + 1];
      sbands.append('rect').attr('x', x(a)).attr('y', mg.t).attr('width', Math.max(0, x(b) - x(a))).attr('height', H - mg.t - mg.b)
        .attr('fill', secCol[s]).attr('fill-opacity', 0.05);
      var t = sbands.append('text').attr('x', x(a) + 6).attr('y', H - mg.b - 7).attr('fill', secCol[s]).attr('font-size', small ? 10 : 11).attr('font-weight', 700);
      t.text('S' + s);
      if (!small) t.append('tspan').attr('dx', 5).attr('fill', '#8ea3bd').attr('font-weight', 400).text(sn[s].first + '–' + sn[s].last);
    });

    // 网格 + y 轴
    var yt = [0, 50, 100, 150, 200, 250];
    var gy = svg.append('g');
    gy.selectAll('line').data(yt).join('line')
      .attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', function (d) { return y(d); }).attr('y2', function (d) { return y(d); })
      .attr('stroke', '#1c2a3a').attr('stroke-width', 1);
    gy.selectAll('text').data(yt).join('text')
      .attr('x', mg.l - 6).attr('y', function (d) { return y(d) + 3.5; }).attr('text-anchor', 'end')
      .attr('fill', '#8ea3bd').attr('font-size', small ? 10 : 11).text(function (d) { return d; });
    svg.append('text').attr('x', mg.l - 6).attr('y', mg.t - 4).attr('text-anchor', 'end').attr('fill', '#8ea3bd').attr('font-size', small ? 9.5 : 10.5).text('km/h');
    svg.append('text').attr('x', W - mg.r).attr('y', H - 4).attr('text-anchor', 'end').attr('fill', '#8ea3bd').attr('font-size', small ? 9.5 : 10.5).text('距离 m →');
    // x 轴
    var xt = [0, 1000, 2000, 3000, 4000];
    svg.append('g').selectAll('text').data(xt).join('text')
      .attr('x', function (d) { return x(d); }).attr('y', H - mg.b + 16).attr('text-anchor', 'middle')
      .attr('fill', '#8ea3bd').attr('font-size', small ? 10 : 11).text(function (d) { return d; });
    svg.append('line').attr('x1', mg.l).attr('x2', W - mg.r).attr('y1', H - mg.b).attr('y2', H - mg.b).attr('stroke', '#2a3b4e');

    // 进阶：刹车区 / 出弯加速段底色 + 短注
    if (state.mode === 'pro') {
      var pg = svg.append('g').attr('class', 'probands');
      sim.corners.forEach(function (c) {
        var pr = cornerProfile(c);
        var xb = x(pr.brakeFrom), xa = x(pr.apex), xe = x(pr.accelTo);
        pg.append('rect').attr('x', xb).attr('y', mg.t).attr('width', Math.max(0, xa - xb)).attr('height', H - mg.t - mg.b).attr('fill', '#ff3b5c').attr('fill-opacity', 0.14);
        pg.append('rect').attr('x', xa).attr('y', mg.t).attr('width', Math.max(0, xe - xa)).attr('height', H - mg.t - mg.b).attr('fill', '#35d07f').attr('fill-opacity', 0.10);
        if (!small) {
          if (xa - xb > 40) pg.append('text').attr('x', (xb + xa) / 2).attr('y', mg.t + 16).attr('text-anchor', 'middle').attr('fill', '#ff8a9e').attr('font-size', 9.5).attr('stroke', '#0a0f16').attr('stroke-width', 3).attr('paint-order', 'stroke').text('刹车 ' + Math.round(pr.apex - pr.brakeFrom) + 'm');
          if (xe - xa > 46) pg.append('text').attr('x', (xa + xe) / 2).attr('y', mg.t + 31).attr('text-anchor', 'middle').attr('fill', '#7de0b5').attr('font-size', 9.5).attr('stroke', '#0a0f16').attr('stroke-width', 3).attr('paint-order', 'stroke').text('出弯加速');
        }
      });
    }

    // 曲线 + 填色
    var area = d3.area().x(function (d, i) { return x(sim.dist[i]); }).y0(H - mg.b).y1(function (d) { return y(d); }).curve(d3.curveLinear);
    var line = d3.line().x(function (d, i) { return x(sim.dist[i]); }).y(function (d) { return y(d); }).curve(d3.curveLinear);
    svg.append('path').datum(sim.v).attr('fill', 'url(#vgrad)').attr('d', area);
    svg.append('path').datum(sim.v).attr('fill', 'none').attr('stroke', '#59d3ff').attr('stroke-width', small ? 1.6 : 2.2).attr('d', line).attr('stroke-linejoin', 'round');

    // 弯位竖线
    var vg = svg.append('g').attr('class', 'clines');
    sim.corners.forEach(function (c) {
      vg.append('line').attr('x1', x(c.dist)).attr('x2', x(c.dist)).attr('y1', mg.t).attr('y2', H - mg.b)
        .attr('stroke', '#3a5878').attr('stroke-width', 1).attr('stroke-dasharray', '3 3');
    });

    // 弯号 + apex 速度点（可点击 → index.html#T4；两行错开避免 T1/T2 等近邻重叠）
    var labels = svg.append('g').attr('class', 'clabels');
    var chipW = small ? 24 : 28, chipH = small ? 17 : 20;
    var rowGap = chipH + (small ? 7 : 6);
    var rowY = [mg.t - 14, mg.t - 14 - rowGap, mg.t - 14 - 2 * rowGap];
    var rowLast = [-1e9, -1e9, -1e9];
    var placed = sim.corners.map(function (c) {
      var cx = x(c.dist), row = 0;
      while (row < rowY.length - 1 && cx - rowLast[row] < chipW + 4) row++;
      rowLast[row] = cx;
      return { c: c, cx: cx, row: row };
    });
    placed.forEach(function (o) {
      var c = o.c, cx = o.cx, ry = rowY[o.row];
      labels.append('line').attr('x1', cx).attr('x2', cx).attr('y1', ry + chipH / 2).attr('y2', mg.t).attr('stroke', '#3a5878').attr('stroke-width', 1);
      labels.append('circle').attr('cx', cx).attr('cy', y(c.modelKmh)).attr('r', small ? 2.6 : 3.4).attr('fill', '#ffb020').attr('stroke', '#0a0f16').attr('stroke-width', 1.2);
      var a = labels.append('a').attr('href', 'index.html#T' + c.n).attr('aria-label', '看 ' + c.id + ' 弯道卡');
      var g = a.append('g').attr('class', 'clabel').attr('transform', 'translate(' + cx + ',' + ry + ')');
      g.append('rect').attr('x', -chipW / 2 - 3).attr('y', -chipH / 2 - 3).attr('width', chipW + 6).attr('height', chipH + 6).attr('fill', 'transparent');
      g.append('rect').attr('class', 'chip').attr('x', -chipW / 2).attr('y', -chipH / 2).attr('width', chipW).attr('height', chipH).attr('rx', chipH / 2).attr('fill', '#0e151f').attr('stroke', '#4a7d9e').attr('stroke-width', 2);
      g.append('text').attr('text-anchor', 'middle').attr('dominant-baseline', 'central').attr('y', 0.5)
        .attr('font-size', small ? 8.5 : 10.5).attr('font-weight', 700).attr('fill', '#cfe3f5').text('T' + c.n);
      g.append('title').text(c.id + ' · ' + (Z.corners[c.n - 1] ? Z.corners[c.n - 1].title : '') + ' · 弯心约 ' + Math.round(c.modelKmh) + ' km/h');
      if (state.mode === 'pro' && !small) {
        labels.append('text').attr('x', cx).attr('y', y(c.modelKmh) - 8).attr('text-anchor', 'middle').attr('fill', '#ffb020').attr('font-size', 10).attr('font-weight', 700).attr('stroke', '#0a0f16').attr('stroke-width', 3).attr('paint-order', 'stroke').text(Math.round(c.modelKmh));
      }
    });
    labels.attr('display', state.labels ? null : 'none');
    chartState.labels = labels;

    // 光标（hover + 动画共用）
    var cur = svg.append('g').attr('class', 'cursor').attr('display', 'none');
    cur.append('line').attr('y1', mg.t).attr('y2', H - mg.b).attr('stroke', '#ffb020').attr('stroke-width', 1.3).attr('stroke-dasharray', '4 3');
    cur.append('circle').attr('r', small ? 3.8 : 4.6).attr('fill', '#ffb020').attr('stroke', '#fff').attr('stroke-width', 1.5);
    chartState.cursor = cur;

    // hover 热区
    svg.append('rect').attr('class', 'hit').attr('x', mg.l).attr('y', mg.t).attr('width', W - mg.l - mg.r).attr('height', H - mg.t - mg.b)
      .attr('fill', 'transparent').style('cursor', 'crosshair')
      .on('pointermove', onHover).on('pointerdown', onHover).on('pointerleave', onLeave);

    if (anim.active) placeCursor(sim.atTime(anim.t).dist, true);
  }

  function placeCursor(dist, visible) {
    var g = chartState.cursor;
    if (!g) return;
    if (!visible) { g.attr('display', 'none'); return; }
    var v = sim.speedAt(dist);
    g.attr('display', null);
    g.select('line').attr('x1', chartState.x(dist)).attr('x2', chartState.x(dist));
    g.select('circle').attr('cx', chartState.x(dist)).attr('cy', chartState.y(v));
  }

  function onHover(ev) {
    if (!chartState.x) return;
    ev.preventDefault && ev.preventDefault();
    var mx = d3.pointer(ev, svg.node())[0];
    var dist = Math.max(0, Math.min(METERS, chartState.x.invert(mx)));
    var v = sim.speedAt(dist), c = sim.cornerAt(dist);
    placeCursor(dist, true);
    tip.hidden = false;
    tip.innerHTML = '<b>' + Math.round(dist) + ' m</b> · ' + Math.round(v) + ' km/h<br><i>当前弯</i> ' + c + ' · <i>进度</i> ' + Math.round(dist / METERS * 100) + '%';
    var sr = svg.node().getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    var px = (sr.left - wr.left) + chartState.x(dist) * sr.width / chartState.W;
    var py = (sr.top - wr.top) + chartState.y(v) * sr.height / chartState.H;
    var tw = tip.offsetWidth || 150;
    var left = px + 12;
    if (left + tw > wr.width - 4) left = px - tw - 12;
    tip.style.left = Math.max(4, left) + 'px';
    tip.style.top = Math.max(2, py - 58) + 'px';
  }
  function onLeave() {
    tip.hidden = true;
    if (anim.active) placeCursor(sim.atTime(anim.t).dist, true); else placeCursor(0, false);
  }

  /* ---------- 跑一圈动画 ---------- */
  var anim = { playing: false, active: false, t: 0, raf: 0, last: 0 };
  var playBtn = $('#playBtn'), replayBtn = $('#replayBtn'), liveState = $('#liveState');

  function setPlayLabel() {
    playBtn.textContent = anim.playing ? '⏸ 暂停' : (anim.active && anim.t > 0 && anim.t < sim.lap ? '▶ 继续' : '▶ 跑一圈');
  }
  function updateReadout() {
    var s = sim.atTime(anim.t);
    $('#animCorner').textContent = s.corner;
    $('#animSpeed').textContent = Math.round(s.v);
    $('#animTime').textContent = fmtLap(anim.t, true);
    $('#animDist').textContent = Math.round(s.dist) + ' m';
    $('#animBar').style.width = (s.dist / METERS * 100).toFixed(2) + '%';
    moveDot(s.dist);
    placeCursor(s.dist, true);
  }
  function tick(ts) {
    if (!anim.playing) return;
    if (!anim.last) anim.last = ts;
    var dt = Math.min(0.1, Math.max(0, (ts - anim.last) / 1000));
    anim.last = ts;
    anim.t += dt * state.speed;
    if (anim.t >= sim.lap) { anim.t = sim.lap; updateReadout(); stopAnim(true); return; }
    updateReadout();
    anim.raf = requestAnimationFrame(tick);
  }
  function startAnim() {
    if (anim.t >= sim.lap) anim.t = 0;
    anim.playing = true; anim.active = true; anim.last = 0;
    tip.hidden = true;
    setPlayLabel(); liveState.textContent = '跑圈中';
    anim.raf = requestAnimationFrame(tick);
  }
  function stopAnim(done) {
    anim.playing = false;
    cancelAnimationFrame(anim.raf);
    setPlayLabel();
    liveState.textContent = done ? '跑完一圈' : '已暂停';
  }
  playBtn.addEventListener('click', function () { if (anim.playing) stopAnim(false); else startAnim(); });
  replayBtn.addEventListener('click', function () { stopAnim(false); anim.t = 0; updateReadout(); startAnim(); });

  /* ---------- 控件 ---------- */
  var modeBtns = Array.prototype.slice.call(document.querySelectorAll('#modeSeg2 button'));
  function applyMode() {
    document.body.classList.toggle('hide-pro', state.mode !== 'pro');
    modeBtns.forEach(function (b) { b.classList.toggle('on', b.dataset.mode === state.mode); });
    renderChart();
  }
  modeBtns.forEach(function (b) { b.addEventListener('click', function () {
    state.mode = b.dataset.mode === 'pro' ? 'pro' : 'novice';
    try { localStorage.setItem('lm_mode', state.mode); } catch (e) {}
    applyMode();
  }); });

  var lblBtn = $('#lblToggle');
  lblBtn.addEventListener('click', function () {
    state.labels = !state.labels;
    lblBtn.setAttribute('aria-pressed', state.labels ? 'true' : 'false');
    lblBtn.textContent = '弯号：' + (state.labels ? '显示' : '隐藏');
    if (chartState.labels) chartState.labels.attr('display', state.labels ? null : 'none');
  });

  var spdBtns = Array.prototype.slice.call(document.querySelectorAll('#spdSeg button'));
  spdBtns.forEach(function (b) { b.addEventListener('click', function () {
    state.speed = +b.dataset.spd || 1;
    spdBtns.forEach(function (x) { x.classList.toggle('on', x === b); });
  }); });

  /* ---------- 启动 ---------- */
  applyMode();
  updateReadout();

  var rzT = 0;
  function onResize() {
    clearTimeout(rzT);
    rzT = setTimeout(function () { renderChart(); }, 120);
  }
  if (window.ResizeObserver) new ResizeObserver(onResize).observe(wrap);
  else window.addEventListener('resize', onResize);

  // 调试/测试用只读句柄
  window.ZIC_DATA = { sim: sim, anim: anim, state: state };
})();