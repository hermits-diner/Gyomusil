"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowsLeftRight,
  CheckCircle,
  FileXls,
  MagnifyingGlass,
  Plus,
  Trash,
  X,
  XCircle,
} from "@phosphor-icons/react";
import type { SupervisionSlot, SupervisionSwapRequest, SupervisionType } from "@/types/domain";
import type { SupervisionFairnessRow } from "@/lib/excel/supervision";

interface Payload {
  slots: SupervisionSlot[];
  swaps: SupervisionSwapRequest[];
  fairnessByType: Record<SupervisionType, SupervisionFairnessRow[]>;
  users: { id: string; name: string; jobTitle: string }[];
}

const TYPES: SupervisionType[] = ["야간자율학습", "급식지도", "공강지도"];

export function SupervisionWorkspace({
  currentUserId,
  currentUserName,
  canManage,
}: {
  currentUserId: string;
  currentUserName: string;
  canManage: boolean;
}) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeType, setActiveType] = useState<SupervisionType>("야간자율학습");
  const [highlightName, setHighlightName] = useState<string>(currentUserName);
  const [toast, setToast] = useState("");

  // Add slot form
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [sDate, setSDate] = useState("2026-12-29");
  const [sPeriod, setSPeriod] = useState("18:30~21:00");
  const [sLocation, setSLocation] = useState("본관 3층 자습실");
  const [sTeacherId, setSTeacherId] = useState("");
  const [sHolidayEve, setSHolidayEve] = useState(false);
  const [sNote, setSNote] = useState("");

  // Swap modal/panel
  const [swapSlot, setSwapSlot] = useState<SupervisionSlot | null>(null);
  const [swapToId, setSwapToId] = useState("");
  const [swapTargetSlotId, setSwapTargetSlotId] = useState("");
  const [swapReason, setSwapReason] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/supervision");
      if (!res.ok) return;
      const json = (await res.json()) as Payload;
      setData(json);
      if (json.users.length > 0) {
        setSTeacherId((p) => p || json.users[0].id);
        setSwapToId((p) => p || json.users.find((u) => u.id !== currentUserId)?.id || json.users[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/supervision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "slot",
        type: activeType,
        date: sDate,
        periodLabel: sPeriod,
        location: sLocation,
        teacherId: sTeacherId,
        isHolidayEve: sHolidayEve,
        note: sNote,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "감독 배정 추가 실패");
      return;
    }
    setSNote("");
    setShowSlotForm(false);
    showToast("감독 일정이 추가되었습니다.");
    await loadData();
  }

  async function handleRequestSwap(e: React.FormEvent) {
    e.preventDefault();
    if (!swapSlot) return;
    const res = await fetch("/api/supervision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "swap_request",
        slotId: swapSlot.id,
        targetSlotId: swapTargetSlotId || undefined,
        toTeacherId: swapToId,
        reason: swapReason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "교체 요청 실패");
      return;
    }
    setSwapSlot(null);
    setSwapReason("");
    setSwapTargetSlotId("");
    showToast("감독 맞교환/대리 요청이 등록되었습니다.");
    await loadData();
  }

  async function handleResolveSwap(swapId: string, action: "APPROVE" | "REJECT") {
    const res = await fetch("/api/supervision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "swap_resolve", swapId, action }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "처리 실패");
      return;
    }
    showToast(action === "APPROVE" ? "맞교환이 승인되어 감독표에 즉시 반영되었습니다." : "요청이 반려되었습니다.");
    await loadData();
  }

  async function handleDeleteSlot(id: string) {
    const res = await fetch(`/api/supervision?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("삭제되었습니다.");
      await loadData();
    }
  }

  if (loading || !data) {
    return <div className="py-20 text-center text-[14px] text-[#787774]">감독표를 불러오는 중...</div>;
  }

  const slots = data.slots.filter((s) => s.type === activeType);
  const fairness = data.fairnessByType[activeType] ?? [];
  const pendingSwaps = data.swaps.filter((sw) => sw.status === "PENDING");
  const slotById = new Map(data.slots.map((s) => [s.id, s]));
  const query = highlightName.trim();

  const partnerSlots = swapSlot
    ? data.slots.filter((s) => s.type === swapSlot.type && s.teacherId === swapToId && s.id !== swapSlot.id)
    : [];

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            SUPERVISION SCHEDULE · FAIRNESS COUNTER &amp; SWAP
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            야자 · 급식 · 공강 감독표
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            평일(월~목)과 금요일·휴일전날 감독 횟수를 분리 집계해 편중을 막고, 교사 간 맞교환 승인 즉시 감독표를 자동 갱신합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          <a
            href={`/api/supervision/export?type=${encodeURIComponent(activeType)}`}
            className="btn-secondary px-3.5 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            <FileXls size={15} weight="bold" className="text-[#346538]" />
            <span>{activeType} 엑셀</span>
          </a>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowSlotForm((v) => !v)}
              className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              {showSlotForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
              <span>감독 배정 추가</span>
            </button>
          )}
        </div>
      </header>

      {/* Pending Swap Requests Banner */}
      {pendingSwaps.length > 0 && (
        <section className="flat-card p-5 space-y-3 border-[#E5D3A1] bg-[#FFFEFA]">
          <div className="text-[14px] font-semibold text-[#956400] flex items-center gap-2">
            <ArrowsLeftRight size={17} weight="bold" />
            <span>승인 대기 중인 감독 맞교환 · 대리 요청 ({pendingSwaps.length}건)</span>
          </div>
          <div className="space-y-2">
            {pendingSwaps.map((sw) => {
              const fromSlot = slotById.get(sw.slotId);
              const toSlot = sw.targetSlotId ? slotById.get(sw.targetSlotId) : undefined;
              const canResolve = sw.toTeacherId === currentUserId || canManage;
              return (
                <div
                  key={sw.id}
                  className="p-3.5 rounded-md bg-white border border-[#EAEAEA] flex flex-col md:flex-row md:items-center justify-between gap-3 text-[13px]"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-[#111111]">
                      {sw.fromTeacherName} ({fromSlot?.date ?? "일정"} {fromSlot?.type ?? ""})
                      {" → "}
                      {sw.toTeacherName}
                      {toSlot ? ` (${toSlot.date}와 맞교환)` : " (대리 감독)"}
                    </div>
                    <div className="text-[12.5px] text-[#5C5B58]">사유: {sw.reason}</div>
                  </div>
                  {canResolve && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleResolveSwap(sw.id, "APPROVE")}
                        className="px-3 py-1.5 rounded text-[12px] font-medium inline-flex items-center gap-1"
                        style={{ backgroundColor: "#EDF3EC", color: "#346538" }}
                      >
                        <CheckCircle size={14} weight="bold" />
                        승인·반영
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveSwap(sw.id, "REJECT")}
                        className="px-3 py-1.5 rounded text-[12px] font-medium inline-flex items-center gap-1"
                        style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                      >
                        <XCircle size={14} weight="bold" />
                        반려
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tabs + Highlight Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EAEAEA]">
        <div className="flex items-center gap-1">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setActiveType(t)}
              className={`px-4 py-2.5 text-[13.5px] border-b-2 transition-colors ${
                activeType === t
                  ? "border-[#111111] text-[#111111] font-semibold"
                  : "border-transparent text-[#787774] hover:text-[#111111]"
              }`}
            >
              {t} ({data.slots.filter((s) => s.type === t).length})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 pb-1.5">
          <div className="relative">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#787774]"
            />
            <input
              type="text"
              value={highlightName}
              onChange={(e) => setHighlightName(e.target.value)}
              placeholder="내 이름 강조"
              className="field-input py-1 pl-8 text-[12.5px] w-36"
            />
          </div>
          {highlightName && (
            <button
              type="button"
              onClick={() => setHighlightName("")}
              className="text-[12px] text-[#787774] hover:text-[#111111]"
            >
              해제
            </button>
          )}
        </div>
      </div>

      {/* Add Slot Form */}
      {showSlotForm && canManage && (
        <form onSubmit={handleAddSlot} className="flat-card p-5 space-y-3">
          <div className="text-[14px] font-semibold text-[#111111]">
            {activeType} 감독 배정 추가
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
            <input type="date" required value={sDate} onChange={(e) => setSDate(e.target.value)} className="field-input font-mono-meta" />
            <input type="text" required value={sPeriod} onChange={(e) => setSPeriod(e.target.value)} placeholder="시간/교시" className="field-input" />
            <input type="text" required value={sLocation} onChange={(e) => setSLocation(e.target.value)} placeholder="장소" className="field-input" />
            <select value={sTeacherId} onChange={(e) => setSTeacherId(e.target.value)} className="field-input">
              {data.users.map((u) => (
                <option key={u.id} value={u.id}>{u.name} ({u.jobTitle})</option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#2F3437] px-2">
              <input type="checkbox" checked={sHolidayEve} onChange={(e) => setSHolidayEve(e.target.checked)} />
              금/휴일전날
            </label>
            <button type="submit" className="btn-primary py-2 text-[13px]">추가</button>
          </div>
        </form>
      )}

      {/* Inline Swap Request Form */}
      {swapSlot && (
        <form onSubmit={handleRequestSwap} className="flat-card p-5 space-y-3 border-[#111111]">
          <div className="flex items-center justify-between">
            <div className="text-[14px] font-semibold text-[#111111]">
              감독 교체 요청 — {swapSlot.date} {swapSlot.type} ({swapSlot.teacherName})
            </div>
            <button type="button" onClick={() => setSwapSlot(null)} className="text-[12px] text-[#787774]">
              닫기
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">교체 대상 교사</label>
              <select
                value={swapToId}
                onChange={(e) => {
                  setSwapToId(e.target.value);
                  setSwapTargetSlotId("");
                }}
                className="field-input"
              >
                {data.users
                  .filter((u) => u.id !== swapSlot.teacherId)
                  .map((u) => (
                    <option key={u.id} value={u.id}>{u.name} ({u.jobTitle})</option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">맞교환할 상대 일정 (선택)</label>
              <select
                value={swapTargetSlotId}
                onChange={(e) => setSwapTargetSlotId(e.target.value)}
                className="field-input"
              >
                <option value="">대리 감독 (맞교환 없음)</option>
                {partnerSlots.map((ps) => (
                  <option key={ps.id} value={ps.id}>
                    {ps.date} ({ps.periodLabel})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] text-[#5C5B58] mb-1">요청 사유 *</label>
              <input
                type="text"
                required
                value={swapReason}
                onChange={(e) => setSwapReason(e.target.value)}
                placeholder="예: 교육청 협의회 출장"
                className="field-input"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSwapSlot(null)} className="btn-secondary px-4 py-1.5 text-[12.5px]">취소</button>
            <button type="submit" className="btn-primary px-5 py-1.5 text-[12.5px]">교체 요청 보내기</button>
          </div>
        </form>
      )}

      {/* Main 2-column Layout: Schedule + Fairness Counter */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 flat-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EAEAEA] bg-[#FBFBFA] text-[14px] font-semibold text-[#111111]">
            {activeType} 일자별 배정표
          </div>
          <div className="divide-y divide-[#EAEAEA]">
            {slots.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[#787774]">등록된 배정이 없습니다.</div>
            ) : (
              slots.map((s) => {
                const isMine = query.length > 0 && s.teacherName.includes(query);
                const canRequestSwap = s.teacherId === currentUserId || canManage;
                return (
                  <div
                    key={s.id}
                    className={`px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      isMine ? "bg-[#FBF3DB]/55" : "hover:bg-[#FBFBFA]"
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-meta text-[13px] font-medium text-[#111111]">
                          {s.date}
                        </span>
                        <span
                          className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                          style={
                            s.isHolidayEve
                              ? { backgroundColor: "#FBF3DB", color: "#956400" }
                              : { backgroundColor: "#EFECE6", color: "#5C5B58" }
                          }
                        >
                          {s.isHolidayEve ? "금/휴일전날" : "평일(월~목)"}
                        </span>
                        <span className="text-[12px] text-[#787774]">
                          {s.periodLabel} · {s.location}
                        </span>
                      </div>
                      {s.note && <div className="text-[12px] text-[#787774]">{s.note}</div>}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[13.5px] font-semibold px-2.5 py-0.5 rounded ${
                          isMine ? "bg-[#111111] text-white" : "text-[#111111]"
                        }`}
                      >
                        {s.teacherName}
                      </span>
                      {canRequestSwap && (
                        <button
                          type="button"
                          onClick={() => setSwapSlot(s)}
                          className="btn-secondary px-2 py-1 text-[11.5px] inline-flex items-center gap-1"
                        >
                          <ArrowsLeftRight size={12} weight="bold" />
                          교체
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => handleDeleteSlot(s.id)}
                          className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                          title="삭제"
                        >
                          <Trash size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Fairness Counter */}
        <div className="flat-card overflow-hidden h-fit">
          <div className="px-4 py-3.5 border-b border-[#EAEAEA] bg-[#FBFBFA] text-[14px] font-semibold text-[#111111]">
            형평성 카운터 ({activeType})
          </div>
          <table className="w-full text-[12.5px] border-collapse">
            <thead>
              <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                <th className="px-3 py-2 font-medium text-[#2F3437]">교사</th>
                <th className="px-2 py-2 font-medium text-[#2F3437] text-center">평일</th>
                <th className="px-2 py-2 font-medium text-[#956400] text-center">금/전날</th>
                <th className="px-3 py-2 font-medium text-[#111111] text-right">계</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEAEA]">
              {fairness.map((f) => {
                const isHighlight = query.length > 0 && f.teacherName.includes(query);
                return (
                  <tr key={f.teacherId} className={isHighlight ? "bg-[#FBF3DB]/55" : ""}>
                    <td className="px-3 py-2 font-medium text-[#111111]">{f.teacherName}</td>
                    <td className="px-2 py-2 text-center font-mono-meta text-[#5C5B58]">
                      {f.weekdayCount}
                    </td>
                    <td className="px-2 py-2 text-center font-mono-meta font-semibold text-[#956400]">
                      {f.holidayEveCount}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-meta font-semibold text-[#111111]">
                      {f.totalCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
