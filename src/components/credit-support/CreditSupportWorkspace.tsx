"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle,
  DownloadSimple,
  FileText,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import type { CreditSupportProgram, CreditSupportType } from "@/types/domain";

interface TeacherOption {
  id: string;
  name: string;
  subjectDept: string;
}

interface Summary {
  totalPrograms: number;
  totalTargetStudents: number;
  totalCompletedStudents: number;
  totalDoneSessions: number;
  totalRequiredHours: number;
  totalLinkedAllowance: number;
  atRiskCount: number;
  byId: Record<
    string,
    {
      doneSessions: number;
      hourRate: number;
      studentCompletionRate: number;
      atRisk: boolean;
      linkedAllowanceCount: number;
    }
  >;
}

interface Payload {
  programs: CreditSupportProgram[];
  summary: Summary;
  teachers: TeacherOption[];
}

export function CreditSupportWorkspace() {
  const [data, setData] = useState<Payload | null>(null);
  const [toast, setToast] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [addingSessionFor, setAddingSessionFor] = useState<string | null>(null);

  // New program form
  const [grade, setGrade] = useState("1학년");
  const [subjectName, setSubjectName] = useState("");
  const [type, setType] = useState<CreditSupportType>("보충지도");
  const [teacherId, setTeacherId] = useState("");
  const [requiredHours, setRequiredHours] = useState(5);
  const [targetCodesRaw, setTargetCodesRaw] = useState("103-A, 103-B, 103-C");

  // New session form
  const [sessDate, setSessDate] = useState("2026-12-26");
  const [sessStart, setSessStart] = useState("16:30");
  const [sessEnd, setSessEnd] = useState("17:20");
  const [sessTopic, setSessTopic] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/credit-support");
    if (res.ok) {
      const json = (await res.json()) as Payload;
      setData(json);
      if (!teacherId && json.teachers[0]) {
        setTeacherId(json.teachers[0].id);
      }
    }
  }, [teacherId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateProgram(e: React.FormEvent) {
    e.preventDefault();
    const teacher = data?.teachers.find((t) => t.id === teacherId);
    const res = await fetch("/api/credit-support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "create_program",
        grade,
        subjectName,
        subjectDept: teacher?.subjectDept ?? "일반",
        type,
        teacherId,
        requiredHours: Number(requiredHours),
        targetCodesRaw,
      }),
    });
    if (res.ok) {
      setSubjectName("");
      setShowNew(false);
      showToast("최성보 지도반이 개설되었습니다.");
      await loadData();
    }
  }

  async function handleAddSession(e: React.FormEvent, programId: string) {
    e.preventDefault();
    const res = await fetch("/api/credit-support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "add_session",
        programId,
        date: sessDate,
        startTime: sessStart,
        endTime: sessEnd,
        topic: sessTopic,
        status: "SCHEDULED",
      }),
    });
    if (res.ok) {
      setSessTopic("");
      setAddingSessionFor(null);
      showToast("지도 차시가 추가되었습니다.");
      await loadData();
    }
  }

  async function handleToggleSessionDone(
    programId: string,
    sessionId: string,
    nextStatus: "DONE" | "SCHEDULED"
  ) {
    const res = await fetch("/api/credit-support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "update_session_status",
        programId,
        sessionId,
        status: nextStatus,
      }),
    });
    if (res.ok) {
      showToast(
        nextStatus === "DONE"
          ? "지도 완료 처리 · /allowances 최성보 수당 원장에 자동 반영되었습니다."
          : "예정 상태로 되돌렸습니다 (연동 수당 해제)."
      );
      await loadData();
    }
  }

  async function handleToggleStudent(programId: string, studentCode: string) {
    const res = await fetch("/api/credit-support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "toggle_student_complete", programId, studentCode }),
    });
    if (res.ok) await loadData();
  }

  async function handleDeleteProgram(id: string) {
    const res = await fetch(`/api/credit-support?kind=program&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("지도반이 삭제되었습니다.");
      await loadData();
    }
  }

  if (!data) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        최성보 운영 데이터를 불러오는 중...
      </div>
    );
  }

  const { summary } = data;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            High School Credit System · Minimum Achievement
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            고교학점제 최소 성취수준 보장지도 (최성보)
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            학생 실명 대신 비식별 코드로 예방·보충지도 이수를 관리하고, 차시 완료 시 수당 검증(/allowances) 최성보 항목에 자동 연동합니다.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <a
            href="/api/credit-support/export?format=xlsx"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <DownloadSimple size={14} weight="bold" />
            운영 현황 XLSX
          </a>
          <a
            href="/api/credit-support/export?format=hwpx"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <FileText size={14} weight="bold" />
            결과 보고 HWPX
          </a>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="btn-primary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <Plus size={14} weight="bold" />
            지도반 개설
          </button>
        </div>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      {/* KPI */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">운영 지도반</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
            {summary.totalPrograms}개
          </div>
          <div className="text-[11px] text-[#9F2F2D]">시수 미달 {summary.atRiskCount}개 반</div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">이수 현황 (비식별)</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
            {summary.totalCompletedStudents}/{summary.totalTargetStudents}명
          </div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">완료 / 기준 시수</div>
          <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
            {summary.totalDoneSessions}/{summary.totalRequiredHours}시수
          </div>
        </div>
        <div className="flat-card p-4">
          <div className="text-[11.5px] text-[#787774]">수당 자동 연동 차시</div>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="font-mono-meta text-2xl font-semibold text-[#346538]">
              {summary.totalLinkedAllowance}차시
            </span>
            <Link href="/allowances" className="text-[11.5px] text-[#5C5B58] underline">
              검증 이동
            </Link>
          </div>
        </div>
      </div>

      {/* Create program form */}
      {showNew && (
        <form onSubmit={handleCreateProgram} className="flat-card p-5 space-y-3">
          <div className="text-[14px] font-semibold text-[#111111]">새 최성보 지도반 개설</div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <select value={grade} onChange={(e) => setGrade(e.target.value)} className="field-input">
              <option>1학년</option>
              <option>2학년</option>
              <option>3학년</option>
            </select>
            <input
              required
              placeholder="과목명 (예: 공통수학2)"
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              className="field-input"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CreditSupportType)}
              className="field-input"
            >
              <option>예방지도</option>
              <option>보충지도</option>
            </select>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="field-input"
            >
              {data.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.subjectDept})
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={30}
              value={requiredHours}
              onChange={(e) => setRequiredHours(Number(e.target.value))}
              className="field-input font-mono-meta"
              title="기준 시수"
            />
            <input
              required
              placeholder="비식별 코드 (예: 103-A, 103-B)"
              value={targetCodesRaw}
              onChange={(e) => setTargetCodesRaw(e.target.value)}
              className="field-input font-mono-meta"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="btn-secondary px-3 py-1.5 text-[12px]">
              취소
            </button>
            <button type="submit" className="btn-primary px-4 py-1.5 text-[12px]">
              개설하기
            </button>
          </div>
        </form>
      )}

      {/* Program cards */}
      <div className="space-y-4">
        {data.programs.map((p) => {
          const st = summary.byId[p.id];
          return (
            <div key={p.id} className="flat-card overflow-hidden">
              <div className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                      style={
                        p.type === "보충지도"
                          ? { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                          : { backgroundColor: "#E1F3FE", color: "#1F6C9F" }
                      }
                    >
                      {p.type}
                    </span>
                    <h2 className="text-[16px] font-semibold text-[#111111]">
                      {p.grade} {p.subjectName}
                    </h2>
                    <span className="text-[12px] text-[#787774]">지도: {p.teacherName}</span>
                    {p.status === "COMPLETED" && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[#EDF3EC] text-[#346538]">
                        시수 충족
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[12px]">
                    <span className="font-mono-meta text-[#5C5B58]">
                      시수 {st?.doneSessions ?? 0}/{p.requiredHours} ({st?.hourRate ?? 0}%)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setAddingSessionFor(addingSessionFor === p.id ? null : p.id)
                      }
                      className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1"
                    >
                      <Plus size={12} weight="bold" />
                      차시 추가
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProgram(p.id)}
                      className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>

                {/* Anonymized student code completion toggles */}
                <div className="space-y-1.5">
                  <div className="text-[11.5px] text-[#787774]">
                    대상 학생 이수 체크 (비식별 코드 클릭 토글 · {p.completedStudentCodes.length}/
                    {p.targetStudentCodes.length}명 완료)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.targetStudentCodes.map((code) => {
                      const done = p.completedStudentCodes.includes(code);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleToggleStudent(p.id, code)}
                          className="font-mono-meta text-[11.5px] px-2.5 py-1 rounded-full border transition-colors inline-flex items-center gap-1"
                          style={
                            done
                              ? {
                                  backgroundColor: "#EDF3EC",
                                  color: "#346538",
                                  borderColor: "#CBE0C9",
                                }
                              : {
                                  backgroundColor: "#FFFFFF",
                                  color: "#5C5B58",
                                  borderColor: "#E2E1DD",
                                }
                          }
                        >
                          {done && <CheckCircle size={12} weight="fill" />}
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {addingSessionFor === p.id && (
                  <form
                    onSubmit={(e) => handleAddSession(e, p.id)}
                    className="p-3 rounded bg-[#FBFBFA] border border-[#EAEAEA] grid grid-cols-2 sm:grid-cols-5 gap-2"
                  >
                    <input type="date" value={sessDate} onChange={(e) => setSessDate(e.target.value)} className="field-input font-mono-meta text-[12px]" required />
                    <input type="text" value={sessStart} onChange={(e) => setSessStart(e.target.value)} placeholder="16:30" className="field-input font-mono-meta text-[12px]" required />
                    <input type="text" value={sessEnd} onChange={(e) => setSessEnd(e.target.value)} placeholder="17:20" className="field-input font-mono-meta text-[12px]" required />
                    <input type="text" value={sessTopic} onChange={(e) => setSessTopic(e.target.value)} placeholder="지도 주제" className="field-input text-[12px]" required />
                    <button type="submit" className="btn-primary px-3 py-1 text-[12px]">저장</button>
                  </form>
                )}

                {/* Sessions list */}
                <div className="divide-y divide-[#EAEAEA] border border-[#EAEAEA] rounded-md">
                  {p.sessions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-[12px] text-[#787774]">
                      등록된 지도 차시가 없습니다.
                    </div>
                  ) : (
                    p.sessions.map((s) => (
                      <div
                        key={s.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[12.5px]"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-meta text-[#5C5B58]">
                            {s.date} {s.startTime}~{s.endTime}
                          </span>
                          <span className="font-medium text-[#111111]">{s.topic}</span>
                          <span className="font-mono-meta text-[11px] text-[#787774]">
                            ({s.attendedCount}/{s.targetCount}명)
                          </span>
                          {s.linkedAllowanceActivityId && (
                            <Link
                              href="/allowances"
                              className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#EDF3EC] text-[#346538]"
                            >
                              최성보 수당 연동
                            </Link>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleSessionDone(
                              p.id,
                              s.id,
                              s.status === "DONE" ? "SCHEDULED" : "DONE"
                            )
                          }
                          className={`px-2.5 py-1 rounded text-[11.5px] font-medium shrink-0 ${
                            s.status === "DONE"
                              ? "bg-[#EFECE6] text-[#5C5B58]"
                              : "bg-[#111111] text-white"
                          }`}
                        >
                          {s.status === "DONE" ? "완료 해제" : "지도 완료 (수당 연동)"}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
