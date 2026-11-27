// Word Arena 2.0: mô phỏng trận đấu (không đụng tới DOM).
// Chạy trên máy chơi một mình, hoặc trên máy tạo phòng (host) khi chơi nhiều người.
(function () {
  "use strict";
  var T = CFG.T, N = CFG.N, R = CFG.R, M = Maps;
  var LETTER_R = 18, PAD_R = 20;
  var ALPHA = "abcdefghijklmnopqrstuvwxyz";
  var COMMON = "aaeeeiioouttnnssrrllddhhcmmpbgfwy";
  var BOT_NAMES = ["Leo", "Mia", "Ben", "Zoe", "Max", "Lily", "Sam", "Ava", "Tom", "Ella", "Jack", "Ruby", "Finn", "Nora", "Kai", "Ivy", "Dan", "Amy", "Ted", "Eva"];
  var COLORS = ["#2B6CEE", "#E0582B", "#2FB67C", "#E64C93", "#8B5CF6", "#E5A50A", "#0EA5A4", "#F07B22", "#5B6B8C", "#C0392B"];
  var ELEMENTS = ["wind", "sand", "mud", "water", "ice", "thunder", "fire"];
  var PAD_KINDS = ["speed", "slow", "knock", "confuse", "p5", "p10", "x2", "x3", "chest", "magnet", "warp"];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function randi(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function angDiff(a, b) { var d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return Math.abs(d); }

  // Từ dùng được: chỉ chữ a–z (bỏ "ice cream", "yo-yo"…)
  var WORDS = {};
  (window.TOPICS || []).forEach(function (t) {
    t.words.forEach(function (w) { if (/^[a-z]+$/.test(w[0])) WORDS[w[0]] = { en: w[0], vi: w[1], pic: w[2], topic: t.id }; });
  });
  function topicById(id) {
    var list = window.TOPICS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  // Bộ từ: màn đầu từ ngắn, càng lên càng dài
  function wordPool(topicId, level) {
    var t = topicById(topicId);
    var all = t.words.map(function (w) { return w[0]; }).filter(function (w) { return WORDS[w]; });
    var B = CFG.WORD_LEN[clamp(level, 1, CFG.WORD_LEN.length) - 1];
    function off(w) { return w.length < B[0] ? B[0] - w.length : w.length > B[1] ? w.length - B[1] : 0; }
    var f = all.filter(function (w) { return !off(w); });
    // chủ đề ít từ đúng độ dài thì lấy thêm các từ có độ dài gần nhất
    if (f.length < CFG.WORD_MIN_POOL) f = all.slice().sort(function (a, b) { return off(a) - off(b); }).slice(0, Math.min(all.length, CFG.WORD_MIN_POOL));
    return f;
  }
  function wordPts(word) { var s = 0; for (var i = 0; i < word.length; i++) s += CFG.letterPts(i); return s; }
  function goalsFor(level) { var L = CFG.LEVELS[clamp(level, 1, CFG.LEVELS.length) - 1]; return { words: L.words, points: L.floor }; }
  function center(tx, ty) { return { x: (tx + 0.5) * T, y: (ty + 0.5) * T }; }

  // ======================================================================
  function World(opts) {
    this.mode = opts.mode || "level";               // "level" | "marathon"
    this.topic = opts.topic;
    this.level = this.mode === "marathon" ? 1 : clamp(opts.level || 1, 1, CFG.LEVELS.length);
    this.seed = opts.seed || randi(1, 1e9);
    this.ents = []; this.letters = []; this.pads = []; this.padQueue = []; this.bosses = []; this.proj = []; this.zones = []; this.respawns = [];
    this.events = []; this.nextId = 100; this.phase = "play"; this.winner = null; this.loser = null; this.t = 0;
    this.ensureT = 0; this.colorIx = 0; this.botMinT = 0; this.hb = {};
    this.mar = this.mode === "marathon" ? { t: 0, next: CFG.MARATHON.firstWave, wave: 0, active: false, cleared: 0, tier: 0, mapIx: 0, mapWords: 0 } : null;
    this.botCount = opts.bots == null ? null : opts.bots;
    this.buildMap(0);
    var self = this;
    (opts.humans || []).forEach(function (h) { self.addHuman(h.id, h.name, h.color); });
    this.populate();
  }

  World.COLORS = COLORS; World.WORDS = WORDS; World.goalsFor = goalsFor; World.topicById = topicById; World.wordPts = wordPts;
  World.LETTER_R = LETTER_R; World.PAD_R = PAD_R; World.ELEMENTS = ELEMENTS;

  // Thông số màn hiện dùng (Marathon: theo bậc đã vượt)
  World.prototype.L = function () { return CFG.LEVELS[this.mar ? Math.min(CFG.LEVELS.length - 1, this.mar.tier) : this.level - 1]; };
  World.prototype.floor = function () { return this.mar ? CFG.MARATHON.floor : CFG.LEVELS[this.level - 1].floor; };
  World.prototype.themeName = function () { return this.mar ? M.ORDER[this.mar.mapIx % M.ORDER.length] : CFG.LEVELS[this.level - 1].theme; };

  World.prototype.buildMap = function (mapIx) {
    var theme, lvIx, els;
    if (this.mar) { theme = M.ORDER[mapIx % M.ORDER.length]; lvIx = mapIx % CFG.LEVELS.length; els = []; this.mapSeed = this.seed + mapIx * 7919; }
    else { theme = CFG.LEVELS[this.level - 1].theme; lvIx = this.level - 1; els = CFG.LEVELS[lvIx].bosses; this.mapSeed = this.seed; }
    this.map = M.make(theme, this.mapSeed, lvIx, els);
    this.goals = this.mar ? { words: 0, points: CFG.MARATHON.floor } : goalsFor(this.level);
    this.pool = wordPool(this.topic, this.mar ? Math.min(8, 1 + this.mar.mapIx) : this.level);
  };

  // Bot, chữ, ô hiệu ứng, boss của bản đồ hiện tại
  World.prototype.populate = function () {
    var self = this, L = this.L();
    var nb = this.botCount != null ? this.botCount : this.mar ? CFG.MARATHON.bots : L.bots;
    var names = shuffle(BOT_NAMES.slice());
    for (var i = 0; i < nb; i++) this.addBot(names[i % names.length]);
    PAD_KINDS.forEach(function (k) { for (var j = 0; j < CFG.PADS[k]; j++) self.spawnPad(k); });
    if (!this.mar) this.map.lairs.forEach(function (L2) { self.addBoss(L2.el, L2.tx, L2.ty, CFG.LEVELS[self.level - 1].bossHp, CFG.LEVELS[self.level - 1].bossRange); });
    this.ensureLetters(true);
  };

  // ---------- Chỗ trống ----------
  World.prototype.walkTile = function (tx, ty) {
    var v = this.map.at(tx, ty);
    return v === M.FLOOR || v === M.ICE || v === M.BRIDGE || v === M.MUD;
  };
  World.prototype.randomSpot = function (test) {
    var m = this.map;
    for (var k = 0; k < 300; k++) {
      var tx = randi(3, N - 4), ty = randi(3, N - 4);
      if (m.reach[ty * N + tx] < 0 || !this.walkTile(tx, ty)) continue;
      var c = center(tx, ty);
      if (!test || test(c.x, c.y, tx, ty)) return c;
    }
    var s = center(m.spawn.tx, m.spawn.ty); return s;
  };
  World.prototype.humans = function () { return this.ents.filter(function (e) { return e.human; }); };
  World.prototype.farFromHumans = function (x, y, d) {
    var hs = this.humans();
    for (var i = 0; i < hs.length; i++) if (Math.hypot(hs[i].x - x, hs[i].y - y) < d * T) return false;
    return true;
  };
  // BFS từ người chơi (để rải chữ gần bé), làm lại mỗi giây
  World.prototype.humanBfs = function (e) {
    var c = this.hb[e.id], tx = Math.floor(e.x / T), ty = Math.floor(e.y / T);
    if (!c || this.t - c.t > 1 || c.tx !== tx || c.ty !== ty && this.t - c.t > 0.4) {
      var tx2 = tx, ty2 = ty;
      if (!this.map.walk(tx2, ty2)) { tx2 = this.map.spawn.tx; ty2 = this.map.spawn.ty; }
      c = this.hb[e.id] = { t: this.t, tx: tx, ty: ty, r: this.map.bfs(tx2, ty2, 40) };
    }
    return c.r.dist;
  };
  World.prototype.spotNear = function (e, dMin, dMax) {
    var dist = this.humanBfs(e), cx = Math.floor(e.x / T), cy = Math.floor(e.y / T);
    for (var k = 0; k < 120; k++) {
      var tx = cx + randi(-dMax, dMax), ty = cy + randi(-dMax, dMax);
      if (tx < 3 || ty < 3 || tx > N - 4 || ty > N - 4) continue;
      var d = dist[ty * N + tx];
      if (d >= dMin && d <= dMax && this.walkTile(tx, ty)) return center(tx, ty);
    }
    return this.randomSpot();
  };

  // ---------- Nhân vật ----------
  World.prototype.nextColor = function () {
    var used = {}; this.ents.forEach(function (e) { used[e.color] = 1; });
    for (var i = 0; i < COLORS.length; i++) if (!used[COLORS[i]]) return COLORS[i];
    return COLORS[this.colorIx++ % COLORS.length];
  };
  World.prototype.newEnt = function (human, id, name, color, score, x, y) {
    var e = {
      id: id, name: name, color: color || this.nextColor(), human: human,
      x: x, y: y, vx: 0, vy: 0, kx: 0, ky: 0, face: 0, r: R,
      score: score || 0, words: 0, done: [], word: "", prog: 0,
      inv: human ? 2 : 0, hits: 0, ix: 0, iy: 0, wrongT: 0, recent: [],
      fx: {}, cd: {}, tier: 0, capped: false, pushReady: true, pushT: 0, fireT: 0, auraT: 0, chainT: 0, novaT: 0, shieldReady: true, shieldT: 0,
      fall: 0, still: 0, lx: x, ly: y,
      st: { word: 0, pad: 0, boss: 0, lostPlayer: 0, lostBot: 0, lostObs: 0, lostTrap: 0, lostBoss: 0, push: 0, bots: 0, bosses: 0 },
      ai: { t: 0, path: null, pi: 0, chase: null }
    };
    this.ents.push(e);
    this.newTarget(e);
    return e;
  };
  World.prototype.addHuman = function (id, name, color) {
    var n = this.humans().length, s = this.map.spawn, off = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1]][n % 6];
    var c = center(s.tx + off[0], s.ty + off[1]);
    // Marathon: bé có sẵn 10 điểm vốn, để cú va chạm đầu tiên không kết thúc ván ngay
    return this.newEnt(true, id, name, color, this.mar ? 10 : 0, c.x, c.y);
  };
  World.prototype.addBot = function (name) {
    var L = this.L(), self = this;
    var p = this.randomSpot(function (x, y) { return self.farFromHumans(x, y, CFG.BOT.spawnFar); });
    var e = this.newEnt(false, this.nextId++, name || pick(BOT_NAMES), null, randi(L.bot[0], L.bot[1]), p.x, p.y);
    e.cap = L.bot[1] * CFG.BOT.cap;
    return e;
  };
  World.prototype.removeEnt = function (id) { this.ents = this.ents.filter(function (e) { return e.id !== id; }); };
  World.prototype.get = function (id) { for (var i = 0; i < this.ents.length; i++) if (this.ents[i].id === id) return this.ents[i]; return null; };

  World.prototype.newTarget = function (e) {
    var pool = this.pool.filter(function (w) { return w !== e.word && e.recent.indexOf(w) < 0; });
    if (!pool.length) pool = this.pool;
    e.word = pick(pool); e.prog = 0;
    e.recent.push(e.word); if (e.recent.length > Math.min(3, this.pool.length - 1)) e.recent.shift();
  };
  World.prototype.need = function (e) { return e.word.charAt(e.prog); };
  World.prototype.emit = function (ev) { this.events.push(ev); };

  // ---------- Điểm ----------
  World.prototype.overOf = function (e) { return e.score - this.floor(); };
  World.prototype.targetTier = function (e) {
    var o = this.overOf(e), t = 0;
    for (var i = 1; i < CFG.POWERS.length; i++) if (o >= CFG.POWERS[i].over) t = i;
    return t;
  };
  World.prototype.effTier = function (e) {
    var t = e.tier;
    if (e.fx.gun > 0) t = Math.max(t, 2);
    if (e.fx.ult > 0) t = CFG.POWERS.length - 1;
    return t;
  };
  World.prototype.gain = function (e, pts, src) {
    if (pts <= 0) return;
    e.score += pts;
    if (!e.human) { e.score = Math.min(e.score, e.cap || 1e9); return; }
    e.st[src] = (e.st[src] || 0) + pts;
    e.peak = Math.max(e.peak || 0, e.score);
    var tgt = this.targetTier(e), old = e.tier;
    e.tier = e.capped ? Math.min(tgt, e.tier + 1) : tgt;
    if (e.tier >= tgt) e.capped = false;
    if (e.tier > old) this.emit({ k: "power", id: e.id, tier: e.tier, x: e.x, y: e.y });
  };
  // Trừ điểm. damage = true: do va chạm, bẫy, boss → bất tử ngắn, sức mạnh rơi về bậc đẩy lùi
  World.prototype.lose = function (e, amount, src, damage, from) {
    if (!e.human) { e.score = Math.max(0, e.score - amount); return; }
    if (damage) {
      if (e.inv > 0 || e.fx.star > 0) return false;
      var P = CFG.POWERS[this.effTier(e)];
      if (P.shield && e.shieldReady) { e.shieldReady = false; e.shieldT = P.shield; e.inv = 0.8; this.emit({ k: "shield", id: e.id, x: e.x, y: e.y }); return false; }
    }
    amount = Math.min(e.score, Math.max(0, Math.round(amount)));
    e.score -= amount;
    var key = { player: "lostPlayer", bot: "lostBot", obstacle: "lostObs", trap: "lostTrap", boss: "lostBoss" }[src];
    if (key) e.st[key] += amount;
    if (damage) {
      e.inv = CFG.HIT.inv; e.hits += 1;
      if (e.tier > 1) { e.tier = 1; e.capped = true; }
      this.emit({ k: "hurt", id: e.id, src: src, pts: amount, x: e.x, y: e.y, by: from || 0 });
      if (this.mar && e.score <= 0) this.endFor(e, "zero");
    }
    return true;
  };
  function pct(e, p) { return Math.ceil(e.score * p); }

  World.prototype.completeWord = function (e) {
    var pts = wordPts(e.word);
    e.words += 1;
    if (e.human) {
      e.done.push({ word: e.word, pts: pts });
      this.gain(e, pts, "word");
      this.emit({ k: "word", id: e.id, word: e.word, pts: pts, x: e.x, y: e.y });
      if (this.mar) this.mar.mapWords += 1;
    } else this.gain(e, pts, "word");
    this.newTarget(e);
  };

  // ---------- Chữ cái ----------
  World.prototype.spawnLetter = function (ch, near, b) {
    var p = near ? this.spotNear(near, 4, 18) : this.randomSpot();
    this.letters.push({ id: this.nextId++, ch: ch, x: p.x + rand(-8, 8), y: p.y + rand(-8, 8), b: b || 0 });
  };
  World.prototype.ensureLetters = function (initial) {
    var counts = {}, self = this;
    this.letters.forEach(function (l) { if (!l.b) counts[l.ch] = (counts[l.ch] || 0) + 1; });
    this.ents.forEach(function (e) {
      if (e.dead) return;
      var n = self.need(e); if (!n) return;
      var want = e.human ? 3 : 1, first = !counts[n];
      while ((counts[n] || 0) < want) { self.spawnLetter(n, e.human && first ? e : null); first = false; counts[n] = (counts[n] || 0) + 1; }
      if (e.human) for (var i = e.prog + 1; i < e.word.length; i++) { var c = e.word.charAt(i); if (!counts[c]) { self.spawnLetter(c, e); counts[c] = 1; } }
    });
    var hs = this.humans(), min = initial ? 90 : 80, plain = this.letters.filter(function (l) { return !l.b; }).length;
    while (plain < min) {
      var ch;
      if (hs.length && Math.random() < 0.4) { var h = pick(hs); ch = h.word.charAt(Math.floor(Math.random() * h.word.length)); }
      else ch = Math.random() < 0.7 ? pick(COMMON) : pick(ALPHA);
      this.spawnLetter(ch, hs.length && Math.random() < 0.35 ? pick(hs) : null); plain++;
    }
  };

  // ---------- Ô hiệu ứng ----------
  World.prototype.nearVoid = function (tx, ty, d) {
    for (var y = ty - d; y <= ty + d; y++) for (var x = tx - d; x <= tx + d; x++) if (this.map.at(x, y) === M.VOID) return true;
    return false;
  };
  World.prototype.spawnPad = function (k) {
    var s = this.map.spawn, self = this, bad = k === "slow" || k === "knock" || k === "confuse";
    var p = this.randomSpot(function (x, y, tx, ty) { return Math.hypot(tx - s.tx, ty - s.ty) > 5 && self.map.at(tx, ty) !== M.MUD && (!bad || !self.nearVoid(tx, ty, CFG.PAD_SAFE)); });
    this.pads.push({ id: this.nextId++, k: k, x: p.x, y: p.y });
  };
  World.prototype.takePad = function (e, p) {
    var E = CFG.EFFECT, ev = { k: "pad", id: e.id, pad: p.k, x: p.x, y: p.y, pts: 0 };
    switch (p.k) {
      case "speed": e.fx.speed = E.speed[1]; break;
      case "slow": e.fx.slow = E.slow[1]; break;
      case "confuse": e.fx.confuse = E.confuse; break;
      case "knock": var a = rand(0, Math.PI * 2); this.knock(e, Math.cos(a), Math.sin(a), E.knock); break;
      case "p5": ev.pts = 5; this.gain(e, 5, "pad"); break;
      case "p10": ev.pts = 10; this.gain(e, 10, "pad"); break;
      case "x2": case "x3":
        var m = p.k === "x2" ? 2 : 3; ev.pts = e.score * (m - 1); if (CFG.MULT_CAP) ev.pts = Math.min(ev.pts, CFG.MULT_CAP); this.gain(e, ev.pts, "pad"); break;
      case "chest": this.openChest(e, ev); break;
      case "magnet": e.fx.magnet = CFG.MAGNET.time; break;
      case "warp": this.warp(e, ev); break;
    }
    this.emit(ev);
  };
  // Nam châm: mỗi lúc hút một chữ bé đang cần (gần nhất trong tầm) và mọi chữ boss nhả ra trong tầm
  World.prototype.stepMagnet = function (e, dt) {
    if (!(e.fx.magnet > 0)) return;
    var R = CFG.MAGNET.r * T, step = CFG.MAGNET.speed * T * dt, n = this.need(e), best = null, bd = R, i, l, d;
    function pull(l, d) { var k = Math.min(1, step / Math.max(d, 1)); l.x += (e.x - l.x) * k; l.y += (e.y - l.y) * k; }
    for (i = 0; i < this.letters.length; i++) {
      l = this.letters[i]; d = Math.hypot(l.x - e.x, l.y - e.y);
      if (d > R) continue;
      if (l.b) { pull(l, d); continue; }
      if (l.ch === n && d < bd) { bd = d; best = l; }
    }
    if (best) pull(best, bd);
  };
  // Dịch chuyển: tới cạnh chữ bé đang cần (ưu tiên chữ cách xa hơn 3 ô, gần nhất trong số đó)
  World.prototype.warp = function (e, ev) {
    var n = this.need(e), best = null, bd = 1e9, near = null, nd = 1e9, i, l, d;
    for (i = 0; i < this.letters.length; i++) {
      l = this.letters[i]; if (l.b || l.ch !== n) continue;
      d = Math.hypot(l.x - e.x, l.y - e.y);
      if (d > CFG.WARP.min * T && d < bd) { bd = d; best = l; }
      if (d < nd) { nd = d; near = l; }
    }
    l = best || near; if (!l) return;
    var lx = Math.floor(l.x / T), ly = Math.floor(l.y / T), spot = null, m = this.map;
    for (var r = 1; r <= 3 && !spot; r++) {
      var opts = [];
      for (var y = ly - r; y <= ly + r; y++) for (var x = lx - r; x <= lx + r; x++) {
        if (Math.max(Math.abs(x - lx), Math.abs(y - ly)) !== r) continue;
        if (!this.walkTile(x, y) || m.at(x, y) === M.MUD || m.reach[y * N + x] < 0 || this.nearVoid(x, y, 1)) continue;
        opts.push(center(x, y));
      }
      if (opts.length) spot = pick(opts);
    }
    if (!spot) return;
    ev.fx0 = Math.round(e.x); ev.fy0 = Math.round(e.y); ev.ch = n;
    e.x = spot.x; e.y = spot.y; e.vx = e.vy = e.kx = e.ky = 0;
    e.inv = Math.max(e.inv || 0, CFG.WARP.inv);
    ev.x2 = Math.round(e.x); ev.y2 = Math.round(e.y);
  };
  World.prototype.openChest = function (e, ev) {
    var C = CFG.CHEST, r = Math.random();
    if (r < C.points) { ev.res = "points"; ev.pts = randi(C.pts[0], C.pts[1]); this.gain(e, ev.pts, "pad"); }
    else if (r < C.points + C.buff) { ev.res = Math.random() < 0.5 ? "speed" : "shield"; if (ev.res === "speed") e.fx.speed = CFG.EFFECT.speed[1] * 2; else e.fx.star = C.shieldTime; }
    else if (r < C.points + C.buff + C.gun) { ev.res = "gun"; e.fx.gun = C.ultimateTime; }
    else { ev.res = "ultimate"; e.fx.ult = C.ultimateTime; }
  };

  World.prototype.knock = function (e, nx, ny, tiles) { var v = tiles * T * 4.5; e.kx = nx * v; e.ky = ny * v; };

  // ---------- Di chuyển và va chạm với ô ----------
  World.prototype.collideTiles = function (e) {
    // đang bị hất văng hoặc rối loạn (đảo hướng) thì mép vực giữ bé lại
    var m = this.map, r = e.r, hit = null, knocked = Math.abs(e.kx) + Math.abs(e.ky) > 60 || e.fx.confuse > 0;
    var tx0 = Math.floor((e.x - r) / T), tx1 = Math.floor((e.x + r) / T), ty0 = Math.floor((e.y - r) / T), ty1 = Math.floor((e.y + r) / T);
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
      var v = m.at(tx, ty);
      // bot không bước xuống vực; bé chỉ rơi khi tự đi xuống, cú hất văng dừng lại ở mép vực
      var block = M.SOLID[v] || (!M.WALK[v] && (!e.human || knocked));
      if (!block) continue;
      var cx = clamp(e.x, tx * T, tx * T + T), cy = clamp(e.y, ty * T, ty * T + T);
      var dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy);
      if (d >= r) continue;
      var nx, ny;
      if (d < 0.001) { nx = 0; ny = -1; d = 0; } else { nx = dx / d; ny = dy / d; }
      e.x += nx * (r - d); e.y += ny * (r - d);
      var kn = e.kx * nx + e.ky * ny; if (kn < 0) { e.kx -= kn * nx * 1.6; e.ky -= kn * ny * 1.6; }
      if (v === M.HAZARD && d < r * 0.7) hit = { x: (tx + 0.5) * T, y: (ty + 0.5) * T }; // phải đâm vào mới tính, sượt qua mép thì không
    }
    return hit;
  };

  World.prototype.moveEnt = function (e, dx, dy, dt) {
    var fx = e.fx;
    if (fx.freeze > 0 || fx.stun > 0) { dx = dy = 0; }
    if (fx.confuse > 0) { dx = -dx; dy = -dy; }
    var len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; len = 1; }
    var sp;
    if (e.human) {
      var P = CFG.POWERS[this.effTier(e)];
      sp = CFG.HUMAN_SPEED * (fx.speed > 0 ? CFG.EFFECT.speed[0] : 1) * (fx.slow > 0 || fx.mud > 0 ? CFG.EFFECT.slow[0] : 1) * (P.speed || 1);
    } else sp = CFG.HUMAN_SPEED * this.L().botSpeed * (fx.slow > 0 ? 0.6 : 1);
    var tvx = dx * sp, tvy = dy * sp;
    var icy = e.human && this.map.tileAt(e.x, e.y) === M.ICE;
    var k = Math.min(1, dt * (icy ? CFG.ICE_GRIP : 14));
    e.vx += (tvx - e.vx) * k; e.vy += (tvy - e.vy) * k;
    if (len > 0.1) e.face = Math.atan2(dy, dx);
    e.x += (e.vx + e.kx) * dt; e.y += (e.vy + e.ky) * dt;
    var f = Math.exp(-dt * 4.5); e.kx *= f; e.ky *= f;
    e.x = clamp(e.x, r0(), N * T - r0()); e.y = clamp(e.y, r0(), N * T - r0());
    return this.collideTiles(e);
  };
  function r0() { return 4; }

  // ---------- Bot: tìm đường bằng BFS ----------
  World.prototype.botThink = function (e) {
    var ai = e.ai, m = this.map, self = this;
    ai.t = rand(0.45, 0.8); ai.chase = null;
    var tx = Math.floor(e.x / T), ty = Math.floor(e.y / T);
    if (!m.walk(tx, ty)) { ai.path = null; return; }
    var bfs = m.bfs(tx, ty, 34), dist = bfs.dist, target = -1, best = 1e9, i, d;
    // 1) đuổi người chơi ở gần (mỗi màn tối đa LEVELS[].chasers bot đuổi một người, không quá 5)
    var hs = this.humans(), maxCh = Math.min(CFG.BOT.maxChasers, this.L().chasers || CFG.BOT.maxChasers);
    for (i = 0; i < hs.length; i++) {
      var h = hs[i]; if (h.fall > 0) continue;
      if (Math.hypot(h.x - e.x, h.y - e.y) > CFG.BOT.chase * T) continue;
      var chasers = this.ents.filter(function (o) { return !o.human && o !== e && o.ai.chase === h.id; }).length;
      if (chasers >= maxCh) continue;
      var hi = Math.floor(h.y / T) * N + Math.floor(h.x / T);
      d = dist[hi]; if (d >= 0 && d < best) { best = d; target = hi; ai.chase = h.id; }
    }
    if (target >= 0) ai.t = 0.4;
    // 2) nhặt chữ mình cần
    if (target < 0) {
      var n = this.need(e);
      for (i = 0; i < this.letters.length; i++) {
        var l = this.letters[i]; if (l.b || l.ch !== n) continue;
        var li = Math.floor(l.y / T) * N + Math.floor(l.x / T); d = dist[li];
        if (d >= 0 && d < best) { best = d; target = li; }
      }
      for (i = 0; i < this.pads.length; i++) {
        var p = this.pads[i]; if (p.k !== "p5" && p.k !== "p10") continue;
        var pi = Math.floor(p.y / T) * N + Math.floor(p.x / T); d = dist[pi];
        if (d >= 0 && d < 12 && d < best) { best = d; target = pi; }
      }
    }
    // 3) đi lang thang; phần lớn các lần, bot chọn chỗ gần bé hơn để bé hay gặp bot trên màn hình
    if (target < 0) {
      var nh = null, nd = 1e9;
      for (i = 0; i < hs.length; i++) { d = Math.hypot(hs[i].x - e.x, hs[i].y - e.y); if (d < nd) { nd = d; nh = hs[i]; } }
      var drift = nh && nd > CFG.BOT.roam * T && Math.random() < CFG.BOT.drift, bestS = 1e9;
      for (var k = 0; k < 80; k++) {
        var c = randi(0, N * N - 1); if (!(dist[c] > 4 && dist[c] < 30)) continue;
        if (!drift) { target = c; break; }
        var sc = Math.hypot((c % N + 0.5) * T - nh.x, (Math.floor(c / N) + 0.5) * T - nh.y) + rand(0, 3) * T;
        if (sc < bestS) { bestS = sc; target = c; }
      }
      ai.t = rand(1.5, 3);
    }
    if (target < 0) { ai.path = null; return; }
    var path = [], cur = target, guard = 0;
    while (cur >= 0 && dist[cur] > 0 && guard++ < 200) { path.push(cur); cur = bfs.prev[cur]; }
    path.reverse(); ai.path = path; ai.pi = 0;
  };
  World.prototype.botDir = function (e) {
    var ai = e.ai;
    if (!ai.path || ai.pi >= ai.path.length) {
      if (ai.chase) { var h = this.get(ai.chase); if (h) { var d0 = Math.hypot(h.x - e.x, h.y - e.y); if (d0 > 1) return { x: (h.x - e.x) / d0, y: (h.y - e.y) / d0 }; } }
      return { x: 0, y: 0 };
    }
    var c = ai.path[ai.pi], cx = (c % N + 0.5) * T, cy = (Math.floor(c / N) + 0.5) * T;
    var dx = cx - e.x, dy = cy - e.y, d = Math.hypot(dx, dy);
    if (d < 10) { ai.pi++; return this.botDir(e); }
    return { x: dx / d, y: dy / d };
  };
  World.prototype.hurtBot = function (b, dmg, by) {
    if (b.dead) return;
    b.score -= dmg; b.hitT = 0.25;
    this.emit({ k: "dmg", id: b.id, pts: dmg, x: b.x, y: b.y });
    if (by && by.human) this.botDrop(b, by, b.score <= 0 ? 2 : 1, b.score <= 0);
    if (b.score <= 0) {
      b.dead = true;
      this.removeEnt(b.id);
      this.respawns.push({ at: this.t + CFG.BOT.respawn, name: b.name });
      if (by) by.st.bots += 1;
      this.emit({ k: "kill", id: b.id, by: by ? by.id : 0, x: b.x, y: b.y, color: b.color });
    }
  };

  // Bot làm rơi chữ: trước hết rơi chữ bot đã nhặt (bot mất tiến độ), hết thì rơi chữ bé đang cần hoặc chữ thường
  World.prototype.botDrop = function (b, by, n, force) {
    if (!force && b.dropT > this.t) return;
    b.dropT = this.t + CFG.BOT.dropCool;
    var chars = [], self = this, pts = [];
    // gần đó đã có đủ chữ bé đang cần thì rơi chữ khác trong từ của bé, tránh rải cả đống một chữ
    var nd = by ? this.need(by) : "", rest = by ? by.word.slice(by.prog + 1) : "", haveNear = 0;
    if (nd) this.letters.forEach(function (l) { if (!l.b && l.ch === nd && Math.hypot(l.x - b.x, l.y - b.y) < 6 * T) haveNear++; });
    while (n-- > 0) {
      if (b.prog > 0) { b.prog -= 1; chars.push(b.word.charAt(b.prog)); }
      else if (nd && Math.random() < CFG.BOT.dropNeed) {
        if (haveNear < 2) { chars.push(nd); haveNear++; } else chars.push(rest ? rest.charAt(randi(0, rest.length - 1)) : pick(COMMON));
      }
      else chars.push(pick(COMMON));
    }
    chars.forEach(function (ch) {
      if (!ch) return;
      var p = self.dropSpot(b);
      self.letters.push({ id: self.nextId++, ch: ch, x: p.x, y: p.y, b: 0, ttl: CFG.BOT.dropTtl, drop: 1 });
      pts.push([Math.round(p.x), Math.round(p.y), ch]);
    });
    if (pts.length) this.emit({ k: "botdrop", id: b.id, x: Math.round(b.x), y: Math.round(b.y), pts: pts });
  };
  World.prototype.dropSpot = function (b) {
    for (var k = 0; k < 20; k++) {
      var a = rand(0, Math.PI * 2), d = rand(1, 2.2) * T, x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      var tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (this.walkTile(tx, ty) && this.map.reach[ty * N + tx] >= 0) return { x: x, y: y };
    }
    return { x: b.x, y: b.y };
  };

  // ---------- Boss ----------
  World.prototype.addBoss = function (el, tx, ty, hp, range) {
    var c = center(tx, ty);
    var b = { id: this.nextId++, el: el, x: c.x, y: c.y, lx: c.x, ly: c.y, hp: hp, max: hp, range: range,
      atkT: rand(2, CFG.BOSS.every), tele: null, word: "", got: [], wordT: 2, hitT: 0, face: 0 };
    this.bosses.push(b);
    return b;
  };
  World.prototype.bossDrop = function (b, reuse) {
    var self = this, ltx = Math.floor(b.lx / T), lty = Math.floor(b.ly / T);
    var bfs = this.map.bfs(ltx, lty, 14).dist;
    function spot() {
      for (var k = 0; k < 150; k++) {
        var tx = ltx + randi(-13, 13), ty = lty + randi(-13, 13);
        if (tx < 3 || ty < 3 || tx > N - 4 || ty > N - 4) continue;
        var d = bfs[ty * N + tx]; if (d >= 5 && d <= 13 && self.walkTile(tx, ty)) return center(tx, ty);
      }
      return self.spotNear(self.humans()[0] || { x: b.lx, y: b.ly }, 3, 10);
    }
    if (!reuse) {
      var pool = this.pool.filter(function (w) { return w.length <= 6; }); if (!pool.length) pool = this.pool;
      b.word = pick(pool); b.got = [];
      for (var i = 0; i < b.word.length; i++) { var p = spot(); this.letters.push({ id: this.nextId++, ch: b.word.charAt(i), x: p.x, y: p.y, b: b.id }); }
      this.emit({ k: "bossdrop", id: b.id, word: b.word, x: b.x, y: b.y });
    } else {
      this.letters.forEach(function (l) { if (l.b === b.id) { var p = spot(); l.x = p.x; l.y = p.y; } });
    }
    b.wordT = CFG.BOSS.drop;
  };
  World.prototype.bossAttack = function (b) {
    var tl = b.tele, el = b.el, ang = Math.atan2(tl.y - b.y, tl.x - b.x), self = this;
    var maxD = (b.range + 2) * T;
    function shot(a, speed, r, explode, rad) {
      var d = explode ? Math.min(Math.hypot(tl.x - b.x, tl.y - b.y), maxD) : maxD;
      self.proj.push({ id: self.nextId++, k: "b", el: el, x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, vx: Math.cos(a) * speed * T, vy: Math.sin(a) * speed * T,
        r: r * T, life: d / (speed * T), explode: !!explode, rad: (rad || 0) * T, hit: {}, trail: 0 });
    }
    switch (el) {
      case "wind": shot(ang - 0.35, 5, 0.7); shot(ang, 5, 0.7); shot(ang + 0.35, 5, 0.7); break;
      case "sand": shot(ang, 8, 0.5, true, 2); break;
      case "mud": shot(ang, 7, 0.5, true, 1.8); break;
      case "water": shot(ang, 6, 1.2); break;
      case "ice": for (var i = -2; i <= 2; i++) shot(ang + i * 0.26, 9, 0.4); break;
      case "thunder": shot(ang, 12, 0.4, true, 1.5); break;
      case "fire": shot(ang, 7, 0.55, true, 1.5); break;
    }
    this.emit({ k: "bossatk", id: b.id, el: el, x: b.x, y: b.y });
  };
  World.prototype.bossHit = function (h, el, nx, ny) {
    if (h.inv > 0 || h.fall > 0) return;
    if (!this.lose(h, pct(h, CFG.HIT.boss), "boss", true)) return;
    var E = CFG.EFFECT;
    if (el === "wind") this.knock(h, nx, ny, 3);
    else if (el === "water") this.knock(h, nx, ny, 4);
    else if (el === "sand") h.fx.blind = E.blind;
    else if (el === "mud") h.fx.slow = E.slow[1];
    else if (el === "ice") h.fx.freeze = E.freeze;
    else if (el === "thunder") h.fx.stun = E.stun;
    this.emit({ k: "bosshitme", id: h.id, el: el, x: h.x, y: h.y });
  };
  World.prototype.explode = function (p) {
    var self = this;
    this.humans().forEach(function (h) {
      var d = Math.hypot(h.x - p.x, h.y - p.y);
      if (d < p.rad + h.r * 0.5 && self.map.los(p.x, p.y, h.x, h.y)) { var a = Math.atan2(h.y - p.y, h.x - p.x); self.bossHit(h, p.el, Math.cos(a), Math.sin(a)); }
    });
    if (p.el === "mud") this.zones.push({ id: this.nextId++, k: "mud", x: p.x, y: p.y, r: p.rad * 0.9, ttl: 6 });
    this.emit({ k: "boom", el: p.el, x: p.x, y: p.y, r: p.rad });
  };
  World.prototype.stepBosses = function (dt) {
    var self = this, B = CFG.BOSS;
    for (var i = this.bosses.length - 1; i >= 0; i--) {
      var b = this.bosses[i], best = null, bd = 1e9;
      b.hitT = Math.max(0, b.hitT - dt);
      // bị roi sét quất: trượt lùi rồi chậm dần
      if (b.kx || b.ky) { b.x += b.kx * dt; b.y += b.ky * dt; var kf = Math.exp(-5 * dt); b.kx *= kf; b.ky *= kf; if (Math.abs(b.kx) + Math.abs(b.ky) < 8) b.kx = b.ky = 0; }
      if (b.stun > 0) { b.stun -= dt; b.wordT -= dt; if (b.wordT <= 0) this.bossDrop(b, !!b.word); continue; }
      this.humans().forEach(function (h) {
        if (h.fall > 0) return;
        var dl = Math.hypot(h.x - b.lx, h.y - b.ly);
        if (dl > (B.zone + b.range + 4) * T) return;
        var d = Math.hypot(h.x - b.x, h.y - b.y); if (d < bd) { bd = d; best = h; }
      });
      // di chuyển trong vùng của mình
      var gx = b.lx, gy = b.ly;
      if (best) {
        var a = Math.atan2(b.y - best.y, b.x - best.x), keep = (b.range - 1.5) * T;
        gx = best.x + Math.cos(a) * keep; gy = best.y + Math.sin(a) * keep;
        var dl2 = Math.hypot(gx - b.lx, gy - b.ly), Z = B.zone * T;
        if (dl2 > Z) { gx = b.lx + (gx - b.lx) / dl2 * Z; gy = b.ly + (gy - b.ly) / dl2 * Z; }
        b.face = Math.atan2(best.y - b.y, best.x - b.x);
      }
      var mdx = gx - b.x, mdy = gy - b.y, md = Math.hypot(mdx, mdy), sp = B.speed * T * dt;
      if (md > sp) { b.x += mdx / md * sp; b.y += mdy / md * sp; } else { b.x = gx; b.y = gy; }
      // đòn đánh theo đợt: báo trước rồi tung đòn
      if (b.tele) { b.tele.t -= dt; if (b.tele.t <= 0) { this.bossAttack(b); b.tele = null; } }
      else {
        b.atkT -= dt;
        if (b.atkT <= 0 && best && bd < (b.range + 1) * T) { b.tele = { t: B.warn, x: best.x, y: best.y }; b.atkT = B.every; }
      }
      // nhả chữ
      b.wordT -= dt;
      if (b.wordT <= 0) this.bossDrop(b, !!b.word);
    }
  };
  // Boss bị tấn công: tê liệt một lúc (đứng yên, không ra đòn, đòn đang báo trước bị hủy)
  World.prototype.stunBoss = function (b, sec) {
    b.stun = Math.max(b.stun || 0, sec); b.tele = null;
    this.emit({ k: "bossstun", id: b.id, x: Math.round(b.x), y: Math.round(b.y), t: sec });
  };
  World.prototype.bossLetter = function (h, l) {
    var b = null; for (var i = 0; i < this.bosses.length; i++) if (this.bosses[i].id === l.b) b = this.bosses[i];
    if (!b) return true;
    for (var k = 0; k < b.word.length; k++) if (b.got.indexOf(k) < 0 && b.word.charAt(k) === l.ch) { b.got.push(k); break; }
    this.emit({ k: "bletter", id: h.id, ch: l.ch, x: l.x, y: l.y });
    if (b.got.length >= b.word.length) {
      this.emit({ k: "bossword", id: h.id, boss: b.id, word: b.word, x: h.x, y: h.y });
      this.proj.push({ id: this.nextId++, k: "spear", boss: b.id, owner: h.id, x: h.x, y: h.y, vx: 0, vy: 0, r: 10, life: 4 });
      b.word = ""; b.got = []; b.wordT = CFG.BOSS.nextWord + 2;
    }
    return true;
  };
  World.prototype.bossDamage = function (b, owner) {
    b.hp -= 1; b.hitT = 0.4; this.stunBoss(b, CFG.BOSS.stun);
    this.emit({ k: "bosshit", id: b.id, hp: b.hp, x: b.x, y: b.y });
    if (b.hp <= 0) {
      this.bosses = this.bosses.filter(function (o) { return o !== b; });
      this.letters = this.letters.filter(function (l) { return l.b !== b.id; });
      this.proj = this.proj.filter(function (p) { return !(p.k === "spear" && p.boss === b.id); });
      if (owner) { owner.st.bosses += 1; this.gain(owner, CFG.BOSS.reward, "boss"); }
      this.emit({ k: "bossdown", id: b.id, el: b.el, by: owner ? owner.id : 0, x: b.x, y: b.y });
    }
  };

  // ---------- Đạn, đòn boss ----------
  World.prototype.stepProj = function (dt) {
    var self = this, m = this.map;
    for (var i = this.proj.length - 1; i >= 0; i--) {
      var p = this.proj[i], gone = false;
      if (p.k === "spear") { // đòn chữ của bé: bay thẳng tới boss, xuyên tường
        var b = null; for (var j = 0; j < this.bosses.length; j++) if (this.bosses[j].id === p.boss) b = this.bosses[j];
        if (!b) { this.proj.splice(i, 1); continue; }
        var dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy), s = 18 * T * dt;
        if (d <= s + 20) { this.bossDamage(b, this.get(p.owner)); this.proj.splice(i, 1); continue; }
        p.vx = dx / d * 18 * T; p.vy = dy / d * 18 * T; p.x += dx / d * s; p.y += dy / d * s;
        continue;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (M.SOLID[m.tileAt(p.x, p.y)]) gone = true;
      if (p.k === "rocket") {
        for (var k = 0; k < this.ents.length && !gone; k++) {
          var e = this.ents[k]; if (e.human || e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) { this.hurtBot(e, p.dmg, this.get(p.owner)); gone = true; this.emit({ k: "pop", x: p.x, y: p.y }); }
        }
        if (p.life <= 0) gone = true;
      } else { // đòn boss
        if (p.el === "fire") { p.trail += Math.hypot(p.vx, p.vy) * dt; if (p.trail > T) { p.trail = 0; this.zones.push({ id: this.nextId++, k: "fire", x: p.x, y: p.y, r: 0.6 * T, ttl: 3 }); } }
        if (p.explode) { if (gone || p.life <= 0) { this.explode(p); gone = true; } }
        else {
          this.humans().forEach(function (h) {
            if (p.hit[h.id] || Math.hypot(h.x - p.x, h.y - p.y) > p.r + h.r) return;
            p.hit[h.id] = 1; var sp = Math.hypot(p.vx, p.vy) || 1; self.bossHit(h, p.el, p.vx / sp, p.vy / sp);
            if (p.el !== "water") gone = true;
          });
          if (p.life <= 0) gone = true;
        }
      }
      if (gone) this.proj.splice(i, 1);
    }
  };

  // ---------- Sức mạnh của bé ----------
  World.prototype.stepPowers = function (h, dt) {
    var t = this.effTier(h), P = CFG.POWERS[t], self = this;
    if (!t) return;
    var bots = this.ents.filter(function (o) { return !o.human && !o.dead; });
    function within(r) { return bots.filter(function (b) { return Math.hypot(b.x - h.x, b.y - h.y) < r * T; }); }
    if (P.push) {
      if (!h.pushReady) { h.pushT -= dt; if (h.pushT <= 0) h.pushReady = true; }
      if (h.pushReady) {
        var near = within(P.push.range);
        if (near.length) {
          near.forEach(function (b) { var d = Math.hypot(b.x - h.x, b.y - h.y) || 1; self.knock(b, (b.x - h.x) / d, (b.y - h.y) / d, P.push.dist); b.inv = 0.8; b.ai.path = null; });
          h.pushReady = false; h.pushT = P.push.recharge;
          var cost = Math.min(h.score, P.push.cost); h.score -= cost; h.st.push += cost;
          this.emit({ k: "push", id: h.id, x: h.x, y: h.y, pts: cost });
        }
      }
    }
    if (P.guns) {
      h.fireT -= dt;
      if (h.fireT <= 0) {
        var aim = null, ad = 1e9;
        within(P.range + 0.5).forEach(function (b) { var a = Math.atan2(b.y - h.y, b.x - h.x), d = Math.hypot(b.x - h.x, b.y - h.y); if (angDiff(a, h.face) < CFG.BULLET.cone && d < ad) { ad = d; aim = a; } });
        if (aim != null) {
          h.fireT = P.every;
          for (var g = 0; g < P.guns; g++) {
            var a2 = aim + (g - (P.guns - 1) / 2) * 0.16, sp = CFG.BULLET.speed * T;
            this.proj.push({ id: this.nextId++, k: "rocket", owner: h.id, x: h.x + Math.cos(a2) * 22, y: h.y + Math.sin(a2) * 22, vx: Math.cos(a2) * sp, vy: Math.sin(a2) * sp, r: 7, life: (P.range * T + 30) / sp, dmg: CFG.BULLET.dmg });
          }
          this.emit({ k: "fire", id: h.id, n: P.guns });
        }
      }
    }
    if (P.aura) {
      h.auraT -= dt;
      if (h.auraT <= 0) { h.auraT = P.aura.every; within(P.aura.r).forEach(function (b) { self.hurtBot(b, P.aura.dmg, h); self.emit({ k: "zap", id: h.id, to: b.id, x: b.x, y: b.y }); }); }
    }
    if (P.shield && !h.shieldReady) { h.shieldT -= dt; if (h.shieldT <= 0) h.shieldReady = true; }
    if (P.chain) {
      h.chainT -= dt;
      if (h.chainT <= 0) {
        h.chainT = P.chain.every;
        var list = within(P.chain.r).sort(function (a, b) { return Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y); }).slice(0, P.chain.n);
        if (list.length) { this.emit({ k: "chain", id: h.id, pts: list.map(function (b) { return [Math.round(b.x), Math.round(b.y)]; }) }); list.forEach(function (b) { self.hurtBot(b, P.chain.dmg, h); }); }
      }
    }
    if (P.whip) { // roi sét: quất mọi bot trong tầm; bot khỏe (nhiều điểm) phải trúng 2 lần; boss chỉ bị đẩy lùi và tê liệt
      h.whipT = (h.whipT || 0) - dt;
      if (h.whipT <= 0) {
        var W = P.whip, tg = within(W.r), hb = this.bosses.filter(function (b) { return Math.hypot(b.x - h.x, b.y - h.y) < (W.r + 1.2) * T; });
        if (tg.length || hb.length) {
          h.whipT = W.every;
          var wp = [];
          tg.forEach(function (b) {
            wp.push([Math.round(b.x), Math.round(b.y)]);
            if (b.score <= W.kill || b.whipped) self.hurtBot(b, Math.max(1, b.score), h);
            else { b.whipped = true; self.hurtBot(b, Math.ceil(b.score / 2), h); }
          });
          hb.forEach(function (b) {
            var d = Math.hypot(b.x - h.x, b.y - h.y) || 1, v = W.bossPush * T * 5;
            b.kx = (b.x - h.x) / d * v; b.ky = (b.y - h.y) / d * v;
            self.stunBoss(b, W.bossStun);
            wp.push([Math.round(b.x), Math.round(b.y)]);
          });
          this.emit({ k: "whip", id: h.id, x: Math.round(h.x), y: Math.round(h.y), pts: wp, r: W.r * T });
        }
      }
    }
    if (P.nova) {
      h.novaT -= dt;
      if (h.novaT <= 0) { h.novaT = P.nova.every; this.emit({ k: "nova", id: h.id, x: h.x, y: h.y, r: P.nova.r * T }); within(P.nova.r).forEach(function (b) { self.hurtBot(b, P.nova.dmg, h); }); }
    }
  };

  // ---------- Vị trí chướng ngại di động, trạng thái bẫy ----------
  World.moverPos = function (mv, t) {
    var f = 0.5 - 0.5 * Math.cos((t + mv.ph) * mv.sp * 0.5);
    return { x: mv.ax + (mv.bx - mv.ax) * f, y: mv.ay + (mv.by - mv.ay) * f, roll: (t + mv.ph) * mv.sp };
  };
  World.boltPhase = function (tr, t) { var C = CFG.TRAP.boltCycle; return ((t + tr.ph) % C + C) % C; }; // ≥ C-0.25: đang đánh
  World.spikeUp = function (tx, ty, t) { var C = CFG.TRAP.spikeCycle, ph = ((tx * 73 + ty * 151) % 97) / 97 * C; return ((t + ph) % C) < C / 2; };

  World.prototype.stepHazards = function (h, dt, touchedHazard) {
    var m = this.map, H = CFG.HIT, self = this, i;
    // chướng ngại cố định có gai
    if (touchedHazard && h.inv <= 0) {
      if (this.lose(h, pct(h, H.obstacle), "obstacle", true)) { var a = Math.atan2(h.y - touchedHazard.y, h.x - touchedHazard.x); this.knock(h, Math.cos(a), Math.sin(a), 1.5); }
    }
    // chướng ngại di động
    for (i = 0; i < m.movers.length; i++) {
      var mv = m.movers[i], p = World.moverPos(mv, this.t), rr = mv.k === "log" ? 26 : 22;
      if (Math.hypot(h.x - p.x, h.y - p.y) < rr + h.r && h.inv <= 0) {
        if (this.lose(h, pct(h, H.obstacle), "obstacle", true)) { var a2 = Math.atan2(h.y - p.y, h.x - p.x); this.knock(h, Math.cos(a2), Math.sin(a2), 2); }
      }
    }
    // bẫy sấm sét, lốc xoáy
    for (i = 0; i < m.traps.length; i++) {
      var tr = m.traps[i], d = Math.hypot(h.x - tr.x, h.y - tr.y);
      if (tr.k === "bolt") {
        var ph = World.boltPhase(tr, this.t), cyc = Math.floor((this.t + tr.ph) / CFG.TRAP.boltCycle);
        if (ph >= CFG.TRAP.boltCycle - 0.25 && d < CFG.TRAP.boltR * T && h.cd["b" + i] !== cyc) {
          h.cd["b" + i] = cyc;
          if (this.lose(h, pct(h, H.bolt), "trap", true)) { h.fx.stun = CFG.EFFECT.stun; this.emit({ k: "zapme", id: h.id, x: h.x, y: h.y }); }
        }
      } else if (tr.k === "wind" && d < 0.9 * T && !(h.cd.wind > 0)) {
        h.cd.wind = CFG.TRAP.windCool; var a3 = rand(0, Math.PI * 2); this.knock(h, Math.cos(a3), Math.sin(a3), 3);
        this.emit({ k: "whirl", id: h.id, x: h.x, y: h.y });
      }
    }
    // ô dưới chân: bùn, gai
    var tx = Math.floor(h.x / T), ty = Math.floor(h.y / T), v = m.at(tx, ty);
    if (v === M.MUD) {
      h.fx.mud = 0.3;
      // chỉ trừ điểm lúc mới bước vào bùn; đứng trong bùn thì chỉ bị chậm
      if (!h.inMud && !(h.cd.mud > 0)) { h.cd.mud = CFG.TRAP.mudCool; h.fx.slow = Math.max(h.fx.slow || 0, CFG.EFFECT.mudSlow[1]); this.lose(h, H.mud, "trap", true); }
      h.inMud = true;
    } else h.inMud = false;
    if (v === M.SPIKE && World.spikeUp(tx, ty, this.t)) this.lose(h, H.spike, "trap", true);
    // vùng do boss để lại
    for (i = 0; i < this.zones.length; i++) {
      var z = this.zones[i]; if (Math.hypot(h.x - z.x, h.y - z.y) > z.r + h.r * 0.4) continue;
      if (z.k === "mud") h.fx.mud = 0.3; else if (z.k === "fire") this.bossHit(h, "fire", 0, 0);
    }
  };

  // ---------- Kết thúc ----------
  World.prototype.endFor = function (h, why) {
    if (this.phase !== "play") return;
    var solo = this.humans().length <= 1;
    if (this.mar || solo) { this.phase = this.mar ? "over" : "fail"; this.loser = h.id; this.why = why; this.emit({ k: this.phase, id: h.id, why: why }); }
    else { // chơi nhiều người: rơi xuống thì về chỗ xuất phát, mất nửa điểm
      var c = center(this.map.spawn.tx, this.map.spawn.ty);
      h.x = c.x; h.y = c.y; h.vx = h.vy = h.kx = h.ky = 0; h.fall = 0; h.inv = 2;
      h.score = Math.ceil(h.score / 2); this.emit({ k: "respawn", id: h.id });
    }
  };

  // ---------- Marathon ----------
  World.prototype.stepMarathon = function (dt) {
    var mr = this.mar, self = this;
    mr.t += dt;
    if (!mr.active && mr.t >= mr.next) {
      var MA = CFG.MARATHON, size = MA.waveSizes[Math.min(mr.wave, MA.waveSizes.length - 1)];
      mr.wave += 1; mr.active = true;
      var els = shuffle(ELEMENTS.slice()).slice(0, size), h = this.humans()[0];
      var hp = 3 + Math.min(2, Math.floor((mr.wave - 1) / 2)), range = 4 + Math.min(4, mr.wave - 1);
      els.forEach(function (el) {
        var p = self.randomSpot(function (x, y) {
          if (!h) return true; var d = Math.hypot(x - h.x, y - h.y) / T;
          return d > 15 && d < 32 && self.bosses.every(function (b) { return Math.hypot(b.lx - x, b.ly - y) > 14 * T; });
        });
        self.addBoss(el, Math.floor(p.x / T), Math.floor(p.y / T), hp, range);
      });
      this.emit({ k: "wave", n: size, wave: mr.wave });
    }
    if (mr.active && !this.bosses.length) {
      mr.active = false; mr.cleared += 1; mr.tier = Math.min(CFG.LEVELS.length - 1, mr.cleared); mr.next = mr.t + CFG.MARATHON.gap;
      this.emit({ k: "waveclear", wave: mr.wave });
    }
    // đủ 10 từ trên bản đồ này → sang bản đồ kế tiếp (đợi hạ xong boss)
    if (!mr.active && mr.mapWords >= CFG.MARATHON.wordsPerMap) {
      mr.mapWords = 0; mr.mapIx += 1;
      var hs = this.humans();
      this.ents = hs; this.letters = []; this.pads = []; this.padQueue = []; this.proj = []; this.zones = []; this.respawns = []; this.hb = {};
      this.buildMap(mr.mapIx);
      hs.forEach(function (h2, i) { var c = center(self.map.spawn.tx + (i % 3) - 1, self.map.spawn.ty); h2.x = c.x; h2.y = c.y; h2.vx = h2.vy = h2.kx = h2.ky = 0; h2.inv = 2; self.newTarget(h2); });
      this.populate();
      this.emit({ k: "map", theme: this.themeName() });
    }
  };

  // ======================================================================
  World.prototype.step = function (dt) {
    if (this.phase !== "play") return;
    this.t += dt;
    var i, j, e, o, self = this, m = this.map;

    // nhân vật
    for (i = 0; i < this.ents.length; i++) {
      e = this.ents[i];
      for (var k in e.fx) if (e.fx[k] > 0) e.fx[k] -= dt;
      for (var k2 in e.cd) if (typeof e.cd[k2] === "number" && e.cd[k2] > 0 && k2.charAt(0) !== "b") e.cd[k2] -= dt;
      e.inv = Math.max(0, e.inv - dt); e.wrongT = Math.max(0, e.wrongT - dt); e.hitT = Math.max(0, (e.hitT || 0) - dt);
      if (e.fall > 0) { e.fall += dt; if (e.fall > 0.7) this.endFor(e, "fall"); continue; }
      var dx = 0, dy = 0;
      if (e.human) { dx = e.ix; dy = e.iy; }
      else {
        e.ai.t -= dt;
        if (e.ai.t <= 0) this.botThink(e);
        var bd = this.botDir(e); dx = bd.x; dy = bd.y;
        // kẹt thì nghĩ lại
        e.still += dt; if (e.still > 1) { if (Math.hypot(e.x - e.lx, e.y - e.ly) < 6) e.ai.t = 0; e.still = 0; e.lx = e.x; e.ly = e.y; }
      }
      var hz = this.moveEnt(e, dx, dy, dt);
      if (e.human) {
        // rơi xuống vực (ô trống không rào)
        if (m.tileAt(e.x, e.y) === M.VOID) { e.fall = 0.01; e.vx = e.vy = 0; this.emit({ k: "fall", id: e.id, x: e.x, y: e.y }); continue; }
        this.stepHazards(e, dt, hz);
        this.stepMagnet(e, dt);
        if (this.effTier(e) !== e.lastTier) { e.lastTier = this.effTier(e); }
        var tgt = this.targetTier(e); if (e.tier > tgt) e.tier = tgt; // điểm tụt (đẩy lùi tốn điểm) thì sức mạnh cũng tụt
        this.stepPowers(e, dt);
      } else {
        // lốc xoáy cũng hất bot
        for (j = 0; j < m.traps.length; j++) { var tr = m.traps[j]; if (tr.k === "wind" && !(e.cd.wind > 0) && Math.hypot(e.x - tr.x, e.y - tr.y) < 0.9 * T) { e.cd.wind = 2; var a = rand(0, 6.28); this.knock(e, Math.cos(a), Math.sin(a), 3); } }
      }
    }

    // chữ do bot làm rơi: tự biến mất sau một lúc
    for (i = this.letters.length - 1; i >= 0; i--) { var lt = this.letters[i]; if (lt.ttl != null) { lt.ttl -= dt; if (lt.ttl <= 0) this.letters.splice(i, 1); } }

    // nhặt chữ, ô hiệu ứng
    for (i = 0; i < this.ents.length; i++) {
      e = this.ents[i]; if (e.fall > 0) continue;
      for (j = this.letters.length - 1; j >= 0; j--) {
        var l = this.letters[j];
        if (Math.abs(l.x - e.x) > e.r + LETTER_R || Math.abs(l.y - e.y) > e.r + LETTER_R) continue;
        if (Math.hypot(l.x - e.x, l.y - e.y) > e.r + LETTER_R - 4) continue;
        if (l.b) { if (e.human) { this.letters.splice(j, 1); this.bossLetter(e, l); } continue; }
        if (l.ch === this.need(e)) {
          this.letters.splice(j, 1); e.prog += 1;
          if (e.human) this.emit({ k: "letter", id: e.id, ch: l.ch, x: l.x, y: l.y });
          if (e.prog >= e.word.length) this.completeWord(e);
        } else if (e.human && e.wrongT <= 0) { e.wrongT = 1.2; this.emit({ k: "wrong", id: e.id, ch: l.ch, need: this.need(e) }); }
      }
      for (j = this.pads.length - 1; j >= 0; j--) {
        var p = this.pads[j];
        if (Math.hypot(p.x - e.x, p.y - e.y) > e.r + PAD_R - 4) continue;
        if (!e.human && p.k !== "p5" && p.k !== "p10") continue;
        this.pads.splice(j, 1); this.padQueue.push({ k: p.k, at: this.t + (p.k === "x2" || p.k === "x3" ? CFG.PAD_RESPAWN_MULT : CFG.PAD_RESPAWN) });
        if (e.human) this.takePad(e, p); else this.gain(e, p.k === "p5" ? 5 : 10, "pad");
      }
    }
    for (i = this.padQueue.length - 1; i >= 0; i--) if (this.t >= this.padQueue[i].at) { this.spawnPad(this.padQueue[i].k); this.padQueue.splice(i, 1); }

    // va chạm giữa các nhân vật
    var H = CFG.HIT;
    for (i = 0; i < this.ents.length; i++) {
      for (j = i + 1; j < this.ents.length; j++) {
        e = this.ents[i]; o = this.ents[j];
        if (e.fall > 0 || o.fall > 0) continue;
        var ddx = o.x - e.x, ddy = o.y - e.y; if (Math.abs(ddx) > 60 || Math.abs(ddy) > 60) continue;
        var dist = Math.hypot(ddx, ddy), min = e.r + o.r;
        if (dist >= min) continue;
        if (dist < 0.01) { ddx = 1; ddy = 0; dist = 1; }
        var nx = ddx / dist, ny = ddy / dist, push = (min - dist) / 2;
        e.x -= nx * push; e.y -= ny * push; o.x += nx * push; o.y += ny * push;
        if (!e.human && !o.human) continue;
        if (e.inv > 0 || o.inv > 0) continue;
        if (e.human && o.human) {
          // hai người chơi: điểm cả hai chia đôi, lẻ làm tròn lên
          var le = e.score - Math.ceil(e.score * H.player), lo = o.score - Math.ceil(o.score * H.player);
          this.lose(e, le, "player", true, o.id); this.lose(o, lo, "player", true, e.id);
          this.knock(e, -nx, -ny, 1.5); this.knock(o, nx, ny, 1.5);
          continue;
        }
        var h = e.human ? e : o, b = e.human ? o : e, sx = e.human ? -nx : nx, sy = e.human ? -ny : ny; // (sx,sy): hướng từ bot sang bé
        if (b.score > h.score) { this.lose(h, pct(h, H.botBig), "bot", true, b.id); this.knock(h, sx, sy, 1.2); b.inv = 0.6; this.botDrop(b, h, 1); }
        else { this.lose(h, pct(h, H.botSmall), "bot", true, b.id); this.knock(b, -sx, -sy, CFG.BOT.knock); b.inv = 1; b.ai.path = null; this.knock(h, sx, sy, 0.6); this.emit({ k: "bump", id: b.id, x: b.x, y: b.y }); this.botDrop(b, h, 2); }
      }
    }

    this.stepProj(dt);
    this.stepBosses(dt);
    for (i = this.zones.length - 1; i >= 0; i--) { this.zones[i].ttl -= dt; if (this.zones[i].ttl <= 0) this.zones.splice(i, 1); }

    // bot mạnh lên theo thời gian; bot bị hạ thì xuất hiện lại
    this.botMinT += dt;
    if (this.botMinT >= 60) { this.botMinT -= 60; this.ents.forEach(function (b) { if (!b.human) b.score = Math.min(b.cap || 1e9, b.score + CFG.BOT.perMinute); }); }
    for (i = this.respawns.length - 1; i >= 0; i--) if (this.t >= this.respawns[i].at) { this.addBot(this.respawns[i].name); this.respawns.splice(i, 1); }

    if (this.mar) this.stepMarathon(dt);

    this.ensureT -= dt;
    if (this.ensureT <= 0) { this.ensureT = 0.4; this.ensureLetters(); }

    // qua màn: đủ điểm sàn, đủ số từ, đã hạ hết boss
    if (!this.mar && !this.bosses.length) {
      for (i = 0; i < this.ents.length; i++) {
        e = this.ents[i];
        if (e.human && e.score >= this.goals.points && e.words >= this.goals.words) {
          this.phase = "clear"; this.winner = e.id; this.emit({ k: "clear", id: e.id }); break;
        }
      }
    }
  };

  World.prototype.drain = function () { var ev = this.events; this.events = []; return ev; };

  // ---------- Ảnh chụp gọn để gửi qua mạng ----------
  function fxBits(e) {
    var f = e.fx, b = 0;
    if (f.speed > 0) b |= 1; if (f.slow > 0 || f.mud > 0) b |= 2; if (f.confuse > 0) b |= 4; if (f.freeze > 0) b |= 8;
    if (f.stun > 0) b |= 16; if (f.blind > 0) b |= 32; if (f.star > 0) b |= 64; if (e.shieldReady) b |= 128; if (f.magnet > 0) b |= 256;
    return b;
  }
  World.prototype.snapshot = function () {
    var self = this, mr = this.mar;
    return {
      ph: this.phase, win: this.winner, lv: this.level, g: this.goals, t: Math.round(this.t * 100) / 100, md: this.mode, sd: this.mapSeed, mi: mr ? mr.mapIx : 0,
      mr: mr ? [Math.round(mr.t), Math.round(mr.next), mr.wave, mr.active ? 1 : 0, mr.cleared] : null,
      e: this.ents.map(function (e) {
        return [e.id, e.name, e.color, Math.round(e.x), Math.round(e.y), e.score, e.words, e.inv > 0 ? 1 : 0, e.word, e.prog, e.human ? 1 : 0,
          Math.round(e.face * 100) / 100, self.effTier(e), fxBits(e), Math.round(e.fall * 100) / 100, e.hitT > 0 ? 1 : 0];
      }),
      l: this.letters.map(function (l) { return [l.id, l.ch, Math.round(l.x), Math.round(l.y), l.b, l.drop ? 1 : 0]; }),
      p: this.pads.map(function (p) { return [p.id, p.k, Math.round(p.x), Math.round(p.y)]; }),
      b: this.bosses.map(function (b) { return [b.id, b.el, Math.round(b.x), Math.round(b.y), b.hp, b.max, b.tele ? [Math.round(b.tele.x), Math.round(b.tele.y), Math.round(b.tele.t * 100) / 100] : 0, b.word, b.got, b.hitT > 0 ? 1 : 0, b.range, Math.round(b.lx), Math.round(b.ly), b.stun > 0 ? Math.round(b.stun * 10) / 10 : 0]; }),
      j: this.proj.map(function (p) { return [p.id, p.k, p.el || "", Math.round(p.x), Math.round(p.y), Math.round(p.vx), Math.round(p.vy), Math.round(p.r), p.boss || 0]; }),
      z: this.zones.map(function (z) { return [z.id, z.k, Math.round(z.x), Math.round(z.y), Math.round(z.r), Math.round(z.ttl * 10) / 10]; })
    };
  };
  World.decode = function (s) {
    return {
      phase: s.ph, winner: s.win, level: s.lv, goals: s.g, t: s.t, mode: s.md, seed: s.sd, mapIx: s.mi,
      mar: s.mr ? { t: s.mr[0], next: s.mr[1], wave: s.mr[2], active: !!s.mr[3], cleared: s.mr[4] } : null,
      ents: s.e.map(function (a) {
        var b = a[13];
        return { id: a[0], name: a[1], color: a[2], x: a[3], y: a[4], score: a[5], words: a[6], inv: a[7], word: a[8], prog: a[9], human: !!a[10], face: a[11], tierE: a[12],
          fxb: b, fall: a[14], hitT: a[15], r: R };
      }),
      letters: s.l.map(function (a) { return { id: a[0], ch: a[1], x: a[2], y: a[3], b: a[4], drop: a[5] }; }),
      pads: s.p.map(function (a) { return { id: a[0], k: a[1], x: a[2], y: a[3] }; }),
      bosses: s.b.map(function (a) { return { id: a[0], el: a[1], x: a[2], y: a[3], hp: a[4], max: a[5], tele: a[6] ? { x: a[6][0], y: a[6][1], t: a[6][2] } : null, word: a[7], got: a[8], hitT: a[9], range: a[10], lx: a[11], ly: a[12], stun: a[13] }; }),
      proj: s.j.map(function (a) { return { id: a[0], k: a[1], el: a[2], x: a[3], y: a[4], vx: a[5], vy: a[6], r: a[7], boss: a[8] }; }),
      zones: s.z.map(function (a) { return { id: a[0], k: a[1], x: a[2], y: a[3], r: a[4], ttl: a[5] }; })
    };
  };
  // trạng thái hiệu ứng dùng chung cho máy chủ (fx) và máy khách (fxb)
  World.fxOf = function (e) {
    if (e.fxb != null) { var b = e.fxb; return { speed: b & 1, slow: b & 2, confuse: b & 4, freeze: b & 8, stun: b & 16, blind: b & 32, star: b & 64, shield: b & 128, magnet: b & 256 }; }
    var f = e.fx || {};
    return { speed: f.speed > 0, slow: f.slow > 0 || f.mud > 0, confuse: f.confuse > 0, freeze: f.freeze > 0, stun: f.stun > 0, blind: f.blind > 0, star: f.star > 0, shield: e.shieldReady, magnet: f.magnet > 0 };
  };
  World.prototype.tierOf = function (e) { return e.tierE != null ? e.tierE : this.effTier(e); };

  World.prototype.results = function () {
    var self = this;
    return this.ents.filter(function (e) { return e.human; }).map(function (e) {
      return { id: e.id, name: e.name, color: e.color, score: e.score, peak: Math.max(e.peak || 0, e.score), words: e.words, done: e.done, hits: e.hits, st: e.st, time: Math.round(self.t), wave: self.mar ? self.mar.cleared : 0 };
    });
  };

  window.World = World;
})();
