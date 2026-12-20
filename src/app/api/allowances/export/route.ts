import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { verifyAllowances } from "@/lib/allowances/verifier";
import {
  generateAllowanceSampleExcel,
  generateAllowanceSettlementExcel,
} from "@/lib/excel/allowances";
import { buildNeisLeaveSampleWorkbook } from "@/lib/excel/neis-parser";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const sample = searchParams.get("sample");
  const type = searchParams.get("type");

  if (type === "sample_neis_leave") {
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

  if (sample === "activity" || sample === "leave") {
    const buffer = await generateAllowanceSampleExcel(sample);
    const fname = encodeURIComponent(
      sample === "activity" ? "교육활동_업로드_양식.xlsx" : "복무연수_업로드_양식.xlsx"
    );
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="sample.xlsx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const db = await readDatabase();
  const verification = verifyAllowances(
    db.allowanceActivities,
    db.staffLeaves,
    db.allowanceConfig
  );
  const buffer = await generateAllowanceSettlementExcel(
    db.school.name,
    verification,
    db.allowanceConfig
  );
  const fname = encodeURIComponent(`${db.school.name}_교육활동수당_중복검증_정산표.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="allowance-settlement.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
