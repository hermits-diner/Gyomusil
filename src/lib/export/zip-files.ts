import path from "node:path";
import JSZip from "jszip";
import type { Collection, GyomusilDatabase, Submission } from "@/types/domain";
import { readUploadedFileBuffer } from "@/lib/store/repository";

function sanitizeFilename(input: string): string {
  return input
    .replace(/[\\/:*?"<>|\r\n]+/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
}

export async function generateNormalizedEvidenceZip(
  db: GyomusilDatabase,
  collection: Collection,
  submissions: Submission[]
): Promise<Buffer> {
  const zip = new JSZip();
  const unitById = new Map(db.orgUnits.map((o) => [o.id, o]));
  const userById = new Map(db.users.map((u) => [u.id, u]));
  const fieldByKey = new Map(collection.fields.map((f) => [f.fieldKey, f]));
  const subByTarget = new Map(submissions.map((s) => [s.targetId, s]));

  const manifestLines: string[] = [
    `[${db.school.name}] 증빙 파일 일괄 정리 내역`,
    `취합 제목: ${collection.title}`,
    `생성 일시: ${new Date().toISOString()}`,
    `파일명 규칙: [부서/조직]_[성명]_[항목명]_[순번].[확장자]`,
    "------------------------------------------------------------",
  ];

  let totalFiles = 0;

  for (const target of collection.targets) {
    const sub = subByTarget.get(target.id);
    if (!sub || sub.files.length === 0) continue;

    let deptLabel = target.label;
    let personLabel = sub.submittedByName ?? target.label;

    if (target.userId) {
      const user = userById.get(target.userId);
      if (user) {
        const primaryDept = user.orgUnitIds
          .map((id) => unitById.get(id))
          .find((u) => u && u.type === "DEPT");
        deptLabel = primaryDept?.name ?? "소속미지정";
        personLabel = user.name;
      }
    }

    const folderName = sanitizeFilename(deptLabel);
    const counters = new Map<string, number>();

    for (const file of sub.files) {
      const raw = await readUploadedFileBuffer(file.storagePath);
      if (!raw) continue;

      const fieldLabel = fieldByKey.get(file.fieldKey)?.label ?? file.fieldKey;
      const counterKey = `${file.fieldKey}`;
      const seq = (counters.get(counterKey) ?? 0) + 1;
      counters.set(counterKey, seq);

      const ext = path.extname(file.originalName) || ".bin";
      const normalizedFileName = `${sanitizeFilename(deptLabel)}_${sanitizeFilename(personLabel)}_${sanitizeFilename(fieldLabel)}_${String(seq).padStart(2, "0")}${ext}`;
      zip.file(`${folderName}/${normalizedFileName}`, raw);
      manifestLines.push(`${folderName}/${normalizedFileName}  <--  원본: ${file.originalName}`);
      totalFiles += 1;
    }
  }

  if (totalFiles === 0) {
    manifestLines.push("(현재 첨부된 증빙 파일이 없습니다. 교사들이 파일을 업로드하면 부서별 폴더와 표준 파일명으로 자동 정리됩니다.)");
  }

  zip.file("00_증빙파일_정리목록.txt", manifestLines.join("\r\n"));

  const out = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  return out;
}
