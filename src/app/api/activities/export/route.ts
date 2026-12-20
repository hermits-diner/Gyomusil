import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateActivitiesExcel } from "@/lib/excel/activities";
import { generateFieldTripHwpx } from "@/lib/hwpx/fieldtrip-hwpx";
import { readDatabase } from "@/lib/store/repository";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") ?? "xlsx";
  const tripId = searchParams.get("tripId");
  const db = await readDatabase();
  const trip = db.fieldTrips.find((t) => t.id === tripId) ?? db.fieldTrips[0];

  if (format === "hwpx") {
    if (!trip) return NextResponse.json({ error: "현장체험학습 계획이 없습니다." }, { status: 404 });
    const buffer = await generateFieldTripHwpx(db.school.name, trip);
    const fname = encodeURIComponent(`${db.school.name}_현장체험학습_안전배차계획.hwpx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="fieldtrip.hwpx"; filename*=UTF-8''${fname}`,
      },
    });
  }

  const buffer = await generateActivitiesExcel(db.school.name, trip, db.clubPrograms);
  const fname = encodeURIComponent(`${db.school.name}_창체_현장체험학습_현황.xlsx`);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="activities.xlsx"; filename*=UTF-8''${fname}`,
    },
  });
}
