# VocabPulse — Học Từ Vựng AI & SRS Khoa Học (PWA)

Ứng dụng học từ vựng tiếng Anh thông minh dành cho người Việt với quy trình nhập liệu không ma sát (Zero-Friction Input), thuật toán lặp lại ngắt quãng 3 lớp (Short-term + FSRS + Sleep-aware), Thanh "Máu trí nhớ" thời gian thực và 5 chế độ luyện tập theo cấp độ.

## Tính năng chính
1. **Zero-Friction Input (`Nhập từ AI`)**:
   - Hỗ trợ dán danh sách từ rời rạc, tải tệp `.txt`/`.docx` (qua `mammoth`), hoặc dán cả đoạn bài báo để AI lọc từ đáng học.
   - Đóng gói tự động bằng Gemini Interactions API (`@google/genai`, dùng `gemini-4-hydrogen` & `gemini-3.5-flash-lite`): nghĩa tiếng Việt theo ngữ cảnh (IELTS / Giao tiếp / THPTQG), IPA US/UK, từ loại, Collocations, câu ví dụ, mẹo nhớ Mnemonic tách gốc từ + câu chuyện, từ đồng nghĩa/dễ nhầm và 2 câu Cloze chia dạng sẵn.
2. **Lõi SRS 3 lớp & Thanh Máu trí nhớ**:
   - **Pha ngắn hạn**: `10 phút → 1 giờ → 4 giờ → 1 ngày`.
   - **Pha dài hạn (FSRS)**: tính `Stability (S)` & `Difficulty (D)`, giãn lịch `3 ngày → 7 ngày → 14 ngày → 30 ngày...`; trả lời **Quên** tụt ngay về Hộp 1 (`10 phút`, Lv 1).
   - **Sleep-aware**: mặc định `23:00–07:00` (tùy chỉnh được) tự dời lịch ôn rơi vào giờ ngủ sang `07:00` sáng và đóng băng tụt máu ban đêm.
   - **Interleaving**: trộn cũ/mới, xen kẽ từ loại, phạt từ đồng nghĩa/gần mặt chữ đứng cạnh nhau.
3. **5 Chế độ luyện tập theo cấp độ (Lv 1–Lv 5)**:
   - **Lv 1**: Smart Flashcard (lật 3D, phím tắt `Space` và `1–4`).
   - **Lv 2**: Speed Match (ghép cặp Từ – Nghĩa đếm ngược).
   - **Lv 3**: Cloze Deletion (điền khuyết câu mới, dung sai typo 1 ký tự → Khó, sinh thêm câu AI).
   - **Lv 4**: Dictation (nghe audio US/UK + nghĩa Việt → gõ chính tả, soi diff từng ký tự).
   - **Lv 5**: Đặt câu tự do AI chấm (0–100 + sửa ngữ pháp) & AI Story dệt 5 từ vừa ôn thành truyện ngắn song ngữ.
4. **Gamification & Dual-Mode Storage**:
   - XP nhân theo Combo, Daily Streak + Streak Freeze, 8 Huy hiệu, Rương thưởng biến thiên cuối phiên.
   - Chạy ngay với **IndexedDB** (Local/Guest) + bộ **20 từ mẫu IELTS & Giao tiếp** tích hợp sẵn; hỗ trợ đồng bộ **Firebase Auth + Firestore** và nhắc ôn **PWA / Web Push FCM** khi cấu hình `.env`.

## Chạy cục bộ
```bash
npm install
npm run dev
```

## Kiểm thử & Build
```bash
npx vitest run
npm run build
```

## Cấu hình `.env` (tùy chọn)
Sao chép `.env.example` thành `.env`:
- `VITE_GEMINI_API_KEY`: hoặc nhập trực tiếp trong mục **Cài đặt** của ứng dụng.
- `VITE_FIREBASE_*` và `VITE_FIREBASE_VAPID_KEY`: để bật Google Sync & Web Push FCM.

### Luật Firestore mẫu (`firestore.rules`)
```rules
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```
