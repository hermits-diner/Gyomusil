import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateExamScheduleExcel } from "@/lib/excel/exams";
import { generateExamSchedule } from "@/lib/exams/scheduler";
import { generateExamScheduleHwpx } from "@/lib/hwpx/exam-hwpx";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const planId = searchParams.get("planId");
  const format = searchParams.get("format") ?? "xlsx";

  const db = await readDatabase();
  const plan = db.examPlans.find((p) => p.id === planId) ?? db.examPlans[0];
  if (!plan) return NextResponse.json({ error: "고사 계획을 찾을 수 없습니다." }, { status: 404 });

  const sessions = db.examSessions.filter((s) => s.examPlanId === plan.id);
  const manualExclusions = db.examManualExclusions.filter((m) => m.examPlanId === plan.id);
  const result =
    db.examResults.find((r) => r.examPlanId === plan.id) ??
    generateExamSchedule(db, plan, sessions, manualExclusions);

  const safeTitle = plan.title.replace(/\s+/g, "_");

  if (format === "hwpx") {
    const buffer = await generateExamScheduleHwpx(db.school.name, plan, result, db);
    const fname = encodeURIComponent(`${safeTitle}_감독배정표.hwpx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="exam-schedule.hwpx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const buffer = await generateExamScheduleExcel(db.school.name, plan, result);
  const fname = encodeURIComponent(`${safeTitle}_감독배정표.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="exam-schedule.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
