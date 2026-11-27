// Word Arena 2.0: vẽ, điều khiển, âm thanh, đọc to, các màn hình, kỷ lục và chơi nhiều máy (PeerJS/WebRTC).
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  // Robot Mai Ca: khi game chạy trong app "Bạn Robot", báo sự kiện để robot khen, động viên, cử động. Chạy riêng thì bỏ qua.
  function maiCa(k, tu) { try { if (window.MaiCa) window.MaiCa.suKien(k, tu || ""); } catch (e) {} }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function cleanName(s) { s = String(s || "").replace(/[<>]/g, "").trim().slice(0, 10); return s || "Player"; }
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); }
  var T = CFG.T, N = CFG.N;
  var DEBUG = /[?&]debug\b/.test(location.search);

  // ---------- Lưu cài đặt và kỷ lục ----------
  var KEY = "wordarena.v2";
  var store = { name: "", topic: "animals", sound: true, unlocked: {}, rec: { lv: {}, mar: null } };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!saved) { var old = JSON.parse(localStorage.getItem("wordarena.v1") || "null"); if (old) saved = { name: old.name, topic: old.topic, sound: old.sound }; }
    if (saved) for (var k in saved) store[k] = saved[k];
  } catch (e) { }
  if (!store.rec) store.rec = { lv: {}, mar: null };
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
  function noise(dur, vol, when, hp) {
    if (!store.sound) return;
    var a = audio(); if (!a) return;
    var len = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = hp || 900; s.buffer = buf; g.gain.value = vol || 0.12;
    s.connect(f); f.connect(g); g.connect(a.destination); s.start(a.currentTime + (when || 0));
  }
  var sfx = {
    ok: function () { tone(740, 0.09, "triangle", 0.16); tone(988, 0.1, "triangle", 0.14, 0.06); },
    word: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.16, "triangle", 0.16, i * 0.08); }); },
    wrong: function () { tone(220, 0.12, "square", 0.04); },
    hurt: function () { tone(330, 0.35, "sawtooth", 0.09, 0, 110); },
    bonus: function () { tone(600, 0.12, "square", 0.06, 0, 1200); },
    coin: function () { tone(988, 0.07, "square", 0.07); tone(1319, 0.14, "square", 0.07, 0.06); },
    power: function () { [523, 784, 1047, 1568].forEach(function (f, i) { tone(f, 0.14, "sine", 0.15, i * 0.07); }); },
    rocket: function () { tone(900, 0.12, "sawtooth", 0.035, 0, 300); },
    zap: function () { tone(1400, 0.08, "square", 0.04, 0, 600); },
    boom: function () { noise(0.4, 0.14, 0, 700); tone(120, 0.3, "sine", 0.12, 0, 50); },
    kill: function () { tone(660, 0.08, "square", 0.06); tone(330, 0.16, "square", 0.05, 0.06, 165); },
    bosshit: function () { noise(0.3, 0.16, 0, 1600); tone(200, 0.4, "sawtooth", 0.1, 0, 80); },
    bossdown: function () { noise(0.8, 0.18, 0, 900); [392, 523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.25, "triangle", 0.15, 0.2 + i * 0.1); }); },
    wave: function () { [440, 330, 440, 330].forEach(function (f, i) { tone(f, 0.18, "square", 0.07, i * 0.2); }); },
    fall: function () { tone(700, 0.8, "sine", 0.12, 0, 90); },
    whoosh: function () { noise(0.35, 0.08, 0, 2400); },
    pop: function () { tone(520, 0.06, "triangle", 0.08); tone(880, 0.08, "triangle", 0.07, 0.05); },
    whip: function () { noise(0.18, 0.12, 0, 5200); tone(1800, 0.12, "sawtooth", 0.06, 0, 300); tone(90, 0.25, "square", 0.06, 0.05, 50); },
    stun: function () { [1320, 990, 1320, 990].forEach(function (f, i) { tone(f, 0.07, "square", 0.04, i * 0.06); }); },
    magnet: function () { tone(220, 0.25, "sine", 0.12, 0, 660); tone(330, 0.25, "triangle", 0.08, 0.12, 990); },
    warp: function () { tone(1600, 0.18, "sine", 0.1, 0, 200); tone(200, 0.22, "sine", 0.1, 0.18, 1800); noise(0.25, 0.05, 0.15, 3000); },
    chest: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.12, "triangle", 0.13, i * 0.06); }); },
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
  function show(id) { ["scr-home", "scr-lobby", "scr-game"].forEach(function (s) { $(s).classList.toggle("active", s === id); }); }
  function overlay(id, on) { $(id).classList.toggle("active", !!on); }
  function isOn(id) { return $(id).classList.contains("active"); }

  // ---------- Trang chủ ----------
  $("in-name").value = store.name || "";
  $("in-name").addEventListener("input", function () { store.name = $("in-name").value; save(); });
  function myName() { return cleanName($("in-name").value); }
  var selLevel = 1, MAXLV = CFG.LEVELS.length;
  function unlocked() { return DEBUG ? MAXLV : Math.min(MAXLV, store.unlocked[store.topic] || 1); }
  function refreshHome() {
    var t = World.topicById(store.topic);
    $("lbl-topic").textContent = t.en;
    selLevel = clamp(selLevel, 1, unlocked());
    var th = Maps.THEMES[CFG.LEVELS[selLevel - 1].theme];
    $("lbl-level").textContent = "Level " + selLevel;
    $("lbl-theme").textContent = th.vi + (CFG.LEVELS[selLevel - 1].bosses.length ? " · boss" : "");
    $("btn-lv-down").disabled = selLevel <= 1;
    $("btn-lv-up").disabled = selLevel >= unlocked();
    $("btn-sound").classList.toggle("off", !store.sound);
    var mr = store.rec.mar;
    $("lbl-mar").textContent = mr ? "Kỷ lục " + mr.score + " điểm · " + mmss(mr.time) : "Chơi lấy kỷ lục · không giới hạn";
  }
  $("btn-lv-down").onclick = function () { selLevel--; refreshHome(); };
  $("btn-lv-up").onclick = function () { selLevel++; refreshHome(); };
  $("btn-sound").onclick = function () { store.sound = !store.sound; save(); refreshHome(); if (store.sound) sfx.ok(); };
  $("btn-topic").onclick = function () { buildTopics(); overlay("scr-topics", true); };
  document.querySelectorAll("[data-close]").forEach(function (b) { b.onclick = function () { overlay(b.getAttribute("data-close") || "scr-topics", false); }; });
  function buildTopics() {
    var g = $("topic-grid"); g.innerHTML = "";
    window.TOPICS.forEach(function (t) {
      var n = t.words.filter(function (w) { return World.WORDS[w[0]]; }).length;
      if (n < 4) return;
      var b = document.createElement("button");
      b.className = "topic" + (t.id === store.topic ? " on" : "");
      b.innerHTML = '<span class="ic">' + t.icon + "</span><span><b>" + esc(t.en) + "</b><small>" + esc(t.vi) + " · Lv " + Math.min(MAXLV, store.unlocked[t.id] || 1) + "</small></span>";
      b.onclick = function () { store.topic = t.id; save(); selLevel = unlocked(); refreshHome(); overlay("scr-topics", false); };
      g.appendChild(b);
    });
  }
  // bảng kỷ lục
  $("btn-records").onclick = function () {
    var h = '<table class="rec"><tr><th>Màn</th><th>Bản đồ</th><th>Điểm</th><th>Từ</th><th>Thời gian</th></tr>';
    for (var i = 1; i <= MAXLV; i++) {
      var r = store.rec.lv[i], th = Maps.THEMES[CFG.LEVELS[i - 1].theme];
      h += "<tr><td>" + i + "</td><td>" + esc(th.vi) + "</td><td>" + (r ? r.score : "–") + "</td><td>" + (r ? r.words : "–") + "</td><td>" + (r ? mmss(r.time) : "–") + "</td></tr>";
    }
    var m = store.rec.mar;
    h += '<tr class="mar"><td colspan="2">Marathon</td><td>' + (m ? m.score : "–") + "</td><td>" + (m ? m.words : "–") + "</td><td>" + (m ? mmss(m.time) + " · " + m.waves + " đợt boss" : "–") + "</td></tr></table>";
    $("rec-body").innerHTML = h;
    overlay("scr-records", true);
  };
  $("lbl-version").textContent = "v" + CFG.VERSION;
  if (window.AndroidTTS) $("lnk-v1").classList.add("hidden"); // bản cũ chỉ mở trên web
  selLevel = unlocked();
  refreshHome();

  // ---------- Phiên chơi ----------
  var S = { mode: null, world: null, myId: 1, view: null, level: 1, topic: store.topic, paused: false, endShown: false, disp: {}, ts: 1, marathon: false };
  window.__wa = S; // vỏ Android dùng để tự tạm dừng; cũng tiện kiểm tra khi phát triển

  $("btn-single").onclick = function () { audio(); startSingle(selLevel); };
  $("btn-marathon").onclick = function () { audio(); startMarathon(); };
  function startSingle(level) {
    leaveNet();
    S.mode = "single"; S.marathon = false; S.level = level; S.topic = store.topic; S.myId = 1;
    S.world = new World({ mode: "level", topic: S.topic, level: level, humans: [{ id: 1, name: myName(), color: World.COLORS[0] }] });
    enterGame();
  }
  function startMarathon() {
    leaveNet();
    S.mode = "single"; S.marathon = true; S.level = 1; S.topic = store.topic; S.myId = 1;
    S.world = new World({ mode: "marathon", topic: S.topic, humans: [{ id: 1, name: myName(), color: World.COLORS[0] }] });
    enterGame();
  }
  S.startSingle = startSingle; S.startMarathon = startMarathon;

  function enterGame() {
    maiCa("bat_dau", store.topic);
    S.paused = false; S.endShown = false; S.disp = {}; S.view = null; fx.length = 0; parts.length = 0; rings.length = 0; bolts.length = 0;
    camInit = true; hudKey = ""; boardT = 0; chunkCache = {}; chunkOrder = []; miniKey = "";
    overlay("scr-clear", false); overlay("scr-pause", false); overlay("scr-match", false); MT = null;
    show("scr-game"); resize();
    $("dbg").classList.toggle("hidden", !DEBUG || S.mode !== "single");
    setTimeout(function () { var me = S.view && findEnt(S.view, S.myId); if (me) speak(me.word); }, 700);
    if (S.world) setTimeout(function () { introToast(S.world); }, 300);
  }
  function introToast(w) {
    var th = Maps.THEMES[w.themeName()];
    if (w.mar) toast("Marathon · " + th.vi + " · Boss đến sau " + mmss(w.mar.next - w.mar.t), 2600);
    else toast("Level " + w.level + " · " + th.vi + (w.bosses.length ? " · Hạ " + w.bosses.length + " boss!" : ""), 2600);
  }

  function goHome() {
    if (S.world && S.marathon && S.world.phase === "play" && S.mode === "single") saveMarathon(S.world.results()[0], true);
    leaveNet();
    S.mode = null; S.world = null; S.view = null;
    overlay("scr-clear", false); overlay("scr-pause", false); overlay("scr-match", false); MT = null;
    selLevel = unlocked(); refreshHome();
    show("scr-home");
  }

  $("btn-pause").onclick = function () { pauseGame(); };
  function pauseGame() { if (S.mode === "single") S.paused = true; overlay("scr-pause", true); }
  $("btn-resume").onclick = function () { S.paused = false; overlay("scr-pause", false); };
  $("btn-quit").onclick = goHome;
  $("btn-home").onclick = goHome;
  $("btn-next").onclick = function () {
    var again = $("btn-next").getAttribute("data-again") === "1";
    if (S.mode === "single") { if (S.marathon) startMarathon(); else startSingle(again ? S.level : Math.min(MAXLV, S.level + 1)); }
    else if (S.mode === "host") hostStart(again ? S.level : Math.min(MAXLV, S.level + 1));
  };
  $("btn-say").onclick = function () { var me = S.view && findEnt(S.view, S.myId); if (me) speak(me.word); };
  $("boss-word").onclick = function () { var b = myBoss(S.view); if (b && b.word) speak(b.word); };

  window.__back = function () {
    if (isOn("scr-topics")) { overlay("scr-topics", false); return true; }
    if (isOn("scr-records")) { overlay("scr-records", false); return true; }
    if (isOn("scr-pause")) { S.paused = false; overlay("scr-pause", false); return true; }
    if (isOn("scr-clear")) { goHome(); return true; }
    if (isOn("scr-match")) { overlay("scr-match", false); MT = null; goHome(); return true; }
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
    cv.width = Math.max(1, Math.round(CW * dpr)); cv.height = Math.max(1, Math.round(CH * dpr));
  }
  window.addEventListener("resize", resize);

  var PIX = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  var SERIF = "Cinzel, Georgia, 'Times New Roman', serif";
  var LETTER = "'Alegreya Sans', 'Segoe UI', Roboto, Arial, sans-serif";
  var cam = { x: 0, y: 0 }, camInit = true, shake = 0;
  var fx = [], parts = [], rings = [], bolts = [];

  function findEnt(view, id) { for (var i = 0; i < view.ents.length; i++) if (view.ents[i].id === id) return view.ents[i]; return null; }
  function tierOf(view, e) { return e.tierE != null ? e.tierE : view.effTier ? view.effTier(e) : 0; }
  function myBoss(view) {
    if (!view || !view.bosses || !view.bosses.length) return null;
    var me = findEnt(view, S.myId), best = null, bd = 1e9;
    view.bosses.forEach(function (b) { var d = me ? Math.hypot(b.x - me.x, b.y - me.y) : 0; if (d < bd) { bd = d; best = b; } });
    return best;
  }

  // ---------- Nhân vật pixel (tự vẽ: sinh vật tròn đội mũ trùm, mắt phát sáng) ----------
  var SPR = ["....HHHH....", "...HHHHHH...", "..HHFFFFHH..", "..HFEFFEFH..", "..HFFFFFFH..", ".BBHHHHHHBB.", ".BLLBBBBBBB.", "BBBBBBBBBBSS", "BBBBBBBBBSSS", ".BBBBBBBSSS.", "..BB....SS.."];
  function mix(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255, t = k < 0 ? 0 : 255, f = Math.abs(k);
    r = Math.round(r + (t - r) * f); g = Math.round(g + (t - g) * f); b = Math.round(b + (t - b) * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
  var sprCache = {};
  function sprite(color, eye) {
    var key = color + eye; if (sprCache[key]) return sprCache[key];
    var c = document.createElement("canvas"); c.width = 12; c.height = 11;
    var g = c.getContext("2d"), pal = { H: "#1B1530", F: "#0B0A16", E: eye, B: color, S: mix(color, -0.42), L: mix(color, 0.4) };
    for (var y = 0; y < SPR.length; y++) for (var x = 0; x < 12; x++) { var ch = SPR[y].charAt(x); if (ch === ".") continue; g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); }
    return (sprCache[key] = c);
  }
  function spriteURL(color) { try { return sprite(color, "#F4F1E6").toDataURL(); } catch (e) { return ""; } }

  // ======================================================================
  // Bản đồ: vẽ sẵn từng khối 12×12 ô (giữ tối đa 24 khối) để điện thoại vẽ nhanh
  var CHUNK = 12, chunkCache = {}, chunkOrder = [];
  function hash(x, y, s) { var h = (x * 374761393 + y * 668265263 + (s || 0) * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function palAt(map, tx) { var p = map.pal; return map.side(tx) && p.b ? p.b : p; }
  // hàng rào nối theo các ô rào bên cạnh: cột ở giữa, thanh ngang/dọc kéo tới cạnh ô có rào kề
  function fenceRails(g, c, px, py, map, tx, ty) {
    function isF(x, y) { var v = map.at(x, y); return v === Maps.FENCE || v === Maps.RAIL; }
    var L = isF(tx - 1, ty), R = isF(tx + 1, ty), U = isF(tx, ty - 1), D = isF(tx, ty + 1), h = T / 2;
    if (!L && !R && !U && !D) { L = R = true; }
    var dark = mix(c, -0.3), lite = mix(c, 0.3);
    g.fillStyle = "rgba(0,0,0,.3)";
    if (L || R) g.fillRect(L ? px : px + h, py + 30, (L ? h : 0) + (R ? h : 0) + (L && R ? 0 : 4), 6);
    if (U || D) g.fillRect(px + h + 4, U ? py : py + h, 6, (U ? h : 0) + (D ? h : 0));
    g.fillStyle = c;
    if (L) { g.fillRect(px, py + 14, h, 6); g.fillRect(px, py + 26, h, 6); }
    if (R) { g.fillRect(px + h, py + 14, h, 6); g.fillRect(px + h, py + 26, h, 6); }
    if (U) { g.fillRect(px + h - 9, py, 6, h); g.fillRect(px + h + 3, py, 6, h); }
    if (D) { g.fillRect(px + h - 9, py + h, 6, h); g.fillRect(px + h + 3, py + h, 6, h); }
    g.fillStyle = dark; g.fillRect(px + h - 5, py + 6, 10, 30);
    g.fillStyle = lite; g.fillRect(px + h - 5, py + 6, 10, 4);
  }
  function drawTile(g, map, tx, ty, px, py) {
    var v = map.at(tx, ty), P = palAt(map, tx), base = map.pal, th = map.theme, h = hash(tx, ty, map.seed);
    var floor = h < 0.5 ? P.floor : P.floor2;
    function ground() {
      if (v === Maps.ICE || (th === "volcano" && map.side(tx) && v !== Maps.MUD)) floor = h < 0.5 ? (P.floor) : P.floor2;
      g.fillStyle = floor; g.fillRect(px, py, T, T);
      // chi tiết mặt đất theo chủ đề
      var r2 = hash(tx, ty, 7);
      if (th === "meadow" || th === "forest" || th === "swamp" || (th === "islands" && floor === P.floor2)) {
        g.fillStyle = mix(floor, 0.18); if (r2 < 0.6) { g.fillRect(px + 8 + r2 * 20, py + 12, 2, 6); g.fillRect(px + 12 + r2 * 20, py + 10, 2, 8); g.fillRect(px + 30 - r2 * 10, py + 30, 2, 6); }
        if (r2 > 0.92 && th === "meadow") { g.fillStyle = r2 > 0.96 ? "#FFF3A8" : "#FFB3D1"; g.fillRect(px + 20, py + 22, 4, 4); }
      } else if (th === "desert" || th === "islands") {
        g.fillStyle = mix(floor, -0.08); g.fillRect(px + r2 * 36, py + 10, 6, 2); g.fillRect(px + 30 - r2 * 20, py + 32, 8, 2);
      } else if (th === "ice" || (th === "volcano" && map.side(tx))) {
        g.fillStyle = "rgba(255,255,255,.55)"; if (r2 < 0.3) { g.fillRect(px + 10, py + 10, 3, 3); } if (v === Maps.ICE) { g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(px + 6 + r2 * 20, py + 30, 14, 2); g.fillRect(px + 12 + r2 * 20, py + 26, 6, 2); }
      } else if (th === "maze") {
        g.fillStyle = mix(floor, -0.12); g.fillRect(px, py, T, 2); g.fillRect(px, py, 2, T); if (r2 < 0.25) g.fillRect(px + 14, py + 20, 12, 2);
      } else if (th === "volcano") {
        g.fillStyle = mix(floor, -0.15); if (r2 < 0.5) g.fillRect(px + 10 + r2 * 20, py + 18, 10, 3); g.fillStyle = "rgba(255,180,60,.35)"; if (r2 > 0.9) g.fillRect(px + 24, py + 24, 4, 4);
      }
    }
    switch (v) {
      case Maps.VOID: case Maps.RAIL: {
        var vk = base.voidKind, dark = P.void, lite = P.void2;
        g.fillStyle = dark; g.fillRect(px, py, T, T);
        if (vk === "water" || (th === "volcano" && map.side(tx))) { g.fillStyle = rgba(lite, 0.5); if (h < 0.5) g.fillRect(px + 6, py + 14, 16, 3); else g.fillRect(px + 22, py + 30, 18, 3); }
        else if (vk === "lava") { g.fillStyle = lite; g.fillRect(px + (h * 24 | 0), py + 10, 14, 4); g.fillStyle = "#FFE36A"; g.fillRect(px + 30 - (h * 20 | 0), py + 32, 6, 3); }
        else if (vk === "sand") { g.fillStyle = rgba(lite, 0.6); g.beginPath(); g.arc(px + T / 2, py + T / 2, T * 0.32, 0, 6.29); g.fill(); }
        else { g.fillStyle = "rgba(255,255,255,.06)"; if (h < 0.15) g.fillRect(px + 20, py + 20, 2, 2); }
        // vách vực: ô phía trên là đất thì vẽ mép đất rơi xuống
        var up = map.at(tx, ty - 1);
        if (up !== Maps.VOID && up !== Maps.RAIL) { g.fillStyle = mix(palAt(map, tx).wall, -0.35); g.fillRect(px, py, T, 12); g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(px, py + 12, T, 6); }
        if (v === Maps.RAIL) fenceRails(g, base.fence, px, py, map, tx, ty);
        break;
      }
      case Maps.WALL: {
        ground();
        var top = P.wallTop, side = P.wall;
        if (th === "forest" || th === "swamp" || th === "meadow" && h < 0.6 || th === "islands") { // cây: tán tròn
          g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(px + T / 2, py + T * 0.8, T * 0.45, T * 0.2, 0, 0, 6.29); g.fill();
          g.fillStyle = th === "islands" ? "#8A5A2E" : "#5A3A22"; g.fillRect(px + T / 2 - 4, py + T * 0.45, 8, T * 0.4);
          g.fillStyle = side; g.beginPath(); g.arc(px + T / 2, py + T * 0.38, T * 0.46, 0, 6.29); g.fill();
          g.fillStyle = top; g.beginPath(); g.arc(px + T / 2 - 5, py + T * 0.3, T * 0.26, 0, 6.29); g.fill();
        } else { // khối đá, khối băng, tường mê cung
          g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(px + 2, py + T - 8, T - 2, 8);
          g.fillStyle = side; g.fillRect(px, py + 8, T, T - 12);
          g.fillStyle = top; g.fillRect(px, py, T, 14);
          g.fillStyle = mix(top, 0.25); g.fillRect(px + 4, py + 3, T * 0.4, 3);
          if (th === "maze") { g.fillStyle = mix(side, -0.2); g.fillRect(px, py + 24, T, 2); g.fillRect(px + (h < 0.5 ? 16 : 30), py + 14, 2, 10); g.fillRect(px + (h < 0.5 ? 34 : 10), py + 26, 2, 14); }
          if (th === "ice" || map.side(tx)) { g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(px + 8, py + 18, 3, 16); }
        }
        break;
      }
      case Maps.FENCE: {
        ground();
        fenceRails(g, base.fence, px, py, map, tx, ty);
        break;
      }
      case Maps.HAZARD: {
        ground();
        var hc = P.hazard;
        g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.ellipse(px + T / 2, py + T * 0.78, T * 0.36, T * 0.14, 0, 0, 6.29); g.fill();
        if (th === "desert") { // xương rồng
          g.fillStyle = hc; g.fillRect(px + 19, py + 6, 10, 34); g.fillRect(px + 8, py + 16, 8, 12); g.fillRect(px + 8, py + 24, 12, 5); g.fillRect(px + 32, py + 12, 8, 12); g.fillRect(px + 28, py + 20, 10, 5);
          g.fillStyle = "#FFFFFF"; [[18, 12], [29, 18], [18, 26], [29, 32], [7, 18], [40, 14]].forEach(function (q) { g.fillRect(px + q[0], py + q[1], 2, 2); });
        } else { // bụi gai / cột băng / tinh thể: hình răng cưa
          g.fillStyle = hc; g.beginPath();
          g.moveTo(px + 6, py + 38); g.lineTo(px + 12, py + 12); g.lineTo(px + 18, py + 30); g.lineTo(px + 24, py + 4); g.lineTo(px + 30, py + 30); g.lineTo(px + 36, py + 14); g.lineTo(px + 42, py + 38); g.closePath(); g.fill();
          g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(px + 23, py + 8, 2, 10); g.fillRect(px + 11, py + 16, 2, 8);
        }
        break;
      }
      case Maps.MUD: {
        g.fillStyle = base.mud; g.fillRect(px, py, T, T);
        g.fillStyle = mix(base.mud, -0.18); g.beginPath(); g.ellipse(px + 14 + h * 16, py + 20, 9, 5, 0, 0, 6.29); g.fill();
        g.fillStyle = mix(base.mud, 0.2); g.beginPath(); g.arc(px + 32 - h * 10, py + 32, 3, 0, 6.29); g.fill();
        break;
      }
      case Maps.ICE: ground(); break;
      case Maps.BRIDGE: {
        g.fillStyle = P.void || base.void; g.fillRect(px, py, T, T);
        g.fillStyle = base.bridge; g.fillRect(px + 2, py, T - 4, T);
        g.fillStyle = mix(base.bridge, -0.28); for (var b = 0; b < 4; b++) g.fillRect(px + 2, py + b * 12, T - 4, 2);
        break;
      }
      case Maps.SPIKE: {
        ground();
        g.fillStyle = "#5A5F78"; g.fillRect(px + 6, py + 6, T - 12, T - 12);
        g.fillStyle = "#2A2D3E"; for (var sy = 0; sy < 3; sy++) for (var sx = 0; sx < 3; sx++) g.fillRect(px + 12 + sx * 10, py + 12 + sy * 10, 4, 4);
        break;
      }
      default: ground();
    }
  }
  function getChunk(map, cx, cy) {
    var key = map.seed + ":" + map.theme + ":" + cx + ":" + cy;
    if (chunkCache[key]) return chunkCache[key];
    var c = document.createElement("canvas"); c.width = c.height = CHUNK * T;
    var g = c.getContext("2d");
    for (var ty = 0; ty < CHUNK; ty++) for (var tx = 0; tx < CHUNK; tx++) {
      var X = cx * CHUNK + tx, Y = cy * CHUNK + ty;
      if (X >= N || Y >= N) { g.fillStyle = map.pal.void; g.fillRect(tx * T, ty * T, T, T); continue; }
      drawTile(g, map, X, Y, tx * T, ty * T);
    }
    chunkCache[key] = c; chunkOrder.push(key);
    if (chunkOrder.length > 24) delete chunkCache[chunkOrder.shift()];
    return c;
  }

  // bản đồ nhỏ góc dưới
  var miniCv = null, miniKey = "";
  function minimap(map) {
    var key = map.seed + map.theme; if (miniCv && miniKey === key) return miniCv;
    var c = document.createElement("canvas"); c.width = c.height = N;
    var g = c.getContext("2d"), img = g.createImageData(N, N);
    function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var v = map.at(x, y), P = palAt(map, x);
      var col = v === Maps.VOID ? rgb(P.void) : v === Maps.WALL || v === Maps.FENCE || v === Maps.RAIL ? rgb(P.wall) : v === Maps.HAZARD ? rgb(P.hazard) : v === Maps.MUD ? rgb(map.pal.mud) : v === Maps.BRIDGE ? rgb(map.pal.bridge) : rgb(P.floor);
      var i = (y * N + x) * 4; img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    miniCv = c; miniKey = key; return c;
  }

  // ---------- Màu và hình của boss theo hệ ----------
  var EL = {
    wind:    { vi: "Gió",     c: "#5FE0C8", c2: "#C8FFF2", d: "#1F8C7A" },
    sand:    { vi: "Cát",     c: "#E8B35A", c2: "#FFE6A8", d: "#9A6A2A" },
    mud:     { vi: "Bùn",     c: "#9A7048", c2: "#D2A878", d: "#5A3E22" },
    water:   { vi: "Nước",    c: "#3FA8F0", c2: "#BDE6FF", d: "#1A5E9A" },
    ice:     { vi: "Băng",    c: "#9ADCF8", c2: "#FFFFFF", d: "#4A8EC0" },
    thunder: { vi: "Sấm sét", c: "#A07AF0", c2: "#FFE86A", d: "#4E3A9A" },
    fire:    { vi: "Hỏa",     c: "#FF8A2E", c2: "#FFE36A", d: "#C0391E" }
  };
  function drawBoss(b, now) {
    var E = EL[b.el], r = CFG.BOSS.r, t = now / 1000, bob = b.stun ? 0 : Math.sin(t * 2 + b.id) * 5, x = b.x + (b.stun ? (Math.random() - 0.5) * 4 : 0), y = b.y + bob;
    // vùng của boss
    ctx.setLineDash([10, 12]); ctx.strokeStyle = rgba(E.c, 0.35); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(b.lx, b.ly, CFG.BOSS.zone * T, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(b.x, b.y + r * 0.95, r * 0.9, r * 0.25, 0, 0, 6.29); ctx.fill();
    var gl = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.8); gl.addColorStop(0, rgba(E.c, 0.45)); gl.addColorStop(1, rgba(E.c, 0));
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, r * 1.8, 0, 6.29); ctx.fill();
    ctx.save(); ctx.translate(x, y);
    var body = ctx.createRadialGradient(-r * 0.3, -r * 0.4, 4, 0, 0, r * 1.1); body.addColorStop(0, E.c2); body.addColorStop(0.5, E.c); body.addColorStop(1, E.d);
    ctx.fillStyle = b.hitT ? "#FFFFFF" : body;
    var i;
    switch (b.el) {
      case "wind":
        ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, 6.29); ctx.fill();
        ctx.strokeStyle = rgba(E.c2, 0.8); ctx.lineWidth = 5;
        for (i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.95 + i * 0.18), t * 3 + i * 2, t * 3 + i * 2 + 2.2); ctx.stroke(); }
        ctx.fillStyle = "#7BD87A"; for (i = 0; i < 4; i++) { var a = t * 2.4 + i * 1.57; ctx.fillRect(Math.cos(a) * r * 1.3 - 4, Math.sin(a) * r * 1.3 - 3, 9, 6); }
        break;
      case "sand":
        ctx.beginPath(); ctx.moveTo(-r * 0.9, r * 0.7); ctx.lineTo(-r * 0.7, -r * 0.6); ctx.lineTo(0, -r * 0.95); ctx.lineTo(r * 0.7, -r * 0.6); ctx.lineTo(r * 0.9, r * 0.7); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(E.d, 0.5); ctx.fillRect(-r * 0.8, -r * 0.1, r * 1.6, 6); ctx.fillRect(-r * 0.85, r * 0.3, r * 1.7, 6);
        ctx.fillStyle = rgba(E.c2, 0.7); for (i = 0; i < 6; i++) { var a2 = t * 1.5 + i; ctx.fillRect(Math.cos(a2) * r * 1.2, Math.sin(a2 * 1.3) * r * 0.9, 4, 4); }
        break;
      case "mud":
        ctx.beginPath(); ctx.moveTo(-r, r * 0.6); ctx.quadraticCurveTo(-r * 1.05, -r * 0.9, 0, -r * 0.85); ctx.quadraticCurveTo(r * 1.05, -r * 0.9, r, r * 0.6);
        for (i = 0; i < 5; i++) ctx.quadraticCurveTo(r - (i + 0.5) * r * 0.4, r * (0.95 + (i % 2) * 0.15), r - (i + 1) * r * 0.4, r * 0.6);
        ctx.fill();
        ctx.fillStyle = rgba(E.c2, 0.6); ctx.beginPath(); ctx.arc(r * 0.4, -r * 0.5, 6, 0, 6.29); ctx.arc(-r * 0.5, -r * 0.3 + Math.sin(t * 3) * 3, 4, 0, 6.29); ctx.fill();
        break;
      case "water":
        ctx.beginPath(); ctx.moveTo(0, -r * 1.05); ctx.quadraticCurveTo(r * 0.95, -r * 0.1, r * 0.8, r * 0.5); ctx.quadraticCurveTo(0, r * 1.05, -r * 0.8, r * 0.5); ctx.quadraticCurveTo(-r * 0.95, -r * 0.1, 0, -r * 1.05); ctx.fill();
        ctx.strokeStyle = rgba(E.c2, 0.9); ctx.lineWidth = 4; ctx.beginPath();
        for (i = -3; i <= 3; i++) ctx.lineTo(i * r * 0.22, r * 0.55 + Math.sin(t * 5 + i) * 4); ctx.stroke();
        break;
      case "ice":
        ctx.beginPath(); for (i = 0; i < 6; i++) { var a3 = i / 6 * 6.283 + 0.52; ctx.lineTo(Math.cos(a3) * r * 0.95, Math.sin(a3) * r * 0.95); } ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgba(E.c2, 0.9); for (i = 0; i < 5; i++) { var a4 = t * 1.2 + i * 1.256; ctx.save(); ctx.translate(Math.cos(a4) * r * 1.3, Math.sin(a4) * r * 1.3); ctx.rotate(a4); ctx.fillRect(-3, -9, 6, 18); ctx.restore(); }
        break;
      case "thunder":
        ctx.beginPath(); ctx.arc(-r * 0.45, 0, r * 0.55, 0, 6.29); ctx.arc(r * 0.45, 0, r * 0.55, 0, 6.29); ctx.arc(0, -r * 0.35, r * 0.6, 0, 6.29); ctx.fill();
        ctx.strokeStyle = E.c2; ctx.lineWidth = 4;
        for (i = 0; i < 2; i++) if (Math.sin(t * 9 + i * 3) > 0.3) { ctx.beginPath(); var sx = (i ? 1 : -1) * r * 0.4; ctx.moveTo(sx, r * 0.4); ctx.lineTo(sx + 8, r * 0.75); ctx.lineTo(sx - 4, r * 0.8); ctx.lineTo(sx + 6, r * 1.2); ctx.stroke(); }
        break;
      case "fire":
        ctx.beginPath(); ctx.moveTo(-r * 0.8, r * 0.5);
        for (i = 0; i <= 6; i++) { var fx2 = -r * 0.8 + i * r * 0.27, fy = -r * (0.6 + 0.4 * Math.abs(Math.sin(t * 6 + i * 1.7))) - (i === 3 ? r * 0.3 : 0); ctx.lineTo(fx2, fy); ctx.lineTo(fx2 + r * 0.13, -r * 0.3); }
        ctx.lineTo(r * 0.8, r * 0.5); ctx.quadraticCurveTo(0, r * 1.1, -r * 0.8, r * 0.5); ctx.fill();
        break;
    }
    // mắt to dễ thương
    var lk = b.face || 0, ex = Math.cos(lk) * 4, ey = Math.sin(lk) * 3;
    ctx.fillStyle = "#FFFFFF"; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.05, r * 0.2, 0, 6.29); ctx.arc(r * 0.3, -r * 0.05, r * 0.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#1B1530"; ctx.beginPath(); ctx.arc(-r * 0.3 + ex, -r * 0.05 + ey, r * 0.1, 0, 6.29); ctx.arc(r * 0.3 + ex, -r * 0.05 + ey, r * 0.1, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(-r * 0.3 + ex - 2, -r * 0.05 + ey - 4, 3, 3); ctx.fillRect(r * 0.3 + ex - 2, -r * 0.05 + ey - 4, 3, 3);
    ctx.restore();
    // tên và máu
    var lbl = "Boss " + E.vi, w = 26 * b.max + 10, lx = b.x - w / 2, ly = b.y - r - 44;
    ctx.font = "800 15px " + PIX; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 4; ctx.strokeStyle = "#0B0A16"; ctx.strokeText(lbl, b.x, ly - 10); ctx.fillStyle = E.c2; ctx.fillText(lbl, b.x, ly - 10);
    ctx.fillStyle = "rgba(12,16,36,.9)"; ctx.fillRect(lx, ly, w, 16);
    for (i = 0; i < b.max; i++) { ctx.fillStyle = i < b.hp ? "#FF5A6E" : "#3A2A44"; ctx.fillRect(lx + 5 + i * 26, ly + 3, 22, 10); }
    if (b.stun) {
      ctx.strokeStyle = "#FFE86A"; ctx.lineWidth = 3;
      for (i = 0; i < 3; i++) { // tia sét nhỏ chạy quanh thân
        var a0 = Math.random() * 6.283; ctx.beginPath(); ctx.moveTo(x + Math.cos(a0) * r * 0.6, y + Math.sin(a0) * r * 0.6);
        for (var sg = 1; sg <= 3; sg++) { var aa = a0 + sg * 0.35; ctx.lineTo(x + Math.cos(aa) * r * (0.9 + Math.random() * 0.5), y + Math.sin(aa) * r * (0.9 + Math.random() * 0.5)); }
        ctx.stroke();
      }
      ctx.fillStyle = "#FFE86A"; for (i = 0; i < 4; i++) { var a5 = t * 4 + i * 1.571; star(x + Math.cos(a5) * r * 0.7, y - r * 0.95 + Math.sin(a5) * 8, 8); }
      ctx.font = "800 15px " + PIX; ctx.textAlign = "center"; ctx.lineWidth = 4; ctx.strokeStyle = "#0B0A16";
      ctx.strokeText("Tê liệt " + Math.ceil(b.stun) + "s", b.x, b.y + r + 22); ctx.fillStyle = "#FFE86A"; ctx.fillText("Tê liệt " + Math.ceil(b.stun) + "s", b.x, b.y + r + 22);
    }
  }

  // ---------- Vẽ một khung hình ----------
  function drawBlob(view, e, me, now) {
    var r = e.r, isMe = me && e.id === me.id, big = me && !isMe && !e.human && e.score > me.score;
    var w = r * 2.3, h = w * 11 / 12, bob = Math.abs(Math.sin(now / 160 + e.id)) * r * 0.08;
    var fall = e.fall > 0 ? clamp(1 - e.fall / 0.7, 0, 1) : 1;
    if (e.inv && Math.floor(now / 110) % 2) ctx.globalAlpha = 0.45;
    if (fall < 1) ctx.globalAlpha = fall;
    var F = World.fxOf(e);
    ctx.fillStyle = "rgba(0,0,0,.38)";
    ctx.beginPath(); ctx.ellipse(e.x, e.y + h * 0.47, r * 0.95 * fall, r * 0.26 * fall, 0, 0, Math.PI * 2); ctx.fill();
    if (isMe || big) {
      var gl = ctx.createRadialGradient(e.x, e.y, r * 0.3, e.x, e.y, r * 1.9);
      gl.addColorStop(0, isMe ? "rgba(79,216,255,.42)" : "rgba(255,110,40,.45)"); gl.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(e.x, e.y, r * 1.9, 0, Math.PI * 2); ctx.fill();
    }
    if (e.human) drawPower(view, e, now);
    var img = sprite(e.color, isMe ? "#9FF6FF" : big ? "#FF9A3C" : "#F4F1E6");
    ctx.save(); ctx.translate(e.x, e.y - bob); ctx.scale(fall, fall); if (fall < 1) ctx.rotate((1 - fall) * 6);
    if (Math.cos(e.face) < 0) ctx.scale(-1, 1);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    if (e.hitT) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6; ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.globalCompositeOperation = "source-over"; }
    ctx.restore();
    ctx.globalAlpha = 1;
    // hiệu ứng trên người
    if (F.freeze) { ctx.fillStyle = "rgba(190,235,255,.55)"; ctx.fillRect(e.x - r * 1.1, e.y - r * 1.1, r * 2.2, r * 2.2); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 2; ctx.strokeRect(e.x - r * 1.1, e.y - r * 1.1, r * 2.2, r * 2.2); }
    if (F.stun) { ctx.fillStyle = "#FFE86A"; for (var i = 0; i < 3; i++) { var a = now / 200 + i * 2.1; ctx.fillRect(e.x + Math.cos(a) * r - 3, e.y - r * 1.3 + Math.sin(a) * 6 - 3, 6, 6); } }
    if (F.star) { ctx.strokeStyle = "rgba(255,230,120," + (0.6 + Math.sin(now / 90) * 0.3) + ")"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, r * 1.6, 0, 6.29); ctx.stroke(); }
    if (F.magnet) { // vòng từ trường xoay quanh bé
      ctx.lineWidth = 3;
      for (var q = 0; q < 4; q++) {
        var a0 = now / 260 + q * Math.PI / 2;
        ctx.strokeStyle = q % 2 ? "rgba(255,90,100,.75)" : "rgba(110,170,255,.75)";
        ctx.beginPath(); ctx.arc(e.x, e.y, r * 1.75, a0, a0 + 0.9); ctx.stroke();
      }
    }
    var icon = F.confuse ? "🌀" : F.slow ? "🐢" : F.speed ? "⚡" : F.magnet ? "🧲" : "";
    if (icon) { ctx.font = "18px " + PIX; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(icon, e.x + r * 1.1, e.y - r * 1.1); }
  }

  function drawPower(view, e, now) {
    var t = tierOf(view, e); if (!t) return;
    var P = CFG.POWERS[t], tt = now / 1000, i;
    if (P.push) { ctx.strokeStyle = "rgba(120,230,255," + (0.35 + Math.sin(tt * 6) * 0.2) + ")"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, P.push.range * T, 0, 6.29); ctx.stroke(); }
    if (P.guns) { // ống phóng tên lửa bay quanh bé
      for (i = 0; i < P.guns; i++) {
        var a = e.face + (i - (P.guns - 1) / 2) * 0.7, px = e.x + Math.cos(a) * 30, py = e.y + Math.sin(a) * 30;
        ctx.save(); ctx.translate(px, py); ctx.rotate(e.face);
        ctx.fillStyle = "#E8EEF8"; ctx.fillRect(-8, -4, 16, 8); ctx.fillStyle = "#FF6A3A"; ctx.fillRect(4, -4, 5, 8); ctx.fillStyle = "#3A4A6A"; ctx.fillRect(-10, -5, 4, 10);
        ctx.restore();
      }
    }
    if (P.aura) { // vòng sét
      var R2 = P.aura.r * T;
      ctx.strokeStyle = "rgba(160,220,255,.25)"; ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(e.x, e.y, R2, 0, 6.29); ctx.stroke();
      ctx.strokeStyle = t >= 9 ? "#FFE58A" : "#CFF4FF"; ctx.lineWidth = 2.5; ctx.beginPath();
      for (i = 0; i <= 36; i++) { var a2 = i / 36 * 6.283 + tt * 2, rr = R2 + (Math.random() - 0.5) * 12; ctx.lineTo(e.x + Math.cos(a2) * rr, e.y + Math.sin(a2) * rr); }
      ctx.stroke();
    }
    if (P.shield && World.fxOf(e).shield) { ctx.fillStyle = "rgba(255,215,90,.16)"; ctx.strokeStyle = "rgba(255,215,90,.8)"; ctx.lineWidth = 2; ctx.beginPath(); for (i = 0; i < 6; i++) { var a3 = i / 6 * 6.283 + tt; ctx.lineTo(e.x + Math.cos(a3) * 34, e.y + Math.sin(a3) * 34); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
    if (P.speed) { // cánh sao chổi
      ctx.fillStyle = "rgba(255,200,90,.55)";
      [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.quadraticCurveTo(e.x - Math.cos(e.face) * 30 + s * Math.sin(e.face) * 40, e.y - Math.sin(e.face) * 30 - s * Math.cos(e.face) * 40, e.x - Math.cos(e.face) * 46, e.y - Math.sin(e.face) * 46); ctx.closePath(); ctx.fill(); });
      if (Math.random() < 0.5) parts.push({ x: e.x - Math.cos(e.face) * 20, y: e.y - Math.sin(e.face) * 20, r0: 2, r1: 6, t: 0, life: 0.4, c: "#FFD86A", n: 3 });
    }
    if (P.nova) { ctx.fillStyle = "#FFF3A8"; for (i = 0; i < 5; i++) { var a4 = tt * 1.6 + i * 1.256; star(e.x + Math.cos(a4) * 52, e.y + Math.sin(a4) * 52, 7); } }
    if (P.whip) { // roi sét cuộn quanh tay bé
      var hx = e.x + Math.cos(e.face) * 18, hy = e.y + Math.sin(e.face) * 18;
      ctx.lineCap = "round";
      [["rgba(120,220,255,.35)", 9], ["#E9FBFF", 3]].forEach(function (st) {
        ctx.strokeStyle = st[0]; ctx.lineWidth = st[1]; ctx.beginPath(); ctx.moveTo(hx, hy);
        for (var k = 1; k <= 14; k++) { var aw = e.face + tt * 5 + k * 0.42, rw = 18 + k * 3.2 + Math.sin(tt * 9 + k) * 3; ctx.lineTo(e.x + Math.cos(aw) * rw, e.y + Math.sin(aw) * rw); }
        ctx.stroke();
      });
      ctx.lineCap = "butt";
    }
  }
  function star(x, y, r) { ctx.beginPath(); for (var i = 0; i < 10; i++) { var a = i / 10 * 6.283 - 1.571, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }

  function drawLabel(view, e, me) {
    var isMe = me && e.id === me.id, big = me && !isMe && !e.human && e.score > me.score;
    var txt = (isMe ? "You" : e.name) + " " + e.score;
    ctx.font = "800 15px " + PIX;
    var w = Math.round(ctx.measureText(txt).width + 14), h = 20, x = Math.round(e.x - w / 2), y = Math.round(e.y - e.r * 1.1 - 28);
    ctx.fillStyle = isMe ? "#06283A" : big ? "#2A0E08" : "#121528"; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = isMe ? "#4FD8FF" : big ? "#FF7A2E" : "#5B638F"; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
    ctx.fillStyle = isMe ? "#BDEBFF" : big ? "#FFB27A" : "#DDE3F5";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(txt, e.x, y + h / 2 + 1);
  }

  var PADICON = { speed: ["⚡", "#2FB67C"], slow: ["🐢", "#3F7FD0"], knock: ["💥", "#E0582B"], confuse: ["🌀", "#8B5CF6"], p5: ["+5", "#E5A50A"], p10: ["+10", "#F07B22"], x2: ["×2", "#FFB21F"], x3: ["×3", "#D946EF"], magnet: ["🧲", "#C8364A"], warp: ["💫", "#1E9FB8"] };
  function drawPad(p, pulse) {
    var R = World.PAD_R;
    if (p.k === "chest") { // rương báu pixel
      var gl = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, R * 2 * pulse); gl.addColorStop(0, "rgba(255,210,90,.5)"); gl.addColorStop(1, "rgba(255,210,90,0)");
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(p.x, p.y, R * 2 * pulse, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#6A3A1A"; ctx.fillRect(p.x - 18, p.y - 8, 36, 22); ctx.fillStyle = "#9A5A2A"; ctx.fillRect(p.x - 18, p.y - 16, 36, 10);
      ctx.fillStyle = "#FFD15A"; ctx.fillRect(p.x - 18, p.y - 7, 36, 3); ctx.fillRect(p.x - 3, p.y - 10, 6, 9); ctx.fillRect(p.x - 18, p.y - 16, 3, 30); ctx.fillRect(p.x + 15, p.y - 16, 3, 30);
      return;
    }
    var ic = PADICON[p.k];
    if (p.k === "x2" || p.k === "x3") {
      var m3 = p.k === "x3";
      var halo = ctx.createRadialGradient(p.x, p.y, R * 0.6, p.x, p.y, R * 1.9 * pulse);
      halo.addColorStop(0, m3 ? "rgba(217,70,239,.55)" : "rgba(255,170,40,.55)"); halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, R * 1.9 * pulse, 0, Math.PI * 2); ctx.fill();
      var orb = ctx.createRadialGradient(p.x - R * 0.25, p.y - R * 0.3, 1, p.x, p.y, R);
      orb.addColorStop(0, m3 ? "#FFD0FF" : "#FFF2B0"); orb.addColorStop(0.55, m3 ? "#D946EF" : "#FFB21F"); orb.addColorStop(1, m3 ? "#6B1180" : "#B85A00");
      ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = m3 ? "#22002A" : "#2A1400"; ctx.font = "800 18px " + SERIF; ctx.fillText(ic[0], p.x, p.y + 1);
      return;
    }
    ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(p.x - R + 3, p.y - R + 5, R * 2, R * 2);
    ctx.fillStyle = ic[1]; ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(p.x - R, p.y - R, R * 2, 4);
    ctx.fillStyle = "#FFFFFF"; ctx.font = (ic[0].length > 2 || /\d/.test(ic[0]) ? "800 17px " : "22px ") + PIX; ctx.fillText(ic[0], p.x, p.y + 1);
  }

  function drawProj(p, now) {
    if (p.k === "rocket") {
      var a = Math.atan2(p.vy, p.vx);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
      ctx.fillStyle = "rgba(255,150,60,.6)"; ctx.fillRect(-22, -3, 14, 6);
      ctx.fillStyle = "#F4F6FF"; ctx.fillRect(-8, -4, 14, 8); ctx.fillStyle = "#FF5A3A"; ctx.fillRect(6, -3, 5, 6);
      ctx.restore(); return;
    }
    if (p.k === "spear") {
      ctx.fillStyle = "rgba(255,240,150,.5)"; ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#FFF6C8"; star(p.x, p.y, 14);
      parts.push({ x: p.x, y: p.y, r0: 2, r1: 10, t: 0, life: 0.35, c: "#FFE58A", n: 4 });
      return;
    }
    var E = EL[p.el] || EL.fire, r = p.r || 10, t = now / 1000;
    ctx.save(); ctx.translate(p.x, p.y);
    if (p.el === "wind") { ctx.strokeStyle = E.c2; ctx.lineWidth = 4; for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.5 + i * 0.25), t * 8 + i, t * 8 + i + 3.5); ctx.stroke(); } }
    else if (p.el === "water") { ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.fillStyle = rgba(E.c, 0.85); ctx.beginPath(); ctx.arc(0, 0, r, -1.3, 1.3); ctx.arc(-r * 0.4, 0, r * 0.8, 1.2, -1.2, true); ctx.fill(); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r, -1.1, 1.1); ctx.stroke(); }
    else if (p.el === "ice") { ctx.rotate(Math.atan2(p.vy, p.vx)); ctx.fillStyle = E.c2; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-10, -6); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = E.d; ctx.lineWidth = 1.5; ctx.stroke(); }
    else {
      var gl = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6); gl.addColorStop(0, E.c2); gl.addColorStop(0.5, E.c); gl.addColorStop(1, rgba(E.c, 0));
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, 6.29); ctx.fill();
      if (Math.random() < 0.6) parts.push({ x: p.x, y: p.y, r0: 2, r1: 8, t: 0, life: 0.3, c: E.c, n: 3 });
    }
    ctx.restore();
  }
  function drawTele(b, now) {
    var tl = b.tele; if (!tl) return;
    var E = EL[b.el], k = 1 - clamp(tl.t / CFG.BOSS.warn, 0, 1), blink = Math.floor(now / 90) % 2;
    ctx.strokeStyle = blink ? "#FFFFFF" : E.c; ctx.fillStyle = rgba(blink ? "#FF4A4A" : E.c, 0.22 + k * 0.2); ctx.lineWidth = 3;
    var explode = { sand: 2, mud: 1.8, thunder: 1.5, fire: 1.5 }[b.el];
    if (explode) { ctx.beginPath(); ctx.arc(tl.x, tl.y, explode * T, 0, 6.29); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(tl.x, tl.y, explode * T * k, 0, 6.29); ctx.stroke(); }
    else {
      var a = Math.atan2(tl.y - b.y, tl.x - b.x), L = (b.range + 2) * T, wdt = { wind: 1.4, water: 2.4, ice: 1.6 }[b.el] * T;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
      ctx.fillRect(0, -wdt / 2, L, wdt); ctx.strokeRect(0, -wdt / 2, L * k, wdt);
      ctx.restore();
    }
  }

  function render(view, dt, now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#0B0D1C"; ctx.fillRect(0, 0, CW, CH);
    if (!view || !view.map || !CW || !CH) return;
    var map = view.map, me = findEnt(view, S.myId), WW = N * T;
    var sc = clamp(CH / 640, 0.5, 1.4); if (CW / sc < 700) sc = CW / 700;
    var vw = CW / sc, vh = CH / sc;
    if (me) {
      if (camInit) { cam.x = me.x; cam.y = me.y; camInit = false; }
      cam.x += (me.x - cam.x) * Math.min(1, dt * 6); cam.y += (me.y - cam.y) * Math.min(1, dt * 6);
    }
    var cx = clamp(cam.x, vw / 2, WW - vw / 2), cy = clamp(cam.y, vh / 2, WW - vh / 2);
    var sx = 0, sy = 0; if (shake > 0) { shake -= dt; sx = (Math.random() - 0.5) * 30 * shake; sy = (Math.random() - 0.5) * 30 * shake; }
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (CW / 2 - cx * sc + sx), dpr * (CH / 2 - cy * sc + sy));
    var x0 = cx - vw / 2, y0 = cy - vh / 2, x1 = x0 + vw, y1 = y0 + vh, t = view.t, i, j;
    function vis(x, y, m) { return x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m; }

    // nền bản đồ theo khối
    ctx.fillStyle = map.pal.void; ctx.fillRect(x0 - 10, y0 - 10, vw + 20, vh + 20);
    var cs = CHUNK * T;
    for (var ky = Math.floor(y0 / cs); ky <= Math.floor(y1 / cs); ky++) for (var kx = Math.floor(x0 / cs); kx <= Math.floor(x1 / cs); kx++) {
      if (kx < 0 || ky < 0 || kx * CHUNK >= N || ky * CHUNK >= N) continue;
      ctx.drawImage(getChunk(map, kx, ky), kx * cs, ky * cs);
    }
    // nước, dung nham lấp lánh; gai nhô lên
    var tx0 = Math.max(0, Math.floor(x0 / T)), tx1 = Math.min(N - 1, Math.floor(x1 / T)), ty0 = Math.max(0, Math.floor(y0 / T)), ty1 = Math.min(N - 1, Math.floor(y1 / T));
    var vk = map.pal.voidKind;
    for (var yy = ty0; yy <= ty1; yy++) for (var xx = tx0; xx <= tx1; xx++) {
      var v = map.at(xx, yy);
      if (v === Maps.VOID && (vk === "water" || vk === "lava") && map.at(xx, yy - 1) === Maps.VOID) {
        var ph = Math.sin(t * 2 + xx * 0.9 + yy * 1.3);
        if (ph > 0.6) { ctx.fillStyle = vk === "lava" && !map.side(xx) ? "rgba(255,230,120,.5)" : "rgba(255,255,255,.28)"; ctx.fillRect(xx * T + 10, yy * T + 18 + ph * 6, 18, 3); }
      } else if (v === Maps.SPIKE && World.spikeUp(xx, yy, t)) {
        ctx.fillStyle = "#DDE3F2";
        for (var q = 0; q < 9; q++) { var px = xx * T + 14 + (q % 3) * 10, py = yy * T + 16 + Math.floor(q / 3) * 10; ctx.beginPath(); ctx.moveTo(px - 4, py + 4); ctx.lineTo(px + 2, py - 9); ctx.lineTo(px + 6, py + 4); ctx.fill(); }
      }
    }
    // bẫy
    map.traps.forEach(function (tr) {
      if (!vis(tr.x, tr.y, 80)) return;
      if (tr.k === "bolt") {
        var ph2 = World.boltPhase(tr, t), C = CFG.TRAP.boltCycle, R2 = CFG.TRAP.boltR * T;
        ctx.strokeStyle = "rgba(255,232,106,.45)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tr.x, tr.y, R2, 0, 6.29); ctx.stroke();
        ctx.fillStyle = "rgba(255,232,106,.5)"; star(tr.x, tr.y, 9);
        if (ph2 > C - 1.25 && ph2 < C - 0.25) { ctx.fillStyle = "rgba(255,232,106," + (Math.floor(now / 80) % 2 ? 0.35 : 0.12) + ")"; ctx.beginPath(); ctx.arc(tr.x, tr.y, R2, 0, 6.29); ctx.fill(); }
        else if (ph2 >= C - 0.25) {
          ctx.fillStyle = "rgba(255,255,220,.55)"; ctx.beginPath(); ctx.arc(tr.x, tr.y, R2, 0, 6.29); ctx.fill();
          ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 5; ctx.beginPath(); var bx = tr.x, by = tr.y - 260; ctx.moveTo(bx, by);
          for (var s = 1; s <= 6; s++) ctx.lineTo(tr.x + (Math.random() - 0.5) * 40, by + s * 43); ctx.stroke();
        }
      } else if (tr.k === "wind") {
        ctx.strokeStyle = "rgba(230,245,255,.75)"; ctx.lineWidth = 3;
        for (var w2 = 0; w2 < 4; w2++) { ctx.beginPath(); ctx.ellipse(tr.x, tr.y - w2 * 10, 10 + w2 * 7, 4 + w2 * 2, 0, t * 6 + w2, t * 6 + w2 + 4); ctx.stroke(); }
      }
    });
    // chướng ngại di động
    map.movers.forEach(function (mv) {
      var p = World.moverPos(mv, t); if (!vis(p.x, p.y, 60)) return;
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(p.x, p.y + 22, 26, 8, 0, 0, 6.29); ctx.fill();
      ctx.save(); ctx.translate(p.x, p.y);
      if (mv.k === "log") {
        if (!mv.h) ctx.rotate(Math.PI / 2);
        ctx.fillStyle = "#7A4A22"; ctx.fillRect(-14, -26, 28, 52); ctx.fillStyle = "#A8703A"; ctx.fillRect(-14, -26, 28, 6);
        ctx.fillStyle = "#5A3216"; for (var lg = 0; lg < 3; lg++) ctx.fillRect(-14, -14 + ((p.roll * 20 + lg * 17) % 50) - 10, 28, 3);
        ctx.fillStyle = "#E8C890"; ctx.fillRect(-12, 22, 24, 4);
      } else {
        ctx.rotate(p.roll * 2); ctx.fillStyle = "#6A7088"; ctx.beginPath(); ctx.arc(0, 0, 18, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#C8CEE0"; for (var sp = 0; sp < 8; sp++) { ctx.save(); ctx.rotate(sp * 0.785); ctx.beginPath(); ctx.moveTo(-5, -16); ctx.lineTo(0, -28); ctx.lineTo(5, -16); ctx.fill(); ctx.restore(); }
        ctx.fillStyle = "#9AA0B8"; ctx.beginPath(); ctx.arc(-5, -5, 5, 0, 6.29); ctx.fill();
      }
      ctx.restore();
    });
    // vùng bùn, lửa do boss để lại
    view.zones.forEach(function (z) {
      if (!vis(z.x, z.y, 60)) return;
      if (z.k === "mud") { ctx.fillStyle = "rgba(106,78,46,.75)"; ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.7, 0, 0, 6.29); ctx.fill(); }
      else { ctx.fillStyle = "rgba(255," + (120 + Math.floor(Math.random() * 80)) + ",40,.6)"; ctx.beginPath(); ctx.arc(z.x, z.y, z.r * (0.8 + Math.random() * 0.25), 0, 6.29); ctx.fill(); }
    });

    var need = me ? me.word.charAt(me.prog) : "";
    var pulse = 1 + Math.sin(now / 180) * 0.08, nearest = null, nd = 1e9;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var bossEl = {}; view.bosses.forEach(function (b) { bossEl[b.id] = b; });
    if (me && World.fxOf(me).magnet) { // tia nam châm tới chữ đang bị hút
      var MR = CFG.MAGNET.r * T, pull = [], hn = null, hd = MR;
      view.letters.forEach(function (l) {
        var d2 = Math.hypot(l.x - me.x, l.y - me.y); if (d2 > MR) return;
        if (l.b) pull.push(l); else if (l.ch === need && d2 < hd) { hd = d2; hn = l; }
      });
      if (hn) pull.push(hn);
      ctx.save(); ctx.setLineDash([8, 8]); ctx.lineDashOffset = -now / 30; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(255,140,160,.7)";
      pull.forEach(function (l) { ctx.beginPath(); ctx.moveTo(me.x, me.y); ctx.lineTo(l.x, l.y); ctx.stroke(); });
      ctx.restore();
    }
    view.letters.forEach(function (l) {
      if (!vis(l.x, l.y, 40)) {
        if (l.ch === need && !l.b && me) { var d0 = Math.hypot(l.x - me.x, l.y - me.y); if (d0 < nd) { nd = d0; nearest = l; } }
        return;
      }
      var bb = l.b ? bossEl[l.b] : null;
      var hot = !l.b && l.ch === need, s = World.LETTER_R * 2 * (hot || bb ? 1.12 : 1), hx = Math.round(l.x - s / 2), hy = Math.round(l.y - s / 2);
      if (hot) { if (me) { var d1 = Math.hypot(l.x - me.x, l.y - me.y); if (d1 < nd) { nd = d1; nearest = null; } } }
      if (hot || bb) {
        var gp = s * 0.32 * pulse, gc = bb ? EL[bb.el].c : "#FFC850";
        ctx.fillStyle = rgba(gc, 0.25); ctx.fillRect(hx - gp, hy - gp, s + gp * 2, s + gp * 2);
        ctx.fillStyle = rgba(gc, 0.35); ctx.fillRect(hx - 4, hy - 4, s + 8, s + 8);
      }
      ctx.fillStyle = "rgba(0,0,0,.42)"; ctx.fillRect(hx + 3, hy + 5, s, s);
      ctx.fillStyle = bb ? EL[bb.el].d : "#232846"; ctx.fillRect(hx, hy, s, s);
      ctx.fillStyle = bb ? EL[bb.el].c : "#4A5288"; ctx.fillRect(hx, hy, s, 3); ctx.fillRect(hx, hy, 3, s);
      ctx.fillStyle = "#12152A"; ctx.fillRect(hx, hy + s - 3, s, 3); ctx.fillRect(hx + s - 3, hy, 3, s);
      ctx.fillStyle = bb ? "#FFFFFF" : hot ? "#FFD866" : "#8FE3FF"; ctx.font = "800 " + Math.round(s * 0.7) + "px " + LETTER;
      ctx.fillText(l.ch.toUpperCase(), l.x, l.y + 1);
    });
    view.pads.forEach(function (p) { if (vis(p.x, p.y, 50)) drawPad(p, pulse); });

    // hạt bung ra
    for (i = parts.length - 1; i >= 0; i--) {
      var pt = parts[i]; pt.t += dt; if (pt.t > pt.life) { parts.splice(i, 1); continue; }
      var k = pt.t / pt.life, rr = pt.r0 + k * pt.r1, n = pt.n || 8;
      ctx.globalAlpha = 1 - k; ctx.fillStyle = pt.c;
      for (var qq = 0; qq < n; qq++) { var an = qq / n * Math.PI * 2 + (pt.a || 0), sz = (pt.sz || 6) * (1 - k) + 2; ctx.fillRect(pt.x + Math.cos(an) * rr - sz / 2, pt.y + Math.sin(an) * rr - sz / 2, sz, sz); }
    }
    ctx.globalAlpha = 1;

    view.bosses.forEach(function (b) { drawTele(b, now); });
    var ents = view.ents.slice().sort(function (a, b) { return a.y - b.y; });
    ents.forEach(function (e) { if (vis(e.x, e.y, 120)) drawBlob(view, e, me, now); });
    view.bosses.forEach(function (b) { if (vis(b.x, b.y, 200) || vis(b.lx, b.ly, CFG.BOSS.zone * T)) drawBoss(b, now); });
    view.proj.forEach(function (p) { if (vis(p.x, p.y, 40)) drawProj(p, now); });
    ents.forEach(function (e) { if (vis(e.x, e.y, 120)) drawLabel(view, e, me); });

    // vòng nổ, tia sét
    for (i = rings.length - 1; i >= 0; i--) {
      var rg = rings[i]; rg.t += dt; if (rg.t > rg.life) { rings.splice(i, 1); continue; }
      var kk = rg.t / rg.life; ctx.globalAlpha = 1 - kk; ctx.strokeStyle = rg.c; ctx.lineWidth = rg.w || 6;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * kk, 0, 6.29); ctx.stroke();
    }
    for (i = bolts.length - 1; i >= 0; i--) {
      var bl = bolts[i], bLife = bl.life || 0.22; bl.t += dt; if (bl.t > bLife) { bolts.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - bl.t / bLife; ctx.strokeStyle = bl.c || "#E8F8FF"; ctx.lineWidth = bl.w || 3; ctx.beginPath();
      for (j = 0; j < bl.pts.length - 1; j++) {
        var A = bl.pts[j], B = bl.pts[j + 1]; ctx.moveTo(A[0], A[1]);
        for (var sg = 1; sg <= 4; sg++) ctx.lineTo(A[0] + (B[0] - A[0]) * sg / 4 + (sg < 4 ? (Math.random() - 0.5) * 18 : 0), A[1] + (B[1] - A[1]) * sg / 4 + (sg < 4 ? (Math.random() - 0.5) * 18 : 0));
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // chữ nổi
    for (i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.t += dt; if (f.t > 1.2) { fx.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, (1.2 - f.t) * 2.5);
      ctx.font = "800 " + f.size + "px " + PIX; ctx.lineWidth = 5; ctx.strokeStyle = "#0B0A16";
      var fy2 = f.y - f.t * 50; ctx.strokeText(f.text, f.x, fy2); ctx.fillStyle = f.c; ctx.fillText(f.text, f.x, fy2);
    }
    ctx.globalAlpha = 1;

    // lớp phủ màn hình
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (me && World.fxOf(me).blind) { // bão cát che tầm nhìn
      var mx = (me.x - cx) * sc + CW / 2, my = (me.y - cy) * sc + CH / 2;
      var bg = ctx.createRadialGradient(mx, my, 60 * sc, mx, my, 170 * sc); bg.addColorStop(0, "rgba(200,150,70,0)"); bg.addColorStop(1, "rgba(150,105,45,.94)");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, CW, CH);
    }
    // mũi tên chỉ tới chữ cần nhặt khi chữ nằm ngoài màn hình
    if (me && nearest) arrowTo(nearest.x, nearest.y, need.toUpperCase(), "#FFC94A", cx, cy, sc, 0);
    // mũi tên chỉ boss khi boss ở ngoài màn hình
    var mb = myBoss(view);
    if (me && mb && !vis(mb.x, mb.y, 0)) arrowTo(mb.x, mb.y, "!", EL[mb.el].c, cx, cy, sc, 1);
    drawMini(view, me);
  }
  function arrowTo(wx, wy, label, col, cx, cy, sc, slot) {
    var ax = (wx - cx) * sc + CW / 2, ay = (wy - cy) * sc + CH / 2;
    var ang = Math.atan2(ay - CH / 2, ax - CW / 2), mg = 46;
    var ex = clamp(ax, mg, CW - mg), ey = clamp(ay, mg + 80, CH - mg - (slot ? 0 : 0));
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(36, 0); ctx.lineTo(24, -11); ctx.lineTo(24, 11); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = "rgba(12,16,36,.94)"; ctx.fillRect(ex - 21, ey - 21, 42, 42);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(ex - 20, ey - 20, 40, 40);
    ctx.fillStyle = col; ctx.font = "800 28px " + LETTER; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(label, ex, ey + 1);
  }
  function drawMini(view, me) {
    var S2 = Math.round(clamp(Math.min(CW, CH) * 0.24, 90, 150)), x = CW - S2 - 10, y = CH - S2 - 10;
    ctx.globalAlpha = 0.9; ctx.fillStyle = "rgba(12,16,36,.9)"; ctx.fillRect(x - 3, y - 3, S2 + 6, S2 + 6);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(minimap(view.map), x, y, S2, S2); ctx.globalAlpha = 1;
    ctx.strokeStyle = "#B5643C"; ctx.lineWidth = 1.5; ctx.strokeRect(x - 3, y - 3, S2 + 6, S2 + 6);
    var k = S2 / (N * T);
    function dot(wx, wy, c, r) { ctx.fillStyle = c; ctx.fillRect(x + wx * k - r, y + wy * k - r, r * 2, r * 2); }
    var need = me ? me.word.charAt(me.prog) : "";
    view.letters.forEach(function (l) { if (l.b) dot(l.x, l.y, "#FFFFFF", 1.5); else if (l.ch === need) dot(l.x, l.y, "#FFD866", 1.5); });
    view.bosses.forEach(function (b) { dot(b.x, b.y, EL[b.el].c, 4); });
    view.ents.forEach(function (e) { if (e.human && e.id !== S.myId) dot(e.x, e.y, e.color, 2.5); });
    if (me) { dot(me.x, me.y, "#000", 4); dot(me.x, me.y, "#4FD8FF", 3); }
  }

  // ---------- HUD ----------
  var hudKey = "", boardT = 0;
  function hud(view, dt) {
    if (!view) return;
    var me = findEnt(view, S.myId); if (!me) return;
    var g = view.goals, mar = view.mar, tier = tierOf(view, me), bosses = view.bosses || [];
    var bkey = bosses.map(function (b) { return b.el + b.hp + b.word + (b.got || []).join(","); }).join("|");
    var key = [me.score, me.words, me.word, me.prog, g.points, g.words, view.level, tier, bkey, mar ? Math.floor(mar.t) + "/" + mar.wave + mar.active : "", view.mapIx].join("|");
    if (key === hudKey) return boardTick(view, me, dt);
    hudKey = key;
    var th = Maps.THEMES[view.map.theme];
    if (mar) {
      $("hud-level").textContent = "Marathon · " + th.vi;
      $("hud-pts-lbl").textContent = "Points"; $("hud-pts").textContent = me.score;
      $("bar-pts").style.width = Math.min(100, me.score / 200 * 100) + "%"; $("bar-pts").classList.remove("full");
      $("hud-words").textContent = me.words; $("bar-words").style.width = Math.min(100, (me.words % 10) * 10) + "%"; $("bar-words").classList.remove("full");
      $("hud-time").classList.remove("hidden");
      $("hud-time").innerHTML = "⏱ " + mmss(mar.t) + (mar.active ? ' · <b class="warn">Boss!</b>' : " · boss sau " + mmss(mar.next - mar.t));
    } else {
      $("hud-level").textContent = "Level " + view.level + " · " + th.vi;
      $("hud-pts-lbl").textContent = "Points"; $("hud-pts").textContent = me.score + " / " + g.points;
      var bp = $("bar-pts"), bw = $("bar-words");
      bp.style.width = Math.min(100, me.score / g.points * 100) + "%"; bp.classList.toggle("full", me.score >= g.points);
      $("hud-words").textContent = me.words + " / " + g.words;
      bw.style.width = Math.min(100, me.words / g.words * 100) + "%"; bw.classList.toggle("full", me.words >= g.words);
      $("hud-time").classList.add("hidden");
    }
    // boss
    var bh = "";
    if (!mar) {
      var lvB = CFG.LEVELS[view.level - 1].bosses.length;
      if (lvB) bh = bosses.length ? bosses.map(function (b) { var s = ""; for (var i = 0; i < b.max; i++) s += i < b.hp ? "♥" : "♡"; return '<span style="color:' + EL[b.el].c + '">' + EL[b.el].vi + " " + s + "</span>"; }).join(" ") : '<span class="ok">Đã hạ boss ✓</span>';
    } else if (bosses.length) bh = bosses.map(function (b) { var s = ""; for (var i = 0; i < b.max; i++) s += i < b.hp ? "♥" : "♡"; return '<span style="color:' + EL[b.el].c + '">' + s + "</span>"; }).join(" ");
    $("hud-boss").innerHTML = bh; $("hud-boss").classList.toggle("hidden", !bh);
    // sức mạnh
    var P = CFG.POWERS[tier], over = me.score - (mar ? CFG.MARATHON.floor : g.points);
    var nextP = CFG.POWERS[tier + 1];
    var pw = $("hud-power");
    if (tier) { pw.innerHTML = "<b>" + esc(P.vi) + "</b>" + (nextP ? "<small> · còn " + Math.max(1, nextP.over - over) + " điểm lên bậc</small>" : ""); pw.className = "power t" + Math.min(tier, 10); }
    else if (over > -999 && nextP) { pw.innerHTML = over > 0 ? "<small>Điểm thưởng: +" + over + " · cần +" + nextP.over + "</small>" : "<small>Vượt điểm sàn để có sức mạnh</small>"; pw.className = "power t0"; }
    // từ của bé
    var info = World.WORDS[me.word] || { pic: "", vi: "" };
    $("hud-pic").textContent = info.pic; $("hud-vi").textContent = info.vi;
    var html = "";
    for (var i = 0; i < me.word.length; i++) html += '<span class="slot' + (i < me.prog ? " got" : i === me.prog ? " next" : "") + '">' + esc(me.word.charAt(i)) + "</span>";
    var sl = $("hud-slots"); sl.innerHTML = html; sl.classList.toggle("long", me.word.length > 6);
    // từ để đánh boss
    var mb = myBoss(view), bw2 = $("boss-word");
    if (mb && mb.word) {
      var bhtml = '<span class="bl" style="color:' + EL[mb.el].c + '">Đánh boss ' + EL[mb.el].vi + "</span><span class=\"bslots\">";
      for (var k2 = 0; k2 < mb.word.length; k2++) bhtml += '<span class="slot' + ((mb.got || []).indexOf(k2) >= 0 ? " got" : "") + '">' + esc(mb.word.charAt(k2)) + "</span>";
      bw2.innerHTML = bhtml + "</span>"; bw2.style.borderColor = EL[mb.el].c; bw2.classList.remove("hidden");
    } else bw2.classList.add("hidden");
    boardTick(view, me, dt);
  }
  function boardTick(view, me, dt) {
    boardT -= dt;
    if (boardT > 0) return;
    boardT = 0.4;
    var list = view.ents.slice().sort(function (a, b) { return b.score - a.score; });
    var out = "", shown = false;
    for (var j = 0; j < Math.min(5, list.length); j++) {
      var e = list[j]; if (e.id === me.id) shown = true;
      out += '<div class="' + (e.id === me.id ? "me" : !e.human && e.score > me.score ? "big" : "") + '"><span>' + (j + 1) + "  " + esc(e.id === me.id ? "You" : e.name) + "</span><span>" + e.score + "</span></div>";
    }
    if (!shown) out += '<div class="me"><span>' + (list.indexOf(me) + 1) + "  You</span><span>" + me.score + "</span></div>";
    $("hud-board").innerHTML = out;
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
  function burst(x, y, c, n, r1, life) { parts.push({ x: x, y: y, r0: 10, r1: r1 || 40, t: 0, life: life || 0.5, c: c, n: n || 10, a: Math.random() }); }

  // ---------- Sự kiện trong trận ----------
  var SRC_VI = { player: "Đụng bạn: chia đôi điểm", bot: "Đụng bot", obstacle: "Đụng chướng ngại", trap: "Dính bẫy", boss: "Trúng đòn boss" };
  var PAD_VI = { speed: "Tăng tốc!", slow: "Chậm lại…", knock: "Bị hất văng!", confuse: "Rối loạn! Đảo hướng", p5: "+5 điểm", p10: "+10 điểm", x2: "Nhân đôi điểm!", x3: "Nhân ba điểm!", magnet: "Nam châm! Hút chữ cần tìm", warp: "Dịch chuyển tới chữ cần tìm!" };
  var CHEST_VI = { points: "Rương báu: điểm thưởng!", speed: "Rương báu: siêu tốc!", shield: "Rương báu: khiên sao!", gun: "Rương báu: tên lửa!", ultimate: "Rương báu: sức mạnh tối thượng!" };
  function onEvent(ev) {
    var mine = ev.id === S.myId;
    switch (ev.k) {
      case "letter":
        parts.push({ x: ev.x, y: ev.y, r0: 16, r1: 30, t: 0, life: 0.4, c: mine ? "#4FD8FF" : "#C9D3EE" });
        if (mine) sfx.ok();
        break;
      case "word":
        fx.push({ x: ev.x, y: ev.y - 40, text: "+" + ev.pts, c: "#FFD866", size: 30, t: 0 });
        if (mine) {
          sfx.word();
          popup('<div class="w">' + esc(ev.word) + '</div><div class="p">+' + ev.pts + "</div>");
          setTimeout(function () { speak(ev.word); }, 150);
          maiCa("dung", ev.word);
        }
        break;
      case "wrong":
        if (mine) { sfx.wrong(); toast("Need: " + ev.need.toUpperCase() + "  ·  Tìm chữ " + ev.need.toUpperCase()); }
        break;
      case "pad":
        if (ev.pad === "chest") { burst(ev.x, ev.y, "#FFD15A", 14, 60, 0.7); if (mine) { sfx.chest(); toast(CHEST_VI[ev.res] || "Rương báu!", 1800); } }
        else if (mine) {
          if (ev.pad === "p5" || ev.pad === "p10" || ev.pad === "x2" || ev.pad === "x3") { sfx.coin(); fx.push({ x: ev.x, y: ev.y - 30, text: "+" + ev.pts, c: "#86E3A4", size: 28, t: 0 }); }
          else if (ev.pad === "knock") { sfx.whoosh(); shake = 0.3; }
          else if (ev.pad === "magnet") sfx.magnet();
          else if (ev.pad === "warp") sfx.warp();
          else sfx.bonus();
          toast(ev.pad === "warp" && ev.ch ? "Dịch chuyển tới chữ " + ev.ch.toUpperCase() + "!" : PAD_VI[ev.pad] || "", 1400);
        }
        if (ev.pad === "x2" || ev.pad === "x3") burst(ev.x, ev.y, ev.pad === "x3" ? "#F5B8FF" : "#FFC94A", 12, 50);
        if (ev.pad === "magnet") rings.push({ x: ev.x, y: ev.y, r0: 20, r1: CFG.MAGNET.r * T, t: 0, life: 0.6, c: "#FF8A95", w: 6 });
        if (ev.pad === "warp" && ev.x2 != null) { // cổng đi và cổng đến
          burst(ev.fx0, ev.fy0, "#7FE7FF", 16, 60, 0.6); rings.push({ x: ev.fx0, y: ev.fy0, r0: 50, r1: 4, t: 0, life: 0.45, c: "#9AF0FF", w: 8 });
          burst(ev.x2, ev.y2, "#C9A6FF", 16, 60, 0.7); rings.push({ x: ev.x2, y: ev.y2, r0: 4, r1: 70, t: 0, life: 0.55, c: "#D7BCFF", w: 8 });
        }
        break;
      case "hurt":
        fx.push({ x: ev.x, y: ev.y - 30, text: "-" + ev.pts, c: "#FF9C7A", size: 30, t: 0 });
        if (mine) {
          sfx.hurt(); shake = 0.35;
          maiCa("sai", "");
          popup('<div class="w">Ouch!</div><div class="p">' + esc(SRC_VI[ev.src] || "") + " −" + ev.pts + "</div>", true);
          if (navigator.vibrate) try { navigator.vibrate(120); } catch (e) { }
        }
        break;
      case "shield": rings.push({ x: ev.x, y: ev.y, r0: 20, r1: 60, t: 0, life: 0.4, c: "#FFD86A" }); if (mine) toast("Khiên sao chặn đòn!"); break;
      case "bump": burst(ev.x, ev.y, "#FFC94A", 8, 40); break;
      case "power":
        if (mine) {
          var P = CFG.POWERS[ev.tier]; sfx.power();
          popup('<div class="w power">' + esc(P.vi) + '</div><div class="p">' + esc(P.name) + "</div>");
          maiCa("dung", "");
        }
        rings.push({ x: ev.x, y: ev.y, r0: 10, r1: 120, t: 0, life: 0.6, c: "#9FF6FF", w: 8 });
        break;
      case "push": rings.push({ x: ev.x, y: ev.y, r0: 20, r1: 2 * T, t: 0, life: 0.35, c: "#BDF2FF", w: 10 }); if (mine) { sfx.whoosh(); fx.push({ x: ev.x, y: ev.y - 40, text: "-" + ev.pts, c: "#9FD8FF", size: 22, t: 0 }); } break;
      case "fire": if (mine) sfx.rocket(); break;
      case "pop": burst(ev.x, ev.y, "#FFB04A", 8, 26, 0.3); break;
      case "dmg": fx.push({ x: ev.x, y: ev.y - 26, text: "-" + ev.pts, c: "#FFE0A0", size: 18, t: 0 }); break;
      case "zap": var me1 = S.view && findEnt(S.view, ev.id); if (me1) bolts.push({ pts: [[me1.x, me1.y], [ev.x, ev.y]], t: 0 }); if (mine) sfx.zap(); break;
      case "chain": var me2 = S.view && findEnt(S.view, ev.id); if (me2) bolts.push({ pts: [[me2.x, me2.y]].concat(ev.pts), t: 0, c: "#FFF2A0" }); if (mine) sfx.zap(); break;
      case "whip": {
        var wo = S.view && findEnt(S.view, ev.id), wx = wo ? wo.x : ev.x, wy = wo ? wo.y : ev.y;
        rings.push({ x: wx, y: wy, r0: 30, r1: ev.r, t: 0, life: 0.35, c: "#9FEFFF", w: 7 });
        ev.pts.forEach(function (q) { bolts.push({ pts: [[wx, wy], q], t: 0, c: "#BFF6FF", w: 6, life: 0.32 }); bolts.push({ pts: [[wx, wy], q], t: 0, c: "#FFFFFF", w: 2, life: 0.32 }); burst(q[0], q[1], "#BFF6FF", 8, 40, 0.4); });
        if (mine) { sfx.whip(); shake = Math.max(shake, 0.15); }
        break;
      }
      case "botdrop":
        ev.pts.forEach(function (q) { parts.push({ x: q[0], y: q[1], r0: 4, r1: 26, t: 0, life: 0.45, c: "#FFE58A", n: 6 }); });
        burst(ev.x, ev.y, "#FFE58A", 8, 36, 0.4);
        if (S.view && findEnt(S.view, S.myId) && Math.hypot(ev.x - findEnt(S.view, S.myId).x, ev.y - findEnt(S.view, S.myId).y) < 8 * T) { sfx.pop(); fx.push({ x: ev.x, y: ev.y - 36, text: "Rơi chữ " + ev.pts.map(function (q) { return q[2].toUpperCase(); }).join(" "), c: "#FFE58A", size: 20, t: 0 }); }
        break;
      case "bossstun":
        rings.push({ x: ev.x, y: ev.y, r0: 40, r1: 110, t: 0, life: 0.45, c: "#FFE86A", w: 6 });
        if (ev.t >= 2) { sfx.stun(); toast("Boss bị tê liệt " + ev.t + " giây!", 1400); }
        break;
      case "nova": rings.push({ x: ev.x, y: ev.y, r0: 20, r1: ev.r, t: 0, life: 0.5, c: "#FFF3A8", w: 12 }); if (mine) sfx.boom(); break;
      case "kill": burst(ev.x, ev.y, ev.color || "#FFFFFF", 14, 60, 0.6); if (ev.by === S.myId) { sfx.kill(); fx.push({ x: ev.x, y: ev.y - 30, text: "Hạ bot!", c: "#86E3A4", size: 22, t: 0 }); } break;
      case "fall": if (mine) { sfx.fall(); popup('<div class="w">Á!</div><div class="p">Rơi xuống vực</div>', true); } break;
      case "respawn": if (mine) toast("Rơi xuống vực: về chỗ xuất phát, mất nửa điểm", 2200); break;
      case "whirl": if (mine) { sfx.whoosh(); toast("Lốc xoáy!"); } break;
      case "zapme": bolts.push({ pts: [[ev.x, ev.y - 260], [ev.x, ev.y]], t: 0 }); if (mine) sfx.zap(); break;
      case "bossdrop": if (S.view && myBoss(S.view) && myBoss(S.view).id === ev.id) { toast("Boss nhả chữ! Nhặt đủ chữ để đánh boss", 2200); } break;
      case "bletter": parts.push({ x: ev.x, y: ev.y, r0: 16, r1: 34, t: 0, life: 0.45, c: "#FFFFFF" }); if (mine) sfx.ok(); break;
      case "bossword": if (mine) { sfx.word(); popup('<div class="w">' + esc(ev.word) + '</div><div class="p">Tấn công boss!</div>'); setTimeout(function () { speak(ev.word); }, 150); maiCa("dung", ev.word); } break;
      case "bosshit": sfx.bosshit(); shake = 0.4; burst(ev.x, ev.y, "#FFFFFF", 16, 90, 0.6); rings.push({ x: ev.x, y: ev.y, r0: 30, r1: 140, t: 0, life: 0.5, c: "#FFF6C8", w: 10 }); break;
      case "bossdown":
        sfx.bossdown(); shake = 0.7;
        for (var b = 0; b < 4; b++) burst(ev.x, ev.y, EL[ev.el].c, 16, 80 + b * 40, 0.8 + b * 0.2);
        rings.push({ x: ev.x, y: ev.y, r0: 40, r1: 260, t: 0, life: 0.8, c: EL[ev.el].c2, w: 14 });
        popup('<div class="w">Boss ' + esc(EL[ev.el].vi) + '</div><div class="p">đã bị hạ!' + (ev.by === S.myId ? " +" + CFG.BOSS.reward : "") + "</div>");
        maiCa("thang", "");
        break;
      case "bossatk": break;
      case "bosshitme": if (mine) { shake = 0.5; } burst(ev.x, ev.y, EL[ev.el] ? EL[ev.el].c : "#FFF", 10, 40); break;
      case "boom": rings.push({ x: ev.x, y: ev.y, r0: 10, r1: ev.r, t: 0, life: 0.35, c: EL[ev.el] ? EL[ev.el].c : "#FFF", w: 10 }); burst(ev.x, ev.y, EL[ev.el] ? EL[ev.el].c2 : "#FFF", 10, ev.r * 0.8, 0.4); var meB = S.view && findEnt(S.view, S.myId); if (meB && Math.hypot(meB.x - ev.x, meB.y - ev.y) < 600) sfx.boom(); break;
      case "wave": sfx.wave(); popup('<div class="w">Boss!</div><div class="p">Đợt ' + ev.wave + ": " + ev.n + " boss xuất hiện</div>", true); maiCa("canh_bao", ""); break;
      case "waveclear": toast("Hạ xong đợt boss " + ev.wave + "! Đợt sau đến sau 5 phút", 2600); break;
      case "map": hudKey = ""; miniKey = ""; chunkCache = {}; chunkOrder = []; camInit = true; toast("Sang bản đồ mới: " + Maps.THEMES[ev.theme].vi, 2400); break;
    }
  }

  // ---------- Kết thúc: qua màn, thua, hết lượt Marathon ----------
  var STAR = '<svg class="px" viewBox="0 0 11 11" aria-hidden="true"><path d="M5 0h1v2H5zM4 2h3v2H4zM0 4h11v1H0zM1 5h9v1H1zM2 6h7v1H2zM2 7h3v1H2zM6 7h3v1H6zM1 8h3v2H1zM7 8h3v2H7z"/></svg>';
  function saveLevel(r, level) {
    var old = store.rec.lv[level];
    var better = !old || r.score > old.score;
    if (better) store.rec.lv[level] = { score: r.score, words: r.words, time: r.time };
    save(); return better;
  }
  function saveMarathon(r, quiet) {
    if (!r) return false;
    // Marathon kết thúc khi điểm về 0 nên kỷ lục là điểm cao nhất đạt được trong ván
    var pk = r.peak || r.score, old = store.rec.mar, better = !old || pk > old.score || (pk === old.score && r.time > old.time);
    if (better) store.rec.mar = { score: pk, words: r.words, time: r.time, waves: r.wave };
    save(); return better;
  }
  function breakdown(r) {
    var st = r.st || {}, rows = [
      ["Ghép từ", "+" + (st.word || 0)], ["Ô cộng, ô nhân, rương", "+" + (st.pad || 0)], ["Hạ boss", "+" + (st.boss || 0)],
      ["Đụng bạn chơi", "−" + (st.lostPlayer || 0)], ["Đụng bot", "−" + (st.lostBot || 0)], ["Chướng ngại", "−" + (st.lostObs || 0)],
      ["Bẫy", "−" + (st.lostTrap || 0)], ["Đòn boss", "−" + (st.lostBoss || 0)], ["Đẩy lùi", "−" + (st.push || 0)],
      ["Bot đã hạ", st.bots || 0], ["Boss đã hạ", st.bosses || 0], ["Thời gian", mmss(r.time || 0)]
    ];
    if (S.marathon) rows.push(["Đợt boss đã vượt", r.wave || 0], ["Điểm cao nhất", r.peak || r.score]);
    return '<table class="bd">' + rows.map(function (x) { return "<tr><td>" + x[0] + "</td><td>" + x[1] + "</td></tr>"; }).join("") + '<tr class="tot"><td>' + (S.marathon ? "Điểm cuối" : "Tổng điểm") + "</td><td>" + r.score + "</td></tr></table>";
  }
  // ---------- Thử thách nối từ cuối màn: nối đúng hết mới sang màn sau ----------
  function matchWords(me, level) {
    var want = level <= 2 ? 4 : level <= 5 ? 5 : 6, list = [], seen = {};
    (me && me.done ? me.done.slice().reverse() : []).forEach(function (d) { if (!seen[d.word] && World.WORDS[d.word]) { seen[d.word] = 1; list.push(d.word); } });
    list = list.slice(0, want);
    // bé ghép chưa đủ từ khác nhau thì lấy thêm từ cùng chủ đề
    var extra = World.topicById(S.topic).words.map(function (w) { return w[0]; }).filter(function (w) { return World.WORDS[w] && !seen[w]; });
    for (var i = extra.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = extra[i]; extra[i] = extra[j]; extra[j] = t; }
    while (list.length < want && extra.length) list.push(extra.pop());
    // tránh hai từ cùng nghĩa hoặc cùng hình trong một lượt
    var vis = {}, out = [];
    list.forEach(function (w) { var W = World.WORDS[w], k1 = "v" + W.vi, k2 = "p" + W.pic; if (vis[k1] || vis[k2]) return; vis[k1] = vis[k2] = 1; out.push(w); });
    return out;
  }
  var MT = null;
  function startMatch(words, done) {
    var en = $("match-en"), vi = $("match-vi");
    MT = { words: words, sel: null, left: words.length, miss: 0, done: done, pairs: [] };
    en.innerHTML = ""; vi.innerHTML = ""; $("match-lines").innerHTML = "";
    $("match-msg").textContent = "Chạm một từ, rồi chạm hình đúng nghĩa";
    function mk(side, w) {
      var b = document.createElement("button"), W = World.WORDS[w];
      b.className = "m-it " + side; b.setAttribute("data-w", w);
      if (side === "en") b.textContent = w; else b.innerHTML = '<span class="pic">' + esc(W.pic) + '</span><span class="vi">' + esc(W.vi) + "</span>";
      b.onclick = function () { pickMatch(b, side, w); };
      return b;
    }
    words.forEach(function (w) { en.appendChild(mk("en", w)); });
    var sh = words.slice(); for (var i = sh.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = sh[i]; sh[i] = sh[j]; sh[j] = t; }
    if (sh.length > 1 && sh.every(function (w, k) { return w === words[k]; })) sh.push(sh.shift()); // không để thứ tự hai cột trùng nhau
    sh.forEach(function (w) { vi.appendChild(mk("vi", w)); });
    overlay("scr-match", true);
  }
  function pickMatch(b, side, w) {
    if (!MT || b.classList.contains("ok")) return;
    if (side === "en") speak(w);
    if (!MT.sel || MT.sel.side === side) {
      if (MT.sel) MT.sel.el.classList.remove("sel");
      MT.sel = { el: b, side: side, w: w }; b.classList.add("sel");
      return;
    }
    var a = MT.sel; MT.sel = null; a.el.classList.remove("sel");
    if (a.w === w) {
      a.el.classList.add("ok"); b.classList.add("ok"); sfx.ok();
      MT.pairs.push([side === "en" ? b : a.el, side === "en" ? a.el : b]); drawMatchLines();
      MT.left -= 1;
      if (MT.left <= 0) {
        sfx.word(); maiCa("dung", "");
        $("match-msg").textContent = MT.miss ? "Đúng hết rồi! Sang màn sau nào" : "Tuyệt vời! Nối đúng hết ngay lần đầu";
        var cb = MT.done; MT = null;
        setTimeout(function () { overlay("scr-match", false); cb(); }, 1100);
      } else $("match-msg").textContent = "Đúng rồi! Còn " + MT.left + " cặp";
    } else {
      MT.miss += 1; sfx.wrong(); maiCa("sai", "");
      [a.el, b].forEach(function (el) { el.classList.remove("bad"); void el.offsetWidth; el.classList.add("bad"); setTimeout(function () { el.classList.remove("bad"); }, 400); });
      $("match-msg").textContent = "Chưa đúng, thử lại nhé!";
    }
  }
  function drawMatchLines() {
    if (!MT) return;
    var box = $("match-box").getBoundingClientRect(), svg = $("match-lines"), h = "";
    MT.pairs.forEach(function (p) {
      var A = p[0].getBoundingClientRect(), B = p[1].getBoundingClientRect();
      h += '<line x1="' + (A.right - box.left) + '" y1="' + (A.top + A.height / 2 - box.top) + '" x2="' + (B.left - box.left) + '" y2="' + (B.top + B.height / 2 - box.top) + '"/>';
    });
    svg.innerHTML = h;
  }
  window.addEventListener("resize", drawMatchLines);

  function showEnd(kind, res, winnerId, level, why, passed) {
    S.endShown = true;
    if (kind === "clear" && !passed) {
      var me0 = null; for (var q = 0; q < res.length; q++) if (res[q].id === S.myId) me0 = res[q];
      var mw = matchWords(me0, level);
      if (mw.length >= 2) {
        sfx.clear(); toast("Qua màn! Giờ là thử thách nối từ", 1600);
        setTimeout(function () { startMatch(mw, function () { showEnd(kind, res, winnerId, level, why, true); }); }, 900);
        return;
      }
    }
    var me = null, i;
    for (i = 0; i < res.length; i++) if (res[i].id === S.myId) me = res[i];
    var won = kind === "clear" && (winnerId === S.myId || S.mode === "single");
    var stars = 0, newRec = false;
    if (kind === "clear") {
      if (won && !passed) sfx.clear();
      maiCa(won ? "thang" : "thua");
      stars = me ? (me.hits === 0 ? 3 : me.hits <= 2 ? 2 : 1) : 0;
      if (S.mode !== "single" && !won) stars = 0;
      if (S.mode === "single" && me) { store.unlocked[S.topic] = Math.max(store.unlocked[S.topic] || 1, Math.min(MAXLV, level + 1)); newRec = saveLevel(me, level); }
    } else {
      maiCa("thua");
      if (kind === "over" && me) newRec = saveMarathon(me);
    }
    var sh = ""; if (kind === "clear") for (i = 0; i < 3; i++) sh += STAR.replace('class="px"', 'class="px' + (i < stars ? " on" : "") + '"');
    $("clear-stars").innerHTML = sh;
    var winner = null; for (i = 0; i < res.length; i++) if (res[i].id === winnerId) winner = res[i];
    var title;
    if (kind === "clear") title = S.mode === "single" ? "Level " + level + " clear!" : won ? "You win level " + level + "!" : (winner ? winner.name : "Someone") + " wins level " + level + "!";
    else if (kind === "fail") title = why === "fall" ? "Rơi xuống vực rồi!" : "Thua màn " + level;
    else title = why === "fall" ? "Marathon: rơi xuống vực!" : "Marathon: hết điểm!";
    $("clear-title").textContent = title;
    $("clear-pts").textContent = me ? (kind === "over" ? me.peak || me.score : me.score) : "–";
    $("clear-pts-lbl").textContent = kind === "over" ? "Best points" : "Points";
    $("clear-words").textContent = me ? me.words : "–";
    var best = kind === "over" ? store.rec.mar : store.rec.lv[level];
    $("clear-rec").innerHTML = newRec ? '<b class="new">Kỷ lục mới!</b>' : best ? "Kỷ lục: " + best.score + " điểm" : "";
    var chips = "";
    if (S.mode === "single" && me) {
      me.done.slice(-12).forEach(function (d) { chips += "<span>" + esc(d.word) + " +" + d.pts + "</span>"; });
      $("clear-bd").innerHTML = breakdown(me);
    } else {
      res.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (r) { chips += '<span class="' + (r.id === winnerId ? "win" : "") + '">' + esc(r.id === S.myId ? "You" : r.name) + " · " + r.score + " pts · " + r.words + " words</span>"; });
      $("clear-bd").innerHTML = me ? breakdown(me) : "";
    }
    $("clear-list").innerHTML = chips;
    var canNext = S.mode === "single" || S.mode === "host";
    var again = kind !== "clear" || level >= MAXLV;
    $("btn-next").textContent = kind === "over" ? "Chơi lại Marathon" : again ? "Chơi lại" : "Next level";
    $("btn-next").setAttribute("data-again", again ? "1" : "0");
    $("btn-next").classList.toggle("hidden", !canNext);
    $("clear-wait").classList.toggle("hidden", canNext);
    overlay("scr-pause", false);
    setTimeout(function () { overlay("scr-clear", true); }, kind === "clear" ? 600 : 900);
  }

  // ---------- Chế độ thử (?debug) ----------
  function dbgMe() { return S.world && S.world.get(S.myId); }
  document.querySelectorAll("#dbg [data-d]").forEach(function (b) {
    b.onclick = function () {
      var w = S.world, me = dbgMe(); if (!w || !me) return;
      switch (b.getAttribute("data-d")) {
        case "pts": w.gain(me, 50, "pad"); break;
        case "pts10": w.gain(me, 10, "pad"); break;
        case "word": me.prog = me.word.length - 1; me.words += 0; w.completeWord(me); break;
        case "boss": if (w.bosses[0]) w.bossDamage(w.bosses[0], me); break;
        case "speed": S.ts = S.ts === 1 ? 10 : 1; b.textContent = "Tua ×" + (S.ts === 1 ? 10 : 1); break;
        case "wave": if (w.mar) w.mar.next = w.mar.t; break;
        case "hit": me.inv = 0; w.lose(me, Math.ceil(me.score * 0.3), "bot", true); break;
        case "tp": var b2 = w.bosses[0]; if (b2) { me.x = b2.lx + 4 * T; me.y = b2.ly; } break;
      }
    };
  });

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
        acc += dt * S.ts;
        var guard = 0;
        while (acc >= 1 / 60 && guard++ < 700) { w.step(1 / 60); acc -= 1 / 60; }
      }
      var evs = w.drain();
      evs.forEach(onEvent);
      if (S.mode === "host") {
        Net.out = Net.out.concat(evs);
        snapT -= dt;
        if (snapT <= 0) { snapT = 1 / 15; broadcast({ t: "s", s: w.snapshot(), ev: Net.out }); Net.out = []; }
      }
      S.view = w;
      if (w.phase !== "play" && !S.endShown) {
        var res = w.results();
        if (S.mode === "host") broadcast({ t: "end", kind: w.phase, res: res, win: w.winner, lv: w.level, why: w.why });
        showEnd(w.phase, res, w.winner, w.level, w.why);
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

  // Máy khách: bản đồ dựng lại từ hạt giống; làm mượt vị trí giữa các ảnh chụp từ máy chủ
  var cmap = null, cmapKey = "";
  function clientMap(snap) {
    var key = snap.seed + ":" + snap.level + ":" + snap.mapIx;
    if (cmap && cmapKey === key) return cmap;
    var lv = CFG.LEVELS[snap.level - 1];
    cmap = Maps.make(lv.theme, snap.seed, snap.level - 1, lv.bosses); cmapKey = key;
    chunkCache = {}; chunkOrder = []; miniKey = "";
    return cmap;
  }
  function smoothView(snap, dt) {
    var keep = {};
    snap.ents.forEach(function (e) {
      var d = S.disp[e.id];
      if (!d) d = S.disp[e.id] = { x: e.x, y: e.y };
      var k = Math.min(1, dt * (e.id === S.myId ? 16 : 11));
      if (Math.hypot(e.x - d.x, e.y - d.y) > 300) { d.x = e.x; d.y = e.y; }
      d.x += (e.x - d.x) * k; d.y += (e.y - d.y) * k;
      keep[e.id] = 1;
    });
    for (var id in S.disp) if (!keep[id]) delete S.disp[id];
    S.ct = (S.ct || snap.t) + dt; if (Math.abs(S.ct - snap.t) > 0.3) S.ct = snap.t;
    return {
      map: clientMap(snap), level: snap.level, goals: snap.goals, letters: snap.letters, pads: snap.pads, bosses: snap.bosses, proj: snap.proj, zones: snap.zones,
      t: S.ct, mar: snap.mar, mapIx: snap.mapIx,
      ents: snap.ents.map(function (e) { var d = S.disp[e.id]; var o = {}; for (var k2 in e) o[k2] = e[k2]; o.x = d.x; o.y = d.y; return o; })
    };
  }

  // ---------- Chơi nhiều máy (PeerJS) ----------
  var Net = { peer: null, conns: {}, conn: null, code: "", lobby: [], nextPid: 2, out: [], role: null };
  var CODE_CH = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  function makeCode() { var s = ""; for (var i = 0; i < 4; i++) s += CODE_CH.charAt(Math.floor(Math.random() * CODE_CH.length)); return s; }
  function peerId(code) { return "wordarena-v2-" + code.toLowerCase(); }
  function status(text, err) { var s = $("lobby-status"); s.textContent = text || ""; s.classList.toggle("err", !!err); }

  function leaveNet() {
    try { for (var id in Net.conns) Net.conns[id].close(); if (Net.conn) Net.conn.close(); if (Net.peer) Net.peer.destroy(); } catch (e) { }
    Net.peer = null; Net.conns = {}; Net.conn = null; Net.lobby = []; Net.out = []; Net.role = null; Net.nextPid = 2;
  }
  function broadcast(msg) { for (var id in Net.conns) { var c = Net.conns[id]; if (c.open) try { c.send(msg); } catch (e) { } } }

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
    players.forEach(function (p, i) { h += '<div class="player' + (p.id === S.myId ? " me" : "") + '"><img alt="" src="' + spriteURL(p.color) + '">' + esc(p.name) + "<em>" + (i === 0 ? "host" : "joined") + (p.id === S.myId ? " · you" : "") + "</em></div>"; });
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
    S.mode = "host"; S.marathon = false; S.level = level; S.topic = store.topic; S.myId = 1;
    Net.lobby[0].name = myName();
    S.world = new World({ mode: "level", topic: S.topic, level: level, humans: Net.lobby, bots: $("chk-bots").checked ? null : 0 });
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
      S.mode = "client"; S.marathon = false; S.world = null; S.snap = null; S.level = d.level; S.topic = d.topic;
      enterGame();
    } else if (d.t === "s") {
      if (S.mode !== "client") return;
      S.snap = World.decode(d.s); S.level = S.snap.level;
      (d.ev || []).forEach(onEvent);
    } else if (d.t === "end") {
      if (S.mode === "client" && !S.endShown) showEnd(d.kind, d.res, d.win, d.lv, d.why);
    }
  }
})();
