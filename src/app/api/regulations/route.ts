import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  parseUploadedRegulationDocument,
  searchRegulations,
} from "@/lib/regulations/search";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";
import type { RegulationArticle, RegulationCategory } from "@/types/domain";

const VALID_CATEGORIES = new Set<RegulationCategory>([
  "학업성적관리규정",
  "출결·복무규정",
  "생활기록부기재요령",
  "학교생활규정",
  "예산·행정지침",
]);

const createArticleSchema = z.object({
  kind: z.literal("article"),
  category: z.enum([
    "학업성적관리규정",
    "출결·복무규정",
    "생활기록부기재요령",
    "학교생활규정",
    "예산·행정지침",
  ]),
  docTitle: z.string().min(1),
  articleNo: z.string().min(1),
  title: z.string().min(1),
  content: z.string().min(5),
  keywords: z.array(z.string()).default([]),
  effectiveDate: z.string().optional(),
});

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const category = searchParams.get("category") ?? "ALL";

  const db = await readDatabase();
  const result = searchRegulations(db.regulations, q, category);

  return NextResponse.json({
    ...result,
    totalCount: db.regulations.length,
    categoryCounts: Array.from(VALID_CATEGORIES).map((cat) => ({
      category: cat,
      count: db.regulations.filter((r) => r.category === cat).length,
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "규정 등록·임포트는 관리자·부장 전용입니다." }, { status: 403 });
  }

  const db = await readDatabase();
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const fd = await request.formData();
    const file = fd.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "파일(.hwpx, .txt, .md)을 선택하세요." }, { status: 400 });
    }
    const rawCat = String(fd.get("category") ?? "학업성적관리규정") as RegulationCategory;
    const category: RegulationCategory = VALID_CATEGORIES.has(rawCat)
      ? rawCat
      : "학업성적관리규정";
    const docTitle = String(fd.get("docTitle") ?? "").trim() || file.name.replace(/\.[^.]+$/, "");

    const buffer = Buffer.from(await file.arrayBuffer());
    const parsedArticles = await parseUploadedRegulationDocument(buffer, file.name, {
      schoolId: db.school.id,
      category,
      docTitle,
      updatedBy: user.name,
    });

    db.regulations.push(...parsedArticles);
    appendAuditLog(
      db,
      user,
      "REGULATIONS_IMPORTED",
      "REGULATION",
      docTitle,
      `${category} ${parsedArticles.length}개 조항 임포트`
    );
    await writeDatabase(db);
    return NextResponse.json({ importedCount: parsedArticles.length, articles: parsedArticles });
  }

  const body = await request.json();
  const parsed = createArticleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "규정 입력 값이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const created: RegulationArticle = {
    id: `reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    category: parsed.data.category,
    docTitle: parsed.data.docTitle.trim(),
    articleNo: parsed.data.articleNo.trim(),
    title: parsed.data.title.trim(),
    content: parsed.data.content.trim(),
    keywords: parsed.data.keywords.map((k) => k.trim()).filter(Boolean),
    effectiveDate: parsed.data.effectiveDate || now.slice(0, 10),
    updatedBy: user.name,
    updatedAt: now,
  };
  db.regulations.unshift(created);
  appendAuditLog(
    db,
    user,
    "REGULATION_CREATED",
    "REGULATION",
    `${created.docTitle} ${created.articleNo}`,
    created.title
  );
  await writeDatabase(db);
  return NextResponse.json({ article: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "규정 삭제는 관리자 전용입니다." }, { status: 403 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  db.regulations = db.regulations.filter((r) => r.id !== id);
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
