import JSZip from "jszip";
import type { RegulationArticle, RegulationCategory } from "@/types/domain";

export interface RegulationSearchHit {
  article: RegulationArticle;
  score: number;
  matchedTerms: string[];
}

export interface RegulationSearchResponse {
  query: string;
  hits: RegulationSearchHit[];
  answerSummary: string;
  citations: { id: string; label: string; docTitle: string }[];
}

function tokenizeKoreanQuery(query: string): string[] {
  const cleaned = query
    .toLowerCase()
    .replace(/[?!.,()[\]{}"']/g, " ")
    .trim();
  if (!cleaned) return [];
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const tokens = new Set<string>();
  for (const t of rawTokens) {
    tokens.add(t);
    const stripped = t.replace(/(은|는|이|가|을|를|에|에서|의|로|으로|와|과|도|만|인가요|나요|하나요|어떻게)$/, "");
    if (stripped.length >= 2) tokens.add(stripped);
  }
  return Array.from(tokens);
}

export function searchRegulations(
  articles: RegulationArticle[],
  query: string,
  category?: string
): RegulationSearchResponse {
  const pool =
    category && category !== "ALL"
      ? articles.filter((a) => a.category === category)
      : articles;

  const trimmed = query.trim();
  if (!trimmed) {
    return {
      query: "",
      hits: pool.map((article) => ({ article, score: 0, matchedTerms: [] })),
      answerSummary: "",
      citations: [],
    };
  }

  const terms = tokenizeKoreanQuery(trimmed);
  const hits: RegulationSearchHit[] = [];

  for (const article of pool) {
    const titleL = article.title.toLowerCase();
    const articleNoL = article.articleNo.toLowerCase();
    const contentL = article.content.toLowerCase();
    const docL = article.docTitle.toLowerCase();
    const catL = article.category.toLowerCase();
    const kwL = article.keywords.map((k) => k.toLowerCase());

    let score = 0;
    const matchedTerms: string[] = [];

    for (const term of terms) {
      let termHit = false;
      if (articleNoL.includes(term)) {
        score += 10;
        termHit = true;
      }
      if (titleL.includes(term)) {
        score += 8;
        termHit = true;
      }
      if (kwL.some((k) => k.includes(term) || term.includes(k))) {
        score += 6;
        termHit = true;
      }
      if (catL.includes(term) || docL.includes(term)) {
        score += 3;
        termHit = true;
      }
      if (contentL.includes(term)) {
        score += 4;
        termHit = true;
      }
      if (termHit) matchedTerms.push(term);
    }

    if (score > 0) {
      hits.push({ article, score, matchedTerms: Array.from(new Set(matchedTerms)) });
    }
  }

  hits.sort((a, b) => b.score - a.score);

  if (hits.length === 0) {
    return {
      query: trimmed,
      hits: [],
      answerSummary: `'${trimmed}'와(과) 직접 일치하는 조항을 찾지 못했습니다. 키워드를 줄이거나 다른 규정 분류로 검색해 보세요.`,
      citations: [],
    };
  }

  const topHits = hits.slice(0, 3);
  const top = topHits[0].article;
  const answerSummary = `검색 근거 [${top.category} ${top.articleNo} · ${top.title}]: ${top.content}`;
  const citations = topHits.map((h) => ({
    id: h.article.id,
    label: `${h.article.category} ${h.article.articleNo}`,
    docTitle: h.article.docTitle,
  }));

  return { query: trimmed, hits, answerSummary, citations };
}

export async function parseUploadedRegulationDocument(
  buffer: Buffer,
  filename: string,
  meta: {
    schoolId: string;
    category: RegulationCategory;
    docTitle: string;
    updatedBy: string;
  }
): Promise<RegulationArticle[]> {
  let plainText = "";
  const lower = filename.toLowerCase();

  if (lower.endsWith(".hwpx")) {
    const zip = await JSZip.loadAsync(buffer);
    const sectionNames = Object.keys(zip.files)
      .filter((k) => /^Contents\/section\d+\.xml$/i.test(k))
      .sort();
    const parts: string[] = [];
    for (const sName of sectionNames) {
      const xml = await zip.files[sName].async("string");
      const text = xml
        .replace(/<\/hp:p>/g, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/[ \t]+/g, " ");
      parts.push(text);
    }
    plainText = parts.join("\n");
  } else {
    plainText = buffer.toString("utf8").replace(/^\uFEFF/, "");
  }

  const now = new Date().toISOString();
  const lines = plainText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const articleRegex = /^(제\s*\d+\s*조(?:\s*의\s*\d+)?)\s*(?:\(([^)]+)\))?\s*(.*)$/;

  const parsed: RegulationArticle[] = [];
  let current: { articleNo: string; title: string; body: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const content = current.body.join(" ").trim();
    if (!content) return;
    parsed.push({
      id: `reg-imp-${Date.now()}-${parsed.length}-${Math.random().toString(36).slice(2, 5)}`,
      schoolId: meta.schoolId,
      category: meta.category,
      docTitle: meta.docTitle || filename.replace(/\.[^.]+$/, ""),
      articleNo: current.articleNo.replace(/\s+/g, ""),
      title: current.title || "조항 내용",
      content,
      keywords: [meta.category, current.articleNo.replace(/\s+/g, "")],
      effectiveDate: now.slice(0, 10),
      updatedBy: meta.updatedBy,
      updatedAt: now,
    });
  };

  for (const line of lines) {
    const m = articleRegex.exec(line);
    if (m) {
      flush();
      current = {
        articleNo: m[1],
        title: m[2]?.trim() || "",
        body: m[3]?.trim() ? [m[3].trim()] : [],
      };
    } else if (current) {
      current.body.push(line);
    }
  }
  flush();

  // If no 제N조 headers detected, import as a single article block
  if (parsed.length === 0 && plainText.trim().length > 0) {
    parsed.push({
      id: `reg-imp-${Date.now()}-0`,
      schoolId: meta.schoolId,
      category: meta.category,
      docTitle: meta.docTitle || filename.replace(/\.[^.]+$/, ""),
      articleNo: "전체",
      title: meta.docTitle || filename.replace(/\.[^.]+$/, ""),
      content: plainText.trim().slice(0, 4000),
      keywords: [meta.category],
      effectiveDate: now.slice(0, 10),
      updatedBy: meta.updatedBy,
      updatedAt: now,
    });
  }

  return parsed;
}
