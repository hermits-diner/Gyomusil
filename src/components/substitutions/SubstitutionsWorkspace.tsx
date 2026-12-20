"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowsLeftRight,
  CalendarPlus,
  CheckCircle,
  DownloadSimple,
  FileText,
  Lightning,
  Plus,
  Trash,
  UploadSimple,
  XCircle,
} from "@phosphor-icons/react";
import type { StaffLeaveRecord, SubstitutionRecord, TimetableEntry, WeekdayKey } from "@/types/domain";

interface TeacherOption {
  id: string;
  name: string;
  jobTitle: string;
  subjectDept: string;
}

interface Candidate {
  teacherId: string;
  teacherName: string;
  jobTitle: string;
  subjectDept: string;
  matchType: "FREE_SAME_SUBJECT" | "CLASS_SWAP" | "FREE_SAME_GRADE" | "FREE_OTHER";
  matchLabel: string;
  score: number;
  monthlySubCount: number;
  weeklyLoad: number;
  swapOptions: { weekday: WeekdayKey; period: number; subjectName: string }[];
  reason: string;
}

interface FairnessRow {
  teacherId: string;
  teacherName: string;
  subjectDept: string;
  substituteCount: number;
  swapCount: number;
  absentCount: number;
  totalHandled: number;
}

interface Payload {
  substitutions: SubstitutionRecord[];
  timetableEntries: TimetableEntry[];
  leaves: StaffLeaveRecord[];
  teachers: TeacherOption[];
  fairness: FairnessRow[];
  recommendationsById: Record<string, Candidate[]>;
}

const WEEKDAY_KO: Record<WeekdayKey, string> = {
  MON: "월",
  TUE: "화",
  WED: "수",
  THU: "목",
  FRI: "금",
};

const WEEKDAYS: WeekdayKey[] = ["MON", "TUE", "WED", "THU", "FRI"];
const PERIODS = [1, 2, 3, 4, 5, 6, 7];

const STATUS_BADGE: Record<SubstitutionRecord["status"], { label: string; bg: string; color: string }> = {
  OPEN: { label: "배정대기", bg: "#FDEBEC", color: "#9F2F2D" },
  REQUESTED: { label: "요청중", bg: "#FBF3DB", color: "#8A6518" },
  ACCEPTED: { label: "배정완료", bg: "#EDF3EC", color: "#346538" },
  COMPLETED: { label: "수업완료", bg: "#E1F3FE", color: "#1F6C9F" },
  CANCELLED: { label: "취소", bg: "#EFECE6", color: "#787774" },
};

const MATCH_BADGE: Record<Candidate["matchType"], { bg: string; color: string }> = {
  FREE_SAME_SUBJECT: { bg: "#EDF3EC", color: "#346538" },
  CLASS_SWAP: { bg: "#E1F3FE", color: "#1F6C9F" },
  FREE_SAME_GRADE: { bg: "#FBF3DB", color: "#8A6518" },
  FREE_OTHER: { bg: "#EFECE6", color: "#5C5B58" },
};

export function SubstitutionsWorkspace() {
  const [tab, setTab] = useState<"subs" | "timetable" | "fairness">("subs");
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>("");
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [newDate, setNewDate] = useState("2026-12-23");
  const [newPeriod, setNewPeriod] = useState(2);
  const [newAbsentId, setNewAbsentId] = useState("");
  const [newClassName, setNewClassName] = useState("1-1");
  const [newSubjectName, setNewSubjectName] = useState("공통수학2");
  const [newReason, setNewReason] = useState("관외출장");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/substitutions");
    if (res.ok) {
      const json = (await res.json()) as Payload;
      setData(json);
      if (!selectedTeacherId && json.teachers[0]) {
        setSelectedTeacherId(json.teachers[0].id);
      }
      if (!newAbsentId && json.teachers[0]) {
        setNewAbsentId(json.teachers[0].id);
      }
      const firstOpen = json.substitutions.find((s) => s.status === "OPEN");
      if (firstOpen) {
        setExpandedId((prev) => prev ?? firstOpen.id);
      }
    }
    setLoading(false);
  }, [newAbsentId, selectedTeacherId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleUpload(target: "timetable" | "neis_leave", file: File) {
    const fd = new FormData();
    fd.append("target", target);
    fd.append("file", file);
    if (target === "neis_leave") {
      fd.append("autoExtract", "true");
    }
    const res = await fetch("/api/substitutions", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "업로드 실패");
      return;
    }
    if (target === "timetable") {
      showToast(`시간표 ${json.addedCount}시수 업로드 완료 (${json.detectedFormat})`);
    } else {
      showToast(
        `NEIS 복무 ${json.addedCount}건 연동, 결강 ${json.extractedCount}건 자동 추출 완료`
      );
    }
    await loadData();
  }

  async function handleCreateSub(e: React.FormEvent) {
    e.preventDefault();
    const teacher = data?.teachers.find((t) => t.id === newAbsentId);
    const res = await fetch("/api/substitutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "create_substitution",
        date: newDate,
        period: Number(newPeriod),
        absentTeacherId: newAbsentId,
        className: newClassName,
        subjectName: newSubjectName,
        subjectDept: teacher?.subjectDept ?? "",
        absenceReason: newReason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "등록 실패");
      return;
    }
    setShowCreateForm(false);
    setExpandedId(json.record.id);
    showToast("결강이 등록되고 공강/교환 추천이 계산되었습니다.");
    await loadData();
  }

  async function handleAssign(
    subId: string,
    candidate: Candidate,
    kindType: "SUBSTITUTE" | "SWAP"
  ) {
    const swapOpt = candidate.swapOptions[0];
    const res = await fetch("/api/substitutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "assign",
        substitutionId: subId,
        substituteTeacherId: candidate.teacherId,
        kindType,
        swapPeriod: kindType === "SWAP" && swapOpt ? swapOpt.period : undefined,
        status: "ACCEPTED",
        notify: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "배정 실패");
      return;
    }
    showToast(
      kindType === "SUBSTITUTE"
        ? `${candidate.teacherName} 선생님 보결 배정 완료 · 수당 검증(/allowances) 자동 반영`
        : `${candidate.teacherName} 선생님 수업교환 배정 완료`
    );
    await loadData();
  }

  async function handleExtractFromLeave(leaveId: string) {
    const res = await fetch("/api/substitutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "extract_from_leave", leaveId }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "추출 실패");
      return;
    }
    showToast(
      json.createdCount > 0
        ? `복무와 겹치는 수업 ${json.createdCount}건을 결강으로 자동 등록했습니다.`
        : "새로 추출할 겹치는 수업이 없습니다."
    );
    await loadData();
  }

  async function handleDeleteSub(id: string) {
    const res = await fetch(`/api/substitutions?kind=substitution&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("결강 내역(및 연동 보결수당)이 삭제되었습니다.");
      await loadData();
    }
  }

  async function handleStatusChange(id: string, status: SubstitutionRecord["status"]) {
    const res = await fetch("/api/substitutions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "update_status", substitutionId: id, status }),
    });
    if (res.ok) {
      showToast("상태가 변경되었습니다.");
      await loadData();
    }
  }

  if (loading || !data) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        결·보강 및 시간표 데이터를 불러오는 중...
      </div>
    );
  }

  const openCount = data.substitutions.filter(
    (s) => s.status === "OPEN" || s.status === "REQUESTED"
  ).length;
  const linkedAllowanceCount = data.substitutions.filter((s) =>
    Boolean(s.linkedAllowanceActivityId)
  ).length;

  const teacherEntries = data.timetableEntries.filter((e) => e.teacherId === selectedTeacherId);
  const cellMap = new Map<string, TimetableEntry>();
  for (const e of teacherEntries) {
    cellMap.set(`${e.weekday}-${e.period}`, e);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            Timetable · Substitutions · Allowances
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            결·보강 자동 추천 & 수당 연동
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            컴시간/나이스 시간표와 NEIS 복무를 대조해 공강·동교과 보결 및 수업교환 후보를 자동 추천하고, 확정 즉시 보결수당 검증 원장에 반영합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <a
            href="/api/substitutions/export?format=xlsx"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <DownloadSimple size={14} weight="bold" />
            대장 XLSX
          </a>
          <a
            href="/api/substitutions/export?format=hwpx"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <FileText size={14} weight="bold" />
            대장 HWPX
          </a>
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="btn-primary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <Plus size={14} weight="bold" />
            결강 등록
          </button>
        </div>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">배정 대기 결강</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#9F2F2D] mt-1">
            {openCount}건
          </div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">전체 결·보강 내역</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
            {data.substitutions.length}건
          </div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">보결수당 자동 연동</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono-meta text-2xl font-semibold text-[#346538]">
              {linkedAllowanceCount}건
            </span>
            <Link href="/allowances" className="text-[11.5px] text-[#5C5B58] underline">
              검증 보기
            </Link>
          </div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">등록된 주간 시간표</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
            {data.timetableEntries.length}시수
          </div>
        </div>
      </div>

      {/* Quick Upload Bar */}
      <section className="flat-card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="text-[12.5px] text-[#5C5B58]">
          <span className="font-semibold text-[#111111]">나이스·컴시간 스마트 업로드:</span>{" "}
          복무 엑셀을 올리면 겹치는 수업이 자동 결강 추출됩니다.
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <a
            href="/api/substitutions/export?format=sample_neis_leave"
            className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1"
          >
            <DownloadSimple size={13} weight="bold" />
            NEIS 복무 예시
          </a>
          <label className="btn-primary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer">
            <UploadSimple size={13} weight="bold" />
            NEIS 복무 업로드 & 결강 추출
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload("neis_leave", f);
                e.target.value = "";
              }}
            />
          </label>
          <a
            href="/api/substitutions/export?format=sample_timetable"
            className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1"
          >
            <DownloadSimple size={13} weight="bold" />
            시간표 예시
          </a>
          <label className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer">
            <UploadSimple size={13} weight="bold" />
            시간표 업로드
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload("timetable", f);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </section>

      {/* Manual Create Form */}
      {showCreateForm && (
        <form onSubmit={handleCreateSub} className="flat-card p-5 space-y-4">
          <div className="text-[14px] font-semibold text-[#111111]">수동 결강 등록</div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">일자</label>
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="field-input font-mono-meta"
              />
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">교시</label>
              <select
                value={newPeriod}
                onChange={(e) => setNewPeriod(Number(e.target.value))}
                className="field-input"
              >
                {PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}교시
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">결강 교사</label>
              <select
                value={newAbsentId}
                onChange={(e) => setNewAbsentId(e.target.value)}
                className="field-input"
              >
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.subjectDept})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">학반</label>
              <input
                type="text"
                required
                value={newClassName}
                onChange={(e) => setNewClassName(e.target.value)}
                placeholder="1-1"
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">과목명</label>
              <input
                type="text"
                required
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">결강 사유</label>
              <input
                type="text"
                required
                value={newReason}
                onChange={(e) => setNewReason(e.target.value)}
                className="field-input"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="btn-secondary px-3 py-1.5 text-[12.5px]"
            >
              취소
            </button>
            <button type="submit" className="btn-primary px-4 py-1.5 text-[12.5px]">
              등록 및 후보 추천
            </button>
          </div>
        </form>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "subs", label: `결·보강 처리 및 추천 (${data.substitutions.length})` },
          { key: "timetable", label: "교사 주간 시간표" },
          { key: "fairness", label: "교사별 보결 누적" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key as typeof tab)}
            className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
              tab === t.key
                ? "border-[#111111] text-[#111111] font-semibold"
                : "border-transparent text-[#787774] hover:text-[#111111]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Substitutions */}
      {tab === "subs" && (
        <div className="space-y-4">
          {data.substitutions.map((s) => {
            const badge = STATUS_BADGE[s.status];
            const candidates = data.recommendationsById[s.id] ?? [];
            const isExpanded = expandedId === s.id;

            return (
              <div key={s.id} className="flat-card overflow-hidden">
                <div className="p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: badge.bg, color: badge.color }}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono-meta text-[12px] text-[#5C5B58]">
                        {s.date}({WEEKDAY_KO[s.weekday]}) {s.period}교시
                      </span>
                      <span className="text-[13.5px] font-semibold text-[#111111]">
                        {s.className} {s.subjectName}
                      </span>
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                        {s.subjectDept || "일반"}
                      </span>
                      {s.linkedAllowanceActivityId && (
                        <Link
                          href="/allowances"
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EDF3EC] text-[#346538] inline-flex items-center gap-1"
                        >
                          <CheckCircle size={12} weight="fill" />
                          보결수당 자동연동
                        </Link>
                      )}
                    </div>
                    <div className="text-[12.5px] text-[#5C5B58]">
                      결강: <span className="font-medium text-[#111111]">{s.absentTeacherName}</span>{" "}
                      ({s.absenceReason})
                      {s.substituteTeacherName && (
                        <>
                          {" "}
                          <ArrowsLeftRight size={12} className="inline mx-1" />
                          {s.kind === "SWAP" ? "교환" : "대강"}:{" "}
                          <span className="font-semibold text-[#111111]">
                            {s.substituteTeacherName}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 text-[12px] shrink-0">
                    {(s.status === "OPEN" || s.status === "REQUESTED") && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : s.id)}
                        className="btn-primary px-3 py-1.5 inline-flex items-center gap-1"
                      >
                        <Lightning size={13} weight="bold" />
                        추천 후보 ({candidates.length})
                      </button>
                    )}
                    {s.status === "ACCEPTED" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(s.id, "COMPLETED")}
                        className="btn-secondary px-2.5 py-1.5"
                      >
                        수업완료 처리
                      </button>
                    )}
                    {s.status !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(s.id, "CANCELLED")}
                        className="btn-secondary px-2.5 py-1.5 text-[#787774]"
                        title="취소"
                      >
                        <XCircle size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteSub(s.id)}
                      className="p-1.5 text-[#787774] hover:text-[#9F2F2D]"
                      title="삭제"
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                </div>

                {isExpanded && (s.status === "OPEN" || s.status === "REQUESTED") && (
                  <div className="border-t border-[#EAEAEA] bg-[#FBFBFA] p-4 space-y-2.5">
                    <div className="text-[12px] font-medium text-[#5C5B58]">
                      자동 추천 순위 (동교과 공강 → 수업교환 → 동학년 공강 → 타교과 공강, 누적 보결 횟수 반영)
                    </div>
                    {candidates.length === 0 ? (
                      <div className="text-[12.5px] text-[#787774]">
                        해당 교시 공강 또는 복무 중복 없는 후보 교사가 없습니다.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {candidates.slice(0, 6).map((c) => {
                          const mb = MATCH_BADGE[c.matchType];
                          return (
                            <div
                              key={c.teacherId}
                              className="p-3 rounded-md border border-[#EAEAEA] bg-white flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[13.5px] font-semibold text-[#111111]">
                                    {c.teacherName}
                                  </span>
                                  <span
                                    className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                                    style={{ backgroundColor: mb.bg, color: mb.color }}
                                  >
                                    {c.matchLabel}
                                  </span>
                                  <span className="font-mono-meta text-[11px] text-[#787774]">
                                    점수 {c.score}
                                  </span>
                                </div>
                                <div className="text-[11.5px] text-[#5C5B58] truncate">
                                  {c.reason}
                                </div>
                                <div className="text-[11px] font-mono-meta text-[#9B9A97]">
                                  이달 보결 {c.monthlySubCount}회 · 주당 {c.weeklyLoad}시수
                                </div>
                              </div>
                              <div className="flex flex-col gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleAssign(s.id, c, "SUBSTITUTE")}
                                  className="btn-primary px-2.5 py-1 text-[11.5px]"
                                >
                                  보결 배정
                                </button>
                                {c.swapOptions.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleAssign(s.id, c, "SWAP")}
                                    className="btn-secondary px-2.5 py-1 text-[11.5px]"
                                  >
                                    수업 교환
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Leave quick extract */}
          <div className="pt-2 space-y-2">
            <div className="text-[13px] font-semibold text-[#111111] flex items-center gap-1.5">
              <CalendarPlus size={15} weight="bold" />
              NEIS 복무 원장에서 결강 자동 추출
            </div>
            <div className="flat-card divide-y divide-[#EAEAEA]">
              {data.leaves.slice(0, 6).map((lv) => (
                <div
                  key={lv.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12.5px]"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-meta text-[#5C5B58]">
                      {lv.date} {lv.startTime}~{lv.endTime}
                    </span>
                    <span className="font-semibold text-[#111111]">{lv.teacherName}</span>
                    <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                      {lv.kind}
                    </span>
                    <span className="text-[#5C5B58]">{lv.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExtractFromLeave(lv.id)}
                    className="btn-secondary px-2.5 py-1 text-[11.5px] shrink-0"
                  >
                    결강 추출
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Teacher Timetable Grid */}
      {tab === "timetable" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {data.teachers.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeacherId(t.id)}
                className={`px-3 py-1.5 rounded-md text-[12.5px] border transition-colors ${
                  selectedTeacherId === t.id
                    ? "bg-[#111111] text-white border-[#111111]"
                    : "bg-white text-[#5C5B58] border-[#EAEAEA] hover:text-[#111111]"
                }`}
              >
                {t.name} ({t.subjectDept})
              </button>
            ))}
          </div>

          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA]">
                    <th className="px-3 py-2.5 w-20 text-left font-medium text-[#5C5B58]">교시</th>
                    {WEEKDAYS.map((wd) => (
                      <th key={wd} className="px-3 py-2.5 text-center font-medium text-[#111111]">
                        {WEEKDAY_KO[wd]}요일
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {PERIODS.map((p) => (
                    <tr key={p}>
                      <td className="px-3 py-3 font-mono-meta text-[12px] text-[#787774] bg-[#FBFBFA]">
                        {p}교시
                      </td>
                      {WEEKDAYS.map((wd) => {
                        const entry = cellMap.get(`${wd}-${p}`);
                        return (
                          <td key={wd} className="px-3 py-2.5 text-center border-l border-[#EAEAEA]">
                            {entry ? (
                              <div className="rounded px-2 py-1.5 bg-[#EFECE6] text-[#111111]">
                                <div className="text-[12px] font-semibold">
                                  {entry.className} {entry.subjectName}
                                </div>
                                {entry.roomName && (
                                  <div className="text-[10.5px] text-[#787774]">
                                    {entry.roomName}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-[#C5C4BF]">공강</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Fairness */}
      {tab === "fairness" && (
        <section className="flat-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                  <th className="px-4 py-2.5 font-medium text-[#2F3437]">성명</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437]">교과</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">보결(대강)</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">수업교환</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">결강</th>
                  <th className="px-4 py-2.5 font-medium text-[#111111] text-right">총 처리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {data.fairness.map((f) => (
                  <tr key={f.teacherId} className="hover:bg-[#FBFBFA]">
                    <td className="px-4 py-3 font-semibold text-[#111111]">{f.teacherName}</td>
                    <td className="px-4 py-3 text-[#5C5B58]">{f.subjectDept}</td>
                    <td className="px-4 py-3 font-mono-meta text-right">{f.substituteCount}회</td>
                    <td className="px-4 py-3 font-mono-meta text-right">{f.swapCount}회</td>
                    <td className="px-4 py-3 font-mono-meta text-right text-[#787774]">
                      {f.absentCount}회
                    </td>
                    <td className="px-4 py-3 font-mono-meta font-semibold text-right text-[#111111]">
                      {f.totalHandled}회
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
