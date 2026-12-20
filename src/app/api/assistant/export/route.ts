import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { generateDraftHwpx } from "@/lib/hwpx/draft-hwpx";
import { readDatabase } from "@/lib/store/repository";

const exportSchema = z.object({
  docType: z.string().default("기안문"),
  title: z.string().min(1),
  deptName: z.string().default("교무기획부"),
  content: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const body = await request.json();
  const parsed = exportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "문서 내보내기 값이 올바르지 않습니다." }, { status: 400 });
  }
  const db = await readDatabase();
  const buffer = await generateDraftHwpx({
    schoolName: db.school.name,
    ...parsed.data,
  });
  const safe = parsed.data.title.replace(/[\\/:*?"<>|\r\n]+/g, "").replace(/\s+/g, "_").slice(0, 50);
  const fname = encodeURIComponent(`${safe}_초안.hwpx`);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/hwp+zip",
      "Content-Disposition": `attachment; filename="draft.hwpx"; filename*=UTF-8''${fname}`,
    },
  });
}
