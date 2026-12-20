-- Stage 5: Student Record Progress / Cross-Check & High School Credit System Minimum Achievement Support (최성보)

create table if not exists record_progress_items (
  id text primary key,
  school_id text not null,
  grade text not null,
  class_name text not null,
  area text not null check (area in ('교과세특','자율활동','동아리활동','진로활동','행동특성','개인별세특')),
  subject_name text not null,
  subject_dept text not null,
  author_id text not null,
  author_name text not null,
  total_students integer not null default 0,
  completed_students integer not null default 0,
  status text not null check (status in ('NOT_STARTED','IN_PROGRESS','READY_FOR_CHECK','CHECK_1_DONE','NEEDS_FIX','APPROVED')),
  reviewer1_id text,
  reviewer1_name text,
  reviewer2_id text,
  reviewer2_name text,
  review_note text,
  due_date text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_record_progress_school_status
  on record_progress_items (school_id, status);

create table if not exists credit_support_programs (
  id text primary key,
  school_id text not null,
  grade text not null,
  subject_name text not null,
  subject_dept text not null,
  type text not null check (type in ('예방지도','보충지도')),
  teacher_id text not null,
  teacher_name text not null,
  required_hours integer not null default 5,
  target_student_codes jsonb not null default '[]'::jsonb,
  completed_student_codes jsonb not null default '[]'::jsonb,
  status text not null check (status in ('PLANNED','IN_PROGRESS','COMPLETED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists credit_support_sessions (
  id text primary key,
  program_id text not null references credit_support_programs(id) on delete cascade,
  date text not null,
  start_time text not null,
  end_time text not null,
  topic text not null,
  attended_count integer not null default 0,
  target_count integer not null default 0,
  status text not null check (status in ('SCHEDULED','DONE','CANCELLED')),
  linked_allowance_activity_id text,
  note text
);

create table if not exists handbook_tasks (
  id text primary key,
  school_id text not null,
  month integer not null check (month between 1 and 12),
  dept_name text not null,
  title text not null,
  description text not null,
  linked_path text,
  is_onboarding boolean not null default false,
  completed boolean not null default false,
  completed_by text,
  completed_at timestamptz
);

create table if not exists handover_notes (
  id text primary key,
  school_id text not null,
  dept_name text not null,
  role_tag text not null,
  title text not null,
  content text not null,
  tips jsonb not null default '[]'::jsonb,
  author_name text not null,
  updated_at timestamptz not null default now()
);

create table if not exists club_programs (
  id text primary key,
  school_id text not null,
  category text not null check (category in ('창체동아리','자율동아리','진로활동')),
  name text not null,
  advisor_id text not null,
  advisor_name text not null,
  room_name text not null,
  member_count integer not null default 0,
  planned_hours integer not null default 0,
  completed_hours integer not null default 0,
  summary text not null default ''
);

create table if not exists field_trips (
  id text primary key,
  school_id text not null,
  title text not null,
  grade text not null,
  start_date text not null,
  end_date text not null,
  destination text not null,
  total_students integer not null default 0,
  status text not null check (status in ('PLANNING','APPROVED','COMPLETED')),
  buses jsonb not null default '[]'::jsonb,
  checklist jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
