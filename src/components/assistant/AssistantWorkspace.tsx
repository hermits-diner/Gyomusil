"use client";

import { useEffect, useState } from "react";
import {
  Copy,
  FileText,
  PaperPlaneTilt,
  Sparkle,
} from "@phosphor-icons/react";
import type { RegulationArticle } from "@/types/domain";
import type { DraftDocType } from "@/lib/ai/gemini";

interface StatusInfo {
  geminiConfigured: boolean;
  model: string;
  regulationCount: number;
  departments: string[];
}

export function AssistantWorkspace() {
  const [tab, setTab] = useState<"qa" | "draft">("qa");
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [toast, setToast] = useState("");

  // QA
  const [question, setQuestion] = useState("");
  const [qaLoading, setQaLoading] = useState(false);
  const [qaResult, setQaResult] = useState<{
    mode: string;
    answer: string;
    citations: RegulationArticle[];
  } | null>(null);

  // Draft
  const [docType, setDocType] = useState<DraftDocType>("가정통신문");
  const [title, setTitle] = useState("2026학년도 2학기 기말고사 운영 및 유의사항 안내");
  const [audience, setAudience] = useState("전교생 학부모");
  const [eventDate, setEventDate] = useState("2026-12-22 ~ 2026-12-24");
  const [deptName, setDeptName] = useState("연구평가부");
  const [keyPoints, setKeyPoints] = useState(
    "시험 시간 및 등교 시간(08:10 입실 완료)\n전자기기·스마트워치 반입 금지 안내\n인정결석 시 제출 서류 안내"
  );
  const [draftLoading, setDraftLoading] = useState(false);
  const [draftResult, setDraftResult] = useState<{ mode: string; draft: string } | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  }

  useEffect(() => {
    fetch("/api/assistant")
      .then((r) => r.json())
      .then((json: StatusInfo) => {
        setStatus(json);
        if (json.departments?.[0] && !deptName) setDeptName(json.departments[0]);
      })
      .catch(() => {});
  }, [deptName]);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    setQaLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "qa", question }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "질의 실패");
        return;
      }
      setQaResult(json);
    } finally {
      setQaLoading(false);
    }
  }

  async function handleGenerateDraft(e: React.FormEvent) {
    e.preventDefault();
    setDraftLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "draft",
          docType,
          title,
          audience,
          eventDate,
          deptName,
          keyPoints,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "초안 생성 실패");
        return;
      }
      setDraftResult(json);
    } finally {
      setDraftLoading(false);
    }
  }

  async function handleDownloadDraftHwpx() {
    if (!draftResult?.draft) return;
    const res = await fetch("/api/assistant/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        docType,
        title,
        deptName,
        content: draftResult.draft,
      }),
    });
    if (!res.ok) {
      showToast("HWPX 출력 실패");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/\s+/g, "_")}.hwpx`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            Gemini API · Grounded Regulation Q&amp;A · Official Drafts
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111] mt-1">
            AI 교무 비서 (규정 Q&amp;A · 공문 초안)
          </h1>
          <p className="text-[13.5px] text-[#787774] mt-1">
            우리 학교 규정집({status?.regulationCount ?? 0}개 조항)만을 근거로 답변하고, 기안문·가정통신문 초안을 HWPX로 즉시 출력합니다.
          </p>
        </div>
        <span
          className="text-[11px] font-mono-meta px-2.5 py-1 rounded-full shrink-0"
          style={
            status?.geminiConfigured
              ? { backgroundColor: "#EDF3EC", color: "#346538" }
              : { backgroundColor: "#FBF3DB", color: "#8A6518" }
          }
        >
          {status?.geminiConfigured
            ? `GEMINI 활성 (${status.model})`
            : "로컬 근거 폴백 모드 (GEMINI_API_KEY 미설정)"}
        </span>
      </header>

      {toast && (
        <div className="px-4 py-2.5 rounded-md bg-[#111111] text-white text-[13px]">{toast}</div>
      )}

      <div className="flex items-center gap-1 border-b border-[#EAEAEA]">
        {[
          { key: "qa", label: "학칙·규정 근거 Q&A" },
          { key: "draft", label: "기안문 · 가정통신문 초안 생성" },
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

      {tab === "qa" && (
        <div className="space-y-4">
          <form onSubmit={handleAsk} className="flat-card p-5 space-y-3">
            <div className="flex flex-wrap gap-1.5 text-[11.5px]">
              {[
                "지필평가 결시 시 인정점 산정 기준 알려줘",
                "교외체험학습 연간 허가 일수는?",
                "수행평가 재평가 및 미제출 기준은?",
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuestion(preset)}
                  className="px-2.5 py-1 rounded-full bg-[#EFECE6] text-[#5C5B58] hover:text-[#111111]"
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="예: 조부상 출석인정 결석 일수와 증빙 서류를 알려줘"
                className="field-input flex-1"
              />
              <button
                type="submit"
                disabled={qaLoading}
                className="btn-primary px-4 py-2 inline-flex items-center gap-1.5 shrink-0"
              >
                <PaperPlaneTilt size={14} weight="bold" />
                {qaLoading ? "검색 중..." : "질문하기"}
              </button>
            </div>
          </form>

          {qaResult && (
            <div className="space-y-4">
              <div className="flat-card p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-semibold text-[#111111] flex items-center gap-1.5">
                    <Sparkle size={15} weight="bold" />
                    근거 기반 답변
                  </div>
                  <span className="font-mono-meta text-[10.5px] text-[#787774]">
                    {qaResult.mode === "gemini" ? "Gemini 생성" : "로컬 조항 요약"}
                  </span>
                </div>
                <div className="whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#2F3437]">
                  {qaResult.answer}
                </div>
              </div>

              {qaResult.citations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[12px] font-medium text-[#787774]">
                    인용된 학교 규정 원문 ({qaResult.citations.length}건)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {qaResult.citations.map((c) => (
                      <div key={c.id} className="flat-card p-4 space-y-1">
                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-semibold text-[#111111]">
                            {c.docTitle} {c.articleNo}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#5C5B58]">
                            {c.category}
                          </span>
                        </div>
                        <div className="text-[12.5px] font-medium text-[#2F3437]">{c.title}</div>
                        <div className="text-[12px] text-[#5C5B58] leading-relaxed">{c.content}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "draft" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleGenerateDraft} className="flat-card p-5 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] text-[#5C5B58] mb-1">문서 종류</label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as DraftDocType)}
                  className="field-input"
                >
                  <option>가정통신문</option>
                  <option>기안문</option>
                  <option>학부모안내문자</option>
                  <option>회의안내</option>
                </select>
              </div>
              <div>
                <label className="block text-[11.5px] text-[#5C5B58] mb-1">발신 부서</label>
                <input
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  className="field-input"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">제목</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field-input"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11.5px] text-[#5C5B58] mb-1">대상/수신</label>
                <input
                  required
                  value={audience}
                  onChange={(e) => setAudience(e.target.value)}
                  className="field-input"
                />
              </div>
              <div>
                <label className="block text-[11.5px] text-[#5C5B58] mb-1">일시/기한</label>
                <input
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="field-input"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11.5px] text-[#5C5B58] mb-1">핵심 내용 (줄바꿈 구분)</label>
              <textarea
                rows={5}
                required
                value={keyPoints}
                onChange={(e) => setKeyPoints(e.target.value)}
                className="field-input"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={draftLoading}
                className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
              >
                <Sparkle size={14} weight="bold" />
                {draftLoading ? "생성 중..." : "공문 초안 생성"}
              </button>
            </div>
          </form>

          <div className="flat-card p-5 flex flex-col justify-between gap-3">
            <div className="space-y-2 flex-1 flex flex-col">
              <div className="flex items-center justify-between">
                <div className="text-[13.5px] font-semibold text-[#111111]">생성된 초안 미리보기</div>
                {draftResult && (
                  <span className="font-mono-meta text-[10.5px] text-[#787774]">
                    {draftResult.mode === "gemini" ? "Gemini 생성" : "표준 공문 템플릿"}
                  </span>
                )}
              </div>
              <textarea
                rows={13}
                value={draftResult?.draft ?? ""}
                onChange={(e) =>
                  setDraftResult({
                    mode: draftResult?.mode ?? "local_template",
                    draft: e.target.value,
                  })
                }
                placeholder="좌측에서 정보를 입력하고 '공문 초안 생성'을 누르면 여기에 표시됩니다."
                className="field-input flex-1 text-[13px] leading-relaxed"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={!draftResult?.draft}
                onClick={() => {
                  navigator.clipboard?.writeText(draftResult?.draft ?? "");
                  showToast("초안을 클립보드에 복사했습니다.");
                }}
                className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Copy size={13} />
                복사
              </button>
              <button
                type="button"
                disabled={!draftResult?.draft}
                onClick={handleDownloadDraftHwpx}
                className="btn-primary px-3 py-1.5 text-[12px] inline-flex items-center gap-1 disabled:opacity-40"
              >
                <FileText size={13} weight="bold" />
                HWPX 다운로드
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
