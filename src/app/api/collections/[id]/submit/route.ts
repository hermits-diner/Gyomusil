import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import {
  readDatabase,
  saveUploadedFile,
  upsertSubmission,
  writeDatabase,
} from "@/lib/store/repository";
import { canUserSubmitForTarget } from "@/lib/targeting/resolve";
import type { AnswerValue, SubmissionFile } from "@/types/domain";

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
  if (collection.status === "CLOSED" && user.role !== "ADMIN") {
    return NextResponse.json({ error: "마감된 취합 요청입니다." }, { status: 400 });
  }

  const contentType = request.headers.get("content-type") ?? "";
  let targetId = "";
  let status: "DRAFT" | "SUBMITTED" = "SUBMITTED";
  let answers: Record<string, AnswerValue> = {};
  let removedFileIds: string[] = [];
  const uploadedFiles: SubmissionFile[] = [];

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    targetId = String(formData.get("targetId") ?? "");
    status = formData.get("status") === "DRAFT" ? "DRAFT" : "SUBMITTED";
    const answersRaw = String(formData.get("answers") ?? "{}");
    answers = JSON.parse(answersRaw) as Record<string, AnswerValue>;
    const removedRaw = String(formData.get("removedFileIds") ?? "[]");
    removedFileIds = JSON.parse(removedRaw) as string[];

    const target = collection.targets.find((t) => t.id === targetId);
    if (!target) {
      return NextResponse.json({ error: "유효하지 않은 제출 대상입니다." }, { status: 400 });
    }
    if (!canUserSubmitForTarget(user, target)) {
      return NextResponse.json({ error: "해당 대상에 대한 제출 권한이 없습니다." }, { status: 403 });
    }

    const existingSub = db.submissions.find(
      (s) => s.collectionId === collection.id && s.targetId === target.id
    );
    const provisionalSubId = existingSub?.id ?? `sub-${Date.now()}`;

    for (const [key, value] of formData.entries()) {
      if (key.startsWith("file:") && value instanceof File && value.size > 0) {
        const fieldKey = key.slice("file:".length);
        const buffer = Buffer.from(await value.arrayBuffer());
        const saved = await saveUploadedFile(
          buffer,
          value.name,
          value.type,
          provisionalSubId,
          fieldKey
        );
        uploadedFiles.push(saved);
      }
    }
  } else {
    const body = (await request.json()) as {
      targetId: string;
      status?: "DRAFT" | "SUBMITTED";
      answers: Record<string, AnswerValue>;
      removedFileIds?: string[];
    };
    targetId = body.targetId;
    status = body.status === "DRAFT" ? "DRAFT" : "SUBMITTED";
    answers = body.answers ?? {};
    removedFileIds = body.removedFileIds ?? [];

    const target = collection.targets.find((t) => t.id === targetId);
    if (!target) {
      return NextResponse.json({ error: "유효하지 않은 제출 대상입니다." }, { status: 400 });
    }
    if (!canUserSubmitForTarget(user, target)) {
      return NextResponse.json({ error: "해당 대상에 대한 제출 권한이 없습니다." }, { status: 403 });
    }
  }

  const savedSubmission = upsertSubmission(db, {
    collectionId: collection.id,
    targetId,
    submittedByUserId: user.id,
    submittedByName: user.name,
    status,
    answers,
    addedFiles: uploadedFiles,
    removedFileIds,
  });

  // 새로 생성된 submissionId와 파일 submissionId 동기화
  for (const f of savedSubmission.files) {
    f.submissionId = savedSubmission.id;
  }

  collection.updatedAt = new Date().toISOString();
  await writeDatabase(db);

  return NextResponse.json({ submission: savedSubmission });
}
