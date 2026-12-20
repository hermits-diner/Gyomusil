"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CaretLeft,
  CaretRight,
  Plus,
  Trash,
  X,
} from "@phosphor-icons/react";
import type { RoomCategory, RoomReservation, SpecialRoom } from "@/types/domain";

const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

function periodLabel(p: number): string {
  return p === 8 ? "방과후" : `${p}교시`;
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function RoomReservationWorkspace({
  currentUserId,
  isAdmin,
}: {
  currentUserId: string;
  isAdmin: boolean;
}) {
  const [rooms, setRooms] = useState<SpecialRoom[]>([]);
  const [reservations, setReservations] = useState<RoomReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState("2026-12-22");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | RoomCategory>("ALL");
  const [toast, setToast] = useState("");
  const [errorToast, setErrorToast] = useState("");

  // Booking panel state
  const [bookingSlot, setBookingSlot] = useState<{ room: SpecialRoom; period: number } | null>(null);
  const [deptOrClass, setDeptOrClass] = useState("");
  const [purpose, setPurpose] = useState("");

  // Admin add room form
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [rName, setRName] = useState("");
  const [rCat, setRCat] = useState<RoomCategory>("특별실");
  const [rLoc, setRLoc] = useState("");
  const [rCap, setRCap] = useState(30);
  const [rNote, setRNote] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/rooms");
      if (!res.ok) return;
      const json = await res.json();
      setRooms(json.rooms ?? []);
      setReservations(json.reservations ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function notify(msg: string, isError = false) {
    if (isError) {
      setErrorToast(msg);
      setTimeout(() => setErrorToast(""), 3500);
    } else {
      setToast(msg);
      setTimeout(() => setToast(""), 2600);
    }
  }

  async function handleReserve(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingSlot) return;
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "reserve",
        roomId: bookingSlot.room.id,
        date: selectedDate,
        period: bookingSlot.period,
        deptOrClass,
        purpose,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "예약에 실패했습니다.", true);
      return;
    }
    setBookingSlot(null);
    setDeptOrClass("");
    setPurpose("");
    notify("예약이 확정되었습니다.");
    await loadData();
  }

  async function handleCancelReservation(id: string) {
    const res = await fetch(`/api/rooms?kind=reservation&id=${id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "예약 취소 실패", true);
      return;
    }
    notify("예약이 취소되었습니다.");
    await loadData();
  }

  async function handleCreateRoom(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "room",
        name: rName,
        category: rCat,
        location: rLoc,
        capacity: Number(rCap),
        note: rNote,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify(json.error ?? "등록 실패", true);
      return;
    }
    setRName("");
    setRLoc("");
    setRNote("");
    setShowRoomForm(false);
    notify("새 특별실/기자재가 등록되었습니다.");
    await loadData();
  }

  const visibleRooms =
    categoryFilter === "ALL" ? rooms : rooms.filter((r) => r.category === categoryFilter);
  const dateReservations = reservations.filter((res) => res.date === selectedDate);

  function findReservation(roomId: string, period: number): RoomReservation | undefined {
    return dateReservations.find((r) => r.roomId === roomId && r.period === period);
  }

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            SPECIAL ROOM &amp; EQUIPMENT RESERVATION GRID
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            특별실 · 교과교실 · 공용기자재 예약
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            빈 교시 칸을 눌러 즉시 예약하세요. 동일 공간·교시 중복 예약은 서버에서 원천 차단됩니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          {errorToast && (
            <span
              className="text-[12px] px-3 py-1.5 rounded-md"
              style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
            >
              {errorToast}
            </span>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowRoomForm((v) => !v)}
              className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              {showRoomForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
              <span>공간·기자재 추가</span>
            </button>
          )}
        </div>
      </header>

      {/* Admin Create Room Form */}
      {showRoomForm && isAdmin && (
        <form onSubmit={handleCreateRoom} className="flat-card p-5 space-y-3">
          <div className="text-[14px] font-semibold text-[#111111]">특별실 / 공용기자재 등록</div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <input type="text" required value={rName} onChange={(e) => setRName(e.target.value)} placeholder="공간·기자재명" className="field-input" />
            <select value={rCat} onChange={(e) => setRCat(e.target.value as RoomCategory)} className="field-input">
              <option value="특별실">특별실</option>
              <option value="교과교실">교과교실</option>
              <option value="공용기자재">공용기자재</option>
            </select>
            <input type="text" value={rLoc} onChange={(e) => setRLoc(e.target.value)} placeholder="위치 (예: 본관 3층)" className="field-input" />
            <input type="number" value={rCap} onChange={(e) => setRCap(Number(e.target.value))} placeholder="수용인원/대수" className="field-input font-mono-meta" />
            <button type="submit" className="btn-primary py-2 text-[13px]">등록</button>
          </div>
          <input type="text" value={rNote} onChange={(e) => setRNote(e.target.value)} placeholder="이용 유의사항 (선택)" className="field-input text-[12.5px]" />
        </form>
      )}

      {/* Date Picker & Category Filter */}
      <div className="flat-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
            className="btn-secondary p-1.5"
            title="이전 날"
          >
            <CaretLeft size={15} weight="bold" />
          </button>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="field-input py-1.5 font-mono-meta w-auto"
          />
          <button
            type="button"
            onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
            className="btn-secondary p-1.5"
            title="다음 날"
          >
            <CaretRight size={15} weight="bold" />
          </button>
          <span className="text-[12px] font-mono-meta text-[#787774] ml-2">
            해당일 예약 {dateReservations.length}건
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "특별실", "교과교실", "공용기자재"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded text-[12px] border ${
                categoryFilter === cat
                  ? "bg-[#111111] text-white border-[#111111]"
                  : "bg-white text-[#5C5B58] border-[#EAEAEA]"
              }`}
            >
              {cat === "ALL" ? "전체" : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Booking Composer */}
      {bookingSlot && (
        <form onSubmit={handleReserve} className="flat-card p-5 space-y-3 border-[#111111]">
          <div className="flex items-center justify-between">
            <div className="text-[14.5px] font-semibold text-[#111111]">
              {bookingSlot.room.name} · {selectedDate} · {periodLabel(bookingSlot.period)} 예약
            </div>
            <button type="button" onClick={() => setBookingSlot(null)} className="text-[12px] text-[#787774]">
              닫기
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={deptOrClass}
              onChange={(e) => setDeptOrClass(e.target.value)}
              placeholder="학급 또는 부서 (예: 1-3, 교육과정부)"
              className="field-input"
            />
            <input
              type="text"
              required
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="사용 목적 (예: 수행평가 모둠 발표)"
              className="field-input"
            />
            <button type="submit" className="btn-primary py-2 text-[13px]">
              예약 확정
            </button>
          </div>
        </form>
      )}

      {/* 2D Matrix Grid: Rooms x Periods */}
      {loading ? (
        <div className="py-16 text-center text-[13.5px] text-[#787774]">예약판을 불러오는 중...</div>
      ) : (
        <section className="flat-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA]">
                  <th className="px-3.5 py-2.5 text-left font-semibold text-[#111111] w-48">
                    공간 · 기자재
                  </th>
                  {PERIODS.map((p) => (
                    <th key={p} className="px-2 py-2.5 text-center font-mono-meta text-[#5C5B58]">
                      {periodLabel(p)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEAEA]">
                {visibleRooms.map((room) => (
                  <tr key={room.id}>
                    <td className="px-3.5 py-3 align-top bg-[#FBFBFA] border-r border-[#EAEAEA]">
                      <div className="font-semibold text-[#111111] text-[13px]">{room.name}</div>
                      <div className="text-[11px] text-[#787774] mt-0.5">
                        {room.category} · {room.location} ({room.capacity})
                      </div>
                      {room.note && (
                        <div className="text-[10.5px] text-[#9B9A97] mt-0.5">{room.note}</div>
                      )}
                    </td>
                    {PERIODS.map((period) => {
                      const existing = findReservation(room.id, period);
                      if (existing) {
                        const canCancel = existing.teacherId === currentUserId || isAdmin;
                        return (
                          <td
                            key={period}
                            className="p-1.5 border-r border-[#EAEAEA] last:border-r-0 align-top"
                          >
                            <div
                              className="rounded p-2 h-full space-y-0.5"
                              style={{
                                backgroundColor:
                                  existing.teacherId === currentUserId ? "#EDF3EC" : "#E1F3FE",
                                color:
                                  existing.teacherId === currentUserId ? "#346538" : "#1F6C9F",
                              }}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="font-semibold leading-tight">
                                  {existing.teacherName}
                                </span>
                                {canCancel && (
                                  <button
                                    type="button"
                                    onClick={() => handleCancelReservation(existing.id)}
                                    title="예약 취소"
                                    className="opacity-70 hover:opacity-100 hover:text-[#9F2F2D]"
                                  >
                                    <Trash size={12} />
                                  </button>
                                )}
                              </div>
                              <div className="text-[10.5px] leading-tight opacity-85">
                                {existing.deptOrClass}
                              </div>
                              <div className="text-[10.5px] leading-tight line-clamp-2">
                                {existing.purpose}
                              </div>
                            </div>
                          </td>
                        );
                      }

                      return (
                        <td
                          key={period}
                          className="p-1.5 border-r border-[#EAEAEA] last:border-r-0 align-middle text-center"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setBookingSlot({ room, period });
                              setDeptOrClass("");
                              setPurpose("");
                            }}
                            className="w-full h-16 rounded border border-dashed border-transparent hover:border-[#D7D6D1] hover:bg-[#F7F6F3] text-[#9B9A97] hover:text-[#111111] transition-colors text-[11px]"
                          >
                            + 예약
                          </button>
                        </td>
                      );
                    })}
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
