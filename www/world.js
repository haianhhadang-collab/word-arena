// Word Arena: mô phỏng trận đấu (không đụng tới DOM).
// Chạy trên máy chơi một mình, hoặc trên máy tạo phòng (host) khi chơi nhiều người.
(function () {
  "use strict";

  var W = 1800, H = 1100;
  var LETTER_R = 20, POWER_R = 23;
  var ALPHA = "abcdefghijklmnopqrstuvwxyz";
  var COMMON = "aaeeeiioouttnnssrrllddhhcmmpbgfwy";
  var BOT_NAMES = ["Leo", "Mia", "Ben", "Zoe", "Max", "Lily", "Sam", "Ava", "Tom", "Ella", "Jack", "Ruby", "Finn", "Nora"];
  var COLORS = ["#2B6CEE", "#E0582B", "#2FB67C", "#E64C93", "#8B5CF6", "#E5A50A", "#0EA5A4", "#F07B22", "#5B6B8C", "#C0392B"];

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // Từ dùng được: chỉ chữ a–z (bỏ "ice cream", "yo-yo"…)
  var WORDS = {};
  (window.TOPICS || []).forEach(function (t) {
    t.words.forEach(function (w) {
      if (/^[a-z]+$/.test(w[0])) WORDS[w[0]] = { en: w[0], vi: w[1], pic: w[2], topic: t.id };
    });
  });

  function topicById(id) {
    var list = window.TOPICS || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  // Bộ từ của một màn: màn đầu từ ngắn, càng lên càng dài
  function wordPool(topicId, level) {
    var t = topicById(topicId);
    var all = t.words.map(function (w) { return w[0]; }).filter(function (w) { return WORDS[w]; });
    var maxLen = level <= 2 ? 4 : level <= 4 ? 5 : level <= 6 ? 6 : 9;
    var f = all.filter(function (w) { return w.length <= maxLen; });
    if (f.length < 5) f = all.slice().sort(function (a, b) { return a.length - b.length; }).slice(0, Math.min(all.length, 6));
    return f;
  }

  // Điều kiện qua màn: đủ điểm VÀ đủ số từ
  function goalsFor(level) {
    var words = Math.min(3 + level, 10);
    return { words: words, points: words * 3 + (level - 1) * 3 };
  }

  function radiusFor(score) { return 24 + Math.min(26, Math.sqrt(Math.max(0, score)) * 2.2); }

  function World(opts) {
    this.W = W; this.H = H;
    this.topic = opts.topic;
    this.level = opts.level || 1;
    this.goals = goalsFor(this.level);
    this.pool = wordPool(this.topic, this.level);
    this.ents = []; this.letters = []; this.powers = []; this.events = [];
    this.nextId = 100; this.phase = "play"; this.winner = null; this.t = 0;
    this.powerT = 5; this.ensureT = 0; this.colorIx = 0;
    var self = this;
    (opts.humans || []).forEach(function (h) { self.addHuman(h.id, h.name, h.color); });
    var nb = opts.bots == null ? 6 : opts.bots;
    var names = shuffle(BOT_NAMES.slice());
    // Bot có số điểm rải đều: có con nhỏ hơn, có con lớn hơn mục tiêu của bé
    var mults = shuffle([0, 0.08, 0.3, 0.6, 1.0, 1.5]).concat([0.15, 0.8]);
    for (var i = 0; i < nb; i++) {
      var sc = Math.round(this.goals.points * mults[i % mults.length]);
      this.addEnt(false, this.nextId++, names[i % names.length], null, sc);
    }
    this.ensureLetters(true);
  }

  World.COLORS = COLORS;
  World.WORDS = WORDS;
  World.goalsFor = goalsFor;
  World.topicById = topicById;

  World.prototype.freeSpot = function (minD) {
    for (var k = 0; k < 40; k++) {
      var x = rand(60, W - 60), y = rand(60, H - 60), ok = true;
      for (var i = 0; i < this.ents.length; i++) {
        var e = this.ents[i];
        if (Math.hypot(e.x - x, e.y - y) < minD + e.r) { ok = false; break; }
      }
      if (ok) return { x: x, y: y };
    }
    return { x: rand(60, W - 60), y: rand(60, H - 60) };
  };

  World.prototype.nextColor = function () {
    var used = {}; this.ents.forEach(function (e) { used[e.color] = 1; });
    for (var i = 0; i < COLORS.length; i++) if (!used[COLORS[i]]) return COLORS[i];
    return COLORS[this.colorIx++ % COLORS.length];
  };

  World.prototype.addEnt = function (human, id, name, color, score) {
    var p = this.freeSpot(220);
    var e = {
      id: id, name: name, color: color || this.nextColor(), human: human,
      x: p.x, y: p.y, vx: 0, vy: 0, kx: 0, ky: 0, face: 0,
      score: score || 0, words: 0, done: [], word: "", prog: 0, mult: 1,
      inv: human ? 2 : 0, hits: 0, ix: 0, iy: 0, wrongT: 0, recent: [],
      ai: { t: 0, tx: p.x, ty: p.y }
    };
    e.r = radiusFor(e.score);
    this.ents.push(e);
    this.newTarget(e);
    return e;
  };

  World.prototype.addHuman = function (id, name, color) { return this.addEnt(true, id, name, color, 0); };

  World.prototype.removeEnt = function (id) {
    this.ents = this.ents.filter(function (e) { return e.id !== id; });
  };

  World.prototype.get = function (id) {
    for (var i = 0; i < this.ents.length; i++) if (this.ents[i].id === id) return this.ents[i];
    return null;
  };

  World.prototype.newTarget = function (e) {
    var pool = this.pool.filter(function (w) { return w !== e.word && e.recent.indexOf(w) < 0; });
    if (!pool.length) pool = this.pool;
    e.word = pick(pool); e.prog = 0;
    e.recent.push(e.word); if (e.recent.length > Math.min(3, this.pool.length - 1)) e.recent.shift();
  };

  World.prototype.need = function (e) { return e.word.charAt(e.prog); };

  World.prototype.spawnLetter = function (ch, near) {
    var x, y;
    if (near) {
      var a = rand(0, Math.PI * 2), d = rand(160, 430);
      x = clamp(near.x + Math.cos(a) * d, 50, W - 50); y = clamp(near.y + Math.sin(a) * d, 50, H - 50);
    } else { var p = this.freeSpot(90); x = p.x; y = p.y; }
    this.letters.push({ id: this.nextId++, ch: ch, x: x, y: y });
  };

  // Luôn có đủ chữ cần thiết trên sân, nhất là chữ bé (người chơi) đang cần
  World.prototype.ensureLetters = function (initial) {
    var counts = {}, self = this;
    this.letters.forEach(function (l) { counts[l.ch] = (counts[l.ch] || 0) + 1; });
    this.ents.forEach(function (e) {
      var n = self.need(e); if (!n) return;
      var want = e.human ? 3 : 1;
      var first = !counts[n];
      while ((counts[n] || 0) < want) { self.spawnLetter(n, e.human && first ? e : null); first = false; counts[n] = (counts[n] || 0) + 1; }
      if (e.human) {
        for (var i = e.prog + 1; i < e.word.length; i++) {
          var c = e.word.charAt(i);
          if (!counts[c]) { self.spawnLetter(c); counts[c] = 1; }
        }
      }
    });
    var min = initial ? 36 : 32;
    var humans = this.ents.filter(function (e) { return e.human; });
    while (this.letters.length < min) {
      var ch;
      if (humans.length && Math.random() < 0.4) { var h = pick(humans); ch = h.word.charAt(Math.floor(Math.random() * h.word.length)); }
      else ch = Math.random() < 0.7 ? pick(COMMON) : pick(ALPHA);
      this.spawnLetter(ch);
    }
  };

  World.prototype.emit = function (ev) { this.events.push(ev); };

  World.prototype.completeWord = function (e) {
    var pts = e.word.length * e.mult;
    e.score += pts; e.words += 1;
    e.done.push({ word: e.word, pts: pts, mult: e.mult });
    this.emit({ k: "word", id: e.id, word: e.word, pts: pts, mult: e.mult, x: e.x, y: e.y });
    e.mult = 1;
    this.newTarget(e);
    this.ensureLetters();
  };

  World.prototype.speedOf = function (e) {
    var base = e.human ? 245 : Math.min(150 + this.level * 7, 215);
    return Math.max(base * 0.7, base - (e.r - 24) * 2);
  };

  World.prototype.botThink = function (e) {
    var ai = e.ai, best = null, bd = 1e9, i, o, d;
    ai.t = rand(0.35, 0.9);
    // Né con lớn hơn ở gần
    for (i = 0; i < this.ents.length; i++) {
      o = this.ents[i]; if (o === e || o.score <= e.score) continue;
      d = Math.hypot(o.x - e.x, o.y - e.y);
      if (d < 200 && Math.random() < 0.45) { ai.tx = e.x + (e.x - o.x) * 2; ai.ty = e.y + (e.y - o.y) * 2; return; }
    }
    // Đôi khi đuổi người chơi nhỏ hơn
    var aggr = Math.min(0.12 + this.level * 0.03, 0.4);
    for (i = 0; i < this.ents.length; i++) {
      o = this.ents[i]; if (o === e || !o.human || o.score >= e.score || o.inv > 0) continue;
      d = Math.hypot(o.x - e.x, o.y - e.y);
      if (d < 280 && Math.random() < aggr) { ai.tx = o.x; ai.ty = o.y; ai.t = 0.6; return; }
    }
    // Đi nhặt chữ mình cần
    var n = this.need(e);
    if (Math.random() < 0.8) {
      for (i = 0; i < this.letters.length; i++) {
        var l = this.letters[i]; if (l.ch !== n) continue;
        d = Math.hypot(l.x - e.x, l.y - e.y); if (d < bd) { bd = d; best = l; }
      }
      for (i = 0; i < this.powers.length; i++) {
        var p = this.powers[i]; d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < 180 && d < bd) { bd = d; best = p; }
      }
    }
    if (best) { ai.tx = best.x; ai.ty = best.y; }
    else { ai.tx = rand(80, W - 80); ai.ty = rand(80, H - 80); ai.t = rand(1, 2); }
  };

  World.prototype.hit = function (big, small, nx, ny) {
    // nx,ny: hướng từ big sang small
    var bonus = clamp(Math.round(small.score * 0.15), 1, 8);
    small.kx += nx * 720; small.ky += ny * 720;
    big.kx -= nx * 120; big.ky -= ny * 120;
    small.inv = 1.6; big.inv = 0.5;
    if (small.human) {
      // Bé đụng con lớn hơn: mất từ vừa ghép xong (mất cả điểm của từ đó) và chữ đang ghép dở
      small.hits += 1;
      var lost = null, pts = 0;
      if (small.done.length) {
        lost = small.done.pop(); pts = lost.pts;
        small.score = Math.max(0, small.score - lost.pts); small.words = Math.max(0, small.words - 1);
        for (var i = 0; i < lost.word.length; i++) {
          var a = rand(0, Math.PI * 2), d = rand(60, 160);
          this.letters.push({ id: this.nextId++, ch: lost.word.charAt(i), x: clamp(small.x + Math.cos(a) * d, 40, W - 40), y: clamp(small.y + Math.sin(a) * d, 40, H - 40) });
        }
      } else { pts = Math.min(small.score, 3); small.score -= pts; }
      small.prog = 0;
      this.emit({ k: "hurt", id: small.id, by: big.id, word: lost ? lost.word : "", pts: pts, x: small.x, y: small.y });
    } else {
      small.score = Math.max(0, small.score - bonus);
      this.emit({ k: "bump", id: small.id, by: big.id, x: small.x, y: small.y });
    }
    // Bên lớn hơn được thêm điểm (không thêm từ)
    big.score += bonus;
    this.emit({ k: "bonus", id: big.id, pts: bonus, x: big.x, y: big.y });
  };

  World.prototype.step = function (dt) {
    if (this.phase !== "play") return;
    this.t += dt;
    var i, j, e, o, self = this;

    for (i = 0; i < this.ents.length; i++) {
      e = this.ents[i];
      var dx, dy;
      if (e.human) { dx = e.ix; dy = e.iy; }
      else {
        e.ai.t -= dt;
        if (e.ai.t <= 0) this.botThink(e);
        dx = e.ai.tx - e.x; dy = e.ai.ty - e.y;
        var dd = Math.hypot(dx, dy);
        if (dd < 12) { e.ai.t = 0; dx = dy = 0; } else { dx /= dd; dy /= dd; }
      }
      var len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; }
      var sp = this.speedOf(e);
      e.vx = dx * sp; e.vy = dy * sp;
      if (len > 0.1) e.face = Math.atan2(dy, dx);
      e.x += (e.vx + e.kx) * dt; e.y += (e.vy + e.ky) * dt;
      var f = Math.exp(-dt * 4.5); e.kx *= f; e.ky *= f;
      if (e.x < e.r) { e.x = e.r; e.kx = Math.abs(e.kx); } if (e.x > W - e.r) { e.x = W - e.r; e.kx = -Math.abs(e.kx); }
      if (e.y < e.r) { e.y = e.r; e.ky = Math.abs(e.ky); } if (e.y > H - e.r) { e.y = H - e.r; e.ky = -Math.abs(e.ky); }
      e.inv = Math.max(0, e.inv - dt); e.wrongT = Math.max(0, e.wrongT - dt);
      e.r += (radiusFor(e.score) - e.r) * Math.min(1, dt * 4);
    }

    // Nhặt chữ
    for (i = 0; i < this.ents.length; i++) {
      e = this.ents[i];
      for (j = this.letters.length - 1; j >= 0; j--) {
        var l = this.letters[j];
        if (Math.hypot(l.x - e.x, l.y - e.y) > e.r + LETTER_R - 4) continue;
        if (l.ch === this.need(e)) {
          this.letters.splice(j, 1);
          e.prog += 1;
          this.emit({ k: "letter", id: e.id, ch: l.ch, x: l.x, y: l.y });
          if (e.prog >= e.word.length) this.completeWord(e);
        } else if (e.human && e.wrongT <= 0) {
          e.wrongT = 1.2;
          this.emit({ k: "wrong", id: e.id, ch: l.ch, need: this.need(e) });
        }
      }
      // Bong bóng nhân điểm x2, x3: tăng điểm của từ kế tiếp, không tăng số từ
      for (j = this.powers.length - 1; j >= 0; j--) {
        var p = this.powers[j];
        if (Math.hypot(p.x - e.x, p.y - e.y) > e.r + POWER_R - 4) continue;
        this.powers.splice(j, 1);
        e.mult = Math.max(e.mult, p.m);
        this.emit({ k: "power", id: e.id, m: p.m, x: p.x, y: p.y });
      }
    }

    // Va chạm giữa các nhân vật
    for (i = 0; i < this.ents.length; i++) {
      for (j = i + 1; j < this.ents.length; j++) {
        e = this.ents[i]; o = this.ents[j];
        var ddx = o.x - e.x, ddy = o.y - e.y, dist = Math.hypot(ddx, ddy), min = e.r + o.r;
        if (dist >= min) continue;
        if (dist < 0.01) { ddx = 1; ddy = 0; dist = 1; }
        var nx = ddx / dist, ny = ddy / dist, push = (min - dist) / 2;
        e.x -= nx * push; e.y -= ny * push; o.x += nx * push; o.y += ny * push;
        if (!e.human && !o.human) continue;
        if (e.inv > 0 || o.inv > 0) continue;
        if (e.score === o.score) { e.kx -= nx * 250; e.ky -= ny * 250; o.kx += nx * 250; o.ky += ny * 250; e.inv = o.inv = 0.5; continue; }
        if (e.score > o.score) this.hit(e, o, nx, ny); else this.hit(o, e, -nx, -ny);
      }
    }

    // Bong bóng nhân điểm
    this.powerT -= dt;
    if (this.powerT <= 0) {
      this.powerT = rand(6, 10);
      if (this.powers.length < 3) {
        var sp2 = this.freeSpot(120);
        this.powers.push({ id: this.nextId++, m: Math.random() < 0.65 ? 2 : 3, x: sp2.x, y: sp2.y });
      }
    }

    this.ensureT -= dt;
    if (this.ensureT <= 0) { this.ensureT = 0.3; this.ensureLetters(); }

    // Qua màn: đủ điểm VÀ đủ từ
    for (i = 0; i < this.ents.length; i++) {
      e = this.ents[i];
      if (e.human && e.score >= this.goals.points && e.words >= this.goals.words) {
        this.phase = "clear"; this.winner = e.id;
        this.emit({ k: "clear", id: e.id });
        break;
      }
    }
  };

  World.prototype.drain = function () { var ev = this.events; this.events = []; return ev; };

  // Ảnh chụp gọn để gửi qua mạng
  World.prototype.snapshot = function () {
    return {
      ph: this.phase, win: this.winner, lv: this.level, g: this.goals,
      e: this.ents.map(function (e) {
        return [e.id, e.name, e.color, Math.round(e.x), Math.round(e.y), Math.round(e.r * 10) / 10, e.score, e.words,
          e.inv > 0 ? 1 : 0, e.mult, e.word, e.prog, e.human ? 1 : 0, Math.round(e.face * 100) / 100];
      }),
      l: this.letters.map(function (l) { return [l.id, l.ch, Math.round(l.x), Math.round(l.y)]; }),
      p: this.powers.map(function (p) { return [p.id, p.m, Math.round(p.x), Math.round(p.y)]; })
    };
  };

  World.prototype.results = function () {
    return this.ents.filter(function (e) { return e.human; }).map(function (e) {
      return { id: e.id, name: e.name, color: e.color, score: e.score, words: e.words, done: e.done, hits: e.hits };
    });
  };

  World.decode = function (s) {
    return {
      phase: s.ph, winner: s.win, level: s.lv, goals: s.g, W: W, H: H,
      ents: s.e.map(function (a) {
        return { id: a[0], name: a[1], color: a[2], x: a[3], y: a[4], r: a[5], score: a[6], words: a[7], inv: a[8], mult: a[9], word: a[10], prog: a[11], human: !!a[12], face: a[13] };
      }),
      letters: s.l.map(function (a) { return { id: a[0], ch: a[1], x: a[2], y: a[3] }; }),
      powers: s.p.map(function (a) { return { id: a[0], m: a[1], x: a[2], y: a[3] }; })
    };
  };

  World.LETTER_R = LETTER_R; World.POWER_R = POWER_R;
  window.World = World;
})();
