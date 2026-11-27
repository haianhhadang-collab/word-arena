// Word Arena 2.0 – bản đồ 90×90 ô: 8 chủ đề, mỗi chủ đề một bảng màu và một kiểu địa hình.
// Sinh bằng hạt giống (seed) nên máy chủ và máy khách tạo ra đúng cùng một bản đồ.
(function () {
  "use strict";
  var T = CFG.T, N = CFG.N;
  // Mã ô
  // RAIL: hàng rào dựng ngay mép vực (nền vẫn là vực, nhưng chặn như hàng rào)
  var VOID = 0, FLOOR = 1, WALL = 2, FENCE = 3, HAZARD = 4, MUD = 5, ICE = 6, BRIDGE = 7, SPIKE = 8, RAIL = 9;
  var SOLID = [0, 0, 1, 1, 1, 0, 0, 0, 0, 1];
  var WALK = [0, 1, 0, 0, 0, 1, 1, 1, 1, 0];

  // ---------- Chủ đề: bảng màu + tên ----------
  // floor/floor2: hai sắc mặt đất xen nhau; wall/wallTop: khối chắn; void/void2: vực (nước, dung nham, vực tối);
  // hazard: chướng ngại có gai; accent: điểm nhấn; fence: hàng rào.
  var THEMES = {
    meadow:  { vi: "Đồng cỏ",            en: "Meadow",       bg: "#2E5B2A", floor: "#6DBE52", floor2: "#5FAF47", wall: "#3F7A34", wallTop: "#8FD46A", void: "#1B2F4A", void2: "#2B4C78", hazard: "#C2477A", accent: "#FFE27A", fence: "#B98A4E", mud: "#8A6A3A", ice: "#CFEFFF", bridge: "#B98A4E", voidKind: "chasm" },
    forest:  { vi: "Rừng lộng gió",      en: "Windy Forest", bg: "#163828", floor: "#3E8E5A", floor2: "#367F4F", wall: "#1E5A3A", wallTop: "#5FBF7A", void: "#0E1B22", void2: "#1D3540", hazard: "#D96A3B", accent: "#B8F5D0", fence: "#8B6A42", mud: "#6E5530", ice: "#CFEFFF", bridge: "#8B6A42", voidKind: "chasm" },
    desert:  { vi: "Sa mạc",             en: "Desert",       bg: "#9A6A33", floor: "#F2C978", floor2: "#E8BA66", wall: "#B5733C", wallTop: "#E39A5A", void: "#3A220F", void2: "#5C3818", hazard: "#3E9A55", accent: "#FFF3C4", fence: "#8C5A2E", mud: "#A07A45", ice: "#CFEFFF", bridge: "#8C5A2E", voidKind: "sand" },
    swamp:   { vi: "Đầm lầy",            en: "Swamp",        bg: "#2A3A24", floor: "#7C9A55", floor2: "#6F8C4B", wall: "#3D5A32", wallTop: "#8DB86A", void: "#173A3A", void2: "#285E58", hazard: "#B05FC9", accent: "#D8F59A", fence: "#6B5634", mud: "#6A4E2E", ice: "#CFEFFF", bridge: "#7A5E38", voidKind: "water" },
    islands: { vi: "Quần đảo",           en: "Islands",      bg: "#0F4C7A", floor: "#F4DC9C", floor2: "#9AD47A", wall: "#3C9A5C", wallTop: "#7FDB8A", void: "#1677B8", void2: "#3FA8E8", hazard: "#E8665A", accent: "#FFFFFF", fence: "#A9784A", mud: "#9C7A4A", ice: "#CFEFFF", bridge: "#B07A45", voidKind: "water" },
    ice:     { vi: "Vùng băng",          en: "Ice Land",     bg: "#5D86B8", floor: "#EAF6FF", floor2: "#D7ECFA", wall: "#8FC4EE", wallTop: "#D8F0FF", void: "#1E3A66", void2: "#2F5A94", hazard: "#7FB8E8", accent: "#FFFFFF", fence: "#7A92B8", mud: "#8C9AB0", ice: "#B8E4FF", bridge: "#9AB2D2", voidKind: "chasm" },
    maze:    { vi: "Mê cung mây giông",  en: "Storm Maze",   bg: "#2B2550", floor: "#8C86B8", floor2: "#7F79AA", wall: "#4A4380", wallTop: "#A49CE0", void: "#141030", void2: "#262058", hazard: "#F2C94C", accent: "#FFE86A", fence: "#5E5698", mud: "#6A5A7A", ice: "#CFEFFF", bridge: "#6E66A8", voidKind: "chasm" },
    volcano: { vi: "Núi lửa và sông băng", en: "Fire & Ice",  bg: "#3A1A1A", floor: "#B8643C", floor2: "#A85834", wall: "#5A2A22", wallTop: "#D9824E", void: "#E8461E", void2: "#FFB02E", hazard: "#FFD15A", accent: "#FFE6A8", fence: "#6A3A2A", mud: "#7A4A30", ice: "#BDE6FF", bridge: "#7A4A30", voidKind: "lava",
               // nửa phải là sông băng
               b: { floor: "#E3F3FF", floor2: "#CFE8FA", wall: "#7FB4E6", wallTop: "#D3EEFF", void: "#1C3C70", void2: "#3466AA", hazard: "#8FCBF2" } }
  };
  var ORDER = ["meadow", "forest", "desert", "swamp", "islands", "ice", "maze", "volcano"];

  function rng(seed) { // mulberry32
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function Map2(theme, seed, lv) {
    this.N = N; this.T = T; this.theme = theme; this.pal = THEMES[theme]; this.seed = seed; this.lv = lv;
    this.tiles = new Uint8Array(N * N);
    this.traps = []; this.movers = []; this.lairs = []; this.spawn = { tx: 45, ty: 45 };
  }
  Map2.prototype.at = function (tx, ty) { return (tx < 0 || ty < 0 || tx >= N || ty >= N) ? VOID : this.tiles[ty * N + tx]; };
  Map2.prototype.set = function (tx, ty, v) { if (tx >= 0 && ty >= 0 && tx < N && ty < N) this.tiles[ty * N + tx] = v; };
  Map2.prototype.tileAt = function (x, y) { return this.at(Math.floor(x / T), Math.floor(y / T)); };
  Map2.prototype.solid = function (tx, ty) { return SOLID[this.at(tx, ty)] === 1; };
  Map2.prototype.walk = function (tx, ty) { return WALK[this.at(tx, ty)] === 1; };
  // nửa bản đồ (màn 8): 0 = trái (núi lửa), 1 = phải (sông băng)
  Map2.prototype.side = function (tx) { return this.theme === "volcano" && tx >= 45 ? 1 : 0; };

  // Đường ngắm từ (x0,y0) tới (x1,y1) có bị khối chắn không (đòn boss bay thẳng bị chặn)
  Map2.prototype.los = function (x0, y0, x1, y1) {
    var d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / (T / 3));
    for (var i = 1; i < n; i++) {
      var x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if (SOLID[this.tileAt(x, y)]) return false;
    }
    return true;
  };

  // BFS trên ô đi được (bot không bước xuống vực). Trả về khoảng cách (-1 = không tới được) và ô cha.
  Map2.prototype.bfs = function (sx, sy, maxD) {
    var dist = new Int16Array(N * N).fill(-1), prev = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N);
    if (!this.walk(sx, sy)) return { dist: dist, prev: prev };
    var h = 0, t = 0, s = sy * N + sx; dist[s] = 0; q[t++] = s;
    var DX = [1, -1, 0, 0], DY = [0, 0, 1, -1];
    while (h < t) {
      var c = q[h++], cx = c % N, cy = (c - cx) / N, d = dist[c];
      if (maxD && d >= maxD) continue;
      for (var k = 0; k < 4; k++) {
        var nx = cx + DX[k], ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        var ni = ny * N + nx;
        if (dist[ni] >= 0 || !WALK[this.tiles[ni]]) continue;
        dist[ni] = d + 1; prev[ni] = c; q[t++] = ni;
      }
    }
    return { dist: dist, prev: prev };
  };

  // ---------- Công cụ vẽ địa hình ----------
  function G(map, rnd) { this.m = map; this.r = rnd; }
  G.prototype.ri = function (a, b) { return a + Math.floor(this.r() * (b - a + 1)); };
  G.prototype.blob = function (cx, cy, rad, v, only) {
    var m = this.m, r = this.r;
    for (var y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) for (var x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
      if (x < 3 || y < 3 || x > N - 4 || y > N - 4) continue;
      var d = Math.hypot(x - cx, y - cy) + (r() - 0.5) * 1.1;
      if (d <= rad && (only == null || only.indexOf(m.at(x, y)) >= 0)) m.set(x, y, v);
    }
  };
  G.prototype.scatter = function (n, rMin, rMax, v, only) {
    for (var i = 0; i < n; i++) this.blob(this.ri(4, N - 5), this.ri(4, N - 5), rMin + this.r() * (rMax - rMin), v, only);
  };
  G.prototype.dots = function (n, v, only) {
    for (var i = 0; i < n; i++) { var x = this.ri(4, N - 5), y = this.ri(4, N - 5); if (only.indexOf(this.m.at(x, y)) >= 0) this.m.set(x, y, v); }
  };
  // khe vực dài, ngoằn ngoèo
  G.prototype.ravine = function (n, len, v, only) {
    for (var i = 0; i < n; i++) {
      var x = this.ri(10, N - 11), y = this.ri(10, N - 11), a = this.r() * Math.PI * 2;
      for (var s = 0; s < len; s++) { this.blob(x, y, 1.2 + this.r() * 0.8, v, only); a += (this.r() - 0.5) * 0.8; x += Math.cos(a) * 1.4; y += Math.sin(a) * 1.4; }
    }
  };
  // khung: vực 2 ô ở mép, hàng rào ở ô thứ 3, có vài đoạn không rào (rơi xuống là thua)
  G.prototype.frame = function (base, gaps) {
    var m = this.m, x, y;
    for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
      if (x < 2 || y < 2 || x > N - 3 || y > N - 3) m.set(x, y, VOID);
      else if (x === 2 || y === 2 || x === N - 3 || y === N - 3) m.set(x, y, FENCE);
      else m.set(x, y, base);
    }
    for (var g = 0; g < gaps; g++) {
      var side = this.ri(0, 3), len = this.ri(6, 12), p = this.ri(8, N - 9 - len);
      for (var k = 0; k < len; k++) {
        var gx = side === 0 ? p + k : side === 1 ? p + k : side === 2 ? 2 : N - 3;
        var gy = side === 0 ? 2 : side === 1 ? N - 3 : p + k;
        m.set(gx, gy, VOID);
        // khoét thêm một ô vào trong để thấy rõ mép vực
        if (k > 0 && k < len - 1) m.set(side === 2 ? 3 : side === 3 ? N - 4 : gx, side === 0 ? 3 : side === 1 ? N - 4 : gy, VOID);
      }
    }
  };
  // dọn sạch một vùng (chỗ xuất phát, hang boss)
  G.prototype.clear = function (cx, cy, rad, v) {
    for (var y = cy - rad; y <= cy + rad; y++) for (var x = cx - rad; x <= cx + rad; x++) {
      if (x < 3 || y < 3 || x > N - 4 || y > N - 4) continue;
      if (Math.hypot(x - cx, y - cy) <= rad + 0.3) this.m.set(x, y, v);
    }
  };

  // ---------- Bố cục từng chủ đề ----------
  var GEN = {
    meadow: function (g, m, lv) {
      g.frame(FLOOR, lv.gaps);
      g.scatter(22, 1, 2.2, WALL, [FLOOR]);          // bụi cây, tảng đá
      g.scatter(5, 1.6, 2.6, VOID, [FLOOR]);          // ao sâu không rào
      g.dots(14, HAZARD, [FLOOR]);                    // bụi gai
      g.scatter(3, 1.5, 2.5, MUD, [FLOOR]);
      m.trapsWant = { bolt: 0, wind: 2, spike: 4 };
    },
    forest: function (g, m, lv) {
      g.frame(FLOOR, lv.gaps);
      g.scatter(70, 0.8, 2.4, WALL, [FLOOR]);         // rừng cây dày
      g.ravine(5, 9, VOID, [FLOOR, WALL]);            // khe vực
      g.dots(18, HAZARD, [FLOOR]);
      g.scatter(4, 1.5, 2.5, MUD, [FLOOR]);
      m.trapsWant = { bolt: 0, wind: 6, spike: 6 };
    },
    desert: function (g, m, lv) {
      g.frame(FLOOR, lv.gaps);
      g.scatter(12, 2, 4, VOID, [FLOOR]);             // hố cát lún
      g.scatter(26, 1, 2.6, WALL, [FLOOR]);           // núi đá
      g.dots(36, HAZARD, [FLOOR]);                    // xương rồng
      m.trapsWant = { bolt: 0, wind: 5, spike: 8 };
    },
    swamp: function (g, m, lv) {
      g.frame(FLOOR, lv.gaps);
      g.scatter(26, 2, 4, MUD, [FLOOR]);              // bùn lầy
      g.scatter(14, 2, 3.6, VOID, [FLOOR, MUD]);      // vũng nước sâu
      g.scatter(38, 0.8, 2, WALL, [FLOOR, MUD]);      // cây đước
      g.dots(14, HAZARD, [FLOOR]);
      m.trapsWant = { bolt: 3, wind: 2, spike: 6 };
    },
    islands: function (g, m, lv) {
      var x, y;
      for (y = 0; y < N; y++) for (x = 0; x < N; x++) m.set(x, y, VOID);
      var isl = [{ x: 45, y: 45, r: 10 }], tries = 0;
      while (isl.length < 11 && tries++ < 400) {
        var c = { x: g.ri(13, N - 14), y: g.ri(13, N - 14), r: 6 + g.r() * 4 }, ok = true;
        for (var i = 0; i < isl.length; i++) if (Math.hypot(isl[i].x - c.x, isl[i].y - c.y) < isl[i].r + c.r + 5) ok = false;
        if (ok) isl.push(c);
      }
      isl.forEach(function (c) { g.blob(c.x, c.y, c.r, FLOOR); });
      // cầu: nối mỗi đảo với đảo gần nhất đã nối (cây khung nhỏ nhất), thêm 2 cầu vòng
      var linked = [0], rest = isl.map(function (_, i) { return i; }).slice(1), bridges = [];
      while (rest.length) {
        var best = null, bd = 1e9;
        linked.forEach(function (a) { rest.forEach(function (b) { var d = Math.hypot(isl[a].x - isl[b].x, isl[a].y - isl[b].y); if (d < bd) { bd = d; best = [a, b]; } }); });
        bridges.push(best); linked.push(best[1]); rest.splice(rest.indexOf(best[1]), 1);
      }
      for (var e = 0; e < 2; e++) { var a = g.ri(0, isl.length - 1), b = g.ri(0, isl.length - 1); if (a !== b) bridges.push([a, b]); }
      bridges.forEach(function (p) {
        var A = isl[p[0]], B = isl[p[1]], d = Math.hypot(B.x - A.x, B.y - A.y), n = Math.ceil(d * 2);
        for (var s = 0; s <= n; s++) {
          var bx = A.x + (B.x - A.x) * s / n, by = A.y + (B.y - A.y) * s / n;
          for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) { var tx = Math.round(bx + ox), ty = Math.round(by + oy); if (m.at(tx, ty) === VOID) m.set(tx, ty, BRIDGE); }
        }
      });
      isl.forEach(function (c) { for (var k = 0; k < 4; k++) g.blob(c.x + (g.r() - 0.5) * c.r, c.y + (g.r() - 0.5) * c.r, 0.8 + g.r(), WALL, [FLOOR]); });
      g.dots(40, HAZARD, [FLOOR]);
      m.isl = isl;
      m.trapsWant = { bolt: 4, wind: 3, spike: 6 };
    },
    ice: function (g, m, lv) {
      g.frame(ICE, lv.gaps);
      g.scatter(30, 2, 4, FLOOR, [ICE]);              // tuyết (không trơn)
      g.scatter(36, 1, 2.4, WALL, [ICE, FLOOR]);      // khối băng
      g.ravine(7, 8, VOID, [ICE, FLOOR, WALL]);       // khe nứt
      g.dots(24, HAZARD, [ICE, FLOOR]);               // cột băng nhọn
      m.trapsWant = { bolt: 0, wind: 5, spike: 8 };
    },
    maze: function (g, m, lv) {
      g.frame(WALL, lv.gaps);
      // lưới thô 12×12 ô lớn, mỗi ô lớn 7×7 ô: lối đi rộng 5, tường dày 2
      var C = 12, S = 7, O = 3, vis = [], stack = [[6, 6]], x, y, k;
      for (k = 0; k < C * C; k++) vis.push(false);
      function carve(cx, cy) { for (var yy = 0; yy < 5; yy++) for (var xx = 0; xx < 5; xx++) m.set(O + cx * S + 1 + xx, O + cy * S + 1 + yy, FLOOR); }
      function link(ax, ay, bx, by) {
        var x0 = O + Math.min(ax, bx) * S + 1, y0 = O + Math.min(ay, by) * S + 1;
        if (ax !== bx) { for (var yy = 0; yy < 5; yy++) for (var xx = 5; xx < 8; xx++) m.set(x0 + xx, y0 + yy, FLOOR); }
        else { for (var yy2 = 5; yy2 < 8; yy2++) for (var xx2 = 0; xx2 < 5; xx2++) m.set(x0 + xx2, y0 + yy2, FLOOR); }
      }
      vis[6 * C + 6] = true; carve(6, 6);
      while (stack.length) {
        var cur = stack[stack.length - 1], nb = [];
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = cur[0] + d[0], ny = cur[1] + d[1]; if (nx >= 0 && ny >= 0 && nx < C && ny < C && !vis[ny * C + nx]) nb.push([nx, ny]); });
        if (!nb.length) { stack.pop(); continue; }
        var n = nb[Math.floor(g.r() * nb.length)];
        vis[n[1] * C + n[0]] = true; carve(n[0], n[1]); link(cur[0], cur[1], n[0], n[1]); stack.push(n);
      }
      for (k = 0; k < 40; k++) { x = g.ri(0, C - 2); y = g.ri(0, C - 2); if (g.r() < 0.5) link(x, y, x + 1, y); else link(x, y, x, y + 1); } // thêm vòng
      for (k = 0; k < 5; k++) { x = g.ri(1, C - 3); y = g.ri(1, C - 3); for (var yy = 0; yy < 2; yy++) for (var xx = 0; xx < 2; xx++) { carve(x + xx, y + yy); if (xx === 0) link(x, y + yy, x + 1, y + yy); if (yy === 0) link(x + xx, y, x + xx, y + 1); } } // sảnh rộng
      // hố nhỏ sát tường trong sảnh, không chặn lối
      for (k = 0; k < 14; k++) { x = g.ri(1, C - 2); y = g.ri(1, C - 2); m.set(O + x * S + 1, O + y * S + 1, VOID); m.set(O + x * S + 2, O + y * S + 1, VOID); }
      g.dots(30, HAZARD, [FLOOR]);
      m.trapsWant = { bolt: 8, wind: 0, spike: 10 };
    },
    volcano: function (g, m, lv) {
      g.frame(FLOOR, lv.gaps);
      for (var y = 3; y < N - 3; y++) for (var x = 45; x < N - 3; x++) if (m.at(x, y) === FLOOR) m.set(x, y, ICE); // nửa phải: băng
      // sông dung nham / khe băng ở giữa, có 4 cầu
      for (var yy = 3; yy < N - 3; yy++) { var w = 1 + Math.round(Math.sin(yy / 6) * 0.8); for (var xx = 44 - w; xx <= 45 + w; xx++) m.set(xx, yy, VOID); }
      [14, 32, 58, 76].forEach(function (by) { for (var oy = 0; oy < 3; oy++) for (var xx2 = 40; xx2 <= 49; xx2++) if (m.at(xx2, by + oy) === VOID) m.set(xx2, by + oy, BRIDGE); });
      g.ravine(4, 8, VOID, [FLOOR, WALL]);            // dòng dung nham bên trái
      for (var k = 0; k < 3; k++) g.ravine(1, 8, VOID, [ICE, WALL]); // khe băng bên phải
      g.scatter(40, 1, 2.4, WALL, [FLOOR, ICE]);
      g.dots(40, HAZARD, [FLOOR, ICE]);
      m.trapsWant = { bolt: 5, wind: 3, spike: 10 };
    }
  };

  // Chỉ giữ phần đi được nối với chỗ xuất phát; phần bị cô lập biến thành khối chắn
  function prune(m) {
    var r = m.bfs(m.spawn.tx, m.spawn.ty, 0), n = 0;
    for (var i = 0; i < N * N; i++) if (WALK[m.tiles[i]] && r.dist[i] < 0) m.tiles[i] = WALL; else if (r.dist[i] >= 0) n++;
    m.reach = r.dist; m.reachCount = n;
  }

  // Rào mép vực: mọi ô vực sát đất đi được thành hàng rào, chỉ chừa khoảng CFG.EDGE_OPEN (20%) mép hở
  // thành từng khúc 3–6 ô. Không chừa khúc hở sát chỗ xuất phát hay dọc cầu.
  function railEdges(m, g) {
    var edge = [], isEdge = new Uint8Array(N * N), x, y, dx, dy, i;
    function landAt(tx, ty) { var i2 = ty * N + tx; return tx >= 0 && ty >= 0 && tx < N && ty < N && WALK[m.tiles[i2]] && m.reach[i2] >= 0; }
    for (y = 1; y < N - 1; y++) for (x = 1; x < N - 1; x++) {
      if (m.tiles[y * N + x] !== VOID) continue;
      for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) if ((dx || dy) && landAt(x + dx, y + dy)) { isEdge[y * N + x] = 1; dy = dx = 2; }
      if (isEdge[y * N + x]) edge.push(y * N + x);
    }
    function okGap(i3) {
      var tx = i3 % N, ty = Math.floor(i3 / N);
      if (Math.hypot(tx - m.spawn.tx, ty - m.spawn.ty) < 9) return false;
      for (var yy = -1; yy <= 1; yy++) for (var xx = -1; xx <= 1; xx++) if (m.at(tx + xx, ty + yy) === BRIDGE) return false;
      return true;
    }
    var open = new Uint8Array(N * N), nOpen = 0, want = Math.round(edge.length * CFG.EDGE_OPEN), tries = 0;
    while (nOpen < want && tries++ < 4000) {
      var s0 = edge[g.ri(0, edge.length - 1)];
      if (open[s0] || !okGap(s0)) continue;
      var len = g.ri(3, 6), q = [s0], got = 0;
      while (q.length && got < len && nOpen < want) {
        var c = q.shift(); if (open[c]) continue;
        open[c] = 1; got++; nOpen++;
        var cx = c % N, cy = Math.floor(c / N);
        for (dy = -1; dy <= 1; dy++) for (dx = -1; dx <= 1; dx++) {
          var ni = (cy + dy) * N + cx + dx;
          if (isEdge[ni] && !open[ni] && okGap(ni)) q.push(ni);
        }
      }
    }
    for (i = 0; i < edge.length; i++) if (!open[edge[i]]) m.tiles[edge[i]] = RAIL;
    m.edgeTiles = edge.length; m.edgeOpen = nOpen;
  }

  function freeTile(m, g, test, tries) {
    for (var k = 0; k < (tries || 400); k++) {
      var x = g.ri(4, N - 5), y = g.ri(4, N - 5);
      if (m.reach[y * N + x] >= 0 && test(x, y)) return { tx: x, ty: y };
    }
    return null;
  }
  function openAround(m, x, y, rad) {
    for (var yy = y - rad; yy <= y + rad; yy++) for (var xx = x - rad; xx <= x + rad; xx++) if (!m.walk(xx, yy)) return false;
    return true;
  }

  // theme: tên chủ đề; lvIx: chỉ số màn trong CFG.LEVELS (dùng cho số khe rào, chướng ngại); bossEls: hệ boss cần hang
  function make(theme, seed, lvIx, bossEls) {
    var lv = CFG.LEVELS[lvIx] || CFG.LEVELS[0];
    var m = new Map2(theme, seed, lvIx), g = new G(m, rng(seed));
    GEN[theme](g, m, lv);
    // chỗ xuất phát
    var sp = theme === "volcano" ? { tx: 22, ty: 45 } : { tx: 45, ty: 45 };
    g.clear(sp.tx, sp.ty, 3, theme === "ice" ? FLOOR : theme === "maze" ? FLOOR : FLOOR);
    m.spawn = sp;
    // hang boss: xa chỗ xuất phát, quanh hang có vài cột đá để nấp
    bossEls = bossEls || [];
    prune(m);
    bossEls.forEach(function (el, i) {
      var want = theme === "volcano" ? (i === 0 ? [8, 40] : [50, 84]) : [4, N - 5];
      var best = null;
      for (var k = 0; k < 600 && !best; k++) {
        var x = g.ri(want[0], want[1]), y = g.ri(8, N - 9);
        if (m.reach[y * N + x] < 0) continue;
        if (Math.hypot(x - sp.tx, y - sp.ty) < (theme === "volcano" ? 20 : 28)) continue;
        if (m.lairs.some(function (L) { return Math.hypot(L.tx - x, L.ty - y) < 25; })) continue;
        best = { tx: x, ty: y, el: el };
      }
      if (!best) best = { tx: theme === "volcano" ? (i === 0 ? 20 : 70) : 75, ty: 20, el: el };
      var base = m.at(best.tx, best.ty) === ICE ? ICE : FLOOR;
      g.clear(best.tx, best.ty, 4, base);
      for (var c = 0; c < 7; c++) { // cột che
        var a = c / 7 * Math.PI * 2 + g.r() * 0.5, d = 6 + g.r() * 3;
        var px = Math.round(best.tx + Math.cos(a) * d), py = Math.round(best.ty + Math.sin(a) * d);
        if (px > 4 && py > 4 && px < N - 5 && py < N - 5 && m.walk(px, py)) { m.set(px, py, WALL); if (g.r() < 0.6) m.set(px + 1, py, WALL); }
      }
      m.lairs.push(best);
    });
    // viền tuyết không trơn quanh khe băng, để bé không trượt thẳng xuống vực
    for (var iy = 1; iy < N - 1; iy++) for (var ix = 1; ix < N - 1; ix++) {
      if (m.at(ix, iy) !== ICE) continue;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) if (m.at(ix + dx, iy + dy) === VOID) { m.set(ix, iy, FLOOR); dy = dx = 2; }
    }
    prune(m);
    railEdges(m, g);
    // bẫy: sấm sét, lốc xoáy (vật thể), gai (ô)
    var tw = m.trapsWant || {};
    var k2;
    for (k2 = 0; k2 < (tw.bolt || 0); k2++) { var b = freeTile(m, g, function (x, y) { return m.walk(x, y) && Math.hypot(x - sp.tx, y - sp.ty) > 8; }); if (b) m.traps.push({ k: "bolt", x: (b.tx + 0.5) * T, y: (b.ty + 0.5) * T, ph: g.r() * CFG.TRAP.boltCycle }); }
    for (k2 = 0; k2 < (tw.wind || 0); k2++) { var wv = freeTile(m, g, function (x, y) { return openAround(m, x, y, 1) && Math.hypot(x - sp.tx, y - sp.ty) > 8; }); if (wv) m.traps.push({ k: "wind", x: (wv.tx + 0.5) * T, y: (wv.ty + 0.5) * T, ph: g.r() * 6 }); }
    for (k2 = 0; k2 < (tw.spike || 0); k2++) { var s = freeTile(m, g, function (x, y) { return (m.at(x, y) === FLOOR || m.at(x, y) === ICE) && Math.hypot(x - sp.tx, y - sp.ty) > 6; }); if (s) m.set(s.tx, s.ty, SPIKE); }
    // chướng ngại di động: khúc gỗ lăn (đi thẳng qua lại) và quả cầu gai (đi tuần)
    for (k2 = 0; k2 < lv.movers * 3 && m.movers.length < lv.movers; k2++) {
      var st = freeTile(m, g, function (x, y) { return openAround(m, x, y, 1) && Math.hypot(x - sp.tx, y - sp.ty) > 9; });
      if (!st) continue;
      var horiz = g.r() < 0.5, len = 0;
      while (len < 12 && openAround(m, st.tx + (horiz ? len + 1 : 0), st.ty + (horiz ? 0 : len + 1), 1)) len++;
      if (len < 5) continue;
      m.movers.push({ k: m.movers.length % 2 ? "ball" : "log", ax: (st.tx + 0.5) * T, ay: (st.ty + 0.5) * T,
        bx: (st.tx + (horiz ? len : 0) + 0.5) * T, by: (st.ty + (horiz ? 0 : len) + 0.5) * T, sp: 1.2 + g.r() * 1.2, ph: g.r() * 6, h: horiz });
    }
    return m;
  }

  window.Maps = {
    make: make, THEMES: THEMES, ORDER: ORDER, rng: rng,
    VOID: VOID, FLOOR: FLOOR, WALL: WALL, FENCE: FENCE, RAIL: RAIL, HAZARD: HAZARD, MUD: MUD, ICE: ICE, BRIDGE: BRIDGE, SPIKE: SPIKE,
    SOLID: SOLID, WALK: WALK
  };
})();
