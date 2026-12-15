-- ============================================================================
-- TypeFlow 字流打字 — Supabase (PostgreSQL) 第二階段完整初始化腳本
-- 涵蓋：會員資料、個人練習紀錄、三維排行榜、教師出題、6 位數課堂代碼、
--       學生作業提交、請假補測名單、RLS 權限隔離與安全防作弊 RPC
-- 使用方式：在 Supabase Dashboard -> SQL Editor 貼上並一次執行
-- ============================================================================

-- 1. 使用者基本資料表 (對應 auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '打字練習者',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 32)
);

-- 2. 個人自由練習成績紀錄表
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

-- 4. 教師測評任務表（6 位數課堂代碼）
create table if not exists public.assignments (
  id bigint generated always as identity primary key,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  code text not null unique check (code ~ '^[0-9]{6}$'),
  title text not null check (char_length(title) between 1 and 100),
  class_name text not null default '一般班級' check (char_length(class_name) between 1 and 40),
  language text not null check (language in ('zh-TW', 'zh-CN', 'en')),
  mode text not null check (mode in ('time', 'passage')),
  duration_seconds integer not null default 60 check (duration_seconds >= 0 and duration_seconds <= 3600),
  max_attempts integer not null default 3 check (max_attempts between 1 and 20),
  content text not null check (char_length(content) between 5 and 5000),
  grade_preset text not null default 'standard' check (grade_preset in ('friendly', 'standard', 'pro')),
  is_active boolean not null default true,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- 5. 學生課堂作業提交紀錄表（公網完全隱藏，僅授課老師可查閱）
create table if not exists public.assignment_submissions (
  id bigint generated always as identity primary key,
  assignment_id bigint not null references public.assignments(id) on delete cascade,
  student_name text not null check (char_length(student_name) between 1 and 32),
  student_no text not null default '' check (char_length(student_no) <= 20),
  attempt_number integer not null default 1 check (attempt_number >= 1 and attempt_number <= 50),
  wpm integer not null check (wpm >= 0 and wpm <= 350),
  cpm integer not null check (cpm >= 0 and cpm <= 1800),
  accuracy numeric(5, 2) not null check (accuracy >= 0 and accuracy <= 100),
  correct_chars integer not null check (correct_chars >= 0),
  error_chars integer not null check (error_chars >= 0),
  missing_chars integer not null default 0 check (missing_chars >= 0),
  duration_seconds integer not null check (duration_seconds >= 1 and duration_seconds <= 3600),
  grade text not null check (grade in ('S', 'A', 'B', 'C', '待加強')),
  anti_cheat_passed boolean not null default true,
  verify_code text not null default '',
  created_at timestamptz not null default now()
);

-- 6. 請假補測名單（任務過期後仍允許請假學生補交）
create table if not exists public.assignment_leaves (
  id bigint generated always as identity primary key,
  assignment_id bigint not null references public.assignments(id) on delete cascade,
  student_name text not null check (char_length(student_name) between 1 and 32),
  reason text not null default '' check (char_length(reason) <= 100),
  created_at timestamptz not null default now(),
  unique (assignment_id, student_name)
);

-- ============================================================================
-- 索引 (Indexes)
-- ============================================================================
create index if not exists idx_typing_records_user_created
  on public.typing_records (user_id, created_at desc);

create index if not exists idx_typing_records_leaderboard
  on public.typing_records (language, mode, wpm desc, accuracy desc);

create index if not exists idx_custom_texts_user_created
  on public.custom_texts (user_id, created_at desc);

create index if not exists idx_assignments_teacher_created
  on public.assignments (teacher_id, created_at desc);

create index if not exists idx_assignment_submissions_assignment
  on public.assignment_submissions (assignment_id, created_at desc);

create index if not exists idx_assignment_submissions_student
  on public.assignment_submissions (assignment_id, student_name);

create index if not exists idx_assignment_leaves_assignment
  on public.assignment_leaves (assignment_id, student_name);

-- ============================================================================
-- Row Level Security (RLS) 安全權限隔離
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.typing_records enable row level security;
alter table public.custom_texts enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.assignment_leaves enable row level security;

-- profiles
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

-- typing_records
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

-- custom_texts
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

-- assignments：僅建立該任務的老師可直接讀取與管理（學生透過安全 RPC 依 6 位代碼讀取單筆）
drop policy if exists "assignments_teacher_select" on public.assignments;
create policy "assignments_teacher_select"
  on public.assignments for select
  to authenticated
  using ((select auth.uid()) = teacher_id);

drop policy if exists "assignments_teacher_insert" on public.assignments;
create policy "assignments_teacher_insert"
  on public.assignments for insert
  to authenticated
  with check ((select auth.uid()) = teacher_id);

drop policy if exists "assignments_teacher_update" on public.assignments;
create policy "assignments_teacher_update"
  on public.assignments for update
  to authenticated
  using ((select auth.uid()) = teacher_id)
  with check ((select auth.uid()) = teacher_id);

drop policy if exists "assignments_teacher_delete" on public.assignments;
create policy "assignments_teacher_delete"
  on public.assignments for delete
  to authenticated
  using ((select auth.uid()) = teacher_id);

-- assignment_submissions：僅該任務所屬老師可讀／刪除（匿名訪客完全不可直接 SELECT，保護學生個資）
drop policy if exists "submissions_teacher_select" on public.assignment_submissions;
create policy "submissions_teacher_select"
  on public.assignment_submissions for select
  to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "submissions_teacher_delete" on public.assignment_submissions;
create policy "submissions_teacher_delete"
  on public.assignment_submissions for delete
  to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
    )
  );

-- assignment_leaves：僅該任務所屬老師可管理請假名單
drop policy if exists "leaves_teacher_select" on public.assignment_leaves;
create policy "leaves_teacher_select"
  on public.assignment_leaves for select
  to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "leaves_teacher_insert" on public.assignment_leaves;
create policy "leaves_teacher_insert"
  on public.assignment_leaves for insert
  to authenticated
  with check (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
    )
  );

drop policy if exists "leaves_teacher_delete" on public.assignment_leaves;
create policy "leaves_teacher_delete"
  on public.assignment_leaves for delete
  to authenticated
  using (
    exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
    )
  );

-- ============================================================================
-- 自動建立 Profile Trigger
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

-- ============================================================================
-- 安全 RPC：學生免註冊透過 6 位數課堂代碼領取題目與提交成績
-- 設計目的：不對公網開放整個資料表 SELECT，避免學生姓名與其他老師任務外洩
-- ============================================================================

-- A. 依 6 位數代碼查詢單筆任務與該生已嘗試次數
create or replace function public.get_assignment_by_code(
  p_code text,
  p_student_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := trim(coalesce(p_code, ''));
  v_name text := trim(coalesce(p_student_name, ''));
  v_row public.assignments%rowtype;
  v_attempts integer := 0;
  v_makeup boolean := false;
  v_expired boolean := false;
  v_not_started boolean := false;
begin
  if v_code !~ '^[0-9]{6}$' then
    return jsonb_build_object('ok', false, 'error', '請輸入 6 位數字課堂代碼');
  end if;

  select * into v_row
  from public.assignments
  where code = v_code
  limit 1;

  if not found or not v_row.is_active then
    return jsonb_build_object('ok', false, 'error', '找不到此課堂代碼或任務已關閉');
  end if;

  v_not_started := (now() < v_row.starts_at);
  v_expired := (v_row.expires_at is not null and now() > v_row.expires_at);

  if v_name <> '' then
    select count(*) into v_attempts
    from public.assignment_submissions
    where assignment_id = v_row.id
      and lower(student_name) = lower(v_name);

    select exists(
      select 1 from public.assignment_leaves
      where assignment_id = v_row.id
        and lower(student_name) = lower(v_name)
    ) into v_makeup;
  end if;

  if v_not_started then
    return jsonb_build_object('ok', false, 'error', '此測評尚未到達開放時間');
  end if;

  if v_expired and not v_makeup then
    return jsonb_build_object('ok', false, 'error', '此測評任務已過期（若為請假學生請聯繫老師登記補測）');
  end if;

  return jsonb_build_object(
    'ok', true,
    'assignment', jsonb_build_object(
      'id', v_row.id,
      'code', v_row.code,
      'title', v_row.title,
      'class_name', v_row.class_name,
      'language', v_row.language,
      'mode', v_row.mode,
      'duration_seconds', v_row.duration_seconds,
      'max_attempts', v_row.max_attempts,
      'content', v_row.content,
      'grade_preset', v_row.grade_preset,
      'expires_at', v_row.expires_at
    ),
    'attempts_used', v_attempts,
    'makeup_allowed', v_makeup
  );
end;
$$;

revoke all on function public.get_assignment_by_code(text, text) from public;
grant execute on function public.get_assignment_by_code(text, text) to anon, authenticated;

-- B. 伺服器端驗證並提交課堂作業成績（內建防過期、防超次、防作弊速度上限與等第重算）
create or replace function public.submit_assignment_attempt(
  p_code text,
  p_student_name text,
  p_student_no text,
  p_wpm integer,
  p_cpm integer,
  p_accuracy numeric,
  p_correct_chars integer,
  p_error_chars integer,
  p_missing_chars integer,
  p_duration_seconds integer,
  p_anti_cheat_passed boolean,
  p_verify_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := trim(coalesce(p_code, ''));
  v_name text := trim(coalesce(p_student_name, ''));
  v_no text := trim(coalesce(p_student_no, ''));
  v_row public.assignments%rowtype;
  v_attempts integer := 0;
  v_makeup boolean := false;
  v_speed integer;
  v_grade text;
  v_sub_id bigint;
begin
  if v_code !~ '^[0-9]{6}$' or char_length(v_name) < 1 or char_length(v_name) > 32 then
    return jsonb_build_object('ok', false, 'error', '課堂代碼或學生姓名格式不正確');
  end if;

  if p_duration_seconds < 1 or p_duration_seconds > 3600 or p_wpm < 0 or p_wpm > 350 or p_cpm < 0 or p_cpm > 1800 or p_accuracy < 0 or p_accuracy > 100 then
    return jsonb_build_object('ok', false, 'error', '成績數值超出合理範圍，已拒絕寫入');
  end if;

  select * into v_row
  from public.assignments
  where code = v_code and is_active = true
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'error', '找不到有效的課堂任務');
  end if;

  if now() < v_row.starts_at then
    return jsonb_build_object('ok', false, 'error', '測評尚未開始');
  end if;

  select exists(
    select 1 from public.assignment_leaves
    where assignment_id = v_row.id and lower(student_name) = lower(v_name)
  ) into v_makeup;

  if v_row.expires_at is not null and now() > v_row.expires_at and not v_makeup then
    return jsonb_build_object('ok', false, 'error', '測評已過期');
  end if;

  select count(*) into v_attempts
  from public.assignment_submissions
  where assignment_id = v_row.id and lower(student_name) = lower(v_name);

  if v_attempts >= v_row.max_attempts then
    return jsonb_build_object('ok', false, 'error', '已達本次測評最大作答次數上限');
  end if;

  -- 伺服器端依題目預設標準重新計算等第（防止前端竄改）
  v_speed := case when v_row.language = 'en' then p_wpm else p_cpm end;
  if p_accuracy < 60 then
    v_grade := '待加強';
  elsif v_row.grade_preset = 'friendly' then
    if v_speed >= (case when v_row.language = 'en' then 35 else 30 end) and p_accuracy >= 92 then v_grade := 'S';
    elsif v_speed >= (case when v_row.language = 'en' then 18 else 15 end) and p_accuracy >= 85 then v_grade := 'A';
    elsif v_speed >= (case when v_row.language = 'en' then 10 else 8 end) and p_accuracy >= 75 then v_grade := 'B';
    else v_grade := 'C';
    end if;
  elsif v_row.grade_preset = 'pro' then
    if v_speed >= (case when v_row.language = 'en' then 75 else 65 end) and p_accuracy >= 96 then v_grade := 'S';
    elsif v_speed >= (case when v_row.language = 'en' then 50 else 40 end) and p_accuracy >= 92 then v_grade := 'A';
    elsif v_speed >= (case when v_row.language = 'en' then 30 else 25 end) and p_accuracy >= 85 then v_grade := 'B';
    else v_grade := 'C';
    end if;
  else
    -- standard
    if v_speed >= (case when v_row.language = 'en' then 60 else 50 end) and p_accuracy >= 96 then v_grade := 'S';
    elsif v_speed >= (case when v_row.language = 'en' then 35 else 25 end) and p_accuracy >= 90 then v_grade := 'A';
    elsif v_speed >= (case when v_row.language = 'en' then 20 else 15 end) and p_accuracy >= 80 then v_grade := 'B';
    else v_grade := 'C';
    end if;
  end if;

  insert into public.assignment_submissions (
    assignment_id, student_name, student_no, attempt_number,
    wpm, cpm, accuracy, correct_chars, error_chars, missing_chars,
    duration_seconds, grade, anti_cheat_passed, verify_code
  )
  values (
    v_row.id, v_name, v_no, v_attempts + 1,
    p_wpm, p_cpm, p_accuracy, greatest(0, p_correct_chars), greatest(0, p_error_chars), greatest(0, p_missing_chars),
    p_duration_seconds, v_grade, coalesce(p_anti_cheat_passed, true), left(coalesce(p_verify_code, ''), 32)
  )
  returning id into v_sub_id;

  return jsonb_build_object(
    'ok', true,
    'submission_id', v_sub_id,
    'attempt_number', v_attempts + 1,
    'grade', v_grade
  );
end;
$$;

revoke all on function public.submit_assignment_attempt(text, text, text, integer, integer, numeric, integer, integer, integer, integer, boolean, text) from public;
grant execute on function public.submit_assignment_attempt(text, text, text, integer, integer, numeric, integer, integer, integer, integer, boolean, text) to anon, authenticated;
