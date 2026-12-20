-- Stage 4: Production Dual-Mode ERP State, Timetables, Substitutions, Custom HWPX Templates, Audit Logs & Rollover Archives
-- Run after 001~004 migrations in Supabase SQL Editor.

create table if not exists erp_school_state (
  school_id text primary key,
  state jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table erp_school_state enable row level security;

-- 서버(Service Role Key)만 전체 상태를 읽고 쓸 수 있도록 제한합니다.
drop policy if exists "service_role_full_access_erp_state" on erp_school_state;
create policy "service_role_full_access_erp_state"
  on erp_school_state
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

-- 관계형 보조 테이블 (추후 BI/통계/쿼리 확장용)
create table if not exists timetable_entries (
  id text primary key,
  school_id text not null,
  teacher_id text not null,
  teacher_name text not null,
  subject_dept text not null,
  weekday text not null check (weekday in ('MON','TUE','WED','THU','FRI')),
  period integer not null check (period between 1 and 10),
  class_name text not null,
  subject_name text not null,
  room_name text
);

create index if not exists idx_timetable_school_slot
  on timetable_entries (school_id, weekday, period);

create table if not exists substitution_requests (
  id text primary key,
  school_id text not null,
  date text not null,
  weekday text not null,
  period integer not null,
  class_name text not null,
  subject_name text not null,
  subject_dept text not null,
  absent_teacher_id text not null,
  absent_teacher_name text not null,
  absence_reason text not null,
  linked_leave_id text,
  kind text not null check (kind in ('SUBSTITUTE','SWAP')),
  substitute_teacher_id text,
  substitute_teacher_name text,
  swap_date text,
  swap_period integer,
  status text not null check (status in ('OPEN','REQUESTED','ACCEPTED','COMPLETED','CANCELLED')),
  linked_allowance_activity_id text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists custom_hwpx_templates (
  school_id text not null,
  key text not null,
  label text not null,
  original_file_name text not null,
  storage_path text not null,
  size_bytes integer not null,
  uploaded_by text not null,
  uploaded_at timestamptz not null default now(),
  detected_placeholders jsonb not null default '[]'::jsonb,
  primary key (school_id, key)
);

create table if not exists notification_configs (
  school_id text primary key,
  webhook_enabled boolean not null default false,
  webhook_type text not null default 'GOOGLE_CHAT',
  webhook_url text not null default '',
  resend_from_email text not null default '',
  notify_on_deadline boolean not null default true,
  notify_on_substitution boolean not null default true,
  notify_on_swap boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id text primary key,
  school_id text not null,
  actor_id text not null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  target_type text not null,
  target_label text not null,
  detail text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_school_created
  on audit_logs (school_id, created_at desc);

create table if not exists academic_year_archives (
  id text primary key,
  school_id text not null,
  academic_year integer not null,
  semester integer not null,
  archived_at timestamptz not null default now(),
  archived_by text not null,
  stats jsonb not null default '{}'::jsonb
);

-- Storage 버킷 생성 안내 (Supabase SQL Editor 또는 Dashboard에서 실행)
-- insert into storage.buckets (id, name, public)
-- values ('gyomusil-files', 'gyomusil-files', false)
-- on conflict (id) do nothing;
