import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import {
  buildNeisLeaveSampleWorkbook,
  buildTimetableSampleWorkbook,
} from "@/lib/excel/neis-parser";
import { generateSubstitutionsExcel } from "@/lib/excel/substitutions";
import { generateSubstitutionsHwpx } from "@/lib/hwpx/substitution-hwpx";
import { readDatabase } from "@/lib/store/repository";
import { computeSubstitutionFairness } from "@/lib/substitutions/recommender";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "xlsx";

  if (format === "sample_timetable") {
    const buffer = await buildTimetableSampleWorkbook();
    const fname = encodeURIComponent("시간표_업로드_예시(컴시간_목록형).xlsx");
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="timetable-sample.xlsx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  if (format === "sample_neis_leave") {
    const buffer = await buildNeisLeaveSampleWorkbook();
    const fname = encodeURIComponent("NEIS_근무상황목록_업로드_예시.xlsx");
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="neis-leave-sample.xlsx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const db = await readDatabase();
  const records = db.substitutions
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || a.period - b.period);
  const fairness = computeSubstitutionFairness(db);

  if (format === "hwpx") {
    const buffer = await generateSubstitutionsHwpx(db, records, fairness);
    const fname = encodeURIComponent(`${db.school.name}_결보강_처리대장.hwpx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="substitutions.hwpx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const buffer = await generateSubstitutionsExcel(db.school.name, records, fairness);
  const fname = encodeURIComponent(`${db.school.name}_결보강_처리대장.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="substitutions.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
