-- Gyomusil Stage 2 핵심 운영 모듈 스키마 (Supabase / PostgreSQL)
-- 1. 교육활동 수당(보결·교과보충·최성보·방과후) 활동 및 복무/연수 중복 검증
-- 2. 야간자율학습·급식·공강 감독표 및 맞교환 요청
-- 3. 특별실·교과교실·공용기자재 교시별 중복 방지 예약

create table if not exists public.allowance_activities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid references public.users(id) on delete set null,
  teacher_name text not null,
  category text not null check (category in ('보결수당', '교과보충', '최성보', '방과후')),
  program_name text not null,
  activity_date date not null,
  start_time text not null,
  end_time text not null,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.staff_leave_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid references public.users(id) on delete set null,
  teacher_name text not null,
  kind text not null check (kind in ('출장', '연가', '병가', '조퇴/외출', '연수/전학공', '초과근무')),
  title text not null,
  leave_date date not null,
  start_time text not null,
  end_time text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.supervision_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  type text not null check (type in ('야간자율학습', '급식지도', '공강지도')),
  slot_date date not null,
  period_label text not null,
  location text not null,
  teacher_id uuid not null references public.users(id),
  teacher_name text not null,
  is_holiday_eve boolean not null default false,
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.supervision_swap_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  slot_id uuid not null references public.supervision_slots(id) on delete cascade,
  target_slot_id uuid references public.supervision_slots(id) on delete set null,
  from_teacher_id uuid not null references public.users(id),
  from_teacher_name text not null,
  to_teacher_id uuid not null references public.users(id),
  to_teacher_name text not null,
  reason text not null default '',
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.special_rooms (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  category text not null check (category in ('특별실', '교과교실', '공용기자재')),
  location text not null default '',
  capacity int not null default 30,
  manager_name text not null default '',
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.room_reservations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  room_id uuid not null references public.special_rooms(id) on delete cascade,
  reserve_date date not null,
  period int not null check (period between 1 and 8),
  teacher_id uuid not null references public.users(id),
  teacher_name text not null,
  dept_or_class text not null default '',
  purpose text not null,
  created_at timestamptz not null default now(),
  unique (room_id, reserve_date, period)
);

alter table public.allowance_activities enable row level security;
alter table public.staff_leave_records enable row level security;
alter table public.supervision_slots enable row level security;
alter table public.supervision_swap_requests enable row level security;
alter table public.special_rooms enable row level security;
alter table public.room_reservations enable row level security;

create policy "same_school_allowance_activities" on public.allowance_activities
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_staff_leave_records" on public.staff_leave_records
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_supervision_slots" on public.supervision_slots
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_supervision_swaps" on public.supervision_swap_requests
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_special_rooms" on public.special_rooms
  for all using (school_id = (select school_id from public.current_staff_record()));

create policy "same_school_room_reservations" on public.room_reservations
  for all using (school_id = (select school_id from public.current_staff_record()));
