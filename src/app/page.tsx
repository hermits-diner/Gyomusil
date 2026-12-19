import Link from "next/link";
import {
  ArrowRight,
  CalendarBlank,
  CheckCircle,
  Clock,
  FilePlus,
  SquaresFour,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import { AppShell } from "@/components/layout/AppShell";
import {
  FormatTag,
  SubmissionStatusBadge,
  VisibilityBadge,
} from "@/components/ui/StatusBadge";
import { getShellContext } from "@/lib/layout/shell-data";
import { STANDARD_TEMPLATES } from "@/lib/templates/standard-templates";
import { isUserAssignedToTarget } from "@/lib/targeting/resolve";
import type { SubmissionStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { db, user, mode, pendingCount, availableUsers } = await getShellContext();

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

  return (
    <AppShell
      school={db.school}
      currentUser={user}
      storageMode={mode}
      availableUsers={availableUsers}
      pendingCount={pendingCount}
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
