"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  MagnifyingGlass,
  Phone,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import type { ApprovalCategory, ApprovalLineRule, ApprovalStep, OrgUnit } from "@/types/domain";

interface DirectoryStaff {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
  role: string;
  extensionNumber: string;
  dutyKeywords: string[];
  orgUnitIds: string[];
  orgUnitNames: string[];
  deptNames: string[];
}

const QUICK_KEYWORDS = [
  "시간표",
  "결보강",
  "정기고사",
  "법정의무연수",
  "크롬북",
  "생기부점검",
  "공문수발",
  "고교학점제",
];

const APPROVAL_CATEGORIES: ("ALL" | ApprovalCategory)[] = [
  "ALL",
  "복무",
  "출장",
  "예산·회계",
  "학사·평가",
  "기타",
];

const STEP_KIND_LABEL: Record<ApprovalStep["kind"], string> = {
  DRAFT: "기안",
  REVIEW: "검토",
  COOP: "협조",
  APPROVE: "결재/전결",
};

export function DirectoryWorkspace({
  isAdmin,
  initialTab = "staff",
}: {
  isAdmin: boolean;
  initialTab?: "staff" | "approval";
}) {
  const [tab, setTab] = useState<"staff" | "approval">(initialTab);
  const [staff, setStaff] = useState<DirectoryStaff[]>([]);
  const [orgUnits, setOrgUnits] = useState<OrgUnit[]>([]);
  const [approvalLines, setApprovalLines] = useState<ApprovalLineRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  // Staff search & filter
  const [query, setQuery] = useState("");
  const [deptFilter, setDeptFilter] = useState("ALL");

  // Approval filter & form
  const [catFilter, setCatFilter] = useState<"ALL" | ApprovalCategory>("ALL");
  const [apvQuery, setApvQuery] = useState("");
  const [showApvForm, setShowApvForm] = useState(false);
  const [newCat, setNewCat] = useState<ApprovalCategory>("복무");
  const [newCaseName, setNewCaseName] = useState("");
  const [newCondition, setNewCondition] = useState("");
  const [newStepsText, setNewStepsText] = useState("본인(기안), 소속 부장(검토), 교감(전결)");
  const [newRefNote, setNewRefNote] = useState("");

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/directory");
      if (!res.ok) return;
      const json = await res.json();
      setStaff(json.staff ?? []);
      setOrgUnits(json.orgUnits ?? []);
      setApprovalLines(json.approvalLines ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  async function handleAddApprovalLine(e: React.FormEvent) {
    e.preventDefault();
    const rawSteps = newStepsText
      .split(/[,>→]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const steps: ApprovalStep[] = rawSteps.map((role, idx) => {
      if (idx === 0) return { role, kind: "DRAFT" };
      if (idx === rawSteps.length - 1) return { role, kind: "APPROVE" };
      if (role.includes("협조") || role.includes("행정실장")) return { role, kind: "COOP" };
      return { role, kind: "REVIEW" };
    });

    const res = await fetch("/api/directory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: newCat,
        caseName: newCaseName,
        conditionNote: newCondition,
        steps,
        referenceNote: newRefNote,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "결재선 추가에 실패했습니다.");
      return;
    }
    setNewCaseName("");
    setNewCondition("");
    setNewRefNote("");
    setShowApvForm(false);
    showToast("결재선 기준이 추가되었습니다.");
    await loadDirectory();
  }

  async function handleDeleteApprovalLine(id: string) {
    const res = await fetch(`/api/directory?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("결재선 규칙이 삭제되었습니다.");
      await loadDirectory();
    }
  }

  const departments = orgUnits.filter((o) => o.type === "DEPT");
  const normalizedQ = query.trim().toLowerCase();

  const filteredStaff = staff.filter((s) => {
    if (deptFilter !== "ALL" && !s.orgUnitIds.includes(deptFilter)) return false;
    if (!normalizedQ) return true;
    const haystack = [
      s.name,
      s.email,
      s.jobTitle,
      s.extensionNumber,
      ...s.orgUnitNames,
      ...s.dutyKeywords,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQ);
  });

  const normalizedApvQ = apvQuery.trim().toLowerCase();
  const filteredApprovalLines = approvalLines.filter((a) => {
    if (catFilter !== "ALL" && a.category !== catFilter) return false;
    if (!normalizedApvQ) return true;
    const haystack = [
      a.category,
      a.caseName,
      a.conditionNote,
      a.referenceNote,
      ...a.steps.map((s) => s.role),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedApvQ);
  });

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            DIRECTORY &amp; APPROVAL LINE GUIDE
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            업무·내선 검색 및 NEIS 결재선 한눈표
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            &ldquo;이 업무 누구 담당이지?&rdquo;, &ldquo;여비 없는 관내 출장은 교감 전결인가?&rdquo; — 교무실에서 가장 자주 묻는 정보를 즉시 찾습니다.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          {tab === "approval" && isAdmin && (
            <button
              type="button"
              onClick={() => setShowApvForm((v) => !v)}
              className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              {showApvForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
              <span>결재선 규칙 추가</span>
            </button>
          )}
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        <button
          type="button"
          onClick={() => setTab("staff")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
            tab === "staff"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          교직원 업무 · 내선 검색 ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("approval")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
            tab === "approval"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          NEIS · 에듀파인 결재선 한눈표 ({approvalLines.length})
        </button>
      </div>

      {/* Staff Search Tab */}
      {tab === "staff" && (
        <div className="space-y-4">
          <div className="flat-card p-5 space-y-3">
            <div className="relative">
              <MagnifyingGlass
                size={17}
                weight="bold"
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#787774]"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="성명, 내선번호(예: 202), 부서, 담임반, 담당업무 키워드 검색..."
                className="field-input pl-10 text-[14px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-mono-meta text-[#787774] mr-1">자주 찾는 업무:</span>
              {QUICK_KEYWORDS.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => setQuery(query === kw ? "" : kw)}
                  className={`px-2 py-0.5 rounded text-[12px] border transition-colors ${
                    query === kw
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-[#F7F6F3] text-[#5C5B58] border-[#EAEAEA] hover:bg-[#EFECE6]"
                  }`}
                >
                  {kw}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#EAEAEA]">
              <button
                type="button"
                onClick={() => setDeptFilter("ALL")}
                className={`px-2.5 py-1 rounded text-[12px] border ${
                  deptFilter === "ALL"
                    ? "bg-[#111111] text-white border-[#111111]"
                    : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                }`}
              >
                전체 부서
              </button>
              {departments.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDeptFilter(d.id)}
                  className={`px-2.5 py-1 rounded text-[12px] border ${
                    deptFilter === d.id
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#5C5B58] border-[#EAEAEA] hover:bg-[#F7F6F3]"
                  }`}
                >
                  {d.name}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-[13.5px] text-[#787774]">불러오는 중...</div>
          ) : filteredStaff.length === 0 ? (
            <div className="flat-card p-10 text-center text-[13.5px] text-[#787774]">
              검색 조건과 일치하는 교직원이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredStaff.map((s) => (
                <div key={s.id} className="flat-card p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[16px] font-semibold text-[#111111]">
                        {s.name}{" "}
                        <span className="text-[12.5px] font-normal text-[#787774]">
                          · {s.jobTitle}
                        </span>
                      </div>
                      <div className="font-mono-meta text-[12px] text-[#787774]">{s.email}</div>
                    </div>

                    <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F7F6F3] border border-[#EAEAEA] font-mono-meta text-[13px] font-semibold text-[#111111] shrink-0">
                      <Phone size={13} weight="bold" />
                      <span>{s.extensionNumber || "-"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {s.deptNames.map((dn) => (
                      <span
                        key={dn}
                        className="text-[11px] px-2 py-0.5 rounded bg-[#EFECE6] text-[#2F3437] font-medium"
                      >
                        {dn}
                      </span>
                    ))}
                    {s.dutyKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="text-[11.5px] px-2 py-0.5 rounded bg-[#E1F3FE] text-[#1F6C9F]"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Approval Lines Tab */}
      {tab === "approval" && (
        <div className="space-y-4">
          {showApvForm && isAdmin && (
            <form onSubmit={handleAddApprovalLine} className="flat-card p-6 space-y-4">
              <div className="text-[14.5px] font-semibold text-[#111111]">
                새 NEIS·에듀파인 결재선 규칙 등록 (관리자)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">분류</label>
                  <select
                    value={newCat}
                    onChange={(e) => setNewCat(e.target.value as ApprovalCategory)}
                    className="field-input"
                  >
                    <option value="복무">복무</option>
                    <option value="출장">출장</option>
                    <option value="예산·회계">예산·회계</option>
                    <option value="학사·평가">학사·평가</option>
                    <option value="기타">기타</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[12px] text-[#5C5B58] mb-1">사례명 *</label>
                  <input
                    type="text"
                    required
                    value={newCaseName}
                    onChange={(e) => setNewCaseName(e.target.value)}
                    placeholder="예: 초과근무 사전신청 및 사후확인"
                    className="field-input"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">적용 조건</label>
                  <input
                    type="text"
                    value={newCondition}
                    onChange={(e) => setNewCondition(e.target.value)}
                    placeholder="예: 평일 1시간 공제 / 휴일 1시간 이상"
                    className="field-input"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">
                    결재 단계 (쉼표로 구분) *
                  </label>
                  <input
                    type="text"
                    required
                    value={newStepsText}
                    onChange={(e) => setNewStepsText(e.target.value)}
                    className="field-input"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">주의사항 / 감사 체크 포인트</label>
                <input
                  type="text"
                  value={newRefNote}
                  onChange={(e) => setNewRefNote(e.target.value)}
                  className="field-input"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowApvForm(false)}
                  className="btn-secondary px-4 py-1.5 text-[13px]"
                >
                  취소
                </button>
                <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">
                  규칙 저장
                </button>
              </div>
            </form>
          )}

          {/* Legend & Filters */}
          <div className="flat-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {APPROVAL_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatFilter(c)}
                  className={`px-2.5 py-1 rounded text-[12px] border ${
                    catFilter === c
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                  }`}
                >
                  {c === "ALL" ? "전체" : c}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-[11.5px] text-[#787774]">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded border border-[#2F3437] bg-white" />
                기안·검토·협조
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-[#111111]" />
                전결·최종결재
              </span>
            </div>
          </div>

          <div className="relative">
            <MagnifyingGlass
              size={16}
              weight="bold"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#787774]"
            />
            <input
              type="text"
              value={apvQuery}
              onChange={(e) => setApvQuery(e.target.value)}
              placeholder="결재 사례 검색 (예: 병가, 관외출장, 품의, 제41조)..."
              className="field-input pl-10"
            />
          </div>

          <div className="space-y-3">
            {filteredApprovalLines.map((rule) => (
              <div key={rule.id} className="flat-card p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono-meta px-2 py-0.5 rounded bg-[#EFECE6] text-[#2F3437]">
                        {rule.category}
                      </span>
                      <h3 className="text-[15.5px] font-semibold text-[#111111]">
                        {rule.caseName}
                      </h3>
                    </div>
                    {rule.conditionNote && (
                      <p className="text-[12.5px] text-[#787774]">{rule.conditionNote}</p>
                    )}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteApprovalLine(rule.id)}
                      className="p-1.5 rounded hover:bg-[#FDEBEC] text-[#787774] hover:text-[#9F2F2D]"
                      title="삭제"
                    >
                      <Trash size={15} />
                    </button>
                  )}
                </div>

                {/* Visual Approval Step Flow */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {rule.steps.map((step, idx) => {
                    const isApprove = step.kind === "APPROVE";
                    const isCoop = step.kind === "COOP";
                    return (
                      <div key={`${step.role}-${idx}`} className="inline-flex items-center gap-2">
                        <div
                          className="px-3 py-1.5 rounded-md text-[12.5px] font-medium border flex items-center gap-1.5"
                          style={
                            isApprove
                              ? {
                                  backgroundColor: "#111111",
                                  borderColor: "#111111",
                                  color: "#FFFFFF",
                                }
                              : isCoop
                              ? {
                                  backgroundColor: "#FBF3DB",
                                  borderColor: "#E5D3A1",
                                  color: "#956400",
                                }
                              : {
                                  backgroundColor: "#FFFFFF",
                                  borderColor: "#D7D6D1",
                                  color: "#2F3437",
                                }
                          }
                        >
                          <span className="font-mono-meta text-[10px] opacity-75">
                            {STEP_KIND_LABEL[step.kind]}
                          </span>
                          <span>{step.role}</span>
                        </div>
                        {idx < rule.steps.length - 1 && (
                          <ArrowRight size={14} weight="bold" className="text-[#9B9A97]" />
                        )}
                      </div>
                    );
                  })}
                </div>

                {rule.referenceNote && (
                  <div className="text-[12.5px] text-[#5C5B58] bg-[#F7F6F3] border border-[#EAEAEA] rounded px-3 py-2">
                    참고: {rule.referenceNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
