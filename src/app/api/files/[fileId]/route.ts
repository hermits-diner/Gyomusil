import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { readDatabase, readUploadedFileBuffer } from "@/lib/store/repository";
import { canUserSubmitForTarget, canUserViewAllSubmissions } from "@/lib/targeting/resolve";

export async function GET(
  _request: Request,
  context: { params: Promise<{ fileId: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });

  const { fileId } = await context.params;
  const db = await readDatabase();

  let matchedFile = null;
  let matchedSub = null;
  for (const sub of db.submissions) {
    const f = sub.files.find((item) => item.id === fileId);
    if (f) {
      matchedFile = f;
      matchedSub = sub;
      break;
    }
  }

  if (!matchedFile || !matchedSub) {
    return NextResponse.json({ error: "파일을 찾을 수 없습니다." }, { status: 404 });
  }

  const collection = db.collections.find((c) => c.id === matchedSub.collectionId);
  if (!collection) return NextResponse.json({ error: "취합 정보를 찾을 수 없습니다." }, { status: 404 });

  const target = collection.targets.find((t) => t.id === matchedSub.targetId);
  const allowed =
    canUserViewAllSubmissions(user, collection) ||
    (target ? canUserSubmitForTarget(user, target) : false);

  if (!allowed) {
    return NextResponse.json({ error: "해당 증빙 파일을 열람할 권한이 없습니다." }, { status: 403 });
  }

  const buffer = await readUploadedFileBuffer(matchedFile.storagePath);
  if (!buffer) {
    return NextResponse.json({ error: "저장소에서 파일을 찾을 수 없습니다." }, { status: 404 });
  }

  const encoded = encodeURIComponent(matchedFile.originalName);
  const isInline =
    matchedFile.mimeType.startsWith("image/") || matchedFile.mimeType === "application/pdf";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": matchedFile.mimeType,
      "Content-Disposition": `${isInline ? "inline" : "attachment"}; filename="attachment"; filename*=UTF-8''${encoded}`,
    },
  });
}
