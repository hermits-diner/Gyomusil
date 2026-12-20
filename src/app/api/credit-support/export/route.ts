import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateCreditSupportExcel } from "@/lib/excel/credit-support";
import { generateCreditSupportHwpx } from "@/lib/hwpx/credit-support-hwpx";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "xlsx";
  const db = await readDatabase();

  if (format === "hwpx") {
    const buffer = await generateCreditSupportHwpx(db, db.creditSupportPrograms);
    const fname = encodeURIComponent(`${db.school.name}_최성보_운영결과보고.hwpx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="credit-support.hwpx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const buffer = await generateCreditSupportExcel(db.school.name, db.creditSupportPrograms);
  const fname = encodeURIComponent(`${db.school.name}_최성보_운영현황.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="credit-support.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
