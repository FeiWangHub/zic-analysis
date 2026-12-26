/* ZIC Analysis · v2 速度模型（参考模型，非实测）
 * window.ZIC_SIM.build(params) → {dist[], v[] (km/h), t[] (s), lap, cornerAt(dist), ...}
 * 1D 剖面：5 m 采样，弯心施加速度上限，前向（加速 0.32 g）+ 反向（刹车 0.85 g）两遍取最小。
 * 参考车型：约 200 hp 家用性能车。所有数字都是估计值。
 */
(function () {
  var G = 9.81;
  var FALLBACK_FRAC = { 1: 0.1001, 2: 0.1201, 3: 0.1952, 4: 0.2648, 5: 0.2898, 6: 0.35, 7: 0.4198, 8: 0.4948, 9: 0.555, 10: 0.6046, 11: 0.7346, 12: 0.7594, 13: 0.8546, 14: 0.8997 };
  var APEX = { 1: 110, 2: 125, 3: 160, 4: 92, 5: 140, 6: 150, 7: 64, 8: 110, 9: 78, 10: 80, 11: 64, 12: 95, 13: 130, 14: 132 };
  var DEFAULTS = {
    step: 5,            // 采样间距 m
    accel: 0.32 * G,    // 加速 g
    brake: 0.85 * G,    // 刹车减速度 g
    topMain: 250,       // 主直道极速上限 km/h
    topT1011: 200,      // T10→T11 直道极速上限 km/h
    apex: APEX
  };
  var T1 = 1, T10 = 10, T11 = 11, T14 = 14;

  function build(params) {
    params = params || {};
    var p = {};
    Object.keys(DEFAULTS).forEach(function (k) { p[k] = DEFAULTS[k]; });
    Object.keys(params).forEach(function (k) { if (params[k] != null) p[k] = params[k]; });
    var geo = window.ZIC_GEO || {};
    var meters = +params.meters || +geo.meters || 4319;
    var frac = params.cornerFrac || geo.cornerFrac || FALLBACK_FRAC;
    var step = Math.max(1, +p.step || 5);
    var accel = +p.accel, brake = +p.brake;
    var apex = p.apex || APEX;
    var topMain = +p.topMain, topT1011 = +p.topT1011;

    var ids = Object.keys(frac).map(Number).sort(function (a, b) { return a - b; });
    var corners = ids.map(function (k) {
      var f = +frac[k] || 0;
      return { id: 'T' + k, n: k, frac: f, dist: f * meters, apexKmh: +apex[k] || 0 };
    });
    var cd = {};
    corners.forEach(function (c) { cd[c.n] = c.dist; });

    // 采样：dist[i] = i*step，最后一点补齐到 meters
    var n = Math.floor(meters / step) + 1;
    var dist = new Array(n);
    for (var i = 0; i < n; i++) dist[i] = Math.min(i * step, meters);
    if (dist[n - 1] < meters - 1e-6) { dist.push(meters); n++; }

    function capAt(d) {
      d = ((d % meters) + meters) % meters;
      if (d <= cd[T1] || d >= cd[T14]) return topMain;          // 主直道（跨起终点线）
      if (d >= cd[T10] && d <= cd[T11]) return topT1011;       // T10→T11 直道
      return topMain;                                          // 其他路段不超过总极速
    }

    // 两圈一起算，处理主直道跨起终点线的首尾衔接
    var m = n * 2;
    var d2 = new Array(m), v = new Array(m);
    for (var j = 0; j < m; j++) {
      var dj = dist[j % n] + (j >= n ? meters : 0);
      d2[j] = dj;
      v[j] = capAt(dj) / 3.6;
    }
    // 弯心速度上限（每个弯在每圈各取最近采样点）
    corners.forEach(function (c) {
      var k = Math.round(c.dist / step);
      for (var lap = 0; lap < 2; lap++) {
        var idx = lap * n + Math.min(k, n - 1);
        v[idx] = Math.min(v[idx], c.apexKmh / 3.6);
      }
    });
    // 前向：v[i+1] ≤ sqrt(v[i]² + 2 a Δs)
    for (j = 0; j < m - 1; j++) {
      var lim = Math.sqrt(v[j] * v[j] + 2 * accel * (d2[j + 1] - d2[j]));
      if (v[j + 1] > lim) v[j + 1] = lim;
    }
    // 反向：v[i] ≤ sqrt(v[i+1]² + 2 d Δs)
    for (j = m - 2; j >= 0; j--) {
      var lim2 = Math.sqrt(v[j + 1] * v[j + 1] + 2 * brake * (d2[j + 1] - d2[j]));
      if (v[j] > lim2) v[j] = lim2;
    }

    // 取第二圈
    var vOut = new Array(n), t = new Array(n);
    for (i = 0; i < n; i++) vOut[i] = v[n + i] * 3.6;
    t[0] = 0;
    for (i = 1; i < n; i++) {
      var vm = (v[n + i] + v[n + i - 1]) / 2;
      t[i] = t[i - 1] + (dist[i] - dist[i - 1]) / Math.max(vm, 0.1);
    }
    var lap = t[n - 1];

    // 弯心处的实际速度（模型取 min 之后）
    corners.forEach(function (c) {
      c.modelKmh = vOut[Math.min(Math.round(c.dist / step), n - 1)];
    });

    // 分区：相邻弯心中点之间归前一个弯
    var zones = corners.map(function (c, k) {
      var prev = corners[(k - 1 + corners.length) % corners.length];
      var next = corners[(k + 1) % corners.length];
      var prevD = prev.dist, nextD = next.dist;
      if (k === 0) prevD -= meters;
      if (k === corners.length - 1) nextD += meters;
      var a = (prevD + c.dist) / 2, b = (c.dist + nextD) / 2;
      return { id: c.id, n: c.n, from: a, to: b };
    });
    function cornerAt(d) {
      d = ((+d % meters) + meters) % meters;
      for (var k = 0; k < zones.length; k++) {
        var z = zones[k];
        var from = ((z.from % meters) + meters) % meters;
        var span = z.to - z.from;
        var rel = ((d - from) % meters + meters) % meters;
        if (rel <= span) return z.id;
      }
      return zones[0].id;
    }
    function indexAt(d) {
      d = Math.max(0, Math.min(meters, +d || 0));
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (dist[mid] <= d) lo = mid; else hi = mid;
      }
      return lo;
    }
    function speedAt(d) {
      d = Math.max(0, Math.min(meters, +d || 0));
      return interp(dist, vOut, d);
    }
    // 时间 → {dist, v, corner, t}
    function atTime(s) {
      s = Math.max(0, Math.min(lap, +s || 0));
      var lo = 0, hi = n - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (t[mid] <= s) lo = mid; else hi = mid;
      }
      var span = t[hi] - t[lo] || 1;
      var f = (s - t[lo]) / span;
      var d = dist[lo] + (dist[hi] - dist[lo]) * f;
      return { dist: d, v: vOut[lo] + (vOut[hi] - vOut[lo]) * f, corner: cornerAt(d), t: s };
    }

    var top = 0, min = Infinity, sum = 0;
    for (i = 0; i < n; i++) { if (vOut[i] > top) top = vOut[i]; if (vOut[i] < min) min = vOut[i]; sum += vOut[i]; }

    return {
      dist: dist, v: vOut, t: t, lap: lap, meters: meters, step: step,
      corners: corners, zones: zones,
      top: top, min: min, avg: meters / lap * 3.6, mean: sum / n,
      cornerAt: cornerAt, indexAt: indexAt, speedAt: speedAt, atTime: atTime,
      params: { accel: accel / G, brake: brake / G, topMain: topMain, topT1011: topT1011, apex: apex }
    };
  }

  function interp(xs, ys, x) {
    var n = xs.length;
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
    var f = (x - xs[lo]) / ((xs[hi] - xs[lo]) || 1);
    return ys[lo] + (ys[hi] - ys[lo]) * f;
  }

  window.ZIC_SIM = { build: build, interp: interp, APEX: APEX, DEFAULTS: DEFAULTS };
})();
