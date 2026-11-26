# Word Arena – English for Kids

Game đấu trường cho trẻ học tiếng Anh: bé điều khiển một nhân vật tròn chạy quanh sân, **nhặt chữ cái để ghép thành từ tiếng Anh**. Ghép xong một từ thì máy **đọc to từ đó** và bé được điểm.

## Luật chơi
- Mỗi lúc bé có một **từ mục tiêu** (có hình và nghĩa tiếng Việt). Nhặt đúng chữ kế tiếp thì ô chữ sáng lên; chữ sai không bị nhặt.
- **Điểm của từ = số chữ cái** (cat = 3, frog = 4).
- **Bong bóng x2, x3**: nhân điểm của từ kế tiếp, **số từ vẫn chỉ cộng 1**.
- **Qua màn cần đủ cả hai**: đủ điểm **và** đủ số từ. Đủ điểm mà thiếu từ thì phải nhặt tiếp, và ngược lại.
- **Bot** trông giống hệt người chơi, chạy ngẫu nhiên, mỗi con một số điểm (nhãn cam = nhiều điểm hơn bé, nhãn trắng = ít hơn).
  - Đụng bot **nhiều điểm hơn**: bé **mất từ vừa ghép** (mất cả điểm của từ đó) và chữ đang ghép dở; các chữ rơi lại trên sân.
  - Đụng bot **ít điểm hơn**: bot **văng ra xa**, bé **được cộng điểm thưởng** (không cộng từ).
- Màn càng cao: cần nhiều từ hơn, từ dài hơn, bot nhanh và hay đuổi hơn.
- 22 chủ đề từ vựng (sửa hoặc thêm ở `www/words.js`); mỗi chủ đề lưu màn cao nhất đã mở.

## Chế độ
- **Single player**: bé chơi với 6 bot.
- **Multiplayer**: 2–6 người, mỗi người một thiết bị (điện thoại, máy tính bảng, máy tính đều được, APK và web chơi chung được).
  Một máy bấm *Create a room* → hiện mã 4 ký tự; các máy khác bấm *Multiplayer*, gõ mã, *Join*. Chủ phòng bấm *Start game*. Ai đạt đủ điểm và đủ từ trước thì thắng màn.
  - Kết nối bằng WebRTC qua máy chủ kết nối công cộng của PeerJS, nên **cần Internet**. Cùng một mạng Wi-Fi là ổn định nhất.
  - Máy chủ phòng chạy trận đấu; nếu chủ phòng thoát thì cả phòng dừng.

## Điều khiển
- Điện thoại: chạm và kéo ở bất kỳ đâu trên sân (cần điều khiển ảo).
- Máy tính: phím mũi tên hoặc W A S D; Esc để tạm dừng.
- Chạm vào hình ở ô mục tiêu để nghe đọc từ.

## Thư mục
- `www/` — mã game (HTML, CSS, JS thuần, không cần build). `world.js` là luật chơi và bot, `game.js` là vẽ, âm thanh, giao diện, mạng.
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
