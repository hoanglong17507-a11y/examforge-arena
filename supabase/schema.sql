-- ============================================================================
-- ExamForge Arena — Supabase PostgreSQL + Storage + Row Level Security Schema
-- Chạy toàn bộ tập lệnh này 1 lần trong Supabase SQL Editor.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Bảng subjects: Lưu thông tin tài liệu (kind = 'document') & chương mục (kind = 'topic')
create table if not exists public.subjects (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('document', 'topic')),
  document_id text,
  title text not null,
  payload jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create index if not exists idx_subjects_user_updated
  on public.subjects (user_id, updated_at desc);

alter table public.subjects enable row level security;

drop policy if exists "Users manage own subjects" on public.subjects;
create policy "Users manage own subjects"
  on public.subjects
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 2. Bảng questions: Ngân hàng câu hỏi, đáp án, giải thích, sourcePage & cờ sửa tay
create table if not exists public.questions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id text not null,
  topic_id text not null,
  source_page integer,
  source_section text,
  manually_edited boolean not null default false,
  payload jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create index if not exists idx_questions_user_updated
  on public.questions (user_id, updated_at desc);

alter table public.questions enable row level security;

drop policy if exists "Users manage own questions" on public.questions;
create policy "Users manage own questions"
  on public.questions
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Bảng review_progress: Lịch sử đúng/sai, responseTimeMs, nextReviewAt, XP/Streak/Ngày thi
create table if not exists public.review_progress (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('mistake', 'attempt', 'user_stats', 'session')),
  question_id text,
  response_time_ms integer,
  next_review_at bigint,
  payload jsonb not null,
  updated_at bigint not null,
  primary key (user_id, id)
);

create index if not exists idx_review_progress_user_updated
  on public.review_progress (user_id, updated_at desc);

alter table public.review_progress enable row level security;

drop policy if exists "Users manage own review_progress" on public.review_progress;
create policy "Users manage own review_progress"
  on public.review_progress
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 4. Storage Bucket 'study-pdfs' để đồng bộ file PDF gốc giữa Laptop & Điện thoại
insert into storage.buckets (id, name, public)
values ('study-pdfs', 'study-pdfs', false)
on conflict (id) do nothing;

drop policy if exists "Users manage own study PDFs" on storage.objects;
create policy "Users manage own study PDFs"
  on storage.objects
  for all
  using (
    bucket_id = 'study-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'study-pdfs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
