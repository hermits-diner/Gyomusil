"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bus,
  CheckCircle,
  Circle,
  DownloadSimple,
  FileText,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import type { ClubCategory, ClubProgram, FieldTripPlan } from "@/types/domain";

interface Payload {
  clubs: ClubProgram[];
  trips: FieldTripPlan[];
  teachers: { id: string; name: string }[];
}

const TRIP_STATUS = {
  PLANNING: { label: "기획·심의중", bg: "#FBF3DB", color: "#8A6518" },
  APPROVED: { label: "결재완료", bg: "#E1F3FE", color: "#1F6C9F" },
  COMPLETED: { label: "운영완료", bg: "#EDF3EC", color: "#346538" },
};

export function ActivitiesWorkspace() {
  const [tab, setTab] = useState<"trips" | "clubs">("trips");
  const [data, setData] = useState<Payload | null>(null);
  const [toast, setToast] = useState("");
  const [showClubForm, setShowClubForm] = useState(false);

  // Club form
  const [cCat, setCCat] = useState<ClubCategory>("창체동아리");
  const [cName, setCName] = useState("");
  const [cAdvisor, setCAdvisor] = useState("");
  const [cRoom, setCRoom] = useState("");
  const [cMembers, setCMembers] = useState(18);
  const [cHours, setCHours] = useState(16);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/activities");
    if (res.ok) {
      const json = (await res.json()) as Payload;
      setData(json);
      if (!cAdvisor && json.teachers[0]) setCAdvisor(json.teachers[0].id);
    }
  }, [cAdvisor]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleToggleChecklist(tripId: string, itemId: string) {
    const res = await fetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "toggle_checklist", tripId, itemId }),
    });
    if (res.ok) await loadData();
  }

  async function handleCreateClub(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/activities", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "create_club",
        category: cCat,
        name: cName,
        advisorId: cAdvisor,
        roomName: cRoom,
        memberCount: Number(cMembers),
        plannedHours: Number(cHours),
      }),
    });
    if (res.ok) {
      setCName("");
      setCRoom("");
      setShowClubForm(false);
      showToast("동아리/활동 반이 등록되었습니다.");
      await loadData();
    }
  }

  async function handleDelete(kind: "club" | "trip", id: string) {
    const res = await fetch(`/api/activities?kind=${kind}&id=${id}`, { method: "DELETE" });
    if (res.ok) await loadData();
  }

  if (!data) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        창체 및 현장체험학습 데이터를 불러오는 중...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            Creative Activities · Field Trips · Safety
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            창체(동아리·진로) & 현장체험학습 운영
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            현장체험학습 호차별 배차·인솔·안전 체크리스트와 동아리 시수를 관리하고 기안용 HWPX·엑셀로 출력합니다.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[12px]">
          <a
            href="/api/activities/export?format=xlsx"
            className="btn-secondary px-3 py-1.5 inline-flex items-center gap-1.5"
          >
            <DownloadSimple size={14} weight="bold" />
            통합 XLSX
          </a>
        </div>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "trips", label: `현장체험학습 배차·안전 (${data.trips.length})` },
          { key: "clubs", label: `창체 · 동아리 운영 (${data.clubs.length})` },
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

      {tab === "trips" && (
        <div className="space-y-5">
          {data.trips.map((trip) => {
            const st = TRIP_STATUS[trip.status];
            const doneChk = trip.checklist.filter((c) => c.done).length;
            return (
              <section key={trip.id} className="flat-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-[11px] font-medium px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        {st.label}
                      </span>
                      <span className="font-mono-meta text-[12px] text-[#5C5B58]">
                        {trip.startDate} ~ {trip.endDate}
                      </span>
                    </div>
                    <h2 className="text-[17px] font-semibold text-[#111111]">{trip.title}</h2>
                    <div className="text-[12.5px] text-[#787774]">
                      장소: {trip.destination} · {trip.grade} {trip.totalStudents}명
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-[12px] shrink-0">
                    <a
                      href={`/api/activities/export?format=hwpx&tripId=${trip.id}`}
                      className="btn-primary px-3 py-1.5 inline-flex items-center gap-1"
                    >
                      <FileText size={13} weight="bold" />
                      안전·배차 계획서 HWPX
                    </a>
                  </div>
                </div>

                {/* Buses */}
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-[#111111] flex items-center gap-1.5">
                    <Bus size={15} weight="bold" />
                    차량 배차 및 인솔·안전요원
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {trip.buses.map((b) => (
                      <div
                        key={b.busNo}
                        className="p-3 rounded-md border border-[#EAEAEA] bg-[#FBFBFA] text-[12.5px] flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-[#111111]">
                            {b.busNo} · {b.classScope} ({b.headcount}명)
                          </div>
                          <div className="text-[12px] text-[#5C5B58]">
                            정인솔 {b.leadTeacherName} / 부인솔 {b.subTeacherName} / 안전{" "}
                            {b.safetyOfficerName}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Safety Checklist */}
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-[#111111]">
                    사전답사 · 안전 · 학운위 체크리스트 ({doneChk}/{trip.checklist.length})
                  </div>
                  <div className="divide-y divide-[#EAEAEA] border border-[#EAEAEA] rounded-md">
                    {trip.checklist.map((chk) => (
                      <button
                        key={chk.id}
                        type="button"
                        onClick={() => handleToggleChecklist(trip.id, chk.id)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FBFBFA]"
                      >
                        <div className="flex items-center gap-2.5 text-[12.5px]">
                          {chk.done ? (
                            <CheckCircle size={18} weight="fill" className="text-[#346538] shrink-0" />
                          ) : (
                            <Circle size={18} className="text-[#C5C4BF] shrink-0" />
                          )}
                          <span className="text-[10.5px] px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                            {chk.category}
                          </span>
                          <span className={chk.done ? "line-through text-[#9B9A97]" : "text-[#111111]"}>
                            {chk.label}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#787774] shrink-0">
                          {chk.ownerName ?? "-"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {tab === "clubs" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowClubForm((v) => !v)}
              className="btn-primary px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <Plus size={13} weight="bold" />
              동아리 등록
            </button>
          </div>

          {showClubForm && (
            <form onSubmit={handleCreateClub} className="flat-card p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <select value={cCat} onChange={(e) => setCCat(e.target.value as ClubCategory)} className="field-input">
                <option>창체동아리</option>
                <option>자율동아리</option>
                <option>진로활동</option>
              </select>
              <input required placeholder="동아리명" value={cName} onChange={(e) => setCName(e.target.value)} className="field-input" />
              <select value={cAdvisor} onChange={(e) => setCAdvisor(e.target.value)} className="field-input">
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <input required placeholder="활동실" value={cRoom} onChange={(e) => setCRoom(e.target.value)} className="field-input" />
              <div className="flex gap-1.5">
                <input type="number" value={cMembers} onChange={(e) => setCMembers(Number(e.target.value))} className="field-input w-16" title="인원" />
                <input type="number" value={cHours} onChange={(e) => setCHours(Number(e.target.value))} className="field-input w-16" title="시수" />
              </div>
              <button type="submit" className="btn-primary px-3 py-1.5 text-[12px]">등록</button>
            </form>
          )}

          <div className="flat-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#F7F6F3] border-b border-[#EAEAEA] text-left">
                    <th className="px-4 py-2.5 font-medium">구분</th>
                    <th className="px-4 py-2.5 font-medium">동아리명</th>
                    <th className="px-4 py-2.5 font-medium">지도교사</th>
                    <th className="px-4 py-2.5 font-medium">활동실</th>
                    <th className="px-4 py-2.5 font-medium text-right">인원</th>
                    <th className="px-4 py-2.5 font-medium text-right">완료/계획 시수</th>
                    <th className="px-2 py-2.5 w-10" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA]">
                  {data.clubs.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FBFBFA]">
                      <td className="px-4 py-3">
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                          {c.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#111111]">{c.name}</div>
                        <div className="text-[11.5px] text-[#787774]">{c.summary}</div>
                      </td>
                      <td className="px-4 py-3 text-[#5C5B58]">{c.advisorName}</td>
                      <td className="px-4 py-3 text-[#5C5B58]">{c.roomName}</td>
                      <td className="px-4 py-3 font-mono-meta text-right">{c.memberCount}명</td>
                      <td className="px-4 py-3 font-mono-meta text-right">
                        {c.completedHours}/{c.plannedHours}h
                      </td>
                      <td className="px-2 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete("club", c.id)}
                          className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                        >
                          <Trash size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
