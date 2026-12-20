"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle,
  Copy,
  DownloadSimple,
  Plus,
  ShieldCheck,
  Shuffle,
  Trash,
  WarningCircle,
} from "@phosphor-icons/react";
import { NEIS_BYTE_LIMITS, validateRecordText } from "@/lib/records/validator";
import type { RecordAreaType, RecordCheckStatus, RecordProgressItem } from "@/types/domain";

interface TeacherOption {
  id: string;
  name: string;
  jobTitle: string;
  subjectDept: string;
}

interface Payload {
  items: RecordProgressItem[];
  teachers: TeacherOption[];
  summary: {
    totalItems: number;
    totalStudentsSum: number;
    completedStudentsSum: number;
    completionRate: number;
    readyCount: number;
    needsFixCount: number;
    approvedCount: number;
  };
}

const AREAS: RecordAreaType[] = [
  "교과세특",
  "자율활동",
  "동아리활동",
  "진로활동",
  "행동특성",
  "개인별세특",
];

const STATUS_META: Record<RecordCheckStatus, { label: string; bg: string; color: string }> = {
  NOT_STARTED: { label: "미작성", bg: "#EFECE6", color: "#787774" },
  IN_PROGRESS: { label: "작성중", bg: "#FBF3DB", color: "#8A6518" },
  READY_FOR_CHECK: { label: "점검대기", bg: "#E1F3FE", color: "#1F6C9F" },
  CHECK_1_DONE: { label: "1차완료", bg: "#F3EFFE", color: "#6940A5" },
  NEEDS_FIX: { label: "수정요청", bg: "#FDEBEC", color: "#9F2F2D" },
  APPROVED: { label: "최종승인", bg: "#EDF3EC", color: "#346538" },
};

const SAMPLE_TEXT =
  "수업 중 미적분 개념을 깊이 이해했습니다. 방과후 학원에서 미리 학습한 내용을 바탕으로 올림피아드에 참가하여 표창장을 받았고, 향후 서울대 의대 진학을 목표로 아버지의 조언을 받아 탐구 보고서를 작성함.  또한 토익(TOEIC) 850점 수준의 영어 독해력을 보임.";

export function RecordsWorkspace() {
  const [tab, setTab] = useState<"validator" | "tracker">("validator");
  const [area, setArea] = useState<RecordAreaType>("교과세특");
  const [draftText, setDraftText] = useState("");

  const [data, setData] = useState<Payload | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [showAdd, setShowAdd] = useState(false);
  const [toast, setToast] = useState("");

  // Add form
  const [newGrade, setNewGrade] = useState("1학년");
  const [newClass, setNewClass] = useState("1-1");
  const [newArea, setNewArea] = useState<RecordAreaType>("교과세특");
  const [newSubject, setNewSubject] = useState("");
  const [newAuthorId, setNewAuthorId] = useState("");
  const [newTotal, setNewTotal] = useState(28);
  const [newDue, setNewDue] = useState("2026-12-29");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/records");
    if (res.ok) {
      const json = (await res.json()) as Payload;
      setData(json);
      if (!newAuthorId && json.teachers[0]) {
        setNewAuthorId(json.teachers[0].id);
      }
    }
  }, [newAuthorId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const validation = useMemo(() => validateRecordText(draftText, area), [draftText, area]);
  const pct = Math.min(100, Math.round((validation.stats.bytes / validation.limitBytes) * 100));

  async function handleAutoAssign() {
    const res = await fetch("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "auto_assign_reviewers" }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "자동 배정 실패");
      return;
    }
    showToast(`${json.updatedCount}건의 1·2차 교차점검자가 균등 배정되었습니다.`);
    await loadData();
  }

  async function handleUpdate(
    id: string,
    patch: { completedStudents?: number; status?: RecordCheckStatus; reviewNote?: string }
  ) {
    const res = await fetch("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "update", id, ...patch }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const author = data?.teachers.find((t) => t.id === newAuthorId);
    const res = await fetch("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "create",
        grade: newGrade,
        className: newClass,
        area: newArea,
        subjectName: newSubject,
        subjectDept: author?.subjectDept ?? "일반",
        authorId: newAuthorId,
        totalStudents: Number(newTotal),
        dueDate: newDue,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "등록 실패");
      return;
    }
    setNewSubject("");
    setShowAdd(false);
    showToast("생기부 마감 항목이 등록되었습니다.");
    await loadData();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/records?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("삭제되었습니다.");
      await loadData();
    }
  }

  const filteredItems = (data?.items ?? []).filter(
    (it) => statusFilter === "ALL" || it.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            Student Records · Cross-Check · NEIS Bytes
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            생기부 마감 트래커 & 기재 유의어 검사기
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            브라우저 메모리에서만 동작하는 NEIS 바이트·기재 금지어 검사기와 1·2차 교차점검 자동 배정 보드를 제공합니다.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <a
            href="/api/records/export"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <DownloadSimple size={14} weight="bold" />
            마감 현황 XLSX
          </a>
        </div>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "validator", label: "NEIS 바이트 · 기재 유의어 검사기" },
          {
            key: "tracker",
            label: `입력 마감 · 교차점검 보드 (${data?.summary.totalItems ?? 0})`,
          },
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

      {/* TAB 1: Stateless NEIS Byte & Policy Validator */}
      {tab === "validator" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-md bg-[#EDF3EC] text-[#346538] text-[12.5px]">
            <ShieldCheck size={16} weight="bold" className="shrink-0" />
            <span>
              개인정보 보호 모드: 입력한 문장은 서버나 데이터베이스에 일절 전송·저장되지 않으며, 이 브라우저 안에서만 즉시 계산·검사됩니다.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 flat-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {AREAS.map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setArea(a)}
                      className={`px-2.5 py-1 rounded text-[12px] border transition-colors ${
                        area === a
                          ? "bg-[#111111] text-white border-[#111111]"
                          : "bg-white text-[#5C5B58] border-[#EAEAEA] hover:text-[#111111]"
                      }`}
                    >
                      {a} ({NEIS_BYTE_LIMITS[a]}B)
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 text-[12px]">
                  <button
                    type="button"
                    onClick={() => setDraftText(SAMPLE_TEXT)}
                    className="btn-secondary px-2.5 py-1"
                  >
                    예시 문장 불러오기
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(draftText.replace(/ {2,}/g, " "));
                      showToast("공백 정리된 문장을 클립보드에 복사했습니다.");
                    }}
                    className="btn-secondary px-2.5 py-1 inline-flex items-center gap-1"
                  >
                    <Copy size={13} />
                    복사
                  </button>
                </div>
              </div>

              <textarea
                rows={10}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="여기에 세특·창체·행특 초안을 붙여넣으면 NEIS 기준 바이트(한글 3B, 영문·숫자·공백 1B, 줄바꿈 2B)와 기재 금지어/유의어를 즉시 점검합니다."
                className="field-input resize-y text-[14px] leading-relaxed"
              />

              {/* Byte Meter */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[12.5px]">
                  <span className="font-mono-meta text-[#5C5B58]">
                    글자수 {validation.stats.chars}자 (공백 제외 {validation.stats.charsNoSpace}자) ·{" "}
                    {validation.stats.lines}줄
                  </span>
                  <span
                    className={`font-mono-meta font-semibold ${
                      validation.isOverLimit ? "text-[#9F2F2D]" : "text-[#111111]"
                    }`}
                  >
                    {validation.stats.bytes} / {validation.limitBytes} Bytes ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EFECE6] overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: validation.isOverLimit ? "#9F2F2D" : "#111111",
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Findings Panel */}
            <div className="flat-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-[14px] font-semibold text-[#111111]">검사 결과</div>
                <div className="flex items-center gap-1.5 text-[11px] font-mono-meta">
                  <span className="px-2 py-0.5 rounded-full bg-[#FDEBEC] text-[#9F2F2D]">
                    금지 {validation.prohibitedCount}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#FBF3DB] text-[#8A6518]">
                    주의 {validation.cautionCount}
                  </span>
                </div>
              </div>

              {validation.isOverLimit && (
                <div className="p-2.5 rounded bg-[#FDEBEC] text-[#9F2F2D] text-[12px] flex items-start gap-1.5">
                  <WarningCircle size={15} className="shrink-0 mt-0.5" weight="bold" />
                  <span>
                    {area} 입력 한도({validation.limitBytes}B)를{" "}
                    {validation.stats.bytes - validation.limitBytes}B 초과했습니다.
                  </span>
                </div>
              )}

              {validation.issues.length === 0 ? (
                <div className="py-10 text-center space-y-1.5">
                  <CheckCircle size={24} className="mx-auto text-[#346538]" />
                  <div className="text-[13px] text-[#5C5B58]">
                    {draftText
                      ? "검출된 기재 금지어·유의어가 없습니다."
                      : "문장을 입력하면 실시간 점검 결과가 표시됩니다."}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {validation.issues.map((iss, idx) => (
                    <div
                      key={`${iss.index}-${idx}`}
                      className="p-2.5 rounded border border-[#EAEAEA] bg-[#FBFBFA] space-y-1 text-[12px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#111111]">“{iss.match}”</span>
                        <span
                          className="text-[10.5px] px-1.5 py-0.5 rounded-full shrink-0"
                          style={
                            iss.severity === "PROHIBITED"
                              ? { backgroundColor: "#FDEBEC", color: "#9F2F2D" }
                              : { backgroundColor: "#FBF3DB", color: "#8A6518" }
                          }
                        >
                          {iss.category}
                        </span>
                      </div>
                      <div className="text-[#5C5B58]">{iss.message}</div>
                      <div className="text-[#346538] text-[11.5px]">권장: {iss.suggestion}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Tracker & Cross-check */}
      {tab === "tracker" && data && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="flat-card p-4">
              <div className="text-[11.5px] text-[#787774]">전체 학생 입력률</div>
              <div className="font-mono-meta text-2xl font-semibold text-[#111111] mt-1">
                {data.summary.completionRate}%
              </div>
              <div className="text-[11px] font-mono-meta text-[#787774]">
                {data.summary.completedStudentsSum}/{data.summary.totalStudentsSum}명
              </div>
            </div>
            <div className="flat-card p-4">
              <div className="text-[11.5px] text-[#787774]">교차점검 대기</div>
              <div className="font-mono-meta text-2xl font-semibold text-[#1F6C9F] mt-1">
                {data.summary.readyCount}건
              </div>
            </div>
            <div className="flat-card p-4">
              <div className="text-[11.5px] text-[#787774]">수정 요청</div>
              <div className="font-mono-meta text-2xl font-semibold text-[#9F2F2D] mt-1">
                {data.summary.needsFixCount}건
              </div>
            </div>
            <div className="flat-card p-4">
              <div className="text-[11.5px] text-[#787774]">최종 승인 완료</div>
              <div className="font-mono-meta text-2xl font-semibold text-[#346538] mt-1">
                {data.summary.approvedCount}건
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
              {["ALL", "NOT_STARTED", "IN_PROGRESS", "READY_FOR_CHECK", "CHECK_1_DONE", "NEEDS_FIX", "APPROVED"].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full border ${
                      statusFilter === st
                        ? "bg-[#111111] text-white border-[#111111]"
                        : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                    }`}
                  >
                    {st === "ALL" ? "전체" : STATUS_META[st as RecordCheckStatus].label}
                  </button>
                )
              )}
            </div>
            <div className="flex items-center gap-2 text-[12px]">
              <button
                type="button"
                onClick={handleAutoAssign}
                className="btn-primary px-3 py-1.5 inline-flex items-center gap-1.5"
              >
                <Shuffle size={14} weight="bold" />
                1·2차 교차점검 짝 자동 배정
              </button>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1"
              >
                <Plus size={14} weight="bold" />
                항목 추가
              </button>
            </div>
          </div>

          {showAdd && (
            <form onSubmit={handleCreate} className="flat-card p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] text-[#5C5B58] mb-1">학년</label>
                <select value={newGrade} onChange={(e) => setNewGrade(e.target.value)} className="field-input">
                  <option>1학년</option>
                  <option>2학년</option>
                  <option>3학년</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#5C5B58] mb-1">학반</label>
                <input value={newClass} onChange={(e) => setNewClass(e.target.value)} className="field-input" required />
              </div>
              <div>
                <label className="block text-[11px] text-[#5C5B58] mb-1">영역</label>
                <select value={newArea} onChange={(e) => setNewArea(e.target.value as RecordAreaType)} className="field-input">
                  {AREAS.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#5C5B58] mb-1">과목/활동명</label>
                <input value={newSubject} onChange={(e) => setNewSubject(e.target.value)} className="field-input" required />
              </div>
              <div>
                <label className="block text-[11px] text-[#5C5B58] mb-1">담당 교사</label>
                <select value={newAuthorId} onChange={(e) => setNewAuthorId(e.target.value)} className="field-input">
                  {data.teachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex gap-1.5">
                <input type="number" min={1} value={newTotal} onChange={(e) => setNewTotal(Number(e.target.value))} className="field-input w-16" title="대상 인원" />
                <button type="submit" className="btn-primary px-3 py-1.5 text-[12px] whitespace-nowrap">등록</button>
              </div>
            </form>
          )}

          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-3 py-2.5 font-medium">학반 · 영역</th>
                    <th className="px-3 py-2.5 font-medium">과목/활동명</th>
                    <th className="px-3 py-2.5 font-medium">작성</th>
                    <th className="px-3 py-2.5 font-medium">입력 현황</th>
                    <th className="px-3 py-2.5 font-medium">상태</th>
                    <th className="px-3 py-2.5 font-medium">1차 / 2차 점검</th>
                    <th className="px-3 py-2.5 font-medium">점검 메모</th>
                    <th className="px-2 py-2.5 w-9" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {filteredItems.map((it) => {
                    const sm = STATUS_META[it.status];
                    const rate =
                      it.totalStudents > 0
                        ? Math.round((it.completedStudents / it.totalStudents) * 100)
                        : 0;
                    return (
                      <tr key={it.id} className="hover:bg-[#FBFBFA]">
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="font-mono-meta font-semibold text-[#111111]">
                            {it.className}
                          </span>{" "}
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                            {it.area}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-[#111111] whitespace-nowrap">
                          {it.subjectName}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[#5C5B58]">
                          {it.authorName}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={it.totalStudents}
                              defaultValue={it.completedStudents}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (val !== it.completedStudents) {
                                  handleUpdate(it.id, { completedStudents: val });
                                }
                              }}
                              className="w-14 px-1.5 py-0.5 text-[12px] font-mono-meta border border-[#E2E1DD] rounded bg-white text-right"
                            />
                            <span className="font-mono-meta text-[11.5px] text-[#787774]">
                              / {it.totalStudents} ({rate}%)
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <select
                            value={it.status}
                            onChange={(e) =>
                              handleUpdate(it.id, {
                                status: e.target.value as RecordCheckStatus,
                              })
                            }
                            className="text-[11.5px] font-medium px-2 py-0.5 rounded-full border-0 cursor-pointer"
                            style={{ backgroundColor: sm.bg, color: sm.color }}
                          >
                            {Object.entries(STATUS_META).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-[12px] text-[#5C5B58]">
                          {it.reviewer1Name ?? "-"} / {it.reviewer2Name ?? "-"}
                        </td>
                        <td className="px-3 py-2.5 text-[12px] text-[#5C5B58] max-w-[220px] truncate">
                          {it.reviewNote || "-"}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(it.id)}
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
        </div>
      )}
    </div>
  );
}
