import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, reviewSubmission, writeDatabase } from "@/lib/store/repository";
import { canUserManageCollection } from "@/lib/targeting/resolve";

const reviewSchema = z.object({
  submissionId: z.string().min(1),
  action: z.enum(["APPROVE", "REJECT"]),
  comment: z.string().default(""),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { id } = await context.params;
  const db = await readDatabase();
  const collection = db.collections.find((c) => c.id === id);
  if (!collection) {
    return NextResponse.json({ error: "취합 요청을 찾을 수 없습니다." }, { status: 404 });
  }
  if (!canUserManageCollection(user, collection)) {
    return NextResponse.json({ error: "검수 승인/반려는 담당자 또는 관리자만 가능합니다." }, { status: 403 });
  }

  const body = await request.json();
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "검수 요청 값이 올바르지 않습니다." }, { status: 400 });
  }
  if (parsed.data.action === "REJECT" && !parsed.data.comment.trim()) {
    return NextResponse.json({ error: "반려 시 수정 요청 사유를 입력해 주세요." }, { status: 400 });
  }

  const updated = reviewSubmission(
    db,
    parsed.data.submissionId,
    user,
    parsed.data.action,
    parsed.data.comment
  );
  if (!updated) {
    return NextResponse.json({ error: "제출 내역을 찾을 수 없습니다." }, { status: 404 });
  }

  await writeDatabase(db);
  return NextResponse.json({ submission: updated });
}
