import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, writeDatabase } from "@/lib/store/repository";
import type { ApprovalLineRule } from "@/types/domain";

const createApprovalLineSchema = z.object({
  category: z.enum(["복무", "출장", "예산·회계", "학사·평가", "기타"]),
  caseName: z.string().min(2, "결재 사례명을 입력하세요."),
  conditionNote: z.string().default(""),
  steps: z
    .array(
      z.object({
        role: z.string().min(1),
        kind: z.enum(["DRAFT", "REVIEW", "COOP", "APPROVE"]),
      })
    )
    .min(2, "최소 2개 이상의 결재 단계를 입력하세요."),
  referenceNote: z.string().default(""),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const unitById = new Map(db.orgUnits.map((o) => [o.id, o]));

  const staff = db.users
    .filter((u) => u.isActive)
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      jobTitle: u.jobTitle,
      role: u.role,
      extensionNumber: u.extensionNumber ?? "",
      dutyKeywords: u.dutyKeywords ?? [],
      orgUnitIds: u.orgUnitIds,
      orgUnitNames: u.orgUnitIds
        .map((id) => unitById.get(id)?.name)
        .filter((n): n is string => Boolean(n)),
      deptNames: u.orgUnitIds
        .map((id) => unitById.get(id))
        .filter((o) => o && o.type === "DEPT")
        .map((o) => o!.name),
    }));

  return NextResponse.json({
    staff,
    orgUnits: db.orgUnits.slice().sort((a, b) => a.sortOrder - b.sortOrder),
    approvalLines: db.approvalLines,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "결재선 기준 편집은 관리자 전용입니다." }, { status: 403 });
  }

  const body = await request.json();
  const parsed = createApprovalLineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "결재선 입력 오류" },
      { status: 400 }
    );
  }

  const db = await readDatabase();
  const created: ApprovalLineRule = {
    id: `apv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    schoolId: db.school.id,
    category: parsed.data.category,
    caseName: parsed.data.caseName.trim(),
    conditionNote: parsed.data.conditionNote.trim(),
    steps: parsed.data.steps,
    referenceNote: parsed.data.referenceNote.trim(),
  };

  db.approvalLines.push(created);
  await writeDatabase(db);
  return NextResponse.json({ approvalLine: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "결재선 기준 삭제는 관리자 전용입니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "삭제할 ID가 필요합니다." }, { status: 400 });

  const db = await readDatabase();
  const exists = db.approvalLines.some((a) => a.id === id);
  if (!exists) return NextResponse.json({ error: "결재선 규칙을 찾을 수 없습니다." }, { status: 404 });

  db.approvalLines = db.approvalLines.filter((a) => a.id !== id);
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
