// Word Arena 2.0 – bảng cấu hình. Mọi con số của luật chơi nằm ở đây để chỉnh độ khó mà không phải sửa logic.
// Đơn vị: "ô" = một ô bản đồ (T điểm ảnh); thời gian tính bằng giây.
(function () {
  "use strict";
  var CFG = {
    VERSION: "2.0",
    T: 48,            // cỡ một ô (px)
    N: 90,            // bản đồ N×N ô
    R: 20,            // bán kính người chơi và bot (px)
    HUMAN_SPEED: 250, // px/giây

    // ---------- 8 màn ----------
    // words: số từ cần thu; floor: điểm sàn; bot: điểm khởi đầu của bot [thấp, cao]; bots: số bot;
    // chasers: số bot đuổi bé cùng lúc tối đa (màn 1 ít để bé làm quen); botSpeed: tốc độ bot so với người chơi; bosses: hệ của boss; bossHp: số đòn để hạ mỗi boss; bossRange: tầm đòn (ô);
    // movers: số chướng ngại di động; gaps: số đoạn mép không có hàng rào.
    LEVELS: [
      { theme: "meadow",  words: 4, floor: 50,  bot: [10, 40],  bots: 8, chasers: 2, botSpeed: 0.50, bosses: [],              bossHp: 0, bossRange: 4, movers: 2, gaps: 2 },
      { theme: "forest",  words: 5, floor: 60,  bot: [15, 50],  bots: 9, chasers: 3, botSpeed: 0.54, bosses: ["wind"],        bossHp: 3, bossRange: 4, movers: 3, gaps: 3 },
      { theme: "desert",  words: 5, floor: 75,  bot: [20, 60],  bots: 10, chasers: 3, botSpeed: 0.58, bosses: ["sand"],        bossHp: 3, bossRange: 5, movers: 4, gaps: 3 },
      { theme: "swamp",   words: 6, floor: 90,  bot: [25, 70],  bots: 11, chasers: 4, botSpeed: 0.63, bosses: ["mud"],         bossHp: 4, bossRange: 5, movers: 4, gaps: 3 },
      { theme: "islands", words: 6, floor: 105, bot: [30, 80],  bots: 12, chasers: 4, botSpeed: 0.67, bosses: ["water"],       bossHp: 4, bossRange: 6, movers: 5, gaps: 0 },
      { theme: "ice",     words: 7, floor: 120, bot: [40, 90],  bots: 13, chasers: 5, botSpeed: 0.71, bosses: ["ice"],         bossHp: 5, bossRange: 6, movers: 6, gaps: 4 },
      { theme: "maze",    words: 7, floor: 140, bot: [50, 100], bots: 14, chasers: 5, botSpeed: 0.76, bosses: ["thunder"],     bossHp: 5, bossRange: 7, movers: 7, gaps: 4 },
      { theme: "volcano", words: 8, floor: 160, bot: [60, 120], bots: 16, chasers: 5, botSpeed: 0.80, bosses: ["fire", "ice"], bossHp: 5, bossRange: 8, movers: 8, gaps: 5 }
    ],

    // ---------- Độ dài từ theo màn [ngắn nhất, dài nhất]: khó dần ----------
    WORD_LEN: [[3, 5], [4, 6], [4, 6], [5, 7], [5, 8], [6, 9], [6, 10], [7, 12]],
    WORD_MIN_POOL: 8, // mỗi màn có ít nhất 8 từ để chọn

    // ---------- Điểm ghép từ: cộng theo vị trí chữ ----------
    // chữ 1: +1, chữ 2: +3, chữ 3: +4, từ chữ 4 trở đi mỗi chữ hơn chữ trước 1 điểm (cat = 8, frog = 13, apple = 19)
    letterPts: function (i) { return i === 0 ? 1 : i === 1 ? 3 : i + 2; },

    // ---------- Trừ điểm ----------
    HIT: {
      player: 0.5,    // va chạm người chơi khác: điểm cả hai chia đôi, lẻ thì làm tròn lên
      botBig: 0.30,   // bot nhiều điểm hơn
      botSmall: 0.10, // bot ít điểm hơn hoặc bằng
      obstacle: 0.15, // chướng ngại (cố định có gai hoặc di động)
      bolt: 0.15,     // bẫy sấm sét
      boss: 0.20,     // trúng đòn boss
      mud: 5,         // bẫy bùn (điểm)
      spike: 10,      // bẫy gai (điểm)
      inv: 1.5        // bất tử sau khi bị trừ (giây)
    },

    // ---------- Sức mạnh theo phần điểm vượt điểm sàn ----------
    // Bị mất điểm do va chạm, bẫy, boss thì rơi về bậc đẩy lùi (1); mỗi lần được cộng điểm sau đó lên lại tối đa 1 bậc.
    POWERS: [
      { over: 0,   name: "",               vi: "" },
      { over: 5,   name: "Push",           vi: "Đẩy lùi",       push: { range: 2, dist: 5, cost: 5, recharge: 8 } },
      { over: 14,  name: "Rocket",         vi: "Tên lửa",       guns: 1, range: 2, every: 0.8 },
      { over: 21,  name: "Twin rockets",   vi: "2 tên lửa",     guns: 2, range: 4, every: 0.6 },
      { over: 29,  name: "Triple rockets", vi: "3 tên lửa",     guns: 3, range: 5, every: 0.5 },
      { over: 38,  name: "Quad rockets",   vi: "4 tên lửa",     guns: 4, range: 6, every: 0.4 },
      { over: 50,  name: "Thunder ring",   vi: "Vòng sét",      aura: { r: 2, dmg: 15, every: 0.5 } },
      // các mốc đề xuất thêm
      { over: 65,  name: "Star shield",    vi: "Khiên sao",     aura: { r: 2, dmg: 15, every: 0.5 }, shield: 10 },
      { over: 80,  name: "Chain lightning", vi: "Sét lan",      aura: { r: 3, dmg: 15, every: 0.5 }, shield: 10, chain: { n: 3, r: 6, dmg: 15, every: 0.7 } },
      { over: 100, name: "Comet wings",    vi: "Cánh sao chổi", aura: { r: 3.5, dmg: 20, every: 0.5 }, shield: 8, chain: { n: 4, r: 7, dmg: 20, every: 0.6 }, speed: 1.2 },
      { over: 130, name: "Star storm",     vi: "Bão sao",       aura: { r: 3.5, dmg: 20, every: 0.5 }, shield: 6, chain: { n: 5, r: 8, dmg: 20, every: 0.5 }, speed: 1.25, nova: { r: 5, dmg: 40, every: 4 } },
      // vũ khí cuối: roi sét quất mọi bot trong tầm 4 ô; bot ≤ 60 điểm gục ngay, bot khỏe hơn trúng 2 lần mới gục;
      // boss không bị trừ máu mà bị đẩy lùi 3 ô và tê liệt 1,5 giây
      { over: 160, name: "Lightning whip", vi: "Roi sét",       aura: { r: 3.5, dmg: 20, every: 0.5 }, shield: 6, chain: { n: 5, r: 8, dmg: 20, every: 0.5 }, speed: 1.25, nova: { r: 5, dmg: 40, every: 4 },
        whip: { r: 4, kill: 60, every: 1.4, bossPush: 3, bossStun: 1.5 } }
    ],
    BULLET: { dmg: 20, speed: 13, cone: 0.75 }, // mỗi viên trừ 20 điểm của bot; tốc độ (ô/giây); súng tự bắn khi có bot trong góc ±0,75 rad phía trước

    // ---------- Ô hiệu ứng (nhặt xong thì 10 giây sau mọc lại chỗ khác) ----------
    PADS: { speed: 6, slow: 5, knock: 4, confuse: 4, p5: 18, p10: 10, x2: 4, x3: 3, chest: 4, magnet: 4, warp: 3 },
    // Nam châm: trong 10 giây hút chữ bé đang cần và chữ boss nhả ra, tầm 8 ô, chữ bay 7 ô/giây (đủ chậm để bé nhìn thấy chữ bay về)
    MAGNET: { time: 10, r: 8, speed: 7 },
    // Dịch chuyển: tới cạnh chữ bé đang cần, ưu tiên chữ cách xa hơn 3 ô; bất tử 1 giây sau khi đến
    WARP: { min: 3, inv: 1 },
    PAD_RESPAWN: 8,
    PAD_RESPAWN_MULT: 25, // ô ×2, ×3 nhân cả số điểm đang có nên mọc lại chậm hơn
    MULT_CAP: 100,        // mỗi lần ô ×2, ×3 cộng thêm tối đa 100 điểm (0 = không giới hạn), để điểm không tăng theo cấp số nhân
    EDGE_OPEN: 0.2,       // mép vực: chỉ chừa khoảng 20% không rào (rơi xuống được), còn lại dựng hàng rào
    PAD_SAFE: 3,          // ô bất lợi (chậm, hất văng, rối loạn) đặt cách vực ít nhất 3 ô
    ICE_GRIP: 3,          // độ bám trên băng (càng nhỏ càng trơn)
    EFFECT: { speed: [1.5, 4], slow: [0.5, 3], knock: 3, confuse: 3, freeze: 1, stun: 1, blind: 3, mudSlow: [0.5, 3] },
    CHEST: { points: 0.45, buff: 0.30, gun: 0.20, ultimate: 0.05, pts: [10, 30], ultimateTime: 15, shieldTime: 5 },

    // ---------- Bot ----------
    BOT: { chase: 12, maxChasers: 5, // trần chung; mỗi màn còn giới hạn riêng (LEVELS[].chasers)
           perMinute: 5, cap: 2, respawn: 6, knock: 3, spawnFar: 10, drift: 0.7, roam: 6,
           dropCool: 1.2, dropNeed: 0.6, dropTtl: 25 },
    // dropCool: bot làm rơi chữ tối đa 1 lần mỗi 1,2 giây (trừ lúc bị hạ); dropNeed: khi bot không còn chữ đã nhặt,
    // 60% chữ rơi ra là chữ bé đang cần; dropTtl: chữ rơi tự biến mất sau 25 giây
    // spawnFar: bot mới xuất hiện cách bé ít nhất 10 ô (ngoài màn hình); drift: tỉ lệ lần đi lang thang mà bot chọn hướng về phía bé;
    // roam: khi đã cách bé dưới 6 ô thì bot đi lang thang tự do quanh đó

    // ---------- Boss ----------
    BOSS: { every: 6, warn: 1, drop: 20, zone: 15, speed: 1.6, r: 56, reward: 20, nextWord: 3, stun: 3 }, // stun: boss trúng đòn chữ thì tê liệt 3 giây

    // ---------- Bẫy ----------
    TRAP: { boltCycle: 5, boltWarn: 1, boltR: 1.3, spikeCycle: 3, windCool: 2, mudCool: 3 },

    // ---------- Marathon ----------
    MARATHON: { floor: 50, wordsPerMap: 10, firstWave: 300, gap: 300, waveSizes: [1, 2, 3, 4], bots: 12 }
  };
  window.CFG = CFG;
})();
