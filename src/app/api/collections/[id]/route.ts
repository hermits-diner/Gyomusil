import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCollectionWithSubmissions, readDatabase, writeDatabase } from "@/lib/store/repository";
import {
  buildMessengerReminderText,
  canUserManageCollection,
  canUserSubmitForTarget,
  canUserViewAllSubmissions,
  isUserAssignedToTarget,
} from "@/lib/targeting/resolve";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { id } = await context.params;
  const db = await readDatabase();
  const found = getCollectionWithSubmissions(db, id);
  if (!found) {
    return NextResponse.json({ error: "취합 요청을 찾을 수 없습니다." }, { status: 404 });
  }

  const { collection, submissions } = found;
  const canViewAll = canUserViewAllSubmissions(user, collection);
  const canManage = canUserManageCollection(user, collection);

  const subByTarget = new Map(submissions.map((s) => [s.targetId, s]));

  // 공개 범위에 따라 다른 교직원의 응답 본문은 마스킹하고 상태만 노출
  const visibleSubmissions = submissions.filter((s) => {
    if (canViewAll) return true;
    const target = collection.targets.find((t) => t.id === s.targetId);
    return target ? canUserSubmitForTarget(user, target) : false;
  });

  const missingLabels = collection.targets
    .filter((t) => {
      const s = subByTarget.get(t.id);
      return !s || s.status === "DRAFT";
    })
    .map((t) => t.label);

  const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
  const reminderText = buildMessengerReminderText(collection, missingLabels, origin);

  // 수행평가 일정 충돌 분석 (performance-assessment 템플릿일 때 자동 계산)
  const scheduleConflicts: { date: string; grade: string; items: { subject: string; area: string; dept: string }[] }[] = [];
  if (collection.templateKey === "performance-assessment" && canViewAll) {
    const bucket = new Map<string, { subject: string; area: string; dept: string }[]>();
    for (const target of collection.targets) {
      const sub = subByTarget.get(target.id);
      if (!sub || sub.status === "DRAFT") continue;
      const rows = sub.answers["assessment_schedule"];
      if (!Array.isArray(rows)) continue;
      for (const item of rows) {
        const rec = item as Record<string, string>;
        if (!rec.planned_date || !rec.grade) continue;
        const key = `${rec.planned_date}__${rec.grade}`;
        const list = bucket.get(key) ?? [];
        list.push({
          subject: rec.subject_name || "-",
          area: rec.area_name || "-",
          dept: target.label,
        });
        bucket.set(key, list);
      }
    }
    for (const [key, items] of bucket.entries()) {
      if (items.length >= 2) {
        const [date, grade] = key.split("__");
        scheduleConflicts.push({ date, grade, items });
      }
    }
    scheduleConflicts.sort((a, b) => b.items.length - a.items.length || a.date.localeCompare(b.date));
  }

  return NextResponse.json({
    collection,
    submissions: visibleSubmissions,
    targetStatuses: collection.targets.map((t) => {
      const sub = subByTarget.get(t.id);
      return {
        targetId: t.id,
        label: t.label,
        subLabel: t.subLabel,
        status: sub ? sub.status : "NOT_STARTED",
        submittedByName: sub?.submittedByName,
        submittedAt: sub?.submittedAt,
        fileCount: sub?.files.length ?? 0,
        canSubmit: canUserSubmitForTarget(user, t),
        isAssignedToMe: isUserAssignedToTarget(user, t),
      };
    }),
    permissions: {
      canViewAll,
      canManage,
    },
    reminderText,
    missingLabels,
    scheduleConflicts,
  });
}

export async function PATCH(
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
    return NextResponse.json({ error: "작성자 또는 관리자만 상태를 변경할 수 있습니다." }, { status: 403 });
  }

  const body = (await request.json()) as { status?: "OPEN" | "CLOSED" | "ARCHIVED"; dueAt?: string };
  if (body.status) collection.status = body.status;
  if (body.dueAt) collection.dueAt = body.dueAt;
  collection.updatedAt = new Date().toISOString();
  await writeDatabase(db);

  return NextResponse.json({ collection });
}
