import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { generateCollectionExcelBuffer } from "@/lib/excel/export-collection";
import { generateNormalizedEvidenceZip } from "@/lib/export/zip-files";
import { generateCollectionHwpxBuffer } from "@/lib/hwpx/generator";
import { getCollectionWithSubmissions, readDatabase } from "@/lib/store/repository";
import { canUserViewAllSubmissions } from "@/lib/targeting/resolve";

function safeFileBase(title: string): string {
  return title
    .replace(/[\\/:*?"<>|\r\n]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 60);
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ format: string; id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { format, id } = await context.params;
  const db = await readDatabase();
  const found = getCollectionWithSubmissions(db, id);
  if (!found) {
    return NextResponse.json({ error: "취합 요청을 찾을 수 없습니다." }, { status: 404 });
  }

  const { collection, submissions } = found;
  if (!canUserViewAllSubmissions(user, collection)) {
    return NextResponse.json(
      { error: "결과 합본 파일 내보내기 권한이 없습니다." },
      { status: 403 }
    );
  }

  const base = safeFileBase(collection.title);

  if (format === "xlsx") {
    const buffer = await generateCollectionExcelBuffer(db, collection, submissions);
    const encoded = encodeURIComponent(`${base}_취합결과.xlsx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="export.xlsx"; filename*=UTF-8''${encoded}`,
      },
    });
  }

  if (format === "zip") {
    const buffer = await generateNormalizedEvidenceZip(db, collection, submissions);
    const encoded = encodeURIComponent(`${base}_증빙파일_정리.zip`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="evidence.zip"; filename*=UTF-8''${encoded}`,
      },
    });
  }

  if (format === "hwpx") {
    const buffer = await generateCollectionHwpxBuffer(db, collection, submissions);
    const encoded = encodeURIComponent(`${base}_보고서.hwpx`);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/hwp+zip",
        "Content-Disposition": `attachment; filename="report.hwpx"; filename*=UTF-8''${encoded}`,
      },
    });
  }

  return NextResponse.json({ error: "지원하지 않는 내보내기 형식입니다. (xlsx | zip | hwpx)" }, { status: 400 });
}
