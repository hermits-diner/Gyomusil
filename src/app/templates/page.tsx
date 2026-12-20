import Link from "next/link";
import { ArrowRight, CheckSquareOffset, FileText, Table } from "@phosphor-icons/react/dist/ssr";
import { AppShell } from "@/components/layout/AppShell";
import { FormatTag, VisibilityBadge } from "@/components/ui/StatusBadge";
import { getShellContext } from "@/lib/layout/shell-data";
import { STANDARD_TEMPLATES } from "@/lib/templates/standard-templates";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const { db, user, mode, pendingCount, unackedNoticeCount, pendingSwapCount, availableUsers } = await getShellContext();

  return (
    <AppShell
      school={db.school}
      currentUser={user}
      storageMode={mode}
      availableUsers={availableUsers}
      pendingCount={pendingCount}
      unackedNoticeCount={unackedNoticeCount}
      pendingSwapCount={pendingSwapCount}
    >
      <div className="space-y-8">
        <header className="pb-6 border-b border-[#EAEAEA] space-y-2">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            STANDARD HIGH SCHOOL TEMPLATES · 7 PRESETS
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            일반계 고등학교 표준 취합 템플릿 7종
          </h1>
          <p className="text-[14px] text-[#787774] max-w-2xl">
            교무실에서 매주·매학기 반복되는 7가지 핵심 업무를 미리 구조화했습니다. 템플릿을 선택하면 입력 표·대상자 기준·공개 범위·출력 포맷(HWPX/엑셀/ZIP)이 자동으로 채워지며, 학교 상황에 맞게 자유롭게 수정할 수 있습니다.
          </p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {STANDARD_TEMPLATES.map((tpl, index) => {
            const hasTable = tpl.fields.some((f) => f.fieldType === "TABLE");
            const hasFile = tpl.fields.some((f) => f.fieldType === "FILE");
            return (
              <div
                key={tpl.key}
                className="flat-card flat-card-interactive p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-meta text-[11px] text-[#787774]">
                      0{index + 1} · {tpl.category}
                    </span>
                    <VisibilityBadge scope={tpl.defaultVisibility} />
                  </div>

                  <div>
                    <h2 className="text-[16.5px] font-semibold text-[#111111]">
                      {tpl.title}
                    </h2>
                    <p className="text-[12.5px] font-medium text-[#5C5B58] mt-0.5">
                      {tpl.subtitle}
                    </p>
                  </div>

                  <p className="text-[13px] text-[#787774] leading-relaxed">
                    {tpl.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11.5px] text-[#5C5B58]">
                    <span className="px-2 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA]">
                      {tpl.responseMode === "UNIT_REPRESENTATIVE"
                        ? "조직 대표 1건"
                        : "개인별 1건"}
                    </span>
                    {hasTable && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA]">
                        <Table size={12} weight="bold" />
                        표/행 추가
                      </span>
                    )}
                    {hasFile && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA]">
                        <FileText size={12} weight="bold" />
                        증빙 파일
                      </span>
                    )}
                    {tpl.requireReview && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F7F6F3] border border-[#EAEAEA]">
                        <CheckSquareOffset size={12} weight="bold" />
                        승인/반려 검수
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#EAEAEA] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {tpl.outputFormats.map((fmt) => (
                      <FormatTag key={fmt} format={fmt} />
                    ))}
                  </div>
                  <Link
                    href={`/collections/new?template=${tpl.key}`}
                    className="btn-primary px-3.5 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
                  >
                    <span>이 템플릿으로 생성</span>
                    <ArrowRight size={14} weight="bold" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
