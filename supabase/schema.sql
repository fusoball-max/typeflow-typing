-- ============================================================================
-- TypeFlow 字流打字 — 三角色權限版 Supabase (PostgreSQL) 資料庫腳本
-- 角色：admin（管理員）/ teacher（老師）/ student（學生）
-- 支援原地重複執行（不會清除既有資料），並自動確保至少有一位管理員
-- ============================================================================

-- 1. 使用者資料表（含三角色與班級座號）
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '打字練習者',
  role text not null default 'student' check (role in ('admin', 'teacher', 'student')),
  class_name text not null default '',
  student_no text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 32)
);

-- 原地升級既有 profiles 表（若先前已建過表則自動補齊新欄位）
alter table public.profiles add column if not exists email text not null default '';
alter table public.profiles add column if not exists role text not null default 'student';
alter table public.profiles add column if not exists class_name text not null default '';
alter table public.profiles add column if not exists student_no text not null default '';
alter table public.profiles add column if not exists is_active boolean not null default true;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_role_check'
  ) then
    alter table public.profiles
      add constraint profiles_role_check check (role in ('admin', 'teacher', 'student'));
  end if;
end $$;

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

-- 5. 學生課堂作業提交紀錄表
create table if not exists public.assignment_submissions (
  id bigint generated always as identity primary key,
  assignment_id bigint not null references public.assignments(id) on delete cascade,
  student_user_id uuid references public.profiles(id) on delete set null,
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

alter table public.assignment_submissions
  add column if not exists student_user_id uuid references public.profiles(id) on delete set null;

-- 6. 請假補測名單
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
create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_typing_records_user_created on public.typing_records (user_id, created_at desc);
create index if not exists idx_typing_records_leaderboard on public.typing_records (language, mode, wpm desc, accuracy desc);
create index if not exists idx_custom_texts_user_created on public.custom_texts (user_id, created_at desc);
create index if not exists idx_assignments_teacher_created on public.assignments (teacher_id, created_at desc);
create index if not exists idx_assignment_submissions_assignment on public.assignment_submissions (assignment_id, created_at desc);
create index if not exists idx_assignment_submissions_student on public.assignment_submissions (assignment_id, student_name);
create index if not exists idx_assignment_leaves_assignment on public.assignment_leaves (assignment_id, student_name);

-- ============================================================================
-- 角色判定輔助函式（避免 RLS 遞迴，嚴格只讀資料庫 profiles.role，不依賴 user_metadata）
-- ============================================================================
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active = true
  limit 1;
$$;

revoke all on function public.current_user_role() from public;
grant execute on function public.current_user_role() to authenticated;

-- ============================================================================
-- Row Level Security (RLS) 三角色嚴格權限隔離（匿名訪客不可存取核心資料）
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.typing_records enable row level security;
alter table public.custom_texts enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.assignment_leaves enable row level security;

-- profiles：已登入者可讀取基本資料（供排行榜顯示暱稱）；僅本人可改基本資料且不可自改 role/is_active；管理員可改任何人
drop policy if exists "profiles_select_all" on public.profiles;
drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id and role = 'student');

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select public.current_user_role())
    and is_active = true
  );

drop policy if exists "profiles_admin_update" on public.profiles;
create policy "profiles_admin_update"
  on public.profiles for update
  to authenticated
  using ((select public.current_user_role()) = 'admin')
  with check ((select public.current_user_role()) = 'admin');

-- typing_records：僅已登入使用者可讀取排行榜；僅本人可寫入與刪除
drop policy if exists "typing_records_select_all" on public.typing_records;
drop policy if exists "typing_records_select_authenticated" on public.typing_records;
create policy "typing_records_select_authenticated"
  on public.typing_records for select
  to authenticated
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
  using ((select auth.uid()) = user_id or (select public.current_user_role()) = 'admin');

-- custom_texts
drop policy if exists "custom_texts_select_visible" on public.custom_texts;
create policy "custom_texts_select_visible"
  on public.custom_texts for select
  to authenticated
  using (is_public = true or (select auth.uid()) = user_id or (select public.current_user_role()) = 'admin');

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
  using ((select auth.uid()) = user_id or (select public.current_user_role()) = 'admin');

-- assignments：老師僅可管理自己的任務；管理員可檢視與管理全校所有任務；學生不可直接操作
drop policy if exists "assignments_teacher_select" on public.assignments;
create policy "assignments_teacher_select"
  on public.assignments for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or ((select public.current_user_role()) = 'teacher' and (select auth.uid()) = teacher_id)
  );

drop policy if exists "assignments_teacher_insert" on public.assignments;
create policy "assignments_teacher_insert"
  on public.assignments for insert
  to authenticated
  with check (
    (select public.current_user_role()) in ('teacher', 'admin')
    and (select auth.uid()) = teacher_id
  );

drop policy if exists "assignments_teacher_update" on public.assignments;
create policy "assignments_teacher_update"
  on public.assignments for update
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or ((select public.current_user_role()) = 'teacher' and (select auth.uid()) = teacher_id)
  )
  with check (
    (select public.current_user_role()) = 'admin'
    or ((select public.current_user_role()) = 'teacher' and (select auth.uid()) = teacher_id)
  );

drop policy if exists "assignments_teacher_delete" on public.assignments;
create policy "assignments_teacher_delete"
  on public.assignments for delete
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or ((select public.current_user_role()) = 'teacher' and (select auth.uid()) = teacher_id)
  );

-- assignment_submissions：老師僅可查閱／刪除自己任務的成績；管理員可看全校；學生不可看他人成績
drop policy if exists "submissions_teacher_select" on public.assignment_submissions;
create policy "submissions_teacher_select"
  on public.assignment_submissions for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
        and (select public.current_user_role()) = 'teacher'
    )
  );

drop policy if exists "submissions_teacher_delete" on public.assignment_submissions;
create policy "submissions_teacher_delete"
  on public.assignment_submissions for delete
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
        and (select public.current_user_role()) = 'teacher'
    )
  );

-- assignment_leaves：老師管理自己任務的請假名單；管理員可管理全校
drop policy if exists "leaves_teacher_select" on public.assignment_leaves;
create policy "leaves_teacher_select"
  on public.assignment_leaves for select
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
        and (select public.current_user_role()) = 'teacher'
    )
  );

drop policy if exists "leaves_teacher_insert" on public.assignment_leaves;
create policy "leaves_teacher_insert"
  on public.assignment_leaves for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
        and (select public.current_user_role()) = 'teacher'
    )
  );

drop policy if exists "leaves_teacher_delete" on public.assignment_leaves;
create policy "leaves_teacher_delete"
  on public.assignment_leaves for delete
  to authenticated
  using (
    (select public.current_user_role()) = 'admin'
    or exists (
      select 1 from public.assignments a
      where a.id = assignment_id
        and a.teacher_id = (select auth.uid())
        and (select public.current_user_role()) = 'teacher'
    )
  );

-- ============================================================================
-- 自動建立 Profile Trigger（首位註冊帳號自動成為 admin，其餘預設為 student）
-- ============================================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_has_admin boolean;
  v_role text;
begin
  select exists(select 1 from public.profiles where role = 'admin') into v_has_admin;
  v_role := case when v_has_admin then 'student' else 'admin' end;

  insert into public.profiles (id, email, display_name, role, class_name, student_no)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      split_part(new.email, '@', 1),
      '打字練習者'
    ),
    v_role,
    left(trim(coalesce(new.raw_user_meta_data ->> 'class_name', '')), 32),
    left(trim(coalesce(new.raw_user_meta_data ->> 'student_no', '')), 16)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 補齊既有帳號的 email，並確保若系統尚無任何 admin，將最早建立的帳號自動升為 admin
update public.profiles p
set email = coalesce(u.email, '')
from auth.users u
where p.id = u.id and (p.email = '' or p.email is null);

do $$
begin
  if not exists (select 1 from public.profiles where role = 'admin') then
    update public.profiles
    set role = 'admin'
    where id = (select id from public.profiles order by created_at asc limit 1);
  end if;
end $$;

-- ============================================================================
-- 安全 RPC：已登入使用者透過 6 位數代碼領題與交卷（不再對 anon 開放）
-- ============================================================================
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
  v_uid uuid := (select auth.uid());
  v_code text := trim(coalesce(p_code, ''));
  v_name text := trim(coalesce(p_student_name, ''));
  v_row public.assignments%rowtype;
  v_attempts integer := 0;
  v_makeup boolean := false;
  v_expired boolean := false;
  v_not_started boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', '請先登入帳號後再領取課堂測評');
  end if;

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
      and (student_user_id = v_uid or lower(student_name) = lower(v_name));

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
grant execute on function public.get_assignment_by_code(text, text) to authenticated;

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
  v_uid uuid := (select auth.uid());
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
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', '請先登入帳號後再提交成績');
  end if;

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
  where assignment_id = v_row.id
    and (student_user_id = v_uid or lower(student_name) = lower(v_name));

  if v_attempts >= v_row.max_attempts then
    return jsonb_build_object('ok', false, 'error', '已達本次測評最大作答次數上限');
  end if;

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
    if v_speed >= (case when v_row.language = 'en' then 60 else 50 end) and p_accuracy >= 96 then v_grade := 'S';
    elsif v_speed >= (case when v_row.language = 'en' then 35 else 25 end) and p_accuracy >= 90 then v_grade := 'A';
    elsif v_speed >= (case when v_row.language = 'en' then 20 else 15 end) and p_accuracy >= 80 then v_grade := 'B';
    else v_grade := 'C';
    end if;
  end if;

  insert into public.assignment_submissions (
    assignment_id, student_user_id, student_name, student_no, attempt_number,
    wpm, cpm, accuracy, correct_chars, error_chars, missing_chars,
    duration_seconds, grade, anti_cheat_passed, verify_code
  )
  values (
    v_row.id, v_uid, v_name, v_no, v_attempts + 1,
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
grant execute on function public.submit_assignment_attempt(text, text, text, integer, integer, numeric, integer, integer, integer, integer, boolean, text) to authenticated;

-- 顯式開放 Data API 角色存取權限（實際每列資料仍由上方 RLS 嚴格把關）
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 強制重新載入 PostgREST Schema 快取，讓新增的 role 等欄位立即生效
notify pgrst, 'reload schema';
