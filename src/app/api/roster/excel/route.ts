import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import {
  applyRosterRowsToDatabase,
  generateRosterTemplateBuffer,
  parseRosterExcel,
} from "@/lib/excel/roster";
import { appendAuditLog, readDatabase, writeDatabase } from "@/lib/store/repository";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const db = await readDatabase();
  const buffer = await generateRosterTemplateBuffer(db);
  const fileName = encodeURIComponent(`${db.school.name}_교직원_명단_양식.xlsx`);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="roster-template.xlsx"; filename*=UTF-8''${fileName}`,
    },
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "명단 일괄 업로드는 관리자 전용입니다." }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") ?? "apply";

  const formData = await request.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "엑셀(.xlsx) 파일을 선택해 주세요." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const rows = await parseRosterExcel(buffer);

  if (mode === "preview") {
    return NextResponse.json({
      totalRows: rows.length,
      validRows: rows.filter((r) => !r.error).length,
      errorRows: rows.filter((r) => Boolean(r.error)).length,
      rows,
    });
  }

  const db = await readDatabase();
  const summary = applyRosterRowsToDatabase(db, rows);
  appendAuditLog(
    db,
    user,
    "ROSTER_EXCEL_IMPORTED",
    "ROSTER",
    "교직원 명부 일괄 업로드",
    `신규/갱신 처리: ${rows.length}행`
  );
  await writeDatabase(db);

  return NextResponse.json({
    ...summary,
    totalUsers: db.users.length,
    totalOrgUnits: db.orgUnits.length,
  });
}
