import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import {
  CUSTOM_HWPX_TEMPLATE_META,
  inspectUploadedHwpx,
} from "@/lib/hwpx/custom-template";
import { dispatchNotification } from "@/lib/notifications/dispatcher";
import {
  appendAuditLog,
  deleteBinaryAsset,
  getStorageMode,
  readDatabase,
  saveBinaryAsset,
  writeDatabase,
} from "@/lib/store/repository";
import type { AcademicYearArchive, CustomHwpxTemplateKey } from "@/types/domain";

const VALID_TEMPLATE_KEYS = new Set<CustomHwpxTemplateKey>([
  "weekly_plan",
  "performance_plan",
  "exam_schedule",
  "substitution_ledger",
]);

const updateSchoolSchema = z.object({
  kind: z.literal("update_school"),
  name: z.string().min(2, "학교명을 2자 이상 입력하세요."),
  domain: z.string().optional(),
  academicYear: z.number().int().min(2020).max(2100),
  semester: z.union([z.literal(1), z.literal(2)]),
});

const updateNotifSchema = z.object({
  kind: z.literal("update_notifications"),
  webhookEnabled: z.boolean(),
  webhookType: z.enum(["GOOGLE_CHAT", "SLACK", "GENERIC"]),
  webhookUrl: z.string().max(1000).default(""),
  resendFromEmail: z.string().max(200).default(""),
  notifyOnDeadline: z.boolean(),
  notifyOnSubstitution: z.boolean(),
  notifyOnSwap: z.boolean(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json(
      { error: "학교 설정·이월·감사 로그는 관리자·부장 전용입니다." },
      { status: 403 }
    );
  }

  const db = await readDatabase();
  const storageMode = getStorageMode();

  return NextResponse.json({
    school: db.school,
    storageMode,
    envStatus: {
      supabaseConfigured: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ),
      serviceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      resendConfigured: Boolean(process.env.RESEND_API_KEY),
      cronSecretConfigured: Boolean(process.env.CRON_SECRET),
      webhookEnvConfigured: Boolean(process.env.SCHOOL_WEBHOOK_URL),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      appUrl: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    },
    notificationConfig: db.notificationConfig,
    customHwpxTemplates: db.customHwpxTemplates,
    templateMeta: CUSTOM_HWPX_TEMPLATE_META,
    academicYearArchives: db.academicYearArchives,
    auditLogs: db.auditLogs.slice(0, 200),
    dbStats: {
      users: db.users.length,
      orgUnits: db.orgUnits.length,
      collections: db.collections.length,
      submissions: db.submissions.length,
      notices: db.notices.length,
      allowanceActivities: db.allowanceActivities.length,
      staffLeaves: db.staffLeaves.length,
      supervisionSlots: db.supervisionSlots.length,
      roomReservations: db.roomReservations.length,
      examPlans: db.examPlans.length,
      regulations: db.regulations.length,
      timetableEntries: db.timetableEntries.length,
      substitutions: db.substitutions.length,
      recordProgressItems: db.recordProgressItems.length,
      creditSupportPrograms: db.creditSupportPrograms.length,
      handbookTasks: db.handbookTasks.length,
      handoverNotes: db.handoverNotes.length,
      clubPrograms: db.clubPrograms.length,
      fieldTrips: db.fieldTrips.length,
    },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
  }

  const db = await readDatabase();
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const fd = await request.formData();
    const kind = String(fd.get("kind") ?? "");
    if (kind !== "upload_hwpx_template") {
      return NextResponse.json({ error: "지원하지 않는 업로드 요청입니다." }, { status: 400 });
    }
    const templateKey = String(fd.get("templateKey") ?? "") as CustomHwpxTemplateKey;
    if (!VALID_TEMPLATE_KEYS.has(templateKey)) {
      return NextResponse.json({ error: "올바르지 않은 서식 키입니다." }, { status: 400 });
    }
    const file = fd.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: ".hwpx 파일을 선택해 주세요." }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".hwpx")) {
      return NextResponse.json(
        { error: "보안 및 호환성 정책상 OWPML .hwpx 파일만 업로드할 수 있습니다 (.hwp 바이너리 불가)." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const inspected = await inspectUploadedHwpx(buffer);
    if (!inspected.valid) {
      return NextResponse.json({ error: inspected.error ?? "유효하지 않은 HWPX 파일입니다." }, { status: 400 });
    }

    const existing = db.customHwpxTemplates.find((t) => t.key === templateKey);
    if (existing) {
      await deleteBinaryAsset(existing.storagePath);
    }

    const storagePath = await saveBinaryAsset(
      buffer,
      "hwpx-templates",
      file.name,
      "application/hwp+zip"
    );
    const meta = CUSTOM_HWPX_TEMPLATE_META[templateKey];
    const record = {
      key: templateKey,
      label: meta.label,
      originalFileName: file.name,
      storagePath,
      sizeBytes: buffer.length,
      uploadedBy: user.name,
      uploadedAt: new Date().toISOString(),
      detectedPlaceholders: inspected.detectedPlaceholders,
    };

    db.customHwpxTemplates = [
      ...db.customHwpxTemplates.filter((t) => t.key !== templateKey),
      record,
    ];
    appendAuditLog(
      db,
      user,
      "HWPX_TEMPLATE_UPLOADED",
      "TEMPLATE",
      meta.label,
      `${file.name} (${inspected.detectedPlaceholders.length}개 치환자 감지)`
    );
    await writeDatabase(db);
    return NextResponse.json({ template: record });
  }

  const body = await request.json();

  if (body?.kind === "update_school") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "학교 기본 정보 수정은 관리자 전용입니다." }, { status: 403 });
    }
    const parsed = updateSchoolSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "학교 정보 입력 값이 올바르지 않습니다." }, { status: 400 });
    }
    db.school.name = parsed.data.name.trim();
    if (parsed.data.domain !== undefined) db.school.domain = parsed.data.domain.trim();
    db.school.academicYear = parsed.data.academicYear;
    db.school.semester = parsed.data.semester;
    appendAuditLog(
      db,
      user,
      "SCHOOL_INFO_UPDATED",
      "SCHOOL",
      db.school.name,
      `${db.school.academicYear}학년도 ${db.school.semester}학기 설정 갱신`
    );
    await writeDatabase(db);
    return NextResponse.json({ school: db.school });
  }

  if (body?.kind === "update_notifications") {
    const parsed = updateNotifSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "알림 설정 값이 올바르지 않습니다." }, { status: 400 });
    }
    db.notificationConfig = {
      ...parsed.data,
      webhookUrl: parsed.data.webhookUrl.trim(),
      resendFromEmail: parsed.data.resendFromEmail.trim(),
    };
    appendAuditLog(
      db,
      user,
      "NOTIFICATION_CONFIG_UPDATED",
      "NOTIFICATION",
      "알림 채널 설정",
      `웹훅 ${db.notificationConfig.webhookEnabled ? "활성" : "비활성"} (${db.notificationConfig.webhookType})`
    );
    await writeDatabase(db);
    return NextResponse.json({ notificationConfig: db.notificationConfig });
  }

  if (body?.kind === "test_notification") {
    const result = await dispatchNotification(db, {
      eventType: "TEST",
      title: "교무 ERP 알림 연동 테스트",
      message: `${user.name}님이 /admin/settings에서 발송한 테스트 알림입니다.`,
      url: "/admin/settings",
      recipientEmails: [user.email],
    });
    appendAuditLog(
      db,
      user,
      "NOTIFICATION_TEST_SENT",
      "NOTIFICATION",
      "테스트 알림",
      result.details
    );
    await writeDatabase(db);
    return NextResponse.json({ result });
  }

  if (body?.kind === "rollover_year") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "신학년도 이월은 최고 관리자 전용입니다." }, { status: 403 });
    }
    if (body.confirmText !== "이월") {
      return NextResponse.json({ error: "확인 문구 '이월'을 정확히 입력해 주세요." }, { status: 400 });
    }

    const archive: AcademicYearArchive = {
      id: `arch-${db.school.academicYear}-${db.school.semester}-${Date.now()}`,
      academicYear: db.school.academicYear,
      semester: db.school.semester,
      archivedAt: new Date().toISOString(),
      archivedBy: user.name,
      stats: {
        collections: db.collections.length,
        submissions: db.submissions.length,
        notices: db.notices.length,
        allowanceActivities: db.allowanceActivities.length,
        supervisionSlots: db.supervisionSlots.length,
        examPlans: db.examPlans.length,
        substitutions: db.substitutions.length,
      },
    };
    db.academicYearArchives.unshift(archive);

    const nextYear =
      typeof body.nextAcademicYear === "number" && body.nextAcademicYear >= 2020
        ? body.nextAcademicYear
        : db.school.academicYear + 1;

    db.school.academicYear = nextYear;
    db.school.semester = 1;

    for (const c of db.collections) {
      if (c.status === "OPEN") c.status = "ARCHIVED";
    }

    // 연간 운영 데이터 초기화 (명부/조직/결재선/학칙/자체 HWPX 서식은 보존)
    db.supervisionSlots = [];
    db.supervisionSwaps = [];
    db.roomReservations = [];
    db.examPlans = [];
    db.examSessions = [];
    db.examManualExclusions = [];
    db.examResults = [];
    db.substitutions = [];
    db.allowanceActivities = [];
    db.staffLeaves = [];
    db.calendarEvents = [];
    db.recordProgressItems = [];
    db.creditSupportPrograms = [];
    db.clubPrograms = [];
    db.fieldTrips = [];
    for (const t of db.handbookTasks) {
      t.completed = false;
      t.completedBy = undefined;
      t.completedAt = undefined;
    }

    if (body.resetHomerooms) {
      const classUnitIds = new Set(db.orgUnits.filter((o) => o.type === "CLASS").map((o) => o.id));
      const homeroomRoleIds = new Set(
        db.orgUnits.filter((o) => o.type === "ROLE" && o.name.includes("담임")).map((o) => o.id)
      );
      for (const u of db.users) {
        u.orgUnitIds = u.orgUnitIds.filter(
          (id) => !classUnitIds.has(id) && !homeroomRoleIds.has(id)
        );
      }
    }

    appendAuditLog(
      db,
      user,
      "ACADEMIC_YEAR_ROLLOVER",
      "SCHOOL",
      `${archive.academicYear}-${archive.semester} → ${nextYear}-1`,
      `신학년도 이월 완료 (아카이브 ID: ${archive.id}, 담임 초기화: ${body.resetHomerooms ? "예" : "아니오"})`
    );
    await writeDatabase(db);
    return NextResponse.json({ archive, school: db.school });
  }

  if (body?.kind === "clear_demo_data") {
    if (user.role !== "ADMIN") {
      return NextResponse.json({ error: "데이터 초기화는 최고 관리자 전용입니다." }, { status: 403 });
    }
    if (body.confirmText !== "초기화") {
      return NextResponse.json({ error: "확인 문구 '초기화'를 정확히 입력해 주세요." }, { status: 400 });
    }

    db.collections = [];
    db.submissions = [];
    db.notices = [];
    db.studentBriefings = [];
    db.calendarEvents = [];
    db.allowanceActivities = [];
    db.staffLeaves = [];
    db.supervisionSlots = [];
    db.supervisionSwaps = [];
    db.roomReservations = [];
    db.examPlans = [];
    db.examSessions = [];
    db.examManualExclusions = [];
    db.examResults = [];
    db.substitutions = [];
    db.recordProgressItems = [];
    db.creditSupportPrograms = [];
    db.clubPrograms = [];
    db.fieldTrips = [];

    appendAuditLog(
      db,
      user,
      "DEMO_DATA_CLEARED",
      "SCHOOL",
      db.school.name,
      "샘플/데모 운영 데이터 초기화 (교직원 명부·조직·결재선·학칙·자체 서식 보존)"
    );
    await writeDatabase(db);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "지원하지 않는 요청 유형입니다." }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN" && user.role !== "MANAGER") {
    return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const templateKey = searchParams.get("templateKey") as CustomHwpxTemplateKey | null;
  if (!templateKey || !VALID_TEMPLATE_KEYS.has(templateKey)) {
    return NextResponse.json({ error: "삭제할 서식 키가 올바르지 않습니다." }, { status: 400 });
  }

  const db = await readDatabase();
  const target = db.customHwpxTemplates.find((t) => t.key === templateKey);
  if (!target) return NextResponse.json({ error: "서식을 찾을 수 없습니다." }, { status: 404 });

  await deleteBinaryAsset(target.storagePath);
  db.customHwpxTemplates = db.customHwpxTemplates.filter((t) => t.key !== templateKey);
  appendAuditLog(
    db,
    user,
    "HWPX_TEMPLATE_REMOVED",
    "TEMPLATE",
    target.label,
    `${target.originalFileName} 삭제 (표준 공문 양식으로 복귀)`
  );
  await writeDatabase(db);
  return NextResponse.json({ ok: true });
}
