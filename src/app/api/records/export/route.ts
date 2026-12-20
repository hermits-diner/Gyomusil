import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateRecordsProgressExcel } from "@/lib/excel/records";
import { readDatabase } from "@/lib/store/repository";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const db = await readDatabase();
  const buffer = await generateRecordsProgressExcel(db.school.name, db.recordProgressItems);
  const fname = encodeURIComponent(`${db.school.name}_생기부_마감_교차점검현황.xlsx`);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="records-progress.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
