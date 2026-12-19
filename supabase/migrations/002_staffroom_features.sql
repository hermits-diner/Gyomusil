-- Gyomusil Stage 1 Quick Wins 확장 스키마 (Supabase / PostgreSQL)
-- 1. 교직원 내선번호 및 세부 담당업무 키워드
-- 2. 부서 공지 ('확인했어요' 읽음 확인 추적)
-- 3. 조·종례 학생 안내사항 보드
-- 4. 학교 위임전결·NEIS/에듀파인 결재선 한눈표
-- 5. 통합 학사 캘린더 (주간업무 취합 자동 연동 + 직접 등록)

alter table public.users
  add column if not exists extension_number text,
  add column if not exists duty_keywords text[] not null default '{}';

create table if not exists public.staff_notices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  dept_name text not null,
  author_id uuid not null references public.users(id),
  title text not null,
  content text not null,
  is_pinned boolean not null default false,
  require_ack boolean not null default false,
  target_preset text not null default 'ALL_STAFF',
  target_user_ids uuid[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.staff_notice_acks (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references public.staff_notices(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  acked_at timestamptz not null default now(),
  unique (notice_id, user_id)
);

create table if not exists public.student_briefings (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  briefing_date date not null,
  grade_scope text not null default '전체',
  dept_name text not null,
  author_id uuid not null references public.users(id),
  title text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.approval_line_rules (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  category text not null,
  case_name text not null,
  condition_note text not null default '',
  steps_json jsonb not null default '[]'::jsonb,
  reference_note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  event_date date not null,
  end_date date,
  time_or_period text,
  dept_name text not null,
  title text not null,
  audience text,
  place text,
  source text not null default 'MANUAL' check (source in ('MANUAL', 'WEEKLY_PLAN')),
  source_collection_id uuid references public.collections(id) on delete set null,
  author_id uuid references public.users(id),
  created_at timestamptz not null default now()
);

alter table public.staff_notices enable row level security;
alter table public.staff_notice_acks enable row level security;
alter table public.student_briefings enable row level security;
alter table public.approval_line_rules enable row level security;
alter table public.calendar_events enable row level security;

create policy "same_school_notices" on public.staff_notices
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_briefings" on public.student_briefings
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_approval_lines" on public.approval_line_rules
  for select using (school_id = (select school_id from public.current_staff_record()));

create policy "admin_manage_approval_lines" on public.approval_line_rules
  for all using (
    school_id = (select school_id from public.current_staff_record())
    and (select role from public.current_staff_record()) = 'ADMIN'
  );

create policy "same_school_calendar_events" on public.calendar_events
  for all using (school_id = (select school_id from public.current_staff_record()));
