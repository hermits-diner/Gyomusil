# Gyomusil 실서비스 배포 가이드 (Supabase + Vercel)

이 문서는 일반계 고등학교 교무실 ERP **Gyomusil**을 실제 교직원 전체가 사용하는 운영 환경으로 올리는 단계별 절차입니다.

---

## 1. Supabase 프로젝트 준비

1. [Supabase](https://supabase.com)에서 새 프로젝트 생성 (리전: **Seoul / ap-northeast-2** 권장).
2. **SQL Editor**에서 아래 마이그레이션 파일을 순서대로 실행:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_staffroom_features.sql`
   - `supabase/migrations/003_stage2_operations.sql`
   - `supabase/migrations/004_stage3_exams_regulations.sql`
   - `supabase/migrations/005_production_erp_state.sql`
   - `supabase/migrations/006_records_and_credit_support.sql`
3. **Storage** 메뉴에서 비공개 버킷 생성:
   - 버킷 이름: `gyomusil-files` (`Public: OFF`)
4. **Authentication → URL Configuration**:
   - Site URL: `https://<우리학교-도메인>`
   - Redirect URLs: `https://<우리학교-도메인>/auth/callback`
5. **Authentication → Providers**:
   - Email (Magic Link) 활성화
   - Google OAuth 사용 시 학교 Google Workspace OAuth Client ID/Secret 입력

---

## 2. Vercel 환경변수 등록

Vercel에 GitHub 저장소(`hermits-diner/Gyomusil`)를 연결하고 아래 환경변수를 등록합니다.

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_STORAGE_BUCKET=gyomusil-files
SCHOOL_ID=school-hanbit-hs

# 마감 임박 자동 이메일 알림 (선택)
RESEND_API_KEY=...
RESEND_FROM_EMAIL=gyomusil@school.example.kr

# 교내 메신저 웹훅 (선택 — /admin/settings UI에서도 설정 가능)
SCHOOL_WEBHOOK_URL=

# Vercel Cron 보호 토큰 (임의의 긴 랜덤 문자열)
CRON_SECRET=...

# AI 교무 비서 (선택 — 미설정 시 로컬 규정 근거/표준 공문 폴백 동작)
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash

# 실제 배포 주소
NEXT_PUBLIC_APP_URL=https://<우리학교-도메인>
```

> `vercel.json`에 매일 UTC `23:30`(한국시간 오전 `08:30`) 마감 알림 Cron이 이미 설정되어 있습니다.

---

## 3. 실운영 전환 체크리스트

1. 배포된 서비스에 관리자 계정으로 로그인합니다.
2. **`/admin/settings` → 배포 연동 체크리스트**에서 Supabase / Service Role / Resend / Cron / 웹훅 / Gemini 상태를 확인합니다.
3. **`/admin/settings` → 신학년도 이월 · 초기화**에서 샘플 데이터를 초기화합니다(`초기화` 입력 — 교직원 명부·규정·인수인계 노트 보존).
4. 실데이터 투입:
   - `/admin/roster`: 실제 교직원 명부·내선·업무 키워드 엑셀 업로드
   - `/substitutions`: 컴시간/나이스 주간 시간표 엑셀 업로드
   - `/regulations`: 학교 학칙·학업성적관리규정 `.hwpx` 업로드
   - `/admin/settings`: 우리 학교 실제 공문 `.hwpx` 양식(치환자 포함) 업로드
