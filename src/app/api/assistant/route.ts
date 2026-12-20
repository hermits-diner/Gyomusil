import { NextResponse } from "next/server";
import { z } from "zod";
import {
  answerRegulationQuestion,
  generateOfficialDraft,
  isGeminiConfigured,
} from "@/lib/ai/gemini";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase } from "@/lib/store/repository";

const qaSchema = z.object({
  kind: z.literal("qa"),
  question: z.string().min(2, "질문을 2자 이상 입력해 주세요."),
});

const draftSchema = z.object({
  kind: z.literal("draft"),
  docType: z.enum(["기안문", "가정통신문", "학부모안내문자", "회의안내"]),
  title: z.string().min(2, "제목을 입력하세요."),
  audience: z.string().min(1, "대상을 입력하세요."),
  keyPoints: z.string().min(2, "핵심 내용을 입력하세요."),
  eventDate: z.string().optional(),
  deptName: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  return NextResponse.json({
    geminiConfigured: isGeminiConfigured(),
    model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    regulationCount: db.regulations.length,
    departments: db.orgUnits.filter((o) => o.type === "DEPT").map((o) => o.name),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const db = await readDatabase();

  if (body?.kind === "qa") {
    const parsed = qaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "질문 입력 오류" },
        { status: 400 }
      );
    }
    const result = await answerRegulationQuestion(db, parsed.data.question.trim());
    return NextResponse.json(result);
  }

  if (body?.kind === "draft") {
    const parsed = draftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "초안 입력 오류" },
        { status: 400 }
      );
    }
    const result = await generateOfficialDraft(db, parsed.data);
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}
