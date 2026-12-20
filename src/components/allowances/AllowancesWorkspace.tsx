"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle,
  DownloadSimple,
  FileXls,
  Plus,
  Trash,
  UploadSimple,
  Warning,
  X,
  XCircle,
} from "@phosphor-icons/react";
import type {
  AllowanceActivity,
  AllowanceCategory,
  AllowanceConfig,
  LeaveKind,
  StaffLeaveRecord,
} from "@/types/domain";
import type { AllowanceVerificationResult, VerificationStatus } from "@/lib/allowances/verifier";

interface Payload {
  config: AllowanceConfig;
  activities: AllowanceActivity[];
  leaves: StaffLeaveRecord[];
  verification: AllowanceVerificationResult;
  teachers: { id: string; name: string; jobTitle: string }[];
}

const STATUS_STYLE: Record<VerificationStatus, { label: string; bg: string; color: string }> = {
  PAYABLE: { label: "지급가능", bg: "#EDF3EC", color: "#346538" },
  PARTIAL_OK: { label: "중복제외 가능", bg: "#E1F3FE", color: "#1F6C9F" },
  BLOCKED_OVERLAP: { label: "지급불가(중복)", bg: "#FDEBEC", color: "#9F2F2D" },
  BLOCKED_SHORT: { label: "지급불가(시간미달)", bg: "#FBF3DB", color: "#956400" },
};

const CATEGORIES: AllowanceCategory[] = ["보결수당", "교과보충", "최성보", "방과후"];
const LEAVE_KINDS: LeaveKind[] = ["출장", "연가", "병가", "조퇴/외출", "연수/전학공", "초과근무"];

export function AllowancesWorkspace({ canEditConfig }: { canEditConfig: boolean }) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"verify" | "summary" | "ledger">("verify");
  const [statusFilter, setStatusFilter] = useState<"ALL" | VerificationStatus>("ALL");
  const [toast, setToast] = useState("");

  // Add Activity form
  const [showActForm, setShowActForm] = useState(false);
  const [actDate, setActDate] = useState("2026-12-21");
  const [actTeacher, setActTeacher] = useState("");
  const [actCat, setActCat] = useState<AllowanceCategory>("최성보");
  const [actProgram, setActProgram] = useState("");
  const [actStart, setActStart] = useState("16:30");
  const [actEnd, setActEnd] = useState("17:30");
  const [actNote, setActNote] = useState("");

  // Add Leave form
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [lvDate, setLvDate] = useState("2026-12-21");
  const [lvTeacher, setLvTeacher] = useState("");
  const [lvKind, setLvKind] = useState<LeaveKind>("출장");
  const [lvTitle, setLvTitle] = useState("");
  const [lvStart, setLvStart] = useState("14:00");
  const [lvEnd, setLvEnd] = useState("17:00");

  // Config editor
  const [minMinutes, setMinMinutes] = useState(50);
  const [rates, setRates] = useState<Record<AllowanceCategory, number>>({
    보결수당: 15000,
    교과보충: 40000,
    최성보: 40000,
    방과후: 35000,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/allowances");
      if (!res.ok) return;
      const json = (await res.json()) as Payload;
      setData(json);
      setMinMinutes(json.config.minMinutesPerHour);
      setRates(json.config.hourlyRates);
      if (json.teachers.length > 0) {
        setActTeacher((p) => p || json.teachers[0].name);
        setLvTeacher((p) => p || json.teachers[0].name);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function handleAddActivity(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/allowances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "activity",
        date: actDate,
        teacherName: actTeacher,
        category: actCat,
        programName: actProgram,
        startTime: actStart,
        endTime: actEnd,
        note: actNote,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "활동 등록 실패");
      return;
    }
    setActProgram("");
    setActNote("");
    setShowActForm(false);
    showToast("교육활동 내역이 추가되고 자동 검증되었습니다.");
    await loadData();
  }

  async function handleAddLeave(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/allowances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "leave",
        date: lvDate,
        teacherName: lvTeacher,
        leaveKind: lvKind,
        title: lvTitle,
        startTime: lvStart,
        endTime: lvEnd,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "복무 등록 실패");
      return;
    }
    setLvTitle("");
    setShowLeaveForm(false);
    showToast("복무/연수 기록이 추가되고 중복 검증에 반영되었습니다.");
    await loadData();
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/allowances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "config",
        minMinutesPerHour: Number(minMinutes),
        hourlyRates: {
          보결수당: Number(rates.보결수당),
          교과보충: Number(rates.교과보충),
          최성보: Number(rates.최성보),
          방과후: Number(rates.방과후),
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "단가 저장 실패");
      return;
    }
    showToast("인정 기준 및 단가가 저장되어 전체 재계산되었습니다.");
    await loadData();
  }

  async function handleExcelUpload(target: "activity" | "leave" | "neis_leave", file: File) {
    const fd = new FormData();
    fd.append("target", target);
    fd.append("file", file);
    const res = await fetch("/api/allowances", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "엑셀 업로드 실패");
      return;
    }
    const formatNote = json.detectedFormat ? ` (${json.detectedFormat})` : "";
    showToast(`${json.addedCount}건이 업로드되어 자동 검증되었습니다.${formatNote}`);
    await loadData();
  }

  async function handleDelete(kind: "activity" | "leave", id: string) {
    const res = await fetch(`/api/allowances?kind=${kind}&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("삭제되었습니다.");
      await loadData();
    }
  }

  if (loading || !data) {
    return <div className="py-20 text-center text-[14px] text-[#787774]">수당 검증 데이터를 불러오는 중...</div>;
  }

  const { verification, leaves, teachers } = data;
  const filteredRows =
    statusFilter === "ALL"
      ? verification.rows
      : verification.rows.filter((r) => r.status === statusFilter);

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            ALLOWANCE OVERLAP VERIFIER &amp; SETTLEMENT
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            교육활동 수당 복무 중복 자동 검증
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            보결·교과보충·최성보·방과후 활동과 NEIS 복무(출장·연가·조퇴)·연수/전학공 시간을 자동 대조해 부당지급 감사 리스크를 사전에 차단합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          <a
            href="/api/allowances/export"
            className="btn-primary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            <FileXls size={15} weight="bold" />
            <span>정산·검증 엑셀 다운로드</span>
          </a>
        </div>
      </header>

      {/* Summary Bento */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="flat-card p-5 space-y-1">
          <div className="text-[12px] text-[#787774]">전체 검증 대상</div>
          <div className="font-mono-meta text-2xl font-medium text-[#111111]">
            {verification.totals.totalActivities}
            <span className="text-[12px] font-normal text-[#787774] ml-1">건</span>
          </div>
        </div>
        <div className="flat-card p-5 space-y-1">
          <div className="text-[12px] text-[#346538] flex items-center gap-1">
            <CheckCircle size={14} weight="bold" />
            <span>정상 지급가능</span>
          </div>
          <div className="font-mono-meta text-2xl font-medium text-[#111111]">
            {verification.totals.payableCount}
            <span className="text-[12px] font-normal text-[#787774] ml-1">
              건 (+중복제외 {verification.totals.partialCount})
            </span>
          </div>
        </div>
        <div className="flat-card p-5 space-y-1">
          <div className="text-[12px] text-[#9F2F2D] flex items-center gap-1">
            <Warning size={14} weight="bold" />
            <span>지급불가 (중복·미달)</span>
          </div>
          <div className="font-mono-meta text-2xl font-medium text-[#9F2F2D]">
            {verification.totals.blockedCount}
            <span className="text-[12px] font-normal text-[#787774] ml-1">건</span>
          </div>
        </div>
        <div className="flat-card p-5 space-y-1">
          <div className="text-[12px] text-[#787774]">총 지급 예정액</div>
          <div className="font-mono-meta text-2xl font-medium text-[#111111]">
            {verification.totals.totalPayableAmount.toLocaleString("ko-KR")}
            <span className="text-[12px] font-normal text-[#787774] ml-1">원</span>
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAEAEA]">
        <div className="flex items-center gap-1">
          {(
            [
              { id: "verify", label: `시간 중복 검증표 (${verification.rows.length})` },
              { id: "summary", label: `교직원별 수당 집계 (${verification.summaries.length})` },
              { id: "ledger", label: `복무·연수 원장 & 단가 설정 (${leaves.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
                tab === t.id
                  ? "border-[#111111] text-[#111111] font-semibold"
                  : "border-transparent text-[#787774] hover:text-[#111111]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pb-1.5">
          <button
            type="button"
            onClick={() => setShowActForm((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
          >
            {showActForm ? <X size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
            <span>활동 추가</span>
          </button>
          <button
            type="button"
            onClick={() => setShowLeaveForm((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
          >
            {showLeaveForm ? <X size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
            <span>복무/연수 추가</span>
          </button>
        </div>
      </div>

      {/* Inline Add Activity Form */}
      {showActForm && (
        <form onSubmit={handleAddActivity} className="flat-card p-5 space-y-3">
          <div className="text-[14px] font-semibold text-[#111111]">교육활동 / 보결 내역 추가</div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <input type="date" required value={actDate} onChange={(e) => setActDate(e.target.value)} className="field-input font-mono-meta" />
            <select value={actTeacher} onChange={(e) => setActTeacher(e.target.value)} className="field-input">
              {teachers.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <select value={actCat} onChange={(e) => setActCat(e.target.value as AllowanceCategory)} className="field-input">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="text" required value={actProgram} onChange={(e) => setActProgram(e.target.value)} placeholder="수업/보결명" className="field-input sm:col-span-3" />
            <input type="time" required value={actStart} onChange={(e) => setActStart(e.target.value)} className="field-input font-mono-meta" />
            <input type="time" required value={actEnd} onChange={(e) => setActEnd(e.target.value)} className="field-input font-mono-meta" />
            <input type="text" value={actNote} onChange={(e) => setActNote(e.target.value)} placeholder="비고(선택)" className="field-input sm:col-span-3" />
            <button type="submit" className="btn-primary py-2 text-[13px]">추가·검증</button>
          </div>
        </form>
      )}

      {/* Inline Add Leave Form */}
      {showLeaveForm && (
        <form onSubmit={handleAddLeave} className="flat-card p-5 space-y-3">
          <div className="text-[14px] font-semibold text-[#111111]">NEIS 복무 / 연수·전학공 기록 추가</div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <input type="date" required value={lvDate} onChange={(e) => setLvDate(e.target.value)} className="field-input font-mono-meta" />
            <select value={lvTeacher} onChange={(e) => setLvTeacher(e.target.value)} className="field-input">
              {teachers.map((t) => (
                <option key={t.id} value={t.name}>{t.name}</option>
              ))}
            </select>
            <select value={lvKind} onChange={(e) => setLvKind(e.target.value as LeaveKind)} className="field-input">
              {LEAVE_KINDS.map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
            <input type="text" required value={lvTitle} onChange={(e) => setLvTitle(e.target.value)} placeholder="출장/연수/복무 사유" className="field-input sm:col-span-3" />
            <input type="time" required value={lvStart} onChange={(e) => setLvStart(e.target.value)} className="field-input font-mono-meta" />
            <input type="time" required value={lvEnd} onChange={(e) => setLvEnd(e.target.value)} className="field-input font-mono-meta" />
            <div className="sm:col-span-3 text-[12px] text-[#787774] flex items-center">
              출장·연가·병가·조퇴와 겹치면 즉시 지급불가, 연수/전학공과 중첩 시 제외 후 순수 시간 재계산
            </div>
            <button type="submit" className="btn-primary py-2 text-[13px]">기록 추가</button>
          </div>
        </form>
      )}

      {/* TAB 1: Verification Table */}
      {tab === "verify" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "PAYABLE", "PARTIAL_OK", "BLOCKED_OVERLAP", "BLOCKED_SHORT"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 rounded text-[12px] border ${
                    statusFilter === s
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                  }`}
                >
                  {s === "ALL" ? "전체" : STATUS_STYLE[s].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-[12px]">
              <a href="/api/allowances/export?sample=activity" className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1">
                <DownloadSimple size={13} weight="bold" />
                활동 양식
              </a>
              <label className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer">
                <UploadSimple size={13} weight="bold" />
                활동 엑셀 업로드
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleExcelUpload("activity", f);
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-3 py-2.5 font-medium text-[#2F3437]">판정</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437]">일자 / 시간</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437]">성명</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437]">구분 / 프로그램</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437] text-right">총/순수(분)</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437] text-right">지급예정액</th>
                    <th className="px-3 py-2.5 font-medium text-[#2F3437]">검증 사유</th>
                    <th className="px-2 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {filteredRows.map((r) => {
                    const st = STATUS_STYLE[r.status];
                    return (
                      <tr key={r.activity.id} className="hover:bg-[#FBFBFA]">
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span
                            className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                            style={{ backgroundColor: st.bg, color: st.color }}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono-meta text-[12px] whitespace-nowrap">
                          <div className="text-[#111111]">{r.activity.date}</div>
                          <div className="text-[#787774]">
                            {r.activity.startTime}~{r.activity.endTime}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-semibold text-[#111111] whitespace-nowrap">
                          {r.activity.teacherName}
                        </td>
                        <td className="px-3 py-3">
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58] mr-1.5">
                            {r.activity.category}
                          </span>
                          <span className="text-[#2F3437]">{r.activity.programName}</span>
                        </td>
                        <td className="px-3 py-3 font-mono-meta text-[12px] text-right whitespace-nowrap">
                          <span className="text-[#787774]">{r.rawMinutes}분 / </span>
                          <span className={r.totalOverlapMinutes > 0 ? "text-[#9F2F2D] font-semibold" : "text-[#111111]"}>
                            {r.netMinutes}분
                          </span>
                          <div className="text-[11px] text-[#787774]">인정 {r.recognizedHours}h</div>
                        </td>
                        <td className="px-3 py-3 font-mono-meta text-[12.5px] text-right whitespace-nowrap font-medium text-[#111111]">
                          {r.payableAmount.toLocaleString("ko-KR")}원
                        </td>
                        <td className="px-3 py-3 text-[12px] text-[#5C5B58] max-w-xs">
                          {r.reasons.join(" · ")}
                        </td>
                        <td className="px-2 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete("activity", r.activity.id)}
                            className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                            title="삭제"
                          >
                            <Trash size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* TAB 2: Staff Summary */}
      {tab === "summary" && (
        <section className="flat-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                  <th className="px-4 py-2.5 font-medium text-[#2F3437]">성명</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">전체/지급/제외</th>
                  <th className="px-4 py-2.5 font-medium text-[#2F3437] text-right">인정시간</th>
                  {CATEGORIES.map((c) => (
                    <th key={c} className="px-4 py-2.5 font-medium text-[#2F3437] text-right">{c}</th>
                  ))}
                  <th className="px-4 py-2.5 font-medium text-[#111111] text-right">지급 합계</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {verification.summaries.map((s) => (
                  <tr key={s.teacherName} className="hover:bg-[#FBFBFA]">
                    <td className="px-4 py-3 font-semibold text-[#111111]">{s.teacherName}</td>
                    <td className="px-4 py-3 font-mono-meta text-[12px] text-right">
                      {s.totalSessions} / <span className="text-[#346538]">{s.payableSessions}</span> /{" "}
                      <span className={s.blockedSessions > 0 ? "text-[#9F2F2D]" : "text-[#787774]"}>
                        {s.blockedSessions}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-meta text-right">{s.totalRecognizedHours}h</td>
                    {CATEGORIES.map((c) => (
                      <td key={c} className="px-4 py-3 font-mono-meta text-[12px] text-right text-[#5C5B58]">
                        {s.byCategory[c].toLocaleString("ko-KR")}
                      </td>
                    ))}
                    <td className="px-4 py-3 font-mono-meta font-semibold text-right text-[#111111]">
                      {s.totalPayableAmount.toLocaleString("ko-KR")}원
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: Leave Ledger & Config */}
      {tab === "ledger" && (
        <div className="space-y-6">
          <form onSubmit={handleSaveConfig} className="flat-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[14.5px] font-semibold text-[#111111]">
                인정 기준 및 항목별 시간당 단가 설정
              </div>
              {!canEditConfig && (
                <span className="text-[12px] text-[#787774]">관리자·부장 계정에서 수정 가능</span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-[11.5px] text-[#5C5B58] mb-1">1시간 인정 기준(분)</label>
                <input
                  type="number"
                  disabled={!canEditConfig}
                  value={minMinutes}
                  onChange={(e) => setMinMinutes(Number(e.target.value))}
                  className="field-input font-mono-meta"
                />
              </div>
              {CATEGORIES.map((c) => (
                <div key={c}>
                  <label className="block text-[11.5px] text-[#5C5B58] mb-1">{c} 단가(원)</label>
                  <input
                    type="number"
                    disabled={!canEditConfig}
                    value={rates[c]}
                    onChange={(e) => setRates({ ...rates, [c]: Number(e.target.value) })}
                    className="field-input font-mono-meta"
                  />
                </div>
              ))}
            </div>
            {canEditConfig && (
              <div className="flex justify-end">
                <button type="submit" className="btn-primary px-4 py-1.5 text-[12.5px]">
                  기준 저장 및 전체 재검증
                </button>
              </div>
            )}
          </form>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                NEIS 복무 · 연수/전학공 대조 원장 ({leaves.length}건)
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <a href="/api/allowances/export?type=sample_neis_leave" className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1">
                  <DownloadSimple size={13} weight="bold" />
                  NEIS 양식
                </a>
                <label className="btn-primary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer">
                  <UploadSimple size={13} weight="bold" />
                  NEIS 복무 엑셀 업로드
                  <input
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleExcelUpload("neis_leave", f);
                      e.target.value = "";
                    }}
                  />
                </label>
                <a href="/api/allowances/export?sample=leave" className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1">
                  <DownloadSimple size={13} weight="bold" />
                  기본 양식
                </a>
                <label className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer">
                  <UploadSimple size={13} weight="bold" />
                  기본 업로드
                  <input
                    type="file"
                    accept=".xlsx"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleExcelUpload("leave", f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flat-card divide-y divide-[#EAEAEA]">
              {leaves.map((lv) => (
                <div key={lv.id} className="px-4 py-3 flex items-center justify-between gap-3 text-[13px]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={
                        lv.kind === "연수/전학공"
                          ? { backgroundColor: "#E1F3FE", color: "#1F6C9F" }
                          : { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                      }
                    >
                      {lv.kind}
                    </span>
                    <span className="font-mono-meta text-[12px] text-[#5C5B58]">
                      {lv.date} {lv.startTime}~{lv.endTime}
                    </span>
                    <span className="font-semibold text-[#111111]">{lv.teacherName}</span>
                    <span className="text-[#2F3437]">{lv.title}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete("leave", lv.id)}
                    className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                    title="삭제"
                  >
                    <XCircle size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
