import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateSupervisionExcel, type SupervisionFairnessRow } from "@/lib/excel/supervision";
import { readDatabase } from "@/lib/store/repository";
import type { SupervisionType } from "@/types/domain";

const VALID_TYPES = new Set<SupervisionType>(["야간자율학습", "급식지도", "공강지도"]);

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const rawType = (searchParams.get("type") ?? "야간자율학습") as SupervisionType;
  const type: SupervisionType = VALID_TYPES.has(rawType) ? rawType : "야간자율학습";

  const db = await readDatabase();
  const slots = db.supervisionSlots.filter((s) => s.type === type);

  const map = new Map<string, SupervisionFairnessRow>();
  for (const u of db.users.filter((x) => x.isActive && x.role !== "STAFF")) {
    map.set(u.id, {
      teacherId: u.id,
      teacherName: u.name,
      weekdayCount: 0,
      holidayEveCount: 0,
      totalCount: 0,
    });
  }
  for (const s of slots) {
    let row = map.get(s.teacherId);
    if (!row) {
      row = {
        teacherId: s.teacherId,
        teacherName: s.teacherName,
        weekdayCount: 0,
        holidayEveCount: 0,
        totalCount: 0,
      };
      map.set(s.teacherId, row);
    }
    if (s.isHolidayEve) row.holidayEveCount += 1;
    else row.weekdayCount += 1;
    row.totalCount += 1;
  }

  const fairness = Array.from(map.values()).sort(
    (a, b) => b.holidayEveCount - a.holidayEveCount || b.totalCount - a.totalCount
  );

  const buffer = await generateSupervisionExcel(db.school.name, type, slots, fairness);
  const fname = encodeURIComponent(`${db.school.name}_${type}_감독표.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="supervision.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
