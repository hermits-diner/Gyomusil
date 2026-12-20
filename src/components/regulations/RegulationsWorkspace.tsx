"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpenText,
  MagnifyingGlass,
  Plus,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import type { RegulationArticle, RegulationCategory } from "@/types/domain";

interface SearchHit {
  article: RegulationArticle;
  score: number;
  matchedTerms: string[];
}

interface Payload {
  query: string;
  hits: SearchHit[];
  answerSummary: string;
  citations: { id: string; label: string; docTitle: string }[];
  totalCount: number;
  categoryCounts: { category: RegulationCategory; count: number }[];
}

const CATEGORIES: ("ALL" | RegulationCategory)[] = [
  "ALL",
  "학업성적관리규정",
  "출결·복무규정",
  "생활기록부기재요령",
  "학교생활규정",
  "예산·행정지침",
];

const SUGGESTED_QUERIES = [
  "병가 6일 진단서",
  "결시자 인정점 80%",
  "기말고사 감독 자녀 배제",
  "수행평가 수업시간 내",
  "보결수당 50분 중복",
  "생기부 기재금지 정정대장",
];

export function RegulationsWorkspace({
  canEdit,
  isAdmin,
}: {
  canEdit: boolean;
  isAdmin: boolean;
}) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | RegulationCategory>("ALL");
  const [toast, setToast] = useState("");

  // Add article form
  const [showAddForm, setShowAddForm] = useState(false);
  const [aCat, setACat] = useState<RegulationCategory>("학업성적관리규정");
  const [aDocTitle, setADocTitle] = useState("2026학년도 한빛고등학교 규정집");
  const [aNo, setANo] = useState("");
  const [aTitle, setATitle] = useState("");
  const [aContent, setAContent] = useState("");
  const [aKeywords, setAKeywords] = useState("");

  // Upload import
  const [importCat, setImportCat] = useState<RegulationCategory>("학업성적관리규정");
  const [uploading, setUploading] = useState(false);

  const loadData = useCallback(async (q: string, cat: string) => {
    setLoading(true);
    try {
      const url = `/api/regulations?q=${encodeURIComponent(q)}&category=${encodeURIComponent(cat)}`;
      const res = await fetch(url);
      if (!res.ok) return;
      const json = (await res.json()) as Payload;
      setData(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData(query, category);
    }, 150);
    return () => clearTimeout(timer);
  }, [query, category, loadData]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2800);
  }

  async function handleAddArticle(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/regulations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "article",
        category: aCat,
        docTitle: aDocTitle,
        articleNo: aNo,
        title: aTitle,
        content: aContent,
        keywords: aKeywords
          .split(/[,;/]/)
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      showToast(json.error ?? "조항 추가 실패");
      return;
    }
    setANo("");
    setATitle("");
    setAContent("");
    setAKeywords("");
    setShowAddForm(false);
    showToast("새 규정 조항이 등록되었습니다.");
    await loadData(query, category);
  }

  async function handleImportFile(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", importCat);
      fd.append("docTitle", file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch("/api/regulations", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error ?? "문서 임포트 실패");
        return;
      }
      showToast(`'${file.name}'에서 조항 ${json.importedCount}건을 자동 등록했습니다.`);
      await loadData(query, category);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/regulations?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      showToast("조항이 삭제되었습니다.");
      await loadData(query, category);
    }
  }

  return (
    <div className="space-y-8">
      <header className="pb-6 border-b border-[#EAEAEA] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-[11px] font-mono-meta uppercase tracking-wider text-[#787774]">
            SCHOOL REGULATION &amp; GUIDELINE ASSISTANT
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#111111]">
            우리 학교 규정 · 지침 검색 비서
          </h1>
          <p className="text-[13.5px] text-[#787774]">
            학업성적관리규정·복무·생기부 기재요령·생활규정·회계지침을 질문 형태로 찾고 근거 조항 번호를 즉시 확인합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toast && (
            <span className="text-[12px] px-3 py-1.5 rounded-md bg-[#111111] text-white">
              {toast}
            </span>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="btn-primary px-4 py-2 text-[13px] inline-flex items-center gap-1.5"
            >
              {showAddForm ? <X size={15} weight="bold" /> : <Plus size={15} weight="bold" />}
              <span>조항 직접 추가</span>
            </button>
          )}
        </div>
      </header>

      {/* Search Hero */}
      <section className="flat-card p-6 space-y-4">
        <div className="relative">
          <MagnifyingGlass
            size={19}
            weight="bold"
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#787774]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="궁금한 규정이나 지침을 입력하세요 (예: 병가 6일 초과 시 진단서 필요한가요?)"
            className="field-input pl-11 py-3 text-[14.5px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-mono-meta text-[#787774] mr-1">자주 묻는 질문:</span>
          {SUGGESTED_QUERIES.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => setQuery(query === sq ? "" : sq)}
              className={`px-2.5 py-1 rounded text-[12px] border transition-colors ${
                query === sq
                  ? "bg-[#111111] text-white border-[#111111]"
                  : "bg-[#F7F6F3] text-[#5C5B58] border-[#EAEAEA] hover:bg-[#EFECE6]"
              }`}
            >
              {sq}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EAEAEA]">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1 rounded text-[12px] border ${
                  category === c
                    ? "bg-[#111111] text-white border-[#111111]"
                    : "bg-white text-[#5C5B58] border-[#EAEAEA]"
                }`}
              >
                {c === "ALL" ? `전체 (${data?.totalCount ?? 0})` : c}
              </button>
            ))}
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <select
                value={importCat}
                onChange={(e) => setImportCat(e.target.value as RegulationCategory)}
                className="field-input py-1 text-[12px] w-auto"
              >
                {CATEGORIES.filter((c) => c !== "ALL").map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <label className="btn-secondary px-3 py-1.5 text-[12px] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <UploadSimple size={14} weight="bold" />
                <span>{uploading ? "분석 중..." : "HWPX/TXT 규정 가져오기"}</span>
                <input
                  type="file"
                  accept=".hwpx,.txt,.md"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportFile(f);
                  }}
                />
              </label>
            </div>
          )}
        </div>
      </section>

      {/* Add Article Form */}
      {showAddForm && canEdit && (
        <form onSubmit={handleAddArticle} className="flat-card p-6 space-y-3">
          <div className="text-[14.5px] font-semibold text-[#111111]">새 규정 조항 등록</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={aCat} onChange={(e) => setACat(e.target.value as RegulationCategory)} className="field-input">
              {CATEGORIES.filter((c) => c !== "ALL").map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="text" required value={aDocTitle} onChange={(e) => setADocTitle(e.target.value)} placeholder="문서명" className="field-input sm:col-span-2" />
            <input type="text" required value={aNo} onChange={(e) => setANo(e.target.value)} placeholder="조항번호 (예: 제31조)" className="field-input" />
          </div>
          <input type="text" required value={aTitle} onChange={(e) => setATitle(e.target.value)} placeholder="조항 제목" className="field-input" />
          <textarea rows={3} required value={aContent} onChange={(e) => setAContent(e.target.value)} placeholder="조항 본문 내용" className="field-input" />
          <input type="text" value={aKeywords} onChange={(e) => setAKeywords(e.target.value)} placeholder="검색 키워드 (쉼표로 구분)" className="field-input" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddForm(false)} className="btn-secondary px-4 py-1.5 text-[13px]">취소</button>
            <button type="submit" className="btn-primary px-5 py-1.5 text-[13px]">저장</button>
          </div>
        </form>
      )}

      {/* Grounded Answer Summary (when searching) */}
      {data && query.trim().length > 0 && data.answerSummary && (
        <section className="flat-card p-5 space-y-3 border-[#9CCBE8] bg-[#F7FBFE]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-semibold text-[#1F6C9F] flex items-center gap-1.5">
              <BookOpenText size={16} weight="bold" />
              <span>규정 근거 기반 요약 안내</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {data.citations.map((c) => (
                <span
                  key={c.id}
                  className="font-mono-meta text-[11px] px-2 py-0.5 rounded-full"
                  style={{ backgroundColor: "#E1F3FE", color: "#1F6C9F" }}
                >
                  {c.label}
                </span>
              ))}
            </div>
          </div>
          <p className="text-[13.5px] text-[#2F3437] leading-relaxed">{data.answerSummary}</p>
          <div className="text-[11.5px] text-[#787774]">
            ※ 최종 행정 처리는 반드시 아래 원문 조항과 최신 시도교육청 지침을 함께 확인하세요.
          </div>
        </section>
      )}

      {/* Article List */}
      {loading || !data ? (
        <div className="py-12 text-center text-[13.5px] text-[#787774]">규정을 검색 중입니다...</div>
      ) : data.hits.length === 0 ? (
        <div className="flat-card p-10 text-center text-[13.5px] text-[#787774]">
          일치하는 조항이 없습니다.
        </div>
      ) : (
        <div className="space-y-3">
          {data.hits.map(({ article, matchedTerms }) => (
            <article key={article.id} className="flat-card p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#EFECE6] text-[#2F3437]">
                      {article.category}
                    </span>
                    <span className="font-mono-meta text-[11.5px] font-semibold text-[#111111]">
                      {article.articleNo}
                    </span>
                    <span className="text-[11.5px] text-[#787774]">{article.docTitle}</span>
                  </div>
                  <h2 className="text-[15.5px] font-semibold text-[#111111]">{article.title}</h2>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(article.id)}
                    className="p-1.5 rounded hover:bg-[#FDEBEC] text-[#787774] hover:text-[#9F2F2D]"
                    title="조항 삭제"
                  >
                    <Trash size={15} />
                  </button>
                )}
              </div>

              <p className="text-[13.5px] text-[#2F3437] leading-relaxed whitespace-pre-wrap">
                {article.content}
              </p>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EAEAEA]">
                <div className="flex flex-wrap gap-1.5">
                  {article.keywords.map((kw) => {
                    const isHit = matchedTerms.some((t) => kw.toLowerCase().includes(t));
                    return (
                      <span
                        key={kw}
                        className="text-[11px] px-2 py-0.5 rounded"
                        style={
                          isHit
                            ? { backgroundColor: "#FBF3DB", color: "#956400", fontWeight: 600 }
                            : { backgroundColor: "#F7F6F3", color: "#787774" }
                        }
                      >
                        #{kw}
                      </span>
                    );
                  })}
                </div>
                <span className="font-mono-meta text-[11px] text-[#787774]">
                  시행 {article.effectiveDate} · {article.updatedBy}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
