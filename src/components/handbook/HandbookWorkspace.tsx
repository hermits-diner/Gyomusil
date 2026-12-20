"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle,
  Circle,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import type { HandbookTask, HandoverNote } from "@/types/domain";

interface Payload {
  tasks: HandbookTask[];
  notes: HandoverNote[];
  departments: string[];
}

export function HandbookWorkspace() {
  const [tab, setTab] = useState<"tasks" | "notes">("tasks");
  const [data, setData] = useState<Payload | null>(null);
  const [onlyOnboarding, setOnlyOnboarding] = useState(false);
  const [noteQuery, setNoteQuery] = useState("");
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [toast, setToast] = useState("");

  // Task form
  const [tMonth, setTMonth] = useState(3);
  const [tDept, setTDept] = useState("교무기획부");
  const [tTitle, setTTitle] = useState("");
  const [tDesc, setTDesc] = useState("");
  const [tOnboarding, setTOnboarding] = useState(false);

  // Note form
  const [nDept, setNDept] = useState("교무기획부");
  const [nRole, setNRole] = useState("담당자");
  const [nTitle, setNTitle] = useState("");
  const [nContent, setNContent] = useState("");
  const [nTips, setNTips] = useState("");

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }, []);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/handbook");
    if (res.ok) {
      setData((await res.json()) as Payload);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleToggleTask(id: string) {
    const res = await fetch("/api/handbook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "toggle_task", id }),
    });
    if (res.ok) await loadData();
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/handbook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "create_task",
        month: Number(tMonth),
        deptName: tDept,
        title: tTitle,
        description: tDesc,
        isOnboarding: tOnboarding,
      }),
    });
    if (res.ok) {
      setTTitle("");
      setTDesc("");
      setShowTaskForm(false);
      showToast("월별 체크리스트 항목이 추가되었습니다.");
      await loadData();
    }
  }

  async function handleCreateNote(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/handbook", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "upsert_note",
        deptName: nDept,
        roleTag: nRole,
        title: nTitle,
        content: nContent,
        tipsRaw: nTips,
      }),
    });
    if (res.ok) {
      setNTitle("");
      setNContent("");
      setNTips("");
      setShowNoteForm(false);
      showToast("인수인계 노트가 저장되었습니다.");
      await loadData();
    }
  }

  async function handleDelete(kind: "task" | "note", id: string) {
    const res = await fetch(`/api/handbook?kind=${kind}&id=${id}`, { method: "DELETE" });
    if (res.ok) await loadData();
  }

  if (!data) {
    return (
      <div className="py-20 text-center text-[14px] text-[#787774]">
        연간 매뉴얼 및 인수인계 위키를 불러오는 중...
      </div>
    );
  }

  const filteredTasks = data.tasks.filter((t) => !onlyOnboarding || t.isOnboarding);
  const completedCount = data.tasks.filter((t) => t.completed).length;

  const filteredNotes = data.notes.filter((n) => {
    const q = noteQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      n.deptName.toLowerCase().includes(q) ||
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            Annual Playbook · Onboarding · Handover Wiki
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            연간 월별 매뉴얼 & 인수인계 위키
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            3월부터 다음 해 2월까지 반복되는 교무 핵심 업무 체크리스트와 부서별 인수인계 노트를 한곳에 축적합니다. (신학년도 이월 시 노트 보존)
          </p>
        </div>
        <span className="font-mono-meta text-[12px] px-3 py-1 rounded-full bg-[#EFECE6] text-[#111111] shrink-0">
          연간 완료율 {completedCount}/{data.tasks.length}건
        </span>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "tasks", label: `월별 교무 체크리스트 (${data.tasks.length})` },
          { key: "notes", label: `부서·신규교사 인수인계 위키 (${data.notes.length})` },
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

      {tab === "tasks" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[12.5px] text-[#5C5B58] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOnboarding}
                onChange={(e) => setOnlyOnboarding(e.target.checked)}
              />
              신규·전입 교사 온보딩 필수 업무만 보기
            </label>
            <button
              type="button"
              onClick={() => setShowTaskForm((v) => !v)}
              className="btn-primary px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <Plus size={13} weight="bold" />
              매뉴얼 항목 추가
            </button>
          </div>

          {showTaskForm && (
            <form onSubmit={handleCreateTask} className="flat-card p-4 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end">
              <select value={tMonth} onChange={(e) => setTMonth(Number(e.target.value))} className="field-input">
                {[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2].map((m) => (
                  <option key={m} value={m}>{m}월</option>
                ))}
              </select>
              <input value={tDept} onChange={(e) => setTDept(e.target.value)} placeholder="담당 부서" className="field-input" required />
              <input value={tTitle} onChange={(e) => setTTitle(e.target.value)} placeholder="업무 제목" className="field-input sm:col-span-2" required />
              <label className="flex items-center gap-1.5 text-[12px] text-[#5C5B58]">
                <input type="checkbox" checked={tOnboarding} onChange={(e) => setTOnboarding(e.target.checked)} />
                온보딩
              </label>
              <button type="submit" className="btn-primary px-3 py-1.5 text-[12px]">등록</button>
              <input value={tDesc} onChange={(e) => setTDesc(e.target.value)} placeholder="세부 설명 및 주의사항" className="field-input sm:col-span-6" />
            </form>
          )}

          <div className="flat-card divide-y divide-[#EAEAEA]">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task.id)}
                    className="mt-0.5 text-[#111111] shrink-0"
                  >
                    {task.completed ? (
                      <CheckCircle size={20} weight="fill" className="text-[#346538]" />
                    ) : (
                      <Circle size={20} className="text-[#C5C4BF]" />
                    )}
                  </button>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-meta text-[11px] font-semibold px-2 py-0.5 rounded bg-[#EFECE6] text-[#111111]">
                        {task.month}월
                      </span>
                      <span className="text-[11px] text-[#787774]">{task.deptName}</span>
                      {task.isOnboarding && (
                        <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#E1F3FE] text-[#1F6C9F]">
                          온보딩
                        </span>
                      )}
                      <span
                        className={`text-[13.5px] font-medium ${
                          task.completed ? "line-through text-[#9B9A97]" : "text-[#111111]"
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    {task.description && (
                      <div className="text-[12px] text-[#787774]">{task.description}</div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  {task.completedBy && (
                    <span className="text-[11px] text-[#346538]">{task.completedBy} 완료</span>
                  )}
                  {task.linkedPath && (
                    <Link
                      href={task.linkedPath}
                      className="btn-secondary px-2.5 py-1 text-[11.5px] inline-flex items-center gap-1"
                    >
                      바로가기
                      <ArrowRight size={12} weight="bold" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete("task", task.id)}
                    className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "notes" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={noteQuery}
              onChange={(e) => setNoteQuery(e.target.value)}
              placeholder="부서명, 업무명, 인수인계 내용 검색..."
              className="field-input max-w-sm"
            />
            <button
              type="button"
              onClick={() => setShowNoteForm((v) => !v)}
              className="btn-primary px-3 py-1.5 text-[12px] inline-flex items-center gap-1"
            >
              <Plus size={13} weight="bold" />
              인수인계 노트 작성
            </button>
          </div>

          {showNoteForm && (
            <form onSubmit={handleCreateNote} className="flat-card p-5 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <input value={nDept} onChange={(e) => setNDept(e.target.value)} placeholder="부서" className="field-input" required />
                <input value={nRole} onChange={(e) => setNRole(e.target.value)} placeholder="역할 태그" className="field-input" required />
                <input value={nTitle} onChange={(e) => setNTitle(e.target.value)} placeholder="제목" className="field-input sm:col-span-2" required />
              </div>
              <textarea rows={4} value={nContent} onChange={(e) => setNContent(e.target.value)} placeholder="핵심 업무 절차 및 유의사항" className="field-input" required />
              <textarea rows={2} value={nTips} onChange={(e) => setNTips(e.target.value)} placeholder="실무 팁 (줄바꿈 구분)" className="field-input" />
              <div className="flex justify-end">
                <button type="submit" className="btn-primary px-4 py-1.5 text-[12px]">노트 저장</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotes.map((n) => (
              <article key={n.id} className="flat-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-[#EFECE6] text-[#111111] font-medium">
                        {n.deptName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#F7F6F3] text-[#5C5B58] border border-[#EAEAEA]">
                        {n.roleTag}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete("note", n.id)}
                      className="p-1 text-[#787774] hover:text-[#9F2F2D]"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                  <h3 className="text-[15.5px] font-semibold text-[#111111]">{n.title}</h3>
                  <p className="text-[13px] text-[#5C5B58] leading-relaxed whitespace-pre-wrap">
                    {n.content}
                  </p>
                  {n.tips.length > 0 && (
                    <ul className="space-y-1 pt-1 text-[12px] text-[#2F3437] list-disc pl-4">
                      {n.tips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="text-[11px] font-mono-meta text-[#9B9A97] pt-2 border-t border-[#EAEAEA]">
                  최종 작성: {n.authorName} · {n.updatedAt.slice(0, 10)}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
