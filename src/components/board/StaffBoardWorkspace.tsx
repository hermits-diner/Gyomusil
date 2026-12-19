"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle,
  Copy,
  Megaphone,
  Plus,
  PushPin,
  Trash,
  Users,
  X,
} from "@phosphor-icons/react";
import type { GradeScope, NoticeTargetPreset, StaffNotice, StudentBriefing } from "@/types/domain";

interface EnrichedNotice extends StaffNotice {
  ackedCount: number;
  totalTargets: number;
  isAckedByMe: boolean;
  isTargetedToMe: boolean;
  unackedNames: string[];
  reminderText: string;
  canDelete: boolean;
}

interface EnrichedBriefing extends StudentBriefing {
  canDelete: boolean;
}

const TARGET_PRESET_LABEL: Record<NoticeTargetPreset, string> = {
  ALL_STAFF: "전 교직원",
  ALL_TEACHERS: "전 교원 (실무사 제외)",
  HOMEROOM_TEACHERS: "담임교사 전체",
  MANAGERS: "부장단·관리자",
};

const GRADE_BADGE_STYLE: Record<GradeScope, { bg: string; color: string }> = {
  전체: { bg: "#EFECE6", color: "#2F3437" },
  "1학년": { bg: "#E1F3FE", color: "#1F6C9F" },
  "2학년": { bg: "#EDF3EC", color: "#346538" },
  "3학년": { bg: "#FBF3DB", color: "#956400" },
};

export function StaffBoardWorkspace({ initialTab = "notices" }: { initialTab?: "notices" | "briefings" }) {
  const [tab, setTab] = useState<"notices" | "briefings">(initialTab);
  const [notices, setNotices] = useState<EnrichedNotice[]>([]);
  const [briefings, setBriefings] = useState<EnrichedBriefing[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  // Notice composer state
  const [showNoticeForm, setShowNoticeForm] = useState(false);
  const [nDept, setNDept] = useState("");
  const [nTitle, setNTitle] = useState("");
  const [nContent, setNContent] = useState("");
  const [nPinned, setNPinned] = useState(false);
  const [nRequireAck, setNRequireAck] = useState(true);
  const [nTargetPreset, setNTargetPreset] = useState<NoticeTargetPreset>("ALL_STAFF");
  const [expandedAckId, setExpandedAckId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Briefing filter & composer state
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dateMode, setDateMode] = useState<"today" | "all" | "custom">("today");
  const [customDate, setCustomDate] = useState(todayStr);
  const [gradeFilter, setGradeFilter] = useState<"ALL" | GradeScope>("ALL");
  const [showBriefingForm, setShowBriefingForm] = useState(false);
  const [bDate, setBDate] = useState(todayStr);
  const [bGrade, setBGrade] = useState<GradeScope>("전체");
  const [bDept, setBDept] = useState("");
  const [bTitle, setBTitle] = useState("");
  const [bContent, setBContent] = useState("");
  const [copiedBriefing, setCopiedBriefing] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/board");
      if (!res.ok) return;
      const json = await res.json();
      setNotices(json.notices ?? []);
      setBriefings(json.studentBriefings ?? []);
      const depts: string[] = json.departments ?? [];
      setDepartments(depts);
      if (depts.length > 0) {
        setNDept((prev) => prev || depts[0]);
        setBDept((prev) => prev || depts[0]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function handleAck(noticeId: string) {
    const res = await fetch("/api/board", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "ack", noticeId }),
    });
    if (res.ok) {
      showToast("공지 확인('확인했어요')이 기록되었습니다.");
      await loadBoard();
    }
  }

  async function handleCreateNotice(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/board", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "notice",
        deptName: nDept || departments[0] || "교무기획부",
        title: nTitle,
        content: nContent,
        isPinned: nPinned,
        requireAck: nRequireAck,
        targetPreset: nTargetPreset,
        autoAckAuthor: true,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "공지 등록에 실패했습니다.");
      return;
    }
    setNTitle("");
    setNContent("");
    setNPinned(false);
    setShowNoticeForm(false);
    showToast("부서 공지가 등록되었습니다.");
    await loadBoard();
  }

  async function handleCreateBriefing(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/board", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "briefing",
        briefingDate: bDate,
        gradeScope: bGrade,
        deptName: bDept || departments[0] || "교무기획부",
        title: bTitle,
        content: bContent,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "학생 안내 등록에 실패했습니다.");
      return;
    }
    setBTitle("");
    setBContent("");
    setShowBriefingForm(false);
    showToast("조·종례 학생 안내사항이 등록되었습니다.");
    await loadBoard();
  }

  async function handleDelete(kind: "notice" | "briefing", id: string) {
    const res = await fetch(`/api/board?kind=${kind}&id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("삭제되었습니다.");
      await loadBoard();
    }
  }

  async function copyText(text: string, noticeId?: string) {
    await navigator.clipboard.writeText(text);
    if (noticeId) {
      setCopiedId(noticeId);
      setTimeout(() => setCopiedId(null), 1800);
    }
    showToast("클립보드에 복사되었습니다.");
  }

  const filteredBriefings = briefings.filter((b) => {
    if (dateMode === "today" && b.briefingDate !== todayStr) return false;
    if (dateMode === "custom" && b.briefingDate !== customDate) return false;
    if (gradeFilter !== "ALL" && b.gradeScope !== gradeFilter && b.gradeScope !== "전체") {
      return false;
    }
    return true;
  });

  async function handleCopyBriefings() {
    const label =
      dateMode === "today"
        ? `오늘(${todayStr})`
        : dateMode === "custom"
        ? customDate
        : "전체 기간";
    const lines = [
      `[조·종례 학생 전달사항] ${label}${gradeFilter !== "ALL" ? ` · ${gradeFilter}` : ""}`,
      "",
      ...filteredBriefings.map(
        (b, idx) =>
          `${idx + 1}. [${b.gradeScope} / ${b.deptName}] ${b.title}\n   - ${b.content}`
      ),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedBriefing(true);
    showToast("조·종례 전달 문구(카톡·알림장용)를 복사했습니다.");
    setTimeout(() => setCopiedBriefing(false), 1800);
  }

  const pendingAckCount = notices.filter(
    (n) => n.requireAck && n.isTargetedToMe && !n.isAckedByMe
  ).length;

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            STAFF BOARD · NOTICE ACK &amp; HOMEROOM BRIEFINGS
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            교무실 공지 및 조·종례 안내 보드
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            메신저 공지 누락을 막는 &lsquo;확인했어요&rsquo; 읽음 추적과 담임교사용 조·종례 학생 전달사항을 한곳에 모았습니다.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              tab === "notices"
                ? setShowNoticeForm((v) => !v)
                : setShowBriefingForm((v) => !v)
            }
            className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
          >
            {tab === "notices" ? (
              showNoticeForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />
            ) : showBriefingForm ? (
              <X size={15} weight="bold" />
            ) : (
              <Plus size={15} weight="bold" />
            )}
            <span>{tab === "notices" ? "새 부서 공지" : "학생 안내 추가"}</span>
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        <button
          type="button"
          onClick={() => setTab("notices")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 inline-flex items-center gap-2 transition-colors ${
            tab === "notices"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          <span>부서 공지 · 확인 요청</span>
          {pendingAckCount > 0 && (
            <span
              className="font-mono-meta text-[11px] px-1.5 py-0.5 rounded-full"
              style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
            >
              {pendingAckCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("briefings")}
          className={`px-4 py-2.5 text-[13.5px] border-b-2 inline-flex items-center gap-2 transition-colors ${
            tab === "briefings"
              ? "border-[#111111] text-[#111111] font-semibold"
              : "border-transparent text-[#787774] hover:text-[#111111]"
          }`}
        >
          <span>조·종례 학생 안내 보드</span>
          <span className="font-mono-meta text-[11px] text-[#787774]">
            {briefings.filter((b) => b.briefingDate === todayStr).length}
          </span>
        </button>
      </div>

      {/* Notices Tab */}
      {tab === "notices" && (
        <div className="space-y-4">
          {showNoticeForm && (
            <form onSubmit={handleCreateNotice} className="flat-card p-6 space-y-4">
              <div className="text-[14.5px] font-semibold text-[#111111]">새 부서 공지 등록</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">작성 부서</label>
                  <select
                    value={nDept}
                    onChange={(e) => setNDept(e.target.value)}
                    className="field-input"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">확인 대상</label>
                  <select
                    value={nTargetPreset}
                    onChange={(e) => setNTargetPreset(e.target.value as NoticeTargetPreset)}
                    className="field-input"
                  >
                    <option value="ALL_STAFF">전 교직원</option>
                    <option value="ALL_TEACHERS">전 교원 (실무사 제외)</option>
                    <option value="HOMEROOM_TEACHERS">담임교사 전체</option>
                    <option value="MANAGERS">부장단·관리자</option>
                  </select>
                </div>
                <div className="flex items-end gap-4 pb-2">
                  <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#2F3437] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nPinned}
                      onChange={(e) => setNPinned(e.target.checked)}
                    />
                    상단 고정
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#2F3437] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={nRequireAck}
                      onChange={(e) => setNRequireAck(e.target.checked)}
                    />
                    확인 요청
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">공지 제목 *</label>
                <input
                  type="text"
                  required
                  value={nTitle}
                  onChange={(e) => setNTitle(e.target.value)}
                  placeholder="예: [필독] 기말고사 출제 보안점검 일정 변경"
                  className="field-input"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">본문 내용 *</label>
                <textarea
                  rows={3}
                  required
                  value={nContent}
                  onChange={(e) => setNContent(e.target.value)}
                  placeholder="전달할 상세 내용을 입력하세요."
                  className="field-input"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoticeForm(false)}
                  className="btn-secondary px-4 py-1.5 text-[13px]"
                >
                  취소
                </button>
                <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">
                  공지 게시
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-[13.5px] text-[#787774]">불러오는 중...</div>
          ) : (
            <div className="space-y-3">
              {notices.map((n) => {
                const ackPct =
                  n.totalTargets > 0 ? Math.round((n.ackedCount / n.totalTargets) * 100) : 0;
                const expanded = expandedAckId === n.id;

                return (
                  <article key={n.id} className="flat-card p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {n.isPinned && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
                              style={{ backgroundColor: "#FDEBEC", color: "#9F2F2D" }}
                            >
                              <PushPin size={11} weight="fill" />
                              고정
                            </span>
                          )}
                          <span className="text-[11.5px] px-2 py-0.5 rounded bg-[#EFECE6] text-[#2F3437] font-medium">
                            {n.deptName}
                          </span>
                          <span className="text-[11.5px] text-[#787774]">
                            대상: {TARGET_PRESET_LABEL[n.targetPreset]}
                          </span>
                          <span className="font-mono-meta text-[11px] text-[#787774]">
                            {n.createdAt.slice(0, 16).replace("T", " ")} · {n.authorName}
                          </span>
                        </div>
                        <h2 className="text-[16px] font-semibold text-[#111111]">{n.title}</h2>
                        <p className="text-[13.5px] text-[#2F3437] whitespace-pre-wrap leading-relaxed">
                          {n.content}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {n.requireAck && n.isTargetedToMe && !n.isAckedByMe && (
                          <button
                            type="button"
                            onClick={() => handleAck(n.id)}
                            className="btn-primary px-3.5 py-1.5 text-[12.5px] inline-flex items-center gap-1.5"
                          >
                            <CheckCircle size={15} weight="bold" />
                            <span>확인했어요</span>
                          </button>
                        )}
                        {n.requireAck && n.isAckedByMe && (
                          <span
                            className="px-3 py-1.5 rounded-md text-[12px] font-medium inline-flex items-center gap-1"
                            style={{ backgroundColor: "#EDF3EC", color: "#346538" }}
                          >
                            <Check size={14} weight="bold" />
                            확인 완료
                          </span>
                        )}
                        {n.canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete("notice", n.id)}
                            title="삭제"
                            className="p-1.5 rounded hover:bg-[#FDEBEC] text-[#787774] hover:text-[#9F2F2D]"
                          >
                            <Trash size={15} />
                          </button>
                        )}
                      </div>
                    </div>

                    {n.requireAck && (
                      <div className="pt-3 border-t border-[#EAEAEA] space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3 flex-1">
                            <span className="inline-flex items-center gap-1 text-[12px] font-mono-meta text-[#5C5B58] shrink-0">
                              <Users size={14} weight="bold" />
                              확인 {n.ackedCount}/{n.totalTargets} ({ackPct}%)
                            </span>
                            <div className="h-1.5 flex-1 max-w-xs rounded-full bg-[#EFECE6] overflow-hidden">
                              <div
                                className="h-full bg-[#111111] transition-all"
                                style={{ width: `${ackPct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedAckId(expanded ? null : n.id)}
                              className="btn-secondary px-2.5 py-1 text-[12px]"
                            >
                              {expanded ? "명단 접기" : `미확인자 ${n.unackedNames.length}명 보기`}
                            </button>
                            {n.unackedNames.length > 0 && (
                              <button
                                type="button"
                                onClick={() => copyText(n.reminderText, n.id)}
                                className="btn-secondary px-2.5 py-1 text-[12px] inline-flex items-center gap-1"
                              >
                                {copiedId === n.id ? (
                                  <Check size={13} weight="bold" />
                                ) : (
                                  <Copy size={13} weight="bold" />
                                )}
                                <span>{copiedId === n.id ? "복사됨" : "독촉 문구 복사"}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {expanded && (
                          <div className="text-[12.5px] p-3 rounded-md bg-[#F7F6F3] border border-[#EAEAEA] space-y-1.5">
                            <div>
                              <span className="font-semibold text-[#9F2F2D]">미확인:</span>{" "}
                              <span className="text-[#2F3437]">
                                {n.unackedNames.length > 0
                                  ? n.unackedNames.join(", ")
                                  : "대상자 전원 확인 완료"}
                              </span>
                            </div>
                            <div>
                              <span className="font-semibold text-[#346538]">확인 완료:</span>{" "}
                              <span className="text-[#5C5B58]">
                                {n.acks.map((a) => a.userName).join(", ") || "없음"}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Briefings Tab */}
      {tab === "briefings" && (
        <div className="space-y-4">
          {showBriefingForm && (
            <form onSubmit={handleCreateBriefing} className="flat-card p-6 space-y-4">
              <div className="text-[14.5px] font-semibold text-[#111111]">
                조·종례 학생 안내사항 등록
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">전달 일자</label>
                  <input
                    type="date"
                    required
                    value={bDate}
                    onChange={(e) => setBDate(e.target.value)}
                    className="field-input font-mono-meta"
                  />
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">대상 학년</label>
                  <select
                    value={bGrade}
                    onChange={(e) => setBGrade(e.target.value as GradeScope)}
                    className="field-input"
                  >
                    <option value="전체">전체 학년</option>
                    <option value="1학년">1학년</option>
                    <option value="2학년">2학년</option>
                    <option value="3학년">3학년</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] text-[#5C5B58] mb-1">작성 부서</label>
                  <select
                    value={bDept}
                    onChange={(e) => setBDept(e.target.value)}
                    className="field-input"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">안내 제목 *</label>
                <input
                  type="text"
                  required
                  value={bTitle}
                  onChange={(e) => setBTitle(e.target.value)}
                  placeholder="예: 내일 5교시 강당 집합 및 명찰 패용 안내"
                  className="field-input"
                />
              </div>

              <div>
                <label className="block text-[12px] text-[#5C5B58] mb-1">학생 전달 내용 *</label>
                <textarea
                  rows={2}
                  required
                  value={bContent}
                  onChange={(e) => setBContent(e.target.value)}
                  placeholder="담임 선생님이 조·종례 때 그대로 읽거나 학급방에 붙여넣을 수 있도록 간결하게 작성하세요."
                  className="field-input"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBriefingForm(false)}
                  className="btn-secondary px-4 py-1.5 text-[13px]"
                >
                  취소
                </button>
                <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">
                  안내 등록
                </button>
              </div>
            </form>
          )}

          {/* Filter & Copy Bar */}
          <div className="flat-card p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "today", label: "오늘" },
                  { id: "all", label: "전체 날짜" },
                  { id: "custom", label: "날짜 선택" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDateMode(m.id)}
                  className={`px-2.5 py-1 rounded text-[12px] border ${
                    dateMode === m.id
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
              {dateMode === "custom" && (
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="field-input py-1 text-[12px] font-mono-meta w-auto"
                />
              )}
              <span className="text-[#D7D6D1] mx-1">|</span>
              {(["ALL", "전체", "1학년", "2학년", "3학년"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(g)}
                  className={`px-2.5 py-1 rounded text-[12px] border ${
                    gradeFilter === g
                      ? "bg-[#111111] text-white border-[#111111]"
                      : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                  }`}
                >
                  {g === "ALL" ? "전체 보기" : g}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={filteredBriefings.length === 0}
              onClick={handleCopyBriefings}
              className="btn-primary px-3.5 py-1.5 text-[12.5px] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
            >
              {copiedBriefing ? (
                <Check size={14} weight="bold" />
              ) : (
                <Copy size={14} weight="bold" />
              )}
              <span>
                {copiedBriefing ? "복사 완료" : "조·종례 안내 일괄 복사"}
              </span>
            </button>
          </div>

          {filteredBriefings.length === 0 ? (
            <div className="flat-card p-10 text-center text-[13.5px] text-[#787774]">
              선택한 조건에 등록된 학생 안내사항이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredBriefings.map((b) => {
                const style = GRADE_BADGE_STYLE[b.gradeScope];
                return (
                  <div key={b.id} className="flat-card p-5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                          style={{ backgroundColor: style.bg, color: style.color }}
                        >
                          {b.gradeScope}
                        </span>
                        <span className="text-[12px] text-[#5C5B58] font-medium">{b.deptName}</span>
                        <span className="font-mono-meta text-[11.5px] text-[#787774]">
                          {b.briefingDate} · {b.authorName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => copyText(`[${b.gradeScope} · ${b.deptName}] ${b.title}\n${b.content}`)}
                          className="p-1.5 rounded hover:bg-[#F2F1EE] text-[#787774] hover:text-[#111111]"
                          title="단건 복사"
                        >
                          <Copy size={14} />
                        </button>
                        {b.canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete("briefing", b.id)}
                            className="p-1.5 rounded hover:bg-[#FDEBEC] text-[#787774] hover:text-[#9F2F2D]"
                            title="삭제"
                          >
                            <Trash size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                    <h3 className="text-[15px] font-semibold text-[#111111] flex items-center gap-1.5">
                      <Megaphone size={15} weight="bold" className="text-[#5C5B58]" />
                      <span>{b.title}</span>
                    </h3>
                    <p className="text-[13.5px] text-[#2F3437] whitespace-pre-wrap leading-relaxed">
                      {b.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
