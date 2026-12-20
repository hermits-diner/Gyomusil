import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, writeDatabase } from "@/lib/store/repository";
import { isUserAssignedToTarget, resolveCollectionTargets, type TargetPreset } from "@/lib/targeting/resolve";
import type { Collection, CollectionField, SubmissionStatus } from "@/types/domain";

const fieldSchema = z.object({
  fieldKey: z.string().min(1),
  fieldType: z.enum(["TEXT", "TEXTAREA", "SELECT", "MULTISELECT", "NUMBER", "DATE", "CHECKBOX", "TABLE", "FILE"]),
  label: z.string().min(1),
  description: z.string().optional(),
  required: z.boolean().default(false),
  options: z.array(z.string()).optional(),
  columns: z
    .array(
      z.object({
        key: z.string().min(1),
        label: z.string().min(1),
        type: z.enum(["TEXT", "SELECT", "DATE", "NUMBER", "CHECKBOX"]),
        options: z.array(z.string()).optional(),
        placeholder: z.string().optional(),
        required: z.boolean().optional(),
      })
    )
    .optional(),
  accept: z.array(z.string()).optional(),
  maxFiles: z.number().optional(),
  sortOrder: z.number().default(0),
});

const createCollectionSchema = z.object({
  templateKey: z.string().optional(),
  title: z.string().min(2, "취합 제목을 2자 이상 입력하세요."),
  description: z.string().default(""),
  responseMode: z.enum(["INDIVIDUAL", "UNIT_REPRESENTATIVE"]).default("INDIVIDUAL"),
  targetUnitType: z.enum(["DEPT", "GRADE", "CLASS", "SUBJECT", "ROLE"]).optional(),
  targetPreset: z
    .enum(["ALL_STAFF", "ALL_TEACHERS", "HOMEROOM_TEACHERS", "ALL_DEPTS", "ALL_SUBJECTS", "ALL_CLASSES", "CUSTOM"])
    .default("ALL_STAFF"),
  selectedOrgUnitIds: z.array(z.string()).optional(),
  selectedUserIds: z.array(z.string()).optional(),
  visibility: z.enum(["CREATOR_ONLY", "MANAGERS", "ALL_STAFF"]).default("CREATOR_ONLY"),
  requireReview: z.boolean().default(false),
  dueAt: z.string().min(1, "마감 일시를 입력하세요."),
  supportsHwpx: z.boolean().default(false),
  hwpxProfile: z.enum(["WEEKLY_PLAN", "PERFORMANCE_ASSESSMENT", "GENERIC_REPORT"]).optional(),
  fields: z.array(fieldSchema).min(1, "최소 1개 이상의 입력 항목이 필요합니다."),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const items = db.collections
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((c) => {
      const subs = db.submissions.filter((s) => s.collectionId === c.id);
      const subByTarget = new Map(subs.map((s) => [s.targetId, s]));

      const totalTargets = c.targets.length;
      const submittedCount = c.targets.filter((t) => {
        const s = subByTarget.get(t.id);
        return s && s.status !== "DRAFT";
      }).length;
      const approvedCount = subs.filter((s) => s.status === "APPROVED").length;
      const rejectedCount = subs.filter((s) => s.status === "REJECTED").length;
      const pendingReviewCount = c.requireReview
        ? subs.filter((s) => s.status === "SUBMITTED").length
        : 0;

      const myTargets = c.targets.filter((t) => isUserAssignedToTarget(user, t));
      let myStatus: SubmissionStatus | "NOT_TARGET" = "NOT_TARGET";
      if (myTargets.length > 0) {
        const statuses = myTargets.map((t) => subByTarget.get(t.id)?.status ?? "NOT_STARTED");
        if (statuses.includes("REJECTED")) myStatus = "REJECTED";
        else if (statuses.includes("NOT_STARTED")) myStatus = "NOT_STARTED";
        else if (statuses.includes("DRAFT")) myStatus = "DRAFT";
        else if (statuses.includes("SUBMITTED")) myStatus = "SUBMITTED";
        else myStatus = "APPROVED";
      }

      return {
        ...c,
        stats: {
          totalTargets,
          submittedCount,
          missingCount: Math.max(0, totalTargets - submittedCount),
          approvedCount,
          rejectedCount,
          pendingReviewCount,
          completionRate: totalTargets > 0 ? Math.round((submittedCount / totalTargets) * 100) : 0,
        },
        myStatus,
        myTargetIds: myTargets.map((t) => t.id),
      };
    });

  return NextResponse.json({ collections: items });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const parsed = createCollectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "요청 형식이 올바르지 않습니다." },
      { status: 400 }
    );
  }

  const db = await readDatabase();
  const id = `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const now = new Date().toISOString();

  const targets = resolveCollectionTargets(id, db.users, db.orgUnits, {
    preset: parsed.data.targetPreset as TargetPreset,
    responseMode: parsed.data.responseMode,
    targetUnitType: parsed.data.targetUnitType,
    selectedOrgUnitIds: parsed.data.selectedOrgUnitIds,
    selectedUserIds: parsed.data.selectedUserIds,
  });

  if (targets.length === 0) {
    return NextResponse.json(
      { error: "선택한 조건에 해당하는 취합 대상자가 없습니다." },
      { status: 400 }
    );
  }

  const fields: CollectionField[] = parsed.data.fields.map((f, idx) => ({
    ...f,
    id: `f-${id}-${idx + 1}`,
    sortOrder: f.sortOrder || idx + 1,
  }));

  const created: Collection = {
    id,
    schoolId: db.school.id,
    creatorId: user.id,
    creatorName: user.name,
    templateKey: parsed.data.templateKey,
    title: parsed.data.title.trim(),
    description: parsed.data.description.trim(),
    responseMode: parsed.data.responseMode,
    targetUnitType: parsed.data.targetUnitType,
    visibility: parsed.data.visibility,
    requireReview: parsed.data.requireReview,
    status: "OPEN",
    dueAt: parsed.data.dueAt,
    supportsHwpx: parsed.data.supportsHwpx,
    hwpxProfile: parsed.data.hwpxProfile ?? (parsed.data.supportsHwpx ? "GENERIC_REPORT" : undefined),
    fields,
    targets,
    createdAt: now,
    updatedAt: now,
  };

  db.collections.unshift(created);
  await writeDatabase(db);

  return NextResponse.json({ collection: created }, { status: 201 });
}
