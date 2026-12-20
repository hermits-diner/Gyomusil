import Link from "next/link";
import {
  AddressBook,
  ArrowRight,
  ArrowsLeftRight,
  BookBookmark,
  BookOpenText,
  Bus,
  CalendarBlank,
  CheckCircle,
  CheckSquareOffset,
  Clock,
  Coins,
  DoorOpen,
  Exam,
  FilePlus,
  GearSix,
  GraduationCap,
  Megaphone,
  MoonStars,
  Sparkle,
  SquaresFour,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import { AppShell } from "@/components/layout/AppShell";
import {
  FormatTag,
  SubmissionStatusBadge,
  VisibilityBadge,
} from "@/components/ui/StatusBadge";
import { verifyAllowances } from "@/lib/allowances/verifier";
import { getUnifiedCalendarEvents } from "@/lib/calendar/aggregate";
import { getShellContext } from "@/lib/layout/shell-data";
import { STANDARD_TEMPLATES } from "@/lib/templates/standard-templates";
import { isUserAssignedToTarget } from "@/lib/targeting/resolve";
import type { SubmissionStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const {
    db,
    user,
    mode,
    pendingCount,
    unackedNoticeCount,
    pendingSwapCount,
    openSubstitutionCount,
    pendingRecordCheckCount,
    atRiskCreditCount,
    availableUsers,
  } = await getShellContext();

  const unitById = new Map(db.orgUnits.map((o) => [o.id, o]));
  const myTags = user.orgUnitIds
    .map((id) => unitById.get(id)?.name)
    .filter((n): n is string => Boolean(n));

  const enrichedCollections = db.collections
    .slice()
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((col) => {
      const subs = db.submissions.filter((s) => s.collectionId === col.id);
      const subByTarget = new Map(subs.map((s) => [s.targetId, s]));
      const submittedCount = col.targets.filter((t) => {
        const s = subByTarget.get(t.id);
        return s && s.status !== "DRAFT";
      }).length;
      const myTargets = col.targets.filter((t) => isUserAssignedToTarget(user, t));
      let myStatus: SubmissionStatus | "NOT_TARGET" = "NOT_TARGET";
      let rejectedComment = "";
      if (myTargets.length > 0) {
        const statuses = myTargets.map((t) => subByTarget.get(t.id)?.status ?? "NOT_STARTED");
        if (statuses.includes("REJECTED")) {
          myStatus = "REJECTED";
          const rejSub = myTargets
            .map((t) => subByTarget.get(t.id))
            .find((s) => s?.status === "REJECTED");
          rejectedComment = rejSub?.reviews[0]?.comment ?? "";
        } else if (statuses.includes("NOT_STARTED")) myStatus = "NOT_STARTED";
        else if (statuses.includes("DRAFT")) myStatus = "DRAFT";
        else if (statuses.includes("SUBMITTED")) myStatus = "SUBMITTED";
        else myStatus = "APPROVED";
      }

      const pendingReviewCount = col.requireReview
        ? subs.filter((s) => s.status === "SUBMITTED").length
        : 0;

      return {
        col,
        submittedCount,
        totalTargets: col.targets.length,
        rate:
          col.targets.length > 0
            ? Math.round((submittedCount / col.targets.length) * 100)
            : 0,
        myStatus,
        rejectedComment,
        pendingReviewCount,
      };
    });

  const actionNeeded = enrichedCollections.filter(
    (item) =>
      item.col.status === "OPEN" &&
      (item.myStatus === "NOT_STARTED" ||
        item.myStatus === "DRAFT" ||
        item.myStatus === "REJECTED")
  );

  const myManagedPendingReviews = enrichedCollections.filter(
    (item) =>
      (item.col.creatorId === user.id || user.role === "ADMIN") &&
      item.pendingReviewCount > 0
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const unackedNotices = db.notices.filter(
    (n) =>
      n.requireAck &&
      n.targetUserIds.includes(user.id) &&
      !n.acks.some((a) => a.userId === user.id)
  );
  const todayBriefings = db.studentBriefings.filter((b) => b.briefingDate === todayStr);
  const unifiedEvents = getUnifiedCalendarEvents(db);
  const upcomingEvents = unifiedEvents.slice(0, 5);
  const weeklySyncedCount = unifiedEvents.filter((e) => e.source === "WEEKLY_PLAN").length;
  const allowanceResult = verifyAllowances(
    db.allowanceActivities,
    db.staffLeaves,
    db.allowanceConfig
  );

  return (
    <AppShell
      school={db.school}
      currentUser={user}
      storageMode={mode}
      availableUsers={availableUsers}
      pendingCount={pendingCount}
      unackedNoticeCount={unackedNoticeCount}
      pendingSwapCount={pendingSwapCount}
      openSubstitutionCount={openSubstitutionCount}
      pendingRecordCheckCount={pendingRecordCheckCount}
      atRiskCreditCount={atRiskCreditCount}
    >
      <div className="space-y-10">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#EAEAEA]">
          <div className="space-y-2">
            <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
              {db.school.name} · {db.school.academicYear}학년도 {db.school.semester}학기 교무 취합 허브
            </div>
            <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
              {user.name} 선생님의 교무 데스크
            </h1>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {myTags.map((tag) => (
                <span
                  key={tag}
                  className="text-[11.5px] px-2 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/templates"
              className="btn-secondary inline-flex items-center gap-2 px-3.5 py-2 text-[13px]"
            >
              <SquaresFour size={16} weight="bold" />
              <span>표준 템플릿 7종</span>
            </Link>
            <Link
              href="/collections/new"
              className="btn-primary inline-flex items-center gap-2 px-4 py-2 text-[13px]"
            >
              <FilePlus size={16} weight="bold" />
              <span>새 취합 요청</span>
            </Link>
          </div>
        </header>

        {/* Bento Summary Metrics */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="flat-card p-5 space-y-1">
            <div className="text-[12px] text-[#787774] flex items-center gap-1.5">
              <Clock size={15} weight="bold" />
              <span>내 미제출 · 재제출 대기</span>
            </div>
            <div className="font-mono-meta text-3xl font-medium text-[#111111]">
              {actionNeeded.length}
              <span className="text-[13px] font-normal text-[#787774] ml-1">건</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              마감 임박 순으로 아래에서 바로 응답
            </div>
          </div>

          <div className="flat-card p-5 space-y-1">
            <div className="text-[12px] text-[#787774] flex items-center gap-1.5">
              <CheckCircle size={15} weight="bold" />
              <span>진행 중인 교내 취합</span>
            </div>
            <div className="font-mono-meta text-3xl font-medium text-[#111111]">
              {enrichedCollections.filter((i) => i.col.status === "OPEN").length}
              <span className="text-[13px] font-normal text-[#787774] ml-1">건</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              전 교직원(실무사 포함) 생성·취합 가능
            </div>
          </div>

          <div className="flat-card p-5 space-y-1">
            <div className="text-[12px] text-[#787774] flex items-center gap-1.5">
              <WarningCircle size={15} weight="bold" />
              <span>검수 대기 (담당/관리자)</span>
            </div>
            <div className="font-mono-meta text-3xl font-medium text-[#111111]">
              {myManagedPendingReviews.reduce((acc, i) => acc + i.pendingReviewCount, 0)}
              <span className="text-[13px] font-normal text-[#787774] ml-1">건</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              증빙 파일 확인 및 승인·반려 대기
            </div>
          </div>
        </section>

        {/* Online Staffroom Quick Wins 2-Column Bento */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left: Unacked Notices & Today's Homeroom Briefings */}
          <div className="flat-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111111]">
                  <Megaphone size={16} weight="bold" />
                  <span>공지 확인 · 오늘 조·종례 안내</span>
                </div>
                <Link
                  href="/board"
                  className="text-[12px] text-[#787774] hover:text-[#111111] inline-flex items-center gap-1"
                >
                  <span>전체 보기</span>
                  <ArrowRight size={12} weight="bold" />
                </Link>
              </div>

              {unackedNotices.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-mono-meta text-[#9F2F2D]">
                    확인 필요 필독 공지 ({unackedNotices.length}건)
                  </div>
                  {unackedNotices.slice(0, 2).map((n) => (
                    <Link
                      key={n.id}
                      href="/board"
                      className="block px-3 py-2 rounded-md border border-[#F0C8C8] bg-[#FFFDFD] hover:bg-[#FDEBEC] transition-colors"
                    >
                      <div className="text-[12.5px] font-medium text-[#111111] truncate">
                        [{n.deptName}] {n.title}
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-mono-meta text-[#787774]">
                  오늘 조·종례 학생 전달 ({todayBriefings.length}건)
                </div>
                {todayBriefings.length === 0 ? (
                  <div className="text-[12.5px] text-[#787774] py-2">
                    오늘 등록된 학생 안내사항이 없습니다.
                  </div>
                ) : (
                  <div className="divide-y divide-[#EAEAEA] border-t border-b border-[#EAEAEA]">
                    {todayBriefings.slice(0, 3).map((b) => (
                      <Link
                        key={b.id}
                        href="/board?tab=briefings"
                        className="py-2 flex items-center justify-between gap-2 hover:bg-[#FBFBFA]"
                      >
                        <span className="text-[12.5px] text-[#2F3437] truncate">
                          <span className="font-semibold text-[#111111]">[{b.gradeScope}]</span>{" "}
                          {b.title}
                        </span>
                        <span className="text-[11px] text-[#787774] shrink-0">{b.deptName}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#EAEAEA] flex items-center justify-between gap-2">
              <Link
                href="/directory"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#111111] hover:underline"
              >
                <AddressBook size={14} weight="bold" />
                <span>내선·담당업무 검색</span>
              </Link>
              <Link
                href="/directory?tab=approval"
                className="text-[12.5px] text-[#5C5B58] hover:text-[#111111] hover:underline"
              >
                NEIS·에듀파인 결재선 한눈표 →
              </Link>
            </div>
          </div>

          {/* Right: Unified School Calendar (Auto-synced from Weekly Plan) */}
          <div className="flat-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#111111]">
                  <CalendarBlank size={16} weight="bold" />
                  <span>학교 통합 일정</span>
                  <span
                    className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded-full"
                    style={{ backgroundColor: "#E1F3FE", color: "#1F6C9F" }}
                  >
                    주간업무 연동 {weeklySyncedCount}건
                  </span>
                </div>
                <Link
                  href="/calendar"
                  className="text-[12px] text-[#787774] hover:text-[#111111] inline-flex items-center gap-1"
                >
                  <span>캘린더 열기</span>
                  <ArrowRight size={12} weight="bold" />
                </Link>
              </div>

              <div className="divide-y divide-[#EAEAEA] border-t border-b border-[#EAEAEA]">
                {upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="py-2 flex items-start justify-between gap-3 text-[12.5px]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#111111] truncate">{ev.title}</div>
                      <div className="text-[11.5px] text-[#787774] truncate">
                        {ev.deptName}
                        {ev.place ? ` · ${ev.place}` : ""}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono-meta text-[11.5px] text-[#2F3437]">
                        {ev.date.slice(5)}
                      </div>
                      <div className="text-[10.5px] text-[#787774]">
                        {ev.source === "WEEKLY_PLAN" ? "주간업무" : "학사일정"}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-[11.5px] text-[#787774]">
              주간업무 추진계획에 입력한 일정이 이곳과 통합 캘린더에 자동 반영됩니다.
            </div>
          </div>
        </section>

        {/* Stage 5 Academic Affairs & AI Suite */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <Link href="/records" className="flat-card flat-card-interactive p-4 space-y-1.5 block">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111]">
              <CheckSquareOffset size={15} weight="bold" />
              생기부 마감 · 검사기
            </div>
            <div className="font-mono-meta text-[12px] text-[#5C5B58]">
              점검대기 {pendingRecordCheckCount}건
            </div>
            <div className="text-[11.5px] text-[#787774]">NEIS 바이트 · 금지어 검사</div>
          </Link>
          <Link href="/credit-support" className="flat-card flat-card-interactive p-4 space-y-1.5 block">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111]">
              <GraduationCap size={15} weight="bold" />
              고교학점제 최성보
            </div>
            <div className="font-mono-meta text-[12px] text-[#5C5B58]">
              운영 {db.creditSupportPrograms.length}개 반
            </div>
            <div className="text-[11.5px] text-[#787774]">시수 관리 · 수당 자동연동</div>
          </Link>
          <Link href="/activities" className="flat-card flat-card-interactive p-4 space-y-1.5 block">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111]">
              <Bus size={15} weight="bold" />
              창체 · 현장체험학습
            </div>
            <div className="font-mono-meta text-[12px] text-[#5C5B58]">
              체험 {db.fieldTrips.length}건 · 동아리 {db.clubPrograms.length}개
            </div>
            <div className="text-[11.5px] text-[#787774]">배차 · 안전 점검 · HWPX</div>
          </Link>
          <Link href="/assistant" className="flat-card flat-card-interactive p-4 space-y-1.5 block">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111]">
              <Sparkle size={15} weight="bold" />
              AI 교무 비서
            </div>
            <div className="font-mono-meta text-[12px] text-[#5C5B58]">
              규정 {db.regulations.length}개 근거
            </div>
            <div className="text-[11.5px] text-[#787774]">Q&amp;A · 공문 초안 HWPX</div>
          </Link>
          <Link href="/handbook" className="flat-card flat-card-interactive p-4 space-y-1.5 block">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111]">
              <BookBookmark size={15} weight="bold" />
              매뉴얼 · 인수인계
            </div>
            <div className="font-mono-meta text-[12px] text-[#5C5B58]">
              노트 {db.handoverNotes.length}건
            </div>
            <div className="text-[11.5px] text-[#787774]">3~2월 체크리스트 · 온보딩</div>
          </Link>
        </section>

        {/* Stage 2 Operational Modules 3-Column Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/substitutions"
            className="flat-card flat-card-interactive p-5 space-y-2 block"
          >
            <div className="flex items-center justify-between text-[12px] text-[#787774]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <ArrowsLeftRight size={15} weight="bold" />
                결·보강 자동 추천
              </span>
              <span
                className="font-mono-meta text-[10.5px] px-2 py-0.5 rounded-full"
                style={
                  openSubstitutionCount > 0
                    ? { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                    : { backgroundColor: "#EDF3EC", color: "#346538" }
                }
              >
                대기 {openSubstitutionCount}건
              </span>
            </div>
            <div className="font-mono-meta text-[19px] font-medium text-[#111111]">
              {db.substitutions.length}
              <span className="text-[12px] font-normal text-[#787774] ml-1">건 처리대장</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              NEIS 복무 연동 · 동교과 공강 추천 · 수당 자동반영
            </div>
          </Link>

          <Link
            href="/admin/settings"
            className="flat-card flat-card-interactive p-5 space-y-2 block md:col-span-2"
          >
            <div className="flex items-center justify-between text-[12px] text-[#787774]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <GearSix size={15} weight="bold" />
                학교 운영 · 자체 서식 · 이월 · 감사 로그
              </span>
              <span
                className="font-mono-meta text-[10.5px] px-2 py-0.5 rounded-full"
                style={
                  mode === "supabase"
                    ? { backgroundColor: "#EDF3EC", color: "#346538" }
                    : { backgroundColor: "#EFECE6", color: "#5C5B58" }
                }
              >
                {mode === "supabase" ? "SUPABASE" : "LOCAL MODE"}
              </span>
            </div>
            <div className="font-mono-meta text-[19px] font-medium text-[#111111]">
              자체 HWPX {db.customHwpxTemplates.length}/4종
              <span className="text-[12px] font-normal text-[#787774] ml-2">
                감사 로그 {db.auditLogs.length}건 · 이월 아카이브 {db.academicYearArchives.length}건
              </span>
            </div>
            <div className="text-[12px] text-[#787774]">
              Supabase·Resend·웹훅 점검, 자체 공문 서식 등록, 신학년도(3월 1일) 이월 관리
            </div>
          </Link>
        </section>

        {/* Stage 2 Operational Modules 3-Column Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/allowances"
            className="flat-card flat-card-interactive p-5 space-y-2 block"
          >
            <div className="flex items-center justify-between text-[12px] text-[#787774]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <Coins size={15} weight="bold" />
                수당 복무 중복 검증
              </span>
              <span
                className="font-mono-meta text-[10.5px] px-2 py-0.5 rounded-full"
                style={
                  allowanceResult.totals.blockedCount > 0
                    ? { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                    : { backgroundColor: "#EDF3EC", color: "#346538" }
                }
              >
                주의 {allowanceResult.totals.blockedCount}건
              </span>
            </div>
            <div className="font-mono-meta text-[19px] font-medium text-[#111111]">
              {allowanceResult.totals.totalPayableAmount.toLocaleString("ko-KR")}
              <span className="text-[12px] font-normal text-[#787774] ml-1">원 예정</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              전체 {allowanceResult.totals.totalActivities}건 자동 대조 · 정산 엑셀
            </div>
          </Link>

          <Link
            href="/supervision"
            className="flat-card flat-card-interactive p-5 space-y-2 block"
          >
            <div className="flex items-center justify-between text-[12px] text-[#787774]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <MoonStars size={15} weight="bold" />
                야자 · 급식 · 공강 감독
              </span>
              {pendingSwapCount > 0 && (
                <span
                  className="font-mono-meta text-[10.5px] px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: "#FBF3DB", color: "#956400" }}
                >
                  교체대기 {pendingSwapCount}건
                </span>
              )}
            </div>
            <div className="font-mono-meta text-[19px] font-medium text-[#111111]">
              {db.supervisionSlots.length}
              <span className="text-[12px] font-normal text-[#787774] ml-1">개 슬롯</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              평일 vs 금/휴일전날 형평성 집계 · 맞교환
            </div>
          </Link>

          <Link
            href="/rooms"
            className="flat-card flat-card-interactive p-5 space-y-2 block"
          >
            <div className="flex items-center justify-between text-[12px] text-[#787774]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#111111]">
                <DoorOpen size={15} weight="bold" />
                특별실 · 기자재 예약
              </span>
              <span className="font-mono-meta text-[10.5px] px-2 py-0.5 rounded-full bg-[#E1F3FE] text-[#1F6C9F]">
                {db.specialRooms.length}개 공간
              </span>
            </div>
            <div className="font-mono-meta text-[19px] font-medium text-[#111111]">
              {db.roomReservations.length}
              <span className="text-[12px] font-normal text-[#787774] ml-1">건 예약</span>
            </div>
            <div className="text-[12px] text-[#787774]">
              교시별 2D 그리드 · 중복 예약 원천 차단
            </div>
          </Link>
        </section>

        {/* Stage 3 Advanced ERP 2-Column Strip */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/exams"
            className="flat-card flat-card-interactive p-5 flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#111111]">
                <Exam size={16} weight="bold" />
                <span>정기고사 통합 운영 (감독배정 · 이동시험실)</span>
              </div>
              <div className="text-[12.5px] text-[#787774]">
                시험실 {db.examSessions.length}개 · 제외 응답 자동 연동 · 책걸상 보충표 · 엑셀/HWPX
              </div>
            </div>
            <ArrowRight size={16} weight="bold" className="text-[#787774] shrink-0" />
          </Link>

          <Link
            href="/regulations"
            className="flat-card flat-card-interactive p-5 flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#111111]">
                <BookOpenText size={16} weight="bold" />
                <span>우리 학교 규정 · 지침 검색 비서</span>
              </div>
              <div className="text-[12.5px] text-[#787774]">
                등록 조항 {db.regulations.length}건 · 근거 조항 인용 검색 · HWPX/TXT 자동 임포트
              </div>
            </div>
            <ArrowRight size={16} weight="bold" className="text-[#787774] shrink-0" />
          </Link>
        </section>

        {/* Action Needed Inbox */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              내 미제출 함 (응답 필요)
            </h2>
            <span className="font-mono-meta text-[12px] text-[#787774]">
              {actionNeeded.length} ITEMS
            </span>
          </div>

          {actionNeeded.length === 0 ? (
            <div className="flat-card p-8 text-center text-[13.5px] text-[#787774]">
              현재 제출이 필요한 취합 요청이 모두 완료되었습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {actionNeeded.map(({ col, myStatus, rejectedComment, submittedCount, totalTargets }) => (
                <Link
                  key={col.id}
                  href={`/collections/${col.id}`}
                  className="flat-card flat-card-interactive p-5 block"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <SubmissionStatusBadge status={myStatus} />
                        <span className="text-[11.5px] text-[#787774]">
                          {col.responseMode === "UNIT_REPRESENTATIVE"
                            ? "조직 대표 1건 제출"
                            : "개인별 제출"}
                        </span>
                        <span className="text-[#D7D6D1]">|</span>
                        <span className="font-mono-meta text-[11.5px] text-[#787774] inline-flex items-center gap-1">
                          <CalendarBlank size={13} />
                          마감 {col.dueAt.slice(0, 16).replace("T", " ")}
                        </span>
                      </div>
                      <div className="text-[15.5px] font-semibold text-[#111111]">
                        {col.title}
                      </div>
                      {myStatus === "REJECTED" && rejectedComment && (
                        <div
                          className="text-[12.5px] px-3 py-1.5 rounded-md mt-1"
                          style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                        >
                          반려 사유: {rejectedComment}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <div className="font-mono-meta text-[12px] text-[#111111]">
                          {submittedCount} / {totalTargets}
                        </div>
                        <div className="text-[11px] text-[#787774]">주관 {col.creatorName}</div>
                      </div>
                      <span className="btn-primary px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1">
                        <span>{myStatus === "REJECTED" ? "수정 제출" : "응답하기"}</span>
                        <ArrowRight size={14} weight="bold" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* All Collections Board */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              교내 전체 취합 현황
            </h2>
            <span className="font-mono-meta text-[12px] text-[#787774]">
              TOTAL {enrichedCollections.length}
            </span>
          </div>

          <div className="flat-card overflow-hidden">
            <div className="divide-y divide-[#EAEAEA]">
              {enrichedCollections.map(({ col, submittedCount, totalTargets, rate, myStatus }) => (
                <Link
                  key={col.id}
                  href={`/collections/${col.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-[#FBFBFA] transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SubmissionStatusBadge status={myStatus} />
                      <VisibilityBadge scope={col.visibility} />
                      {col.supportsHwpx && <FormatTag format="HWPX" />}
                      <FormatTag format="XLSX" />
                    </div>
                    <div className="text-[14.5px] font-medium text-[#111111] truncate">
                      {col.title}
                    </div>
                    <div className="text-[12px] text-[#787774]">
                      담당 {col.creatorName} · 마감 {col.dueAt.slice(0, 16).replace("T", " ")}
                    </div>
                  </div>

                  <div className="sm:w-44 shrink-0 space-y-1.5">
                    <div className="flex items-center justify-between text-[12px] font-mono-meta">
                      <span className="text-[#787774]">
                        {submittedCount}/{totalTargets}
                      </span>
                      <span className="text-[#111111] font-medium">{rate}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EFECE6] overflow-hidden">
                      <div
                        className="h-full bg-[#111111] transition-all"
                        style={{ width: `${rate}%` }}
                      />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Quick Start 7 Standard Templates Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              일반고 표준 취합 템플릿 빠른 시작
            </h2>
            <Link
              href="/templates"
              className="text-[12.5px] text-[#787774] hover:text-[#111111] inline-flex items-center gap-1"
            >
              <span>7종 전체 보기</span>
              <ArrowRight size={13} weight="bold" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {STANDARD_TEMPLATES.slice(0, 6).map((tpl) => (
              <Link
                key={tpl.key}
                href={`/collections/new?template=${tpl.key}`}
                className="flat-card flat-card-interactive p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-[11px] font-mono-meta text-[#787774]">
                    {tpl.category}
                  </div>
                  <div className="text-[14px] font-semibold text-[#111111]">
                    {tpl.title}
                  </div>
                  <div className="text-[12px] text-[#787774]">{tpl.subtitle}</div>
                </div>
                <div className="flex items-center gap-1.5">
                  {tpl.outputFormats.map((fmt) => (
                    <FormatTag key={fmt} format={fmt} />
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
