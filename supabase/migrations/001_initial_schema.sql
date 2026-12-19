-- Gyomusil 일반계 고등학교 교무 ERP 1차 MVP 스키마 (PostgreSQL / Supabase)
-- 특징:
--   1. 단일 학교 전용 시작 + school_id 기반 멀티테넌트 확장 대비
--   2. 학생 민감 개인정보 미저장 (교직원·조직·업무 흐름 중심)
--   3. 다중 소속 매트릭스 조직(부서·학년·학급·교과·직책)
--   4. 개인별/조직대표별 응답 + 승인/반려 검수 감사 로그 + RLS 격리

create extension if not exists "pgcrypto";

-- 1. 학교 (Tenant)
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 2. 학년도
create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  year int not null,
  semester int not null check (semester in (1, 2)),
  is_current boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, year, semester)
);

-- 3. 교직원 (화이트리스트 기반 사전 등록 + auth.users 연결)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,
  school_id uuid not null references public.schools(id) on delete cascade,
  email text not null,
  name text not null,
  job_title text not null default '교사', -- 교장, 교감, 부장교사, 교사, 교무행정실무사
  role text not null default 'TEACHER' check (role in ('ADMIN', 'MANAGER', 'TEACHER', 'STAFF')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, email)
);

-- 4. 매트릭스 조직 단위 (부서, 학년, 학급, 교과, 직책)
create table if not exists public.org_units (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  type text not null check (type in ('DEPT', 'GRADE', 'CLASS', 'SUBJECT', 'ROLE')),
  name text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (school_id, type, name)
);

-- 5. 교직원-조직 다중 소속 매핑
create table if not exists public.user_org_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  org_unit_id uuid not null references public.org_units(id) on delete cascade,
  is_leader boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, org_unit_id)
);

-- 6. 취합 요청 (Collection)
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  creator_id uuid not null references public.users(id),
  template_key text,
  title text not null,
  description text not null default '',
  response_mode text not null default 'INDIVIDUAL' check (response_mode in ('INDIVIDUAL', 'UNIT_REPRESENTATIVE')),
  target_unit_type text check (target_unit_type in ('DEPT', 'GRADE', 'CLASS', 'SUBJECT', 'ROLE')),
  visibility text not null default 'CREATOR_ONLY' check (visibility in ('CREATOR_ONLY', 'MANAGERS', 'ALL_STAFF')),
  require_review boolean not null default false,
  status text not null default 'OPEN' check (status in ('DRAFT', 'OPEN', 'CLOSED', 'ARCHIVED')),
  due_at timestamptz,
  hwpx_template_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. 취합 입력 필드 (설문 / 표·행 추가 / 증빙 파일)
create table if not exists public.collection_fields (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  field_key text not null,
  field_type text not null check (field_type in ('TEXT', 'TEXTAREA', 'SELECT', 'MULTISELECT', 'NUMBER', 'DATE', 'CHECKBOX', 'TABLE', 'FILE')),
  label text not null,
  description text not null default '',
  required boolean not null default false,
  schema_json jsonb not null default '{}'::jsonb,
  sort_order int not null default 0,
  unique (collection_id, field_key)
);

-- 8. 취합 대상자 (개인 또는 조직 대표 슬롯)
create table if not exists public.collection_targets (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  org_unit_id uuid references public.org_units(id) on delete cascade,
  label text not null,
  created_at timestamptz not null default now(),
  check ((user_id is not null and org_unit_id is null) or (user_id is null and org_unit_id is not null))
);

-- 9. 제출 응답
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  target_id uuid not null references public.collection_targets(id) on delete cascade unique,
  submitted_by uuid references public.users(id),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'SUBMITTED', 'REJECTED', 'APPROVED')),
  answers_json jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

-- 10. 첨부 증빙 파일 메타데이터
create table if not exists public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  field_key text not null,
  storage_path text not null,
  original_name text not null,
  mime_type text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now()
);

-- 11. 검수(승인/반려) 이력 로그
create table if not exists public.submission_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  reviewer_id uuid not null references public.users(id),
  action text not null check (action in ('APPROVE', 'REJECT')),
  comment text not null default '',
  created_at timestamptz not null default now()
);

-- 인덱스
create index if not exists idx_users_school on public.users(school_id);
create index if not exists idx_org_units_school_type on public.org_units(school_id, type);
create index if not exists idx_memberships_user on public.user_org_memberships(user_id);
create index if not exists idx_memberships_unit on public.user_org_memberships(org_unit_id);
create index if not exists idx_collections_school_status on public.collections(school_id, status);
create index if not exists idx_targets_collection on public.collection_targets(collection_id);
create index if not exists idx_submissions_collection_status on public.submissions(collection_id, status);

-- =====================================================================
-- Row Level Security (RLS) 정책
-- =====================================================================
alter table public.schools enable row level security;
alter table public.academic_years enable row level security;
alter table public.users enable row level security;
alter table public.org_units enable row level security;
alter table public.user_org_memberships enable row level security;
alter table public.collections enable row level security;
alter table public.collection_fields enable row level security;
alter table public.collection_targets enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;
alter table public.submission_reviews enable row level security;

-- 현재 로그인 교직원의 school_id 및 role 조회 헬퍼
create or replace function public.current_staff_record()
returns public.users
language sql
security definer
stable
as $$
  select u.*
  from public.users u
  where u.auth_user_id = auth.uid()
    and u.is_active = true
  limit 1;
$$;

-- 동일 학교 구성원 열람 허용 (기준정보)
create policy "same_school_read_users" on public.users
  for select using (school_id = (select school_id from public.current_staff_record()));

create policy "admin_manage_users" on public.users
  for all using (
    school_id = (select school_id from public.current_staff_record())
    and (select role from public.current_staff_record()) = 'ADMIN'
  );

create policy "same_school_read_org_units" on public.org_units
  for select using (school_id = (select school_id from public.current_staff_record()));

create policy "admin_manage_org_units" on public.org_units
  for all using (
    school_id = (select school_id from public.current_staff_record())
    and (select role from public.current_staff_record()) = 'ADMIN'
  );

create policy "same_school_read_memberships" on public.user_org_memberships
  for select using (
    exists (
      select 1 from public.org_units o
      where o.id = org_unit_id
        and o.school_id = (select school_id from public.current_staff_record())
    )
  );

-- 전 교직원 취합 생성 가능, 동일 학교 구성원 조회 가능
create policy "same_school_read_collections" on public.collections
  for select using (school_id = (select school_id from public.current_staff_record()));

create policy "staff_create_collections" on public.collections
  for insert with check (
    school_id = (select school_id from public.current_staff_record())
    and creator_id = (select id from public.current_staff_record())
  );

create policy "creator_or_admin_update_collections" on public.collections
  for update using (
    school_id = (select school_id from public.current_staff_record())
    and (
      creator_id = (select id from public.current_staff_record())
      or (select role from public.current_staff_record()) = 'ADMIN'
    )
  );

-- 제출 응답 열람: 본인(또는 소속 조직) 응답 OR 공개범위 규칙 충족
create policy "visibility_read_submissions" on public.submissions
  for select using (
    exists (
      select 1
      from public.collections c
      join public.collection_targets t on t.id = submissions.target_id
      where c.id = submissions.collection_id
        and c.school_id = (select school_id from public.current_staff_record())
        and (
          c.visibility = 'ALL_STAFF'
          or (c.visibility = 'MANAGERS' and (select role from public.current_staff_record()) in ('ADMIN', 'MANAGER'))
          or c.creator_id = (select id from public.current_staff_record())
          or (select role from public.current_staff_record()) = 'ADMIN'
          or t.user_id = (select id from public.current_staff_record())
          or exists (
            select 1 from public.user_org_memberships m
            where m.org_unit_id = t.org_unit_id
              and m.user_id = (select id from public.current_staff_record())
          )
        )
    )
  );
