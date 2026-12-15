-- ============================================================================
-- TypeFlow 字流打字 — Supabase (PostgreSQL) 資料庫初始化腳本
-- 使用方式：在 Supabase Dashboard -> SQL Editor 貼上並執行
-- ============================================================================

-- 1. 使用者基本資料表 (對應 auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '打字練習者',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 32)
);

-- 2. 打字練習成績紀錄表
create table if not exists public.typing_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  language text not null check (language in ('zh-TW', 'zh-CN', 'en')),
  category text not null,
  mode text not null check (mode in ('time', 'passage')),
  duration_seconds integer not null check (duration_seconds > 0 and duration_seconds <= 3600),
  wpm integer not null check (wpm >= 0 and wpm <= 350),
  cpm integer not null check (cpm >= 0 and cpm <= 1800),
  accuracy numeric(5, 2) not null check (accuracy >= 0 and accuracy <= 100),
  correct_chars integer not null check (correct_chars >= 0),
  error_chars integer not null check (error_chars >= 0),
  created_at timestamptz not null default now()
);

-- 3. 使用者自訂文章題庫表
create table if not exists public.custom_texts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  language text not null check (language in ('zh-TW', 'zh-CN', 'en')),
  content text not null check (char_length(content) between 10 and 5000),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 索引 (Indexes) — 加速個人歷史查詢與排行榜排序
-- ============================================================================
create index if not exists idx_typing_records_user_created
  on public.typing_records (user_id, created_at desc);

create index if not exists idx_typing_records_leaderboard
  on public.typing_records (language, mode, wpm desc, accuracy desc);

create index if not exists idx_custom_texts_user_created
  on public.custom_texts (user_id, created_at desc);

create index if not exists idx_custom_texts_public
  on public.custom_texts (language, created_at desc)
  where is_public = true;

-- ============================================================================
-- Row Level Security (RLS) 安全權限規則
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.typing_records enable row level security;
alter table public.custom_texts enable row level security;

-- profiles: 排行榜需顯示暱稱，因此允許讀取；僅本人可新增與修改
drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_all"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- typing_records: 允許公開查詢排行榜；僅本人可寫入與刪除自己的成績
drop policy if exists "typing_records_select_all" on public.typing_records;
create policy "typing_records_select_all"
  on public.typing_records for select
  to anon, authenticated
  using (true);

drop policy if exists "typing_records_insert_own" on public.typing_records;
create policy "typing_records_insert_own"
  on public.typing_records for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "typing_records_delete_own" on public.typing_records;
create policy "typing_records_delete_own"
  on public.typing_records for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- custom_texts: 僅本人可讀寫自己的文章，或任何人可讀公開文章
drop policy if exists "custom_texts_select_visible" on public.custom_texts;
create policy "custom_texts_select_visible"
  on public.custom_texts for select
  to anon, authenticated
  using (is_public = true or (select auth.uid()) = user_id);

drop policy if exists "custom_texts_insert_own" on public.custom_texts;
create policy "custom_texts_insert_own"
  on public.custom_texts for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "custom_texts_update_own" on public.custom_texts;
create policy "custom_texts_update_own"
  on public.custom_texts for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "custom_texts_delete_own" on public.custom_texts;
create policy "custom_texts_delete_own"
  on public.custom_texts for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ============================================================================
-- 自動建立 Profile Trigger（使用者註冊時自動寫入 profiles）
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1),
      '打字練習者'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
