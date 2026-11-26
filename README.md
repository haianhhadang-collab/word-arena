# Word Arena 2 – English for Kids

Game đấu trường cho trẻ học tiếng Anh: bé điều khiển một nhân vật tròn chạy quanh sân, **nhặt chữ cái để ghép thành từ tiếng Anh**. Ghép xong một từ thì máy **đọc to từ đó** và bé được điểm.

## Bản 2.0 (bản hiện tại)
Bản 1.0 vẫn được giữ: tag `v1.0` và bản phát hành v1.0 trên GitHub (kèm APK), bản web cũ ở `www/v1/` (trên GitHub Pages: `…/word-arena/v1/`).
Mọi con số của luật chơi nằm trong `www/config.js`; sửa ở đó để chỉnh độ khó.

## Luật chơi
- Mỗi lúc bé có một **từ mục tiêu** (có hình và nghĩa tiếng Việt). Nhặt đúng chữ kế tiếp thì ô chữ sáng lên; chữ sai không bị nhặt.
- **Điểm của từ cộng theo vị trí chữ**: chữ 1 +1, chữ 2 +3, chữ 3 +4, từ chữ 4 mỗi chữ hơn chữ trước 1 điểm (cat = 8, frog = 13, apple = 19).
- **Qua màn cần đủ cả ba**: đủ số từ, đủ **điểm sàn**, và (từ màn 2) **hạ hết boss**.
- **Chế độ điểm thưởng**: phần điểm vượt điểm sàn mở sức mạnh, tự dùng khi có bot ở gần:

  | Vượt sàn | Sức mạnh |
  |---|---|
  | 5 | Đẩy lùi bot trong 2 ô, hất văng 5 ô (đẩy xong −5 điểm, 8 giây sau dùng lại) |
  | 14 | 1 tên lửa bắn thẳng phía trước, tầm 2 ô |
  | 21 | 2 tên lửa, tầm 4 ô, nhanh hơn |
  | 29 | 3 tên lửa, tầm 5 ô |
  | 38 | 4 tên lửa, tầm 6 ô |
  | 50 | Vòng sét quanh nhân vật (bán kính 2 ô) |
  | 65 | + Khiên sao chặn 1 đòn (hồi sau 10 giây) |
  | 80 | + Sét lan sang 3 bot trong 6 ô |
  | 100 | + Cánh sao chổi: nhanh hơn 20%, vòng sét to hơn |
  | 130 | + Bão sao: cứ 4 giây nổ sao trong 5 ô |

  Mỗi viên đạn trừ 20 điểm của bot; bot về 0 điểm thì bị hạ, 8 giây sau xuất hiện lại chỗ xa. Bị trừ điểm do va chạm, bẫy, boss thì sức mạnh về bậc đẩy lùi; mỗi lần được cộng điểm sau đó lên lại tối đa 1 bậc.
- **Trừ điểm**: đụng người chơi khác thì điểm cả hai chia đôi (lẻ làm tròn lên); đụng bot nhiều điểm hơn −30%, bot ít điểm hơn −10% (bot văng ra); đụng chướng ngại −15%; sấm sét −15% và đứng yên 1 giây; gai −10; bùn −5 lúc bước vào và chậm lại; trúng đòn boss −20%. Sau mỗi lần bị trừ được bất tử 1,5 giây.
- **Ô hiệu ứng**: tăng tốc, chậm lại, hất văng, rối loạn (đảo hướng), +5, +10, ×2, ×3 (nhân điểm đang có, mỗi lần cộng thêm tối đa 100), rương báu (điểm, siêu tốc, khiên sao, tên lửa, hoặc hiếm khi là sức mạnh tối thượng 15 giây).
- **Bot** đuổi bé khi ở gần (trong 12 ô, tối đa 5 con một lúc), tốc độ từ 50% (màn 1) đến 80% (màn 8) tốc độ của bé; bot cũng nhặt chữ, nhặt ô điểm và cứ mỗi phút +5 điểm.
- **Bản đồ 90×90 ô**, mỗi màn một bản đồ riêng. Có đoạn mép và hố không rào: tự đi xuống là thua màn (bị hất văng hay đang rối loạn thì mép vực giữ lại).

| Màn | Bản đồ | Từ | Điểm sàn | Bot | Boss |
|---|---|---|---|---|---|
| 1 | Đồng cỏ | 4 | 50 | 4 con, 10–40 điểm, 50% | – |
| 2 | Rừng lộng gió | 5 | 60 | 5 con, 15–50, 54% | Gió (3 đòn) |
| 3 | Sa mạc | 5 | 75 | 5 con, 20–60, 58% | Cát (3) |
| 4 | Đầm lầy | 6 | 90 | 6 con, 25–70, 63% | Bùn (4) |
| 5 | Quần đảo | 6 | 105 | 6 con, 30–80, 67% | Nước (4) |
| 6 | Vùng băng | 7 | 120 | 7 con, 40–90, 71% | Băng (5) |
| 7 | Mê cung mây giông | 7 | 140 | 7 con, 50–100, 76% | Sấm sét (5) |
| 8 | Núi lửa và sông băng (2 vùng màu) | 8 | 160 | 8 con, 60–120, 80% | Hỏa + Băng (5 mỗi con) |

- **Boss**: ở trong vùng của mình (vòng nét đứt), cứ 6 giây tung một đòn, vùng trúng đòn được tô cảnh báo 1 giây trước; đòn bay thẳng bị khối đá, cây chặn lại nên bé nấp sau chúng. Cứ 20 giây boss nhả các chữ của một từ: bé nhặt đủ chữ (thứ tự nào cũng được) thì phóng một đòn vào boss. Súng và sét không làm boss mất máu. Hạ boss được +20 điểm.
- **Marathon**: không giới hạn từ và điểm, bắt đầu với 10 điểm vốn; hết lượt khi điểm về 0, rơi xuống vực hoặc thoát game. Cứ 10 từ sang bản đồ kế tiếp. Boss đến khi trụ được 5 phút, đợt sau đến 5 phút sau khi đợt trước bị hạ; mỗi đợt 1, 2, 3 rồi 4 boss. Kỷ lục là điểm cao nhất đạt được trong ván.
- **Bảng điểm và kỷ lục**: hết ván hiện bảng tính điểm (điểm ghép từ, ô cộng/nhân, hạ boss, điểm bị trừ theo từng loại, số bot và boss đã hạ, thời gian). Kỷ lục lưu trên máy, tách riêng từng màn và Marathon (nút *Kỷ lục* ở màn chính).
- 22 chủ đề từ vựng (sửa hoặc thêm ở `www/words.js`); mỗi chủ đề lưu màn cao nhất đã mở.

## Chế độ
- **Single player**: bé chơi với bot.
- **Marathon**: chơi một mình lấy kỷ lục.
- **Multiplayer**: 2–6 người, mỗi người một thiết bị (điện thoại, máy tính bảng, máy tính đều được, APK và web chơi chung được).
  Một máy bấm *Create a room* → hiện mã 4 ký tự; các máy khác bấm *Multiplayer*, gõ mã, *Join*. Chủ phòng bấm *Start game*. Ai đạt đủ điều kiện trước thì thắng màn. Khi chơi nhiều người, rơi xuống vực thì về chỗ xuất phát và mất nửa điểm.
  - Kết nối bằng WebRTC qua máy chủ kết nối công cộng của PeerJS, nên **cần Internet**. Cùng một mạng Wi-Fi là ổn định nhất.
  - Máy chủ phòng chạy trận đấu; bản đồ sinh từ cùng một hạt giống nên mọi máy thấy cùng bản đồ. Nếu chủ phòng thoát thì cả phòng dừng.

## Chế độ thử
Mở `index.html?debug`: mở khóa mọi màn và hiện bảng nút thử (+50 điểm, +1 từ, bị đụng, boss −1, tới chỗ boss, gọi đợt boss Marathon, tua nhanh ×10).

## Điều khiển
- Điện thoại: chạm và kéo ở bất kỳ đâu trên sân (cần điều khiển ảo).
- Máy tính: phím mũi tên hoặc W A S D; Esc để tạm dừng.
- Chạm vào hình ở ô mục tiêu để nghe đọc từ.

## Thư mục
- `www/` — mã game (HTML, CSS, JS thuần, không cần build). `config.js` là bảng số của luật chơi, `maps.js` sinh 8 bản đồ, `world.js` là luật chơi, bot, boss, `game.js` là vẽ, âm thanh, giao diện, kỷ lục, mạng. `www/v1/` là bản 1.0.
- `android/` — vỏ Android: WebView chạy `www/` và đọc to bằng TextToSpeech của Android.
- `.github/workflows/` — GitHub Actions: tự build APK, tự đưa bản web lên GitHub Pages.

## Chạy thử trên máy tính
```
node serve.js
```
rồi mở http://localhost:5180 bằng Chrome hoặc Edge.

## Build APK
Windows (thư mục có dấu tiếng Việt): chạy `build-apk.ps1`, file ra là `WordArena.apk` ở thư mục cha.
Nơi khác:
```
cd android
./gradlew assembleRelease
```
File ra: `android/app/build/outputs/apk/release/app-release.apk` (ký bằng khóa debug để cài thử; muốn đưa lên Google Play thì cần khóa riêng).
Cần JDK 17 và Android SDK 36. Android 8.0 trở lên.

## Trên GitHub
- Mỗi lần đẩy lên nhánh `main`: workflow **Build APK** tạo APK (tải ở tab Actions → Artifacts), workflow **Pages** đưa bản web lên `https://<tên-tài-khoản>.github.io/<tên-repo>/` (bật Pages → Source: GitHub Actions trong Settings).
- Gắn tag `v1.0` thì APK được đính kèm vào Release.

## Giấy phép thư viện
- PeerJS 1.5.5 (MIT) — `www/lib/peerjs.min.js`.
