-- Gyomusil Stage 3 고교학점제·평가 심화 모듈 스키마 (Supabase / PostgreSQL)
-- 1. 정기고사 계획 · 이동시험실/자습반 · 수동 제외 · 자동배정 결과
-- 2. 우리 학교 규정·지침 조항 검색 비서

create table if not exists public.exam_plans (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null,
  start_date date not null,
  end_date date not null,
  proctors_per_room int not null default 2 check (proctors_per_room in (1, 2)),
  hallway_proctors_per_slot int not null default 1,
  linked_exclusion_collection_id uuid references public.collections(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_session_slots (
  id uuid primary key default gen_random_uuid(),
  exam_plan_id uuid not null references public.exam_plans(id) on delete cascade,
  exam_date date not null,
  period int not null check (period between 1 and 6),
  grade text not null,
  room_name text not null,
  room_type text not null check (room_type in ('HOMEROOM', 'MOVING_ELECTIVE', 'SELF_STUDY')),
  subject_name text not null,
  subject_dept text not null default '',
  homeroom_class text,
  examinee_count int not null default 28,
  room_desk_capacity int not null default 28,
  created_at timestamptz not null default now()
);

create table if not exists public.exam_manual_exclusions (
  id uuid primary key default gen_random_uuid(),
  exam_plan_id uuid not null references public.exam_plans(id) on delete cascade,
  teacher_id uuid not null references public.users(id) on delete cascade,
  teacher_name text not null,
  exclude_date date not null,
  periods int[] not null default '{}',
  reason text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.exam_schedule_results (
  id uuid primary key default gen_random_uuid(),
  exam_plan_id uuid not null references public.exam_plans(id) on delete cascade,
  result_json jsonb not null,
  generated_at timestamptz not null default now()
);

create table if not exists public.school_regulations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  category text not null,
  doc_title text not null,
  article_no text not null,
  title text not null,
  content text not null,
  keywords text[] not null default '{}',
  effective_date date,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.exam_plans enable row level security;
alter table public.exam_session_slots enable row level security;
alter table public.exam_manual_exclusions enable row level security;
alter table public.exam_schedule_results enable row level security;
alter table public.school_regulations enable row level security;

create policy "same_school_exam_plans" on public.exam_plans
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_exam_sessions" on public.exam_session_slots
  for all using (
    exists (
      select 1 from public.exam_plans p
      where p.id = exam_plan_id
        and p.school_id = (select school_id from public.current_staff_record())
    )
  );

create policy "same_school_exam_exclusions" on public.exam_manual_exclusions
  for all using (
    exists (
      select 1 from public.exam_plans p
      where p.id = exam_plan_id
        and p.school_id = (select school_id from public.current_staff_record())
    )
  );

create policy "same_school_exam_results" on public.exam_schedule_results
  for all using (
    exists (
      select 1 from public.exam_plans p
      where p.id = exam_plan_id
        and p.school_id = (select school_id from public.current_staff_record())
    )
  );

create policy "same_school_read_regulations" on public.school_regulations
  for select using (school_id = (select school_id from public.current_staff_record()));

create policy "manager_write_regulations" on public.school_regulations
  for all using (
    school_id = (select school_id from public.current_staff_record())
    and (select role from public.current_staff_record()) in ('ADMIN', 'MANAGER')
  );
