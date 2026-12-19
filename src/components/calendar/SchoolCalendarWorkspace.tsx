"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowSquareOut,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  ListBullets,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import type { CalendarEvent } from "@/types/domain";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function SchoolCalendarWorkspace() {
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [latestWeeklyId, setLatestWeeklyId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  const [viewMode, setViewMode] = useState<"month" | "list">("month");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "WEEKLY_PLAN" | "MANUAL">("ALL");
  const [deptFilter, setDeptFilter] = useState<string>("ALL");

  // Default calendar month to 2026-12 (aligns with seed weekly plan + final exam)
  const [yearMonth, setYearMonth] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 12,
  });

  // Add manual event form
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState("2026-12-23");
  const [endDate, setEndDate] = useState("");
  const [timeOrPeriod, setTimeOrPeriod] = useState("");
  const [deptName, setDeptName] = useState("학사일정");
  const [title, setTitle] = useState("");
  const [audience, setAudience] = useState("");
  const [place, setPlace] = useState("");

  const loadCalendar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/calendar");
      if (!res.ok) return;
      const json = await res.json();
      setEvents(json.events ?? []);
      setDepartments(json.departments ?? []);
      setLatestWeeklyId(json.latestWeeklyCollectionId);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2600);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        endDate: endDate || undefined,
        timeOrPeriod,
        deptName,
        title,
        audience,
        place,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "일정 등록에 실패했습니다.");
      return;
    }
    setTitle("");
    setTimeOrPeriod("");
    setAudience("");
    setPlace("");
    setEndDate("");
    setShowForm(false);
    showToast("학사일정이 등록되었습니다.");
    await loadCalendar();
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/calendar?id=${id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "삭제할 수 없습니다.");
      return;
    }
    showToast("일정이 삭제되었습니다.");
    await loadCalendar();
  }

  const filteredEvents = events.filter((e) => {
    if (sourceFilter !== "ALL" && e.source !== sourceFilter) return false;
    if (deptFilter !== "ALL" && e.deptName !== deptFilter) return false;
    return true;
  });

  const weeklySyncedCount = events.filter((e) => e.source === "WEEKLY_PLAN").length;

  // Build month grid
  const firstDay = new Date(yearMonth.year, yearMonth.month - 1, 1);
  const lastDate = new Date(yearMonth.year, yearMonth.month, 0).getDate();
  const startWeekday = firstDay.getDay();
  const monthPrefix = `${yearMonth.year}-${String(yearMonth.month).padStart(2, "0")}`;

  const cells: (number | null)[] = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= lastDate; d += 1) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  function eventsOnDay(dayNum: number): CalendarEvent[] {
    const iso = `${monthPrefix}-${String(dayNum).padStart(2, "0")}`;
    return filteredEvents.filter((ev) => {
      if (ev.endDate) return ev.date <= iso && iso <= ev.endDate;
      return ev.date === iso;
    });
  }

  function shiftMonth(delta: number) {
    setYearMonth((prev) => {
      const next = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() + 1 };
    });
  }

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            UNIFIED SCHOOL CALENDAR · AUTO-SYNCED WITH WEEKLY PLAN
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            학교 통합 캘린더 (주간업무 자동 연동)
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            각 부서가 &lsquo;주간업무 추진계획&rsquo;에 입력한 일정({weeklySyncedCount}건)이 자동으로 합쳐져 표시됩니다. 캘린더와 한글 보고서를 두 번 입력할 필요가 없습니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          {latestWeeklyId && (
            <Link
              href={`/collections/${latestWeeklyId}`}
              className="btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              <ArrowSquareOut size={15} weight="bold" />
              <span>주간업무 추진계획 입력</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            {showForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
            <span>학사일정 직접 등록</span>
          </button>
        </div>
      </header>

      {/* Add Manual Event Form */}
      {showForm && (
        <form onSubmit={handleCreate} className="flat-card p-6 space-y-4">
          <div className="text-[14.5px] font-semibold text-[#111111]">학사일정 직접 등록</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">시작일 *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="field-input font-mono-meta"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">종료일 (선택)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="field-input font-mono-meta"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">시간/교시</label>
              <input
                type="text"
                value={timeOrPeriod}
                onChange={(e) => setTimeOrPeriod(e.target.value)}
                placeholder="예: 5~6교시"
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">부서/분류</label>
              <select
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
                className="field-input"
              >
                {(departments.length > 0 ? departments : ["학사일정", "교무기획부"]).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[12px] text-[#5C5B58] mb-1">일정명 *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 2학년 현장체험학습 사전 안전교육"
                className="field-input"
              />
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">대상/장소</label>
              <input
                type="text"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                placeholder="예: 대강당"
                className="field-input"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="btn-secondary px-4 py-1.5 text-[13px]"
            >
              취소
            </button>
            <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">
              일정 저장
            </button>
          </div>
        </form>
      )}

      {/* Controls Bar */}
      <div className="flat-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[#EAEAEA] overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              className={`px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 ${
                viewMode === "month"
                  ? "bg-[#111111] text-white"
                  : "bg-white text-[#5C5B58] hover:bg-[#F7F6F3]"
              }`}
            >
              <CalendarBlank size={14} weight="bold" />
              <span>월간 달력</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`px-3 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 border-l border-[#EAEAEA] ${
                viewMode === "list"
                  ? "bg-[#111111] text-white"
                  : "bg-white text-[#5C5B58] hover:bg-[#F7F6F3]"
              }`}
            >
              <ListBullets size={14} weight="bold" />
              <span>목록 보기</span>
            </button>
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as "ALL" | "WEEKLY_PLAN" | "MANUAL")}
            className="field-input py-1.5 text-[12.5px] w-auto"
          >
            <option value="ALL">전체 출처 ({events.length})</option>
            <option value="WEEKLY_PLAN">주간업무 자동 연동 ({weeklySyncedCount})</option>
            <option value="MANUAL">직접 등록 ({events.length - weeklySyncedCount})</option>
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="field-input py-1.5 text-[12.5px] w-auto"
          >
            <option value="ALL">전체 부서</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 text-[11.5px] text-[#5C5B58]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E1F3FE] border border-[#9CCBE8]" />
            주간업무 연동
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FBF3DB] border border-[#E5D3A1]" />
            학사일정(직접 등록)
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-[13.5px] text-[#787774]">일정을 불러오는 중...</div>
      ) : viewMode === "month" ? (
        <section className="flat-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAEA] flex items-center justify-between bg-[#FBFBFA]">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="btn-secondary p-1.5"
              title="이전 달"
            >
              <CaretLeft size={15} weight="bold" />
            </button>
            <div className="font-mono-meta text-[15px] font-semibold text-[#111111]">
              {yearMonth.year}. {String(yearMonth.month).padStart(2, "0")}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="btn-secondary p-1.5"
              title="다음 달"
            >
              <CaretRight size={15} weight="bold" />
            </button>
          </div>

          <div className="grid grid-cols-7 border-b border-[#EAEAEA] bg-[#F7F6F3]">
            {WEEKDAYS.map((w, i) => (
              <div
                key={w}
                className={`py-2 text-center text-[12px] font-medium ${
                  i === 0 ? "text-[#9F2F2D]" : i === 6 ? "text-[#1F6C9F]" : "text-[#5C5B58]"
                }`}
              >
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#EAEAEA]">
            {cells.map((dayNum, idx) => {
              const dayEvents = dayNum ? eventsOnDay(dayNum) : [];
              const weekday = idx % 7;
              return (
                <div
                  key={idx}
                  className={`min-h-[112px] p-1.5 space-y-1 ${
                    dayNum ? "bg-white" : "bg-[#FBFBFA]"
                  }`}
                >
                  {dayNum && (
                    <>
                      <div
                        className={`text-[11.5px] font-mono-meta px-1 ${
                          weekday === 0
                            ? "text-[#9F2F2D]"
                            : weekday === 6
                            ? "text-[#1F6C9F]"
                            : "text-[#5C5B58]"
                        }`}
                      >
                        {dayNum}
                      </div>
                      <div className="space-y-1">
                        {dayEvents.map((ev) => {
                          const isWeekly = ev.source === "WEEKLY_PLAN";
                          const chipStyle = isWeekly
                            ? { backgroundColor: "#E1F3FE", color: "#1F6C9F" }
                            : { backgroundColor: "#FBF3DB", color: "#956400" };
                          const content = (
                            <div
                              className="px-1.5 py-1 rounded text-[11px] leading-tight truncate hover:opacity-85"
                              style={chipStyle}
                              title={`[${ev.deptName}] ${ev.title} ${ev.timeOrPeriod ?? ""}`}
                            >
                              <span className="font-semibold">[{ev.deptName}]</span> {ev.title}
                            </div>
                          );
                          return ev.sourceCollectionId ? (
                            <Link key={ev.id} href={`/collections/${ev.sourceCollectionId}`} className="block">
                              {content}
                            </Link>
                          ) : (
                            <div key={ev.id}>{content}</div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="flat-card divide-y divide-[#EAEAEA]">
          {filteredEvents.length === 0 ? (
            <div className="p-10 text-center text-[13.5px] text-[#787774]">
              표시할 일정이 없습니다.
            </div>
          ) : (
            filteredEvents.map((ev) => {
              const isWeekly = ev.source === "WEEKLY_PLAN";
              return (
                <div
                  key={ev.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FBFBFA]"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
                    <div className="sm:w-36 shrink-0 font-mono-meta text-[12.5px] text-[#111111]">
                      {ev.date}
                      {ev.endDate ? ` ~ ${ev.endDate.slice(5)}` : ""}
                      {ev.timeOrPeriod && (
                        <div className="text-[11px] text-[#787774]">{ev.timeOrPeriod}</div>
                      )}
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                          style={
                            isWeekly
                              ? { backgroundColor: "#E1F3FE", color: "#1F6C9F" }
                              : { backgroundColor: "#FBF3DB", color: "#956400" }
                          }
                        >
                          {isWeekly ? "주간업무 연동" : "직접 등록"}
                        </span>
                        <span className="text-[11.5px] font-medium text-[#5C5B58]">
                          {ev.deptName}
                        </span>
                        {(ev.audience || ev.place) && (
                          <span className="text-[11.5px] text-[#787774]">
                            {[ev.audience, ev.place].filter(Boolean).join(" · ")}
                          </span>
                        )}
                      </div>
                      <div className="text-[14.5px] font-semibold text-[#111111] truncate">
                        {ev.title}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {ev.sourceCollectionId ? (
                      <Link
                        href={`/collections/${ev.sourceCollectionId}`}
                        className="btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1"
                      >
                        <ArrowSquareOut size={13} weight="bold" />
                        <span>원본 보기</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        className="p-1.5 rounded hover:bg-[#FDEBEC] text-[#787774] hover:text-[#9F2F2D]"
                        title="삭제"
                      >
                        <Trash size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
