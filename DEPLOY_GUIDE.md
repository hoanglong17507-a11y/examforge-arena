# Hướng Dẫn Triển Khai ExamForge Arena Lên Vercel + Supabase (Miễn Phí)

Ứng dụng sử dụng kiến trúc **Local-First (`IndexedDB`) + Supabase Cloud Sync**, gọi API AI trực tiếp từ trình duyệt (không qua backend serverless nên **không vướng giới hạn body 4.5MB hay timeout 10s/60s của Vercel Hobby Free**).

---

## Bước 1: Tạo Dự Án Supabase & Chạy `schema.sql`
1. Truy cập [https://supabase.com](https://supabase.com), tạo dự án mới (chọn vùng Singapore cho tốc độ nhanh tại Việt Nam).
2. Vào mục **SQL Editor** → bấm **New Query**.
3. Copy toàn bộ nội dung tệp [`supabase/schema.sql`](./supabase/schema.sql) dán vào và bấm **Run** (tạo sẵn 3 bảng `subjects`, `questions`, `review_progress`, bật Row Level Security và bucket `study-pdfs`).
4. Vào **Authentication → Providers → Email**: bật đăng nhập Email/Password (và tùy chọn **Magic Link**; nếu muốn vào nhanh khi test cá nhân có thể tắt *Confirm email*).
5. Vào **Project Settings → API**, sao chép:
   - `Project URL` → giá trị cho `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → giá trị cho `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## Bước 2: Chạy Thử Trên Máy Cá Nhân (Local)
Tạo tệp `.env.local` trong thư mục `examforge-arena`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
```
Sau đó chạy `npm run dev` và mở tab **Đồng bộ Cloud** trong Cài đặt để đăng nhập.

> **Lưu ý bảo mật:** API Key AI (Gemini / OpenAI / OpenRouter...) chỉ lưu cục bộ trong `localStorage` của từng thiết bị, **không bao giờ** đồng bộ lên cơ sở dữ liệu đám mây.

---

## Bước 3: Deploy Lên Vercel (Để Học Trên Cả Laptop & Điện Thoại)
1. Đẩy thư mục `examforge-arena` lên GitHub repository riêng của bạn.
2. Đăng nhập [https://vercel.com](https://vercel.com) → **Add New Project** → chọn repo vừa đẩy (đặt Root Directory là `examforge-arena` nếu nằm chung repo cha).
3. Trong mục **Environment Variables**, thêm 2 biến:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Bấm **Deploy**.
5. Vào lại Supabase → **Authentication → URL Configuration**, thêm domain Vercel (VD: `https://examforge-arena.vercel.app`) vào **Site URL** và **Redirect URLs** để Magic Link hoạt động chuẩn.

---

## Bước 4: Cài Như App Thật Lên Điện Thoại (PWA)
- **Android (Chrome):** Mở link Vercel → bấm menu `⋮` → **Thêm vào màn hình chính / Cài đặt ứng dụng**.
- **iPhone/iPad (Safari):** Mở link Vercel → bấm nút **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.
- Đăng nhập cùng 1 email trên Laptop và Điện thoại: bộ đề vừa bóc tách ở Laptop sẽ tự đồng bộ xuống Điện thoại!
