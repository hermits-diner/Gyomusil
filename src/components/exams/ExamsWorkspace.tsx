"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  FileDoc,
  FileXls,
  Plus,
  Printer,
  Trash,
  Warning,
  X,
} from "@phosphor-icons/react";
import type {
  ExamManualExclusion,
  ExamPlan,
  ExamRoomType,
  ExamScheduleResult,
  ExamSessionSlot,
} from "@/types/domain";
import type { SyncedExclusionSummary } from "@/lib/exams/scheduler";

interface Payload {
  plans: ExamPlan[];
  activePlan: ExamPlan;
  sessions: ExamSessionSlot[];
  manualExclusions: ExamManualExclusion[];
  syncedExclusions: SyncedExclusionSummary[];
  result: ExamScheduleResult;
  exclusionCollections: { id: string; title: string }[];
  teachers: { id: string; name: string; jobTitle: string }[];
  subjects: string[];
  classes: string[];
}

const ROOM_TYPE_META: Record<ExamRoomType, { label: string; bg: string; color: string }> = {
  HOMEROOM: { label: "원적학반", bg: "#EFECE6", color: "#5C5B58" },
  MOVING_ELECTIVE: { label: "이동시험실", bg: "#E1F3FE", color: "#1F6C9F" },
  SELF_STUDY: { label: "자습반", bg: "#FBF3DB", color: "#956400" },
};

export function ExamsWorkspace({ canManage }: { canManage: boolean }) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [tab, setTab] = useState<"schedule" | "desks" | "fairness" | "exclusions">("schedule");
  const [toast, setToast] = useState("");

  // Settings controls
  const [proctorsPerRoom, setProctorsPerRoom] = useState<1 | 2>(2);
  const [hallwayCount, setHallwayCount] = useState<number>(1);

  // Add session form
  const [showSessionForm, setShowSessionForm] = useState(false);
  const [sDate, setSDate] = useState("2026-12-29");
  const [sPeriod, setSPeriod] = useState(2);
  const [sGrade, setSGrade] = useState("2학년");
  const [sRoomName, setSRoomName] = useState("");
  const [sRoomType, setSRoomType] = useState<ExamRoomType>("MOVING_ELECTIVE");
  const [sSubject, setSSubject] = useState("");
  const [sDept, setSDept] = useState("");
  const [sCount, setSCount] = useState(28);
  const [sCap, setSCap] = useState(28);

  // Add manual exclusion form
  const [showExForm, setShowExForm] = useState(false);
  const [exTeacherId, setExTeacherId] = useState("");
  const [exDate, setExDate] = useState("2026-12-28");
  const [exPeriods, setExPeriods] = useState<number[]>([1]);
  const [exReason, setExReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/exams");
      if (!res.ok) return;
      const json = (await res.json()) as Payload;
      setData(json);
      setProctorsPerRoom(json.activePlan.proctorsPerRoom);
      setHallwayCount(json.activePlan.hallwayProctorsPerSlot);
      if (json.teachers.length > 0) setExTeacherId((p) => p || json.teachers[0].id);
      if (json.subjects.length > 0) setSDept((p) => p || json.subjects[0]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  async function handleGenerate() {
    if (!data) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "generate",
          planId: data.activePlan.id,
          proctorsPerRoom,
          hallwayProctorsPerSlot: Number(hallwayCount),
          linkedExclusionCollectionId: data.activePlan.linkedExclusionCollectionId,
        }),
      });
      if (!res.ok) {
        const j = await res.json();
        showToast(j.error ?? "자동 배정 실패");
        return;
      }
      showToast("모든 제외·형평성 조건을 반영해 감독표를 자동 생성했습니다.");
      await loadData();
    } finally {
      setGenerating(false);
    }
  }

  async function handleAddSession(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    const res = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "add_session",
        planId: data.activePlan.id,
        date: sDate,
        period: Number(sPeriod),
        grade: sGrade,
        roomName: sRoomName,
        roomType: sRoomType,
        subjectName: sSubject,
        subjectDept: sRoomType === "SELF_STUDY" ? "" : sDept,
        examineeCount: Number(sCount),
        roomDeskCapacity: Number(sCap),
      }),
    });
    if (res.ok) {
      setSRoomName("");
      setSSubject("");
      setShowSessionForm(false);
      showToast("시험실이 추가되었습니다. '감독 자동 배정 실행'을 눌러 반영하세요.");
      await loadData();
    }
  }

  async function handleAddExclusion(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;
    const res = await fetch("/api/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "add_exclusion",
        planId: data.activePlan.id,
        teacherId: exTeacherId,
        date: exDate,
        periods: exPeriods,
        reason: exReason,
      }),
    });
    if (res.ok) {
      setExReason("");
      setShowExForm(false);
      showToast("수동 제외 조건이 추가되었습니다.");
      await loadData();
    }
  }

  async function handleDelete(kind: "session" | "exclusion", id: string) {
    const res = await fetch(`/api/exams?kind=${kind}&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("삭제되었습니다.");
      await loadData();
    }
  }

  if (loading || !data) {
    return <div className="py-20 text-center text-[14px] text-[#787774]">정기고사 운영 데이터를 불러오는 중...</div>;
  }

  const { activePlan, result, syncedExclusions, manualExclusions } = data;
  const deskShortageCount = result.deskTransferPlan.filter((d) => d.deltaDesks > 0).length;

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            EXAM PROCTOR SCHEDULER &amp; MOVING ROOM MANAGER
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            {activePlan.title} 통합 운영
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            출장·자녀 학반 조사 취합 데이터를 자동 연동해 동일교과·담임·자녀 배제 및 형평성을 맞춘 감독표와 이동시험실 책걸상 보충표를 한 번에 생성합니다.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          <a
            href={`/api/exams/export?planId=${activePlan.id}&format=xlsx`}
            className="btn-secondary px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5"
          >
            <FileXls size={15} weight="bold" className="text-[#346538]" />
            <span>엑셀 3시트</span>
          </a>
          <a
            href={`/api/exams/export?planId=${activePlan.id}&format=hwpx`}
            className="btn-secondary px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5"
          >
            <FileDoc size={15} weight="bold" className="text-[#1F6C9F]" />
            <span>한글(.hwpx)</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary px-3 py-2 text-[12.5px] inline-flex items-center gap-1.5"
          >
            <Printer size={15} weight="bold" />
            <span>인쇄</span>
          </button>
        </div>
      </header>

      {/* Auto-Scheduling Control Bar */}
      <section className="no-print flat-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-[13px]">
          <div className="flex items-center gap-2">
            <span className="text-[#5C5B58] font-medium">감독 방식:</span>
            <select
              value={proctorsPerRoom}
              onChange={(e) => setProctorsPerRoom(Number(e.target.value) as 1 | 2)}
              className="field-input py-1.5 text-[12.5px] w-auto"
            >
              <option value={2}>1실 2인 복수감독</option>
              <option value={1}>1실 1인 감독</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[#5C5B58] font-medium">교시별 복도감독:</span>
            <select
              value={hallwayCount}
              onChange={(e) => setHallwayCount(Number(e.target.value))}
              className="field-input py-1.5 text-[12.5px] w-auto"
            >
              <option value={0}>미배치</option>
              <option value={1}>1명</option>
              <option value={2}>2명</option>
            </select>
          </div>
          {activePlan.linkedExclusionCollectionId && (
            <Link
              href={`/collections/${activePlan.linkedExclusionCollectionId}`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-medium"
              style={{ backgroundColor: "#EDF3EC", color: "#346538" }}
            >
              <span>취합 허브 제외 응답 {result.syncedExclusionsCount}명 연동됨</span>
              <ArrowSquareOut size={12} weight="bold" />
            </Link>
          )}
        </div>

        <button
          type="button"
          disabled={generating}
          onClick={handleGenerate}
          className="btn-primary px-5 py-2 text-[13px] inline-flex items-center gap-2 shrink-0"
        >
          <ArrowsClockwise size={15} weight="bold" className={generating ? "animate-spin" : ""} />
          <span>{generating ? "배정 계산 중..." : "감독 자동 배정 실행"}</span>
        </button>
      </section>

      {/* Warnings */}
      {result.unassignedWarnings.length > 0 && (
        <div
          className="flat-card p-4 space-y-1.5 border-[#F0C8C8]"
          style={{ backgroundColor: "#FFFDFD", color: "#9F2F2D" }}
        >
          <div className="font-semibold text-[13px] flex items-center gap-1.5">
            <Warning size={16} weight="fill" />
            <span>배정 인원 확인 필요 ({result.unassignedWarnings.length}건)</span>
          </div>
          <ul className="list-disc pl-5 text-[12.5px] space-y-0.5">
            {result.unassignedWarnings.slice(0, 5).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Tabs */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#EAEAEA]">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "schedule", label: `감독 배정표 (${result.assignments.length})` },
              {
                id: "desks",
                label: `이동시험실 · 책걸상 보충표${deskShortageCount > 0 ? ` (보충 ${deskShortageCount})` : ""}`,
              },
              { id: "fairness", label: `교사별 형평성 집계` },
              {
                id: "exclusions",
                label: `제외자 연동 · 수동 제외 (${syncedExclusions.length + manualExclusions.length})`,
              },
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

        {canManage && tab === "desks" && (
          <button
            type="button"
            onClick={() => setShowSessionForm((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1 mb-1"
          >
            {showSessionForm ? <X size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
            <span>시험실 추가</span>
          </button>
        )}
        {canManage && tab === "exclusions" && (
          <button
            type="button"
            onClick={() => setShowExForm((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1 mb-1"
          >
            {showExForm ? <X size={13} weight="bold" /> : <Plus size={13} weight="bold" />}
            <span>수동 제외 추가</span>
          </button>
        )}
      </div>

      {/* TAB 1: Proctor Schedule */}
      {tab === "schedule" && (
        <div className="space-y-4">
          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">고사일 / 교시</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">시험실 · 유형</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">과목명</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#111111]">정감독</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#111111]">부감독</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#5C5B58]">복도감독</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {result.assignments.map((a) => {
                    const rm = ROOM_TYPE_META[a.roomType];
                    const hw = result.hallwayAssignments
                      .filter((h) => h.date === a.date && h.period === a.period)
                      .map((h) => h.proctorName)
                      .join(", ");
                    return (
                      <tr key={a.slotId} className="hover:bg-[#FBFBFA]">
                        <td className="px-3.5 py-3 font-mono-meta text-[12px] whitespace-nowrap">
                          {a.date} · {a.period}교시
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <span className="font-semibold text-[#111111] mr-2">{a.roomName}</span>
                          <span
                            className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: rm.bg, color: rm.color }}
                          >
                            {rm.label}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-[#2F3437]">{a.subjectName}</td>
                        <td className="px-3.5 py-3 font-semibold text-[#111111]">
                          {a.primaryProctorName ?? (
                            <span className="text-[#9F2F2D]">미배정</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 font-medium text-[#2F3437]">
                          {a.roomType === "SELF_STUDY" || activePlan.proctorsPerRoom === 1
                            ? "-"
                            : a.secondaryProctorName ?? (
                                <span className="text-[#9F2F2D]">인원부족</span>
                              )}
                        </td>
                        <td className="px-3.5 py-3 text-[12.5px] text-[#5C5B58]">{hw || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <div className="text-[12px] text-[#787774]">
            생성 시각: {result.generatedAt.slice(0, 19).replace("T", " ")} · 동일교과·담임 본인 학급·자녀 학반·출장/연가·동시 배정이 모두 자동 배제되었습니다.
          </div>
        </div>
      )}

      {/* TAB 2: Moving Room & Desk Transfer Plan */}
      {tab === "desks" && (
        <div className="space-y-4">
          {showSessionForm && canManage && (
            <form onSubmit={handleAddSession} className="flat-card p-5 space-y-3">
              <div className="text-[14px] font-semibold text-[#111111]">시험실 · 이동시험실 슬롯 추가</div>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                <input type="date" required value={sDate} onChange={(e) => setSDate(e.target.value)} className="field-input font-mono-meta" />
                <input type="number" min={1} max={6} required value={sPeriod} onChange={(e) => setSPeriod(Number(e.target.value))} placeholder="교시" className="field-input font-mono-meta" />
                <select value={sGrade} onChange={(e) => setSGrade(e.target.value)} className="field-input">
                  <option value="1학년">1학년</option>
                  <option value="2학년">2학년</option>
                  <option value="3학년">3학년</option>
                </select>
                <select value={sRoomType} onChange={(e) => setSRoomType(e.target.value as ExamRoomType)} className="field-input">
                  <option value="HOMEROOM">원적학반</option>
                  <option value="MOVING_ELECTIVE">선택과목 이동시험실</option>
                  <option value="SELF_STUDY">미응시 자습반</option>
                </select>
                <input type="text" required value={sRoomName} onChange={(e) => setSRoomName(e.target.value)} placeholder="시험실명 (예: 수학3실)" className="field-input sm:col-span-2" />
                <input type="text" required value={sSubject} onChange={(e) => setSSubject(e.target.value)} placeholder="과목명" className="field-input sm:col-span-2" />
                <select value={sDept} onChange={(e) => setSDept(e.target.value)} className="field-input">
                  {data.subjects.map((sb) => (
                    <option key={sb} value={sb}>{sb}</option>
                  ))}
                </select>
                <input type="number" min={1} required value={sCount} onChange={(e) => setSCount(Number(e.target.value))} placeholder="응시인원" className="field-input font-mono-meta" />
                <input type="number" min={1} required value={sCap} onChange={(e) => setSCap(Number(e.target.value))} placeholder="기본책상수" className="field-input font-mono-meta" />
                <button type="submit" className="btn-primary py-2 text-[13px]">추가</button>
              </div>
            </form>
          )}

          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">고사일 / 교시</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">시험실 · 구분</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437]">과목명</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#2F3437] text-right">응시 / 기본</th>
                    <th className="px-3.5 py-2.5 font-medium text-[#111111]">책걸상 조치 안내</th>
                    {canManage && <th className="px-2 py-2.5 w-10" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {result.deskTransferPlan.map((d) => {
                    const rm = ROOM_TYPE_META[d.roomType];
                    const needMore = d.deltaDesks > 0;
                    return (
                      <tr key={d.slotId} className="hover:bg-[#FBFBFA]">
                        <td className="px-3.5 py-3 font-mono-meta text-[12px] whitespace-nowrap">
                          {d.date} · {d.period}교시
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <span className="font-semibold text-[#111111] mr-2">{d.roomName}</span>
                          <span
                            className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: rm.bg, color: rm.color }}
                          >
                            {rm.label}
                          </span>
                        </td>
                        <td className="px-3.5 py-3 text-[#2F3437]">{d.subjectName}</td>
                        <td className="px-3.5 py-3 text-right font-mono-meta text-[12.5px]">
                          {d.examineeCount}명 / {d.roomDeskCapacity}조
                        </td>
                        <td className="px-3.5 py-3">
                          <span
                            className="text-[12px] font-medium px-2.5 py-0.5 rounded-full"
                            style={
                              needMore
                                ? { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                                : d.deltaDesks < 0
                                ? { backgroundColor: "#EDF3EC", color: "#346538" }
                                : { backgroundColor: "#F2F1EE", color: "#5C5B58" }
                            }
                          >
                            {d.actionNote}
                          </span>
                        </td>
                        {canManage && (
                          <td className="px-2 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDelete("session", d.slotId)}
                              className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                              title="삭제"
                            >
                              <Trash size={14} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Fairness Summary */}
      {tab === "fairness" && (
        <div className="flat-card overflow-hidden">
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                <th className="px-4 py-2.5 font-medium text-[#2F3437]">교사명</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437] text-center">정감독</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437] text-center">부감독</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437] text-center">자습감독</th>
                <th className="px-4 py-2.5 font-medium text-[#2F3437] text-center">복도감독</th>
                <th className="px-4 py-2.5 font-medium text-[#111111] text-right">총 횟수</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {result.fairness.map((f) => (
                <tr key={f.teacherId} className="hover:bg-[#FBFBFA]">
                  <td className="px-4 py-3 font-semibold text-[#111111]">{f.teacherName}</td>
                  <td className="px-4 py-3 text-center font-mono-meta">{f.mainCount}</td>
                  <td className="px-4 py-3 text-center font-mono-meta">{f.subCount}</td>
                  <td className="px-4 py-3 text-center font-mono-meta">{f.selfStudyCount}</td>
                  <td className="px-4 py-3 text-center font-mono-meta">{f.hallwayCount}</td>
                  <td className="px-4 py-3 text-right font-mono-meta font-semibold text-[#111111]">
                    {f.totalCount}회
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: Exclusions */}
      {tab === "exclusions" && (
        <div className="space-y-4">
          {showExForm && canManage && (
            <form onSubmit={handleAddExclusion} className="flat-card p-5 space-y-3">
              <div className="text-[14px] font-semibold text-[#111111]">수동 감독 제외 교시 추가</div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                <select value={exTeacherId} onChange={(e) => setExTeacherId(e.target.value)} className="field-input">
                  {data.teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} ({t.jobTitle})</option>
                  ))}
                </select>
                <input type="date" required value={exDate} onChange={(e) => setExDate(e.target.value)} className="field-input font-mono-meta" />
                <div className="flex items-center gap-1.5 px-2">
                  {[1, 2, 3, 4].map((p) => {
                    const checked = exPeriods.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setExPeriods((prev) =>
                            prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p].sort()
                          )
                        }
                        className={`px-2 py-1 rounded text-[11.5px] border ${
                          checked
                            ? "bg-[#111111] text-white border-[#111111]"
                            : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                        }`}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <input type="text" required value={exReason} onChange={(e) => setExReason(e.target.value)} placeholder="사유 (예: 평가본부)" className="field-input" />
                <button type="submit" className="btn-primary py-2 text-[13px]">추가</button>
              </div>
            </form>
          )}

          <div className="flat-card p-5 space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111111]">
              취합 허브 자동 연동 제외 내역 ({syncedExclusions.length}명)
            </h3>
            {syncedExclusions.length === 0 ? (
              <div className="text-[13px] text-[#787774]">연동된 응답이 없습니다.</div>
            ) : (
              <div className="divide-y divide-[#EAEAEA]">
                {syncedExclusions.map((ex) => (
                  <div key={ex.teacherId} className="py-2.5 space-y-1 text-[13px]">
                    <div className="font-semibold text-[#111111]">
                      {ex.teacherName}
                      {ex.childClassNote && (
                        <span
                          className="ml-2 text-[11px] font-medium px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                        >
                          자녀 학반 배제: {ex.childClassNote}
                        </span>
                      )}
                    </div>
                    {ex.slots.map((sl, i) => (
                      <div key={i} className="text-[12.5px] text-[#5C5B58] font-mono-meta">
                        {sl.date} {sl.periods.join(",")}교시 — {sl.reason}
                        {sl.detail ? ` (${sl.detail})` : ""}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flat-card p-5 space-y-3">
            <h3 className="text-[14px] font-semibold text-[#111111]">
              수동 등록 제외 교시 ({manualExclusions.length}건)
            </h3>
            {manualExclusions.length === 0 ? (
              <div className="text-[13px] text-[#787774]">수동 등록된 제외 교시가 없습니다.</div>
            ) : (
              <div className="divide-y divide-[#EAEAEA]">
                {manualExclusions.map((m) => (
                  <div key={m.id} className="py-2.5 flex items-center justify-between text-[13px]">
                    <div>
                      <span className="font-semibold text-[#111111] mr-2">{m.teacherName}</span>
                      <span className="font-mono-meta text-[12px] text-[#5C5B58]">
                        {m.date} {m.periods.join(",")}교시
                      </span>
                      <span className="ml-2 text-[#2F3437]">— {m.reason}</span>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDelete("exclusion", m.id)}
                        className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                      >
                        <Trash size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
