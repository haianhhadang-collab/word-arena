// Word Arena: vẽ, điều khiển, âm thanh, đọc to, các màn hình và chơi nhiều máy (PeerJS/WebRTC).
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function cleanName(s) { s = String(s || "").replace(/[<>]/g, "").trim().slice(0, 10); return s || "Player"; }

  // ---------- Lưu cài đặt ----------
  var KEY = "wordarena.v1";
  var store = { name: "", topic: "animals", sound: true, unlocked: {} };
  try { var saved = JSON.parse(localStorage.getItem(KEY) || "null"); if (saved) for (var k in saved) store[k] = saved[k]; } catch (e) { }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { } }
  if (!World.topicById(store.topic) || World.topicById(store.topic).id !== store.topic) store.topic = (window.TOPICS[1] || window.TOPICS[0]).id;

  // ---------- Âm thanh ----------
  var ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === "suspended") ac.resume();
    return ac;
  }
  function tone(f, dur, type, vol, when, f2) {
    if (!store.sound) return;
    var a = audio(); if (!a) return;
    var t = a.currentTime + (when || 0);
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || "triangle"; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  var sfx = {
    ok: function () { tone(740, 0.09, "triangle", 0.16); tone(988, 0.1, "triangle", 0.14, 0.06); },
    word: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, "triangle", 0.16, i * 0.08); }); },
    wrong: function () { tone(220, 0.12, "square", 0.04); },
    hurt: function () { tone(330, 0.35, "sawtooth", 0.09, 0, 110); },
    bonus: function () { tone(600, 0.12, "square", 0.06, 0, 1200); },
    power: function () { [880, 1175, 1568].forEach(function (f, i) { tone(f, 0.1, "sine", 0.14, i * 0.05); }); },
    clear: function () { [523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.22, "triangle", 0.16, i * 0.13); }); }
  };

  // Đọc to từ tiếng Anh: APK dùng TextToSpeech của Android, web dùng speechSynthesis
  var enVoice = null;
  function findVoice() {
    if (!("speechSynthesis" in window)) return;
    var vs = speechSynthesis.getVoices() || [];
    enVoice = vs.filter(function (v) { return /^en[-_]US/i.test(v.lang); })[0] || vs.filter(function (v) { return /^en/i.test(v.lang); })[0] || null;
  }
  if ("speechSynthesis" in window) { findVoice(); speechSynthesis.onvoiceschanged = findVoice; }
  function speak(text) {
    if (!store.sound || !text) return;
    if (window.AndroidTTS && window.AndroidTTS.speak) { try { window.AndroidTTS.speak(text, "en-US", 0.8); } catch (e) { } return; }
    if (!("speechSynthesis" in window)) return;
    try {
      speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US"; u.rate = 0.8; u.pitch = 1.1; if (enVoice) u.voice = enVoice;
      speechSynthesis.speak(u);
    } catch (e) { }
  }

  // ---------- Màn hình ----------
  function show(id) {
    ["scr-home", "scr-lobby", "scr-game"].forEach(function (s) { $(s).classList.toggle("active", s === id); });
  }
  function overlay(id, on) { $(id).classList.toggle("active", !!on); }
  function isOn(id) { return $(id).classList.contains("active"); }

  // ---------- Trang chủ ----------
  $("in-name").value = store.name || "";
  $("in-name").addEventListener("input", function () { store.name = $("in-name").value; save(); });
  function myName() { return cleanName($("in-name").value); }
  var selLevel = 1;
  function unlocked() { return store.unlocked[store.topic] || 1; }
  function refreshHome() {
    var t = World.topicById(store.topic);
    $("lbl-topic").textContent = t.en;
    selLevel = clamp(selLevel, 1, unlocked());
    if (selLevel < 1) selLevel = 1;
    $("lbl-level").textContent = "Level " + selLevel;
    $("btn-lv-down").disabled = selLevel <= 1;
    $("btn-lv-up").disabled = selLevel >= unlocked();
    $("btn-sound").classList.toggle("off", !store.sound);
  }
  $("btn-lv-down").onclick = function () { selLevel--; refreshHome(); };
  $("btn-lv-up").onclick = function () { selLevel++; refreshHome(); };
  $("btn-sound").onclick = function () { store.sound = !store.sound; save(); refreshHome(); if (store.sound) sfx.ok(); };
  $("btn-topic").onclick = function () { buildTopics(); overlay("scr-topics", true); };
  document.querySelectorAll("[data-close]").forEach(function (b) { b.onclick = function () { overlay("scr-topics", false); }; });
  function buildTopics() {
    var g = $("topic-grid"); g.innerHTML = "";
    window.TOPICS.forEach(function (t) {
      var n = t.words.filter(function (w) { return World.WORDS[w[0]]; }).length;
      if (n < 4) return;
      var b = document.createElement("button");
      b.className = "topic" + (t.id === store.topic ? " on" : "");
      b.innerHTML = '<span class="ic">' + t.icon + "</span><span><b>" + esc(t.en) + "</b><small>" + esc(t.vi) + " · Lv " + (store.unlocked[t.id] || 1) + "</small></span>";
      b.onclick = function () { store.topic = t.id; save(); selLevel = unlocked(); refreshHome(); overlay("scr-topics", false); };
      g.appendChild(b);
    });
  }
  selLevel = unlocked();
  refreshHome();

  // ---------- Phiên chơi ----------
  var S = { mode: null, world: null, myId: 1, view: null, level: 1, topic: store.topic, paused: false, clearShown: false, disp: {} };
  window.__wa = S; // vỏ Android dùng để tự tạm dừng; cũng tiện kiểm tra khi phát triển

  $("btn-single").onclick = function () { audio(); startSingle(selLevel); };
  function startSingle(level) {
    leaveNet();
    S.mode = "single"; S.level = level; S.topic = store.topic; S.myId = 1;
    S.world = new World({ topic: S.topic, level: level, humans: [{ id: 1, name: myName(), color: "#2B6CEE" }], bots: 6 });
    enterGame();
  }

  function enterGame() {
    S.paused = false; S.clearShown = false; S.disp = {}; S.view = null; fx.length = 0; parts.length = 0;
    camInit = true; hudKey = ""; boardT = 0;
    overlay("scr-clear", false); overlay("scr-pause", false);
    show("scr-game"); resize();
    setTimeout(function () { var me = S.view && findEnt(S.view, S.myId); if (me) speak(me.word); }, 700);
  }

  function goHome() {
    leaveNet();
    S.mode = null; S.world = null; S.view = null;
    overlay("scr-clear", false); overlay("scr-pause", false);
    selLevel = unlocked(); refreshHome();
    show("scr-home");
  }

  $("btn-pause").onclick = function () { pauseGame(); };
  function pauseGame() { if (S.mode === "single") S.paused = true; overlay("scr-pause", true); }
  $("btn-resume").onclick = function () { S.paused = false; overlay("scr-pause", false); };
  $("btn-quit").onclick = goHome;
  $("btn-home").onclick = goHome;
  $("btn-next").onclick = function () {
    if (S.mode === "single") startSingle(S.level + 1);
    else if (S.mode === "host") hostStart(S.level + 1);
  };
  $("btn-say").onclick = function () { var me = S.view && findEnt(S.view, S.myId); if (me) speak(me.word); };

  window.__back = function () {
    if (isOn("scr-topics")) { overlay("scr-topics", false); return true; }
    if (isOn("scr-pause")) { S.paused = false; overlay("scr-pause", false); return true; }
    if (isOn("scr-clear")) { goHome(); return true; }
    if (isOn("scr-game")) { pauseGame(); return true; }
    if (isOn("scr-lobby")) { goHome(); return true; }
    return false;
  };
  document.addEventListener("visibilitychange", function () { if (document.hidden && S.mode === "single" && isOn("scr-game") && !isOn("scr-clear")) pauseGame(); });

  // ---------- Điều khiển ----------
  var keys = {}, joy = { on: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  window.addEventListener("keydown", function (e) {
    keys[e.key.toLowerCase()] = true;
    if (e.key === "Escape" && isOn("scr-game")) window.__back();
  });
  window.addEventListener("keyup", function (e) { keys[e.key.toLowerCase()] = false; });
  var cv = $("cv"), ctx = cv.getContext("2d");
  cv.addEventListener("pointerdown", function (e) {
    audio();
    joy.on = true; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    var j = $("joy"); j.style.left = e.clientX + "px"; j.style.top = e.clientY + "px"; j.classList.remove("hidden");
    $("joy-knob").style.transform = "";
    try { cv.setPointerCapture(e.pointerId); } catch (er) { }
  });
  cv.addEventListener("pointermove", function (e) {
    if (!joy.on || e.pointerId !== joy.id) return;
    var dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, d = Math.hypot(dx, dy), m = 50;
    if (d > m) { dx = dx / d * m; dy = dy / d * m; }
    joy.x = dx / m; joy.y = dy / m;
    $("joy-knob").style.transform = "translate(" + dx + "px," + dy + "px)";
  });
  function joyEnd(e) { if (e.pointerId !== joy.id) return; joy.on = false; joy.x = joy.y = 0; $("joy").classList.add("hidden"); }
  cv.addEventListener("pointerup", joyEnd); cv.addEventListener("pointercancel", joyEnd);
  function readInput() {
    var x = 0, y = 0;
    if (keys.arrowleft || keys.a) x -= 1; if (keys.arrowright || keys.d) x += 1;
    if (keys.arrowup || keys.w) y -= 1; if (keys.arrowdown || keys.s) y += 1;
    if (joy.on) { x = joy.x; y = joy.y; if (Math.hypot(x, y) < 0.15) x = y = 0; }
    var l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (isOn("scr-pause") || isOn("scr-clear")) x = y = 0;
    return { x: x, y: y };
  }

  // ---------- Canvas ----------
  var dpr = 1, CW = 0, CH = 0;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    CW = window.innerWidth; CH = window.innerHeight;
    cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr);
  }
  window.addEventListener("resize", resize);

  var LCOL = ["#2B6CEE", "#C2410C", "#7C3AED", "#0F766E", "#B42318", "#1D7A46", "#9A3412", "#4338CA"];
  function lcol(ch) { return LCOL[(ch.charCodeAt(0) - 97) % LCOL.length]; }
  var FONT = "Fredoka, 'Baloo 2', Nunito, system-ui, sans-serif";
  var cam = { x: 900, y: 550 }, camInit = true, shake = 0;
  var fx = [], parts = [];

  function findEnt(view, id) { for (var i = 0; i < view.ents.length; i++) if (view.ents[i].id === id) return view.ents[i]; return null; }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function drawBlob(e, me, now) {
    var r = e.r;
    if (e.inv && Math.floor(now / 110) % 2) ctx.globalAlpha = 0.45;
    ctx.fillStyle = "rgba(29,35,64,.14)";
    ctx.beginPath(); ctx.ellipse(e.x, e.y + r * 0.85, r * 0.85, r * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    if (me && e.id === me.id) { ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(e.x, e.y, r + 5, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = e.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, r + 7, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,.13)"; ctx.beginPath(); ctx.arc(e.x, e.y, r, 0.15 * Math.PI, 0.85 * Math.PI); ctx.arc(e.x - r * 0.05, e.y - r * 0.12, r * 0.92, 0.85 * Math.PI, 0.15 * Math.PI, true); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.ellipse(e.x - r * 0.38, e.y - r * 0.45, r * 0.22, r * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();
    var lx = Math.cos(e.face) * r * 0.07, ly = Math.sin(e.face) * r * 0.07;
    for (var s = -1; s <= 1; s += 2) {
      var ex = e.x + s * r * 0.34 + lx * 0.6, ey = e.y - r * 0.1 + ly * 0.6;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.22, r * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1D2340"; ctx.beginPath(); ctx.ellipse(ex + lx, ey + ly, r * 0.11, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = "#1D2340"; ctx.lineWidth = Math.max(2, r * 0.07);
    ctx.beginPath(); ctx.arc(e.x + lx * 0.5, e.y + r * 0.28, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawLabel(e, me) {
    var txt = (me && e.id === me.id ? "You" : e.name) + " · " + e.score;
    ctx.font = "800 13px Nunito, system-ui, sans-serif";
    var w = ctx.measureText(txt).width + 18, h = 20, x = e.x - w / 2, y = e.y - e.r - 30;
    var bg = "#fff", fg = "#1D2340", bd = "#9AA3BF";
    if (me && e.id === me.id) { bg = "#2B6CEE"; fg = "#fff"; bd = null; }
    else if (me && e.score > me.score) { bg = "#C2410C"; fg = "#fff"; bd = null; }
    roundRect(x, y, w, h, 10); ctx.fillStyle = bg; ctx.fill();
    if (bd) { ctx.strokeStyle = bd; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, e.x, y + h / 2 + 1);
  }

  function render(view, dt, now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#BFE0CC"; ctx.fillRect(0, 0, CW, CH);
    if (!view) return;
    var me = findEnt(view, S.myId);
    var sc = clamp(CH / 520, 0.55, 1.5); if (CW / sc < 640) sc = CW / 640;
    var vw = CW / sc, vh = CH / sc;
    if (me) {
      var tx = me.x, ty = me.y;
      if (camInit) { cam.x = tx; cam.y = ty; camInit = false; }
      cam.x += (tx - cam.x) * Math.min(1, dt * 6); cam.y += (ty - cam.y) * Math.min(1, dt * 6);
    }
    var cx = vw > view.W + 120 ? view.W / 2 : clamp(cam.x, vw / 2 - 60, view.W - vw / 2 + 60);
    var cy = vh > view.H + 120 ? view.H / 2 : clamp(cam.y, vh / 2 - 60, view.H - vh / 2 + 60);
    var sx = 0, sy = 0; if (shake > 0) { shake -= dt; sx = (Math.random() - 0.5) * 12 * shake * 3; sy = (Math.random() - 0.5) * 12 * shake * 3; }
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (CW / 2 - cx * sc + sx), dpr * (CH / 2 - cy * sc + sy));
    var x0 = cx - vw / 2, y0 = cy - vh / 2;

    // sân
    roundRect(-14, -14, view.W + 28, view.H + 28, 34); ctx.fillStyle = "#8CC7A5"; ctx.fill();
    roundRect(0, 0, view.W, view.H, 24); ctx.fillStyle = "#DDF3E6"; ctx.fill();
    ctx.strokeStyle = "rgba(29,35,64,.06)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (var gx = Math.max(40, Math.floor(x0 / 40) * 40); gx < Math.min(view.W, x0 + vw + 40); gx += 40) { ctx.moveTo(gx, 0); ctx.lineTo(gx, view.H); }
    for (var gy = Math.max(40, Math.floor(y0 / 40) * 40); gy < Math.min(view.H, y0 + vh + 40); gy += 40) { ctx.moveTo(0, gy); ctx.lineTo(view.W, gy); }
    ctx.stroke();

    var need = me ? me.word.charAt(me.prog) : "";
    var pulse = 1 + Math.sin(now / 180) * 0.08, nearest = null, nd = 1e9;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    view.letters.forEach(function (l) {
      if (l.x < x0 - 40 || l.x > x0 + vw + 40 || l.y < y0 - 40 || l.y > y0 + vh + 40) {
        if (l.ch === need && me) { var d0 = Math.hypot(l.x - me.x, l.y - me.y); if (d0 < nd) { nd = d0; nearest = l; } }
        return;
      }
      var R = World.LETTER_R, hot = l.ch === need;
      if (hot) {
        if (me) { var d1 = Math.hypot(l.x - me.x, l.y - me.y); if (d1 < nd) { nd = d1; nearest = null; } }
        ctx.fillStyle = "rgba(43,108,238,.22)"; ctx.beginPath(); ctx.arc(l.x, l.y, R * 1.55 * pulse, 0, Math.PI * 2); ctx.fill();
        R *= 1.1;
      }
      ctx.fillStyle = "rgba(29,35,64,.12)"; ctx.beginPath(); ctx.arc(l.x, l.y + 4, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(l.x, l.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hot ? "#2B6CEE" : lcol(l.ch); ctx.lineWidth = hot ? 4 : 3; ctx.stroke();
      ctx.fillStyle = hot ? "#2B6CEE" : lcol(l.ch); ctx.font = "700 " + Math.round(R * 1.15) + "px " + FONT;
      ctx.fillText(l.ch.toUpperCase(), l.x, l.y + 1.5);
    });
    view.powers.forEach(function (p) {
      var R = World.POWER_R, c = p.m === 3 ? "#FF5FA2" : "#FFB020";
      ctx.fillStyle = p.m === 3 ? "rgba(255,95,162,.3)" : "rgba(255,176,32,.35)";
      ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.45 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = "#1D2340"; ctx.font = "700 20px " + FONT; ctx.fillText("x" + p.m, p.x, p.y + 1);
    });

    // hạt
    for (var i = parts.length - 1; i >= 0; i--) {
      var pt = parts[i]; pt.t += dt; if (pt.t > pt.life) { parts.splice(i, 1); continue; }
      var k = pt.t / pt.life;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = pt.c; ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r0 + k * pt.r1, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    var ents = view.ents.slice().sort(function (a, b) { return a.r - b.r; });
    ents.forEach(function (e) { drawBlob(e, me, now); });
    ents.forEach(function (e) { drawLabel(e, me); });

    // chữ nổi
    for (i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.t += dt; if (f.t > 1.2) { fx.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, (1.2 - f.t) * 2.5);
      ctx.font = "700 " + f.size + "px " + FONT; ctx.lineWidth = 5; ctx.strokeStyle = "#1D2340";
      var yy = f.y - f.t * 50; ctx.strokeText(f.text, f.x, yy); ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, yy);
    }
    ctx.globalAlpha = 1;

    // mũi tên chỉ tới chữ cần nhặt khi chữ nằm ngoài màn hình
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (me && nearest) {
      var ax = (nearest.x - cx) * sc + CW / 2, ay = (nearest.y - cy) * sc + CH / 2;
      var ang = Math.atan2(ay - CH / 2, ax - CW / 2), m = 46;
      var ex = clamp(ax, m, CW - m), ey = clamp(ay, m + 70, CH - m);
      ctx.save(); ctx.translate(ex, ey);
      ctx.fillStyle = "#2B6CEE"; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(ang); ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(20, -10); ctx.lineTo(20, 10); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#fff"; ctx.font = "700 24px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(need.toUpperCase(), ex, ey + 1);
    }
  }

  // ---------- HUD ----------
  var hudKey = "", boardT = 0;
  function hud(view, dt) {
    if (!view) return;
    var me = findEnt(view, S.myId); if (!me) return;
    var g = view.goals;
    var key = [me.score, me.words, me.word, me.prog, me.mult, g.points, g.words, view.level].join("|");
    if (key !== hudKey) {
      hudKey = key;
      $("hud-level").textContent = "Level " + view.level;
      $("hud-pts").textContent = me.score + " / " + g.points;
      $("hud-words").textContent = me.words + " / " + g.words;
      var bp = $("bar-pts"), bw = $("bar-words");
      bp.style.width = Math.min(100, me.score / g.points * 100) + "%"; bp.classList.toggle("full", me.score >= g.points);
      bw.style.width = Math.min(100, me.words / g.words * 100) + "%"; bw.classList.toggle("full", me.words >= g.words);
      var info = World.WORDS[me.word] || { pic: "", vi: "" };
      $("hud-pic").textContent = info.pic; $("hud-vi").textContent = info.vi;
      var html = "";
      for (var i = 0; i < me.word.length; i++) html += '<span class="slot' + (i < me.prog ? " got" : i === me.prog ? " next" : "") + '">' + esc(me.word.charAt(i)) + "</span>";
      var sl = $("hud-slots"); sl.innerHTML = html; sl.classList.toggle("long", me.word.length > 6);
      var mu = $("hud-mult"); mu.classList.toggle("hidden", me.mult <= 1); mu.textContent = "x" + me.mult; mu.classList.toggle("m3", me.mult >= 3);
    }
    boardT -= dt;
    if (boardT <= 0) {
      boardT = 0.4;
      var list = view.ents.slice().sort(function (a, b) { return b.score - a.score; });
      var out = "", shown = false;
      for (var j = 0; j < Math.min(5, list.length); j++) {
        var e = list[j]; if (e.id === me.id) shown = true;
        out += '<div class="' + (e.id === me.id ? "me" : "") + '"><span>' + (j + 1) + ". " + esc(e.id === me.id ? "You" : e.name) + "</span><span>" + e.score + "</span></div>";
      }
      if (!shown) out += '<div class="me"><span>' + (list.indexOf(me) + 1) + ". You</span><span>" + me.score + "</span></div>";
      $("hud-board").innerHTML = out;
    }
  }

  var toastTimer = 0;
  function toast(text, ms) {
    var t = $("toast"); t.textContent = text; t.classList.remove("hidden");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add("hidden"); }, ms || 1300);
  }
  function popup(html, bad) {
    var p = $("pop"); p.innerHTML = html; p.classList.remove("hidden", "show"); p.classList.toggle("bad", !!bad);
    void p.offsetWidth; p.classList.add("show");
  }

  // ---------- Sự kiện trong trận ----------
  function onEvent(ev) {
    var mine = ev.id === S.myId;
    switch (ev.k) {
      case "letter":
        parts.push({ x: ev.x, y: ev.y, r0: 16, r1: 30, t: 0, life: 0.4, c: mine ? "#2B6CEE" : "#fff" });
        if (mine) sfx.ok();
        break;
      case "word":
        fx.push({ x: ev.x, y: ev.y - 40, text: "+" + ev.pts, c: "#FFD23F", size: 30, t: 0 });
        if (mine) {
          sfx.word();
          popup('<div class="w">' + esc(ev.word) + '</div><div class="p">+' + ev.pts + (ev.mult > 1 ? "  (x" + ev.mult + ")" : "") + "</div>");
          setTimeout(function () { speak(ev.word); }, 150);
        }
        break;
      case "wrong":
        if (mine) { sfx.wrong(); toast("Need: " + ev.need.toUpperCase() + "  ·  Tìm chữ " + ev.need.toUpperCase()); }
        break;
      case "power":
        fx.push({ x: ev.x, y: ev.y, text: "x" + ev.m, c: ev.m === 3 ? "#FF8CC0" : "#FFC24D", size: 28, t: 0 });
        if (mine) { sfx.power(); toast("x" + ev.m + " points for your next word!"); }
        break;
      case "hurt":
        fx.push({ x: ev.x, y: ev.y - 30, text: "-" + ev.pts, c: "#FF9C7A", size: 30, t: 0 });
        if (mine) {
          sfx.hurt(); shake = 0.35;
          popup('<div class="w">Ouch!</div><div class="p">' + (ev.word ? "Lost “" + esc(ev.word) + "” −" + ev.pts : "−" + ev.pts) + "</div>", true);
          if (navigator.vibrate) try { navigator.vibrate(120); } catch (e) { }
        }
        break;
      case "bump":
        parts.push({ x: ev.x, y: ev.y, r0: 20, r1: 50, t: 0, life: 0.5, c: "#FFB020" });
        break;
      case "bonus":
        fx.push({ x: ev.x, y: ev.y - 40, text: "+" + ev.pts, c: "#9BE6B8", size: 26, t: 0 });
        if (mine) sfx.bonus();
        break;
    }
  }

  // ---------- Qua màn ----------
  var STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5-4.9-4.5 6.6-.8z"/></svg>';
  function showClear(res, winnerId, level) {
    S.clearShown = true;
    var me = null, i;
    for (i = 0; i < res.length; i++) if (res[i].id === S.myId) me = res[i];
    var won = winnerId === S.myId;
    if (won || S.mode === "single") sfx.clear();
    var stars = me ? (me.hits === 0 ? 3 : me.hits <= 2 ? 2 : 1) : 0;
    if (S.mode !== "single" && !won) stars = 0;
    var sh = ""; for (i = 0; i < 3; i++) sh += STAR.replace("<svg", '<svg class="' + (i < stars ? "on" : "") + '"');
    $("clear-stars").innerHTML = sh;
    var winner = null; for (i = 0; i < res.length; i++) if (res[i].id === winnerId) winner = res[i];
    if (S.mode === "single") $("clear-title").textContent = "Level " + level + " clear!";
    else $("clear-title").textContent = won ? "You win level " + level + "!" : (winner ? winner.name : "Someone") + " wins level " + level + "!";
    $("clear-pts").textContent = me ? me.score : "–";
    $("clear-words").textContent = me ? me.words : "–";
    var chips = "";
    if (S.mode === "single" && me) me.done.forEach(function (d) { chips += "<span>" + esc(d.word) + " · " + d.pts + (d.mult > 1 ? " (x" + d.mult + ")" : "") + "</span>"; });
    else res.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (r) {
      chips += '<span class="' + (r.id === winnerId ? "win" : "") + '">' + esc(r.id === S.myId ? "You" : r.name) + " · " + r.score + " pts · " + r.words + " words</span>";
    });
    $("clear-list").innerHTML = chips;
    var canNext = S.mode === "single" || S.mode === "host";
    $("btn-next").classList.toggle("hidden", !canNext);
    $("clear-wait").classList.toggle("hidden", canNext);
    if (S.mode === "single") {
      store.unlocked[S.topic] = Math.max(store.unlocked[S.topic] || 1, level + 1); save();
    }
    overlay("scr-pause", false);
    setTimeout(function () { overlay("scr-clear", true); }, 600);
  }

  // ---------- Vòng lặp ----------
  var last = 0, acc = 0, snapT = 0, inT = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    var dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    if (!isOn("scr-game") || !S.mode) return;
    var inp = readInput();
    if (S.world) {
      var w = S.world, me = w.get(S.myId);
      if (me) { me.ix = inp.x; me.iy = inp.y; }
      if (!S.paused) {
        acc += dt;
        while (acc >= 1 / 60) { w.step(1 / 60); acc -= 1 / 60; }
      }
      var evs = w.drain();
      evs.forEach(onEvent);
      if (S.mode === "host") {
        Net.out = Net.out.concat(evs);
        snapT -= dt;
        if (snapT <= 0) { snapT = 1 / 15; broadcast({ t: "s", s: w.snapshot(), ev: Net.out }); Net.out = []; }
      }
      S.view = w;
      if (w.phase === "clear" && !S.clearShown) {
        var res = w.results();
        if (S.mode === "host") broadcast({ t: "clear", res: res, win: w.winner, lv: w.level });
        showClear(res, w.winner, w.level);
      }
    } else if (S.mode === "client" && S.snap) {
      inT -= dt;
      if (inT <= 0 && Net.conn && Net.conn.open) { inT = 0.05; Net.conn.send({ t: "in", x: Math.round(inp.x * 100) / 100, y: Math.round(inp.y * 100) / 100 }); }
      S.view = smoothView(S.snap, dt);
    }
    render(S.view, dt, ts);
    hud(S.view, dt);
  }
  requestAnimationFrame(loop);

  // Máy khách: làm mượt vị trí giữa các ảnh chụp từ máy chủ
  function smoothView(snap, dt) {
    var keep = {};
    snap.ents.forEach(function (e) {
      var d = S.disp[e.id];
      if (!d) d = S.disp[e.id] = { x: e.x, y: e.y, r: e.r };
      var k = Math.min(1, dt * (e.id === S.myId ? 16 : 11));
      if (Math.hypot(e.x - d.x, e.y - d.y) > 300) { d.x = e.x; d.y = e.y; }
      d.x += (e.x - d.x) * k; d.y += (e.y - d.y) * k; d.r += (e.r - d.r) * k;
      keep[e.id] = 1;
    });
    for (var id in S.disp) if (!keep[id]) delete S.disp[id];
    return {
      W: snap.W, H: snap.H, level: snap.level, goals: snap.goals, letters: snap.letters, powers: snap.powers,
      ents: snap.ents.map(function (e) { var d = S.disp[e.id]; var o = {}; for (var k2 in e) o[k2] = e[k2]; o.x = d.x; o.y = d.y; o.r = d.r; return o; })
    };
  }

  // ---------- Chơi nhiều máy (PeerJS) ----------
  var Net = { peer: null, conns: {}, conn: null, code: "", lobby: [], nextPid: 2, out: [], role: null };
  var CODE_CH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  function makeCode() { var s = ""; for (var i = 0; i < 4; i++) s += CODE_CH.charAt(Math.floor(Math.random() * CODE_CH.length)); return s; }
  function peerId(code) { return "wordarena-v1-" + code.toLowerCase(); }
  function status(text, err) { var s = $("lobby-status"); s.textContent = text || ""; s.classList.toggle("err", !!err); }

  function leaveNet() {
    try { for (var id in Net.conns) Net.conns[id].close(); if (Net.conn) Net.conn.close(); if (Net.peer) Net.peer.destroy(); } catch (e) { }
    Net.peer = null; Net.conns = {}; Net.conn = null; Net.lobby = []; Net.out = []; Net.role = null; Net.nextPid = 2;
  }
  function broadcast(msg) {
    for (var id in Net.conns) { var c = Net.conns[id]; if (c.open) try { c.send(msg); } catch (e) { } }
  }

  $("btn-multi").onclick = function () {
    audio(); leaveNet();
    $("lobby-choose").classList.remove("hidden"); $("lobby-room").classList.add("hidden");
    $("btn-start").classList.add("hidden"); $("lobby-wait").classList.add("hidden"); $("row-bots").classList.add("hidden");
    $("lobby-players").innerHTML = ""; $("lobby-count").textContent = "Create a room, or join one with a code.";
    status(typeof Peer === "undefined" ? "Multiplayer library missing." : "", typeof Peer === "undefined");
    show("scr-lobby");
  };
  $("btn-lobby-back").onclick = goHome;

  function renderLobby(players, hostView) {
    $("lobby-count").textContent = "Players (" + players.length + " / 6)";
    var h = "";
    players.forEach(function (p, i) { h += '<div class="player"><i style="background:' + esc(p.color) + '"></i>' + esc(p.name) + (i === 0 ? " (host)" : "") + (p.id === S.myId ? " · you" : "") + "</div>"; });
    if (players.length < 6) h += '<div class="player empty">Waiting for friends…</div>';
    $("lobby-players").innerHTML = h;
    if (hostView) $("btn-start").disabled = false;
  }
  function showCode(code) {
    var h = ""; for (var i = 0; i < code.length; i++) h += "<span>" + code.charAt(i) + "</span>";
    $("code-tiles").innerHTML = h;
    $("lobby-choose").classList.add("hidden"); $("lobby-room").classList.remove("hidden");
  }

  // Máy tạo phòng
  $("btn-create").onclick = function () {
    if (typeof Peer === "undefined") return;
    leaveNet(); Net.role = "host"; S.myId = 1;
    Net.lobby = [{ id: 1, name: myName(), color: World.COLORS[0] }];
    status("Creating room… (needs internet)");
    hostOpen(makeCode(), 0);
  };
  function hostOpen(code, tries) {
    Net.code = code;
    var peer = new Peer(peerId(code), { debug: 0 });
    Net.peer = peer;
    peer.on("open", function () {
      showCode(code); status("Room ready. Friends tap Multiplayer → type the code.");
      $("row-bots").classList.remove("hidden"); $("btn-start").classList.remove("hidden");
      renderLobby(Net.lobby, true);
    });
    peer.on("connection", function (conn) {
      conn.on("data", function (d) { hostOnData(conn, d); });
      conn.on("close", function () { hostDrop(conn); });
      conn.on("error", function () { hostDrop(conn); });
    });
    peer.on("disconnected", function () { if (Net.peer === peer && !peer.destroyed) try { peer.reconnect(); } catch (e) { } });
    peer.on("error", function (e) {
      if (Net.peer !== peer) return;
      if (e.type === "unavailable-id" && tries < 4) { peer.destroy(); hostOpen(makeCode(), tries + 1); return; }
      if (e.type === "peer-unavailable") return;
      status("Network problem: " + e.type + ". Check the internet and try again.", true);
    });
  }
  function hostOnData(conn, d) {
    if (!d || typeof d !== "object") return;
    if (d.t === "hello") {
      if (conn.pid) return;
      if (Net.lobby.length >= 6) { try { conn.send({ t: "full" }); } catch (e) { } return; }
      var used = {}; Net.lobby.forEach(function (p) { used[p.color] = 1; });
      var color = World.COLORS.filter(function (c) { return !used[c]; })[0] || World.COLORS[Net.lobby.length % World.COLORS.length];
      var p = { id: Net.nextPid++, name: cleanName(d.name), color: color };
      conn.pid = p.id; Net.conns[p.id] = conn; Net.lobby.push(p);
      conn.send({ t: "welcome", id: p.id });
      broadcast({ t: "lobby", players: Net.lobby });
      renderLobby(Net.lobby, true);
      if (S.mode === "host" && S.world) {
        if (S.world.phase === "play") S.world.addHuman(p.id, p.name, p.color);
        conn.send({ t: "start", level: S.level, topic: S.topic });
      }
    } else if (d.t === "in") {
      var e = S.world && S.world.get(conn.pid);
      if (e) { e.ix = clamp(+d.x || 0, -1, 1); e.iy = clamp(+d.y || 0, -1, 1); }
    }
  }
  function hostDrop(conn) {
    if (!conn.pid || !Net.conns[conn.pid]) return;
    delete Net.conns[conn.pid];
    Net.lobby = Net.lobby.filter(function (p) { return p.id !== conn.pid; });
    if (S.world) S.world.removeEnt(conn.pid);
    broadcast({ t: "lobby", players: Net.lobby });
    if (isOn("scr-lobby")) renderLobby(Net.lobby, true);
    else if (isOn("scr-game")) toast("A friend left the game");
  }
  $("btn-start").onclick = function () { audio(); hostStart(selLevel); };
  function hostStart(level) {
    S.mode = "host"; S.level = level; S.topic = store.topic; S.myId = 1;
    Net.lobby[0].name = myName();
    S.world = new World({ topic: S.topic, level: level, humans: Net.lobby, bots: $("chk-bots").checked ? 4 : 0 });
    broadcast({ t: "start", level: level, topic: S.topic });
    enterGame();
  }

  // Máy vào phòng
  $("in-code").addEventListener("input", function () { this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
  $("btn-join").onclick = function () {
    if (typeof Peer === "undefined") return;
    var code = $("in-code").value.trim().toUpperCase();
    if (code.length !== 4) { status("Type the 4-letter room code.", true); return; }
    leaveNet(); Net.role = "client"; Net.code = code;
    status("Connecting to room " + code + "…");
    var peer = new Peer({ debug: 0 }); Net.peer = peer;
    peer.on("open", function () {
      var conn = peer.connect(peerId(code), { reliable: true });
      Net.conn = conn;
      conn.on("open", function () { conn.send({ t: "hello", name: myName() }); });
      conn.on("data", clientOnData);
      conn.on("close", function () {
        if (Net.conn !== conn) return;
        if (isOn("scr-game") || isOn("scr-clear")) { goHome(); alertHome("The host left the room."); }
        else status("Disconnected from the room.", true);
      });
    });
    peer.on("error", function (e) {
      if (Net.peer !== peer) return;
      status(e.type === "peer-unavailable" ? "Room " + code + " not found. Check the code." : "Network problem: " + e.type, true);
    });
  };
  function alertHome(msg) { setTimeout(function () { $("lbl-level").textContent = msg; }, 50); }
  function clientOnData(d) {
    if (!d || typeof d !== "object") return;
    if (d.t === "welcome") {
      S.myId = d.id;
      showCode(Net.code); $("lobby-wait").classList.remove("hidden");
      status("Connected!");
    } else if (d.t === "full") {
      status("This room is full (6 players).", true);
    } else if (d.t === "lobby") {
      if (isOn("scr-lobby")) renderLobby(d.players, false);
    } else if (d.t === "start") {
      S.mode = "client"; S.world = null; S.snap = null; S.level = d.level; S.topic = d.topic;
      enterGame();
    } else if (d.t === "s") {
      if (S.mode !== "client") return;
      S.snap = World.decode(d.s); S.level = S.snap.level;
      (d.ev || []).forEach(onEvent);
    } else if (d.t === "clear") {
      if (S.mode === "client" && !S.clearShown) showClear(d.res, d.win, d.lv);
    }
  }
})();
