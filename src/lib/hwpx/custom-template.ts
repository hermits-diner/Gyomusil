import JSZip from "jszip";
import type { CustomHwpxTemplateKey, GyomusilDatabase } from "@/types/domain";
import { readBinaryAsset } from "@/lib/store/repository";

export const CUSTOM_HWPX_TEMPLATE_META: Record<
  CustomHwpxTemplateKey,
  { label: string; description: string; placeholders: string[] }
> = {
  weekly_plan: {
    label: "주간업무 추진계획",
    description: "학교 자체 주간업무 공문 양식(.hwpx)에 취합 데이터를 치환하여 출력합니다.",
    placeholders: ["{{SCHOOL_NAME}}", "{{TITLE}}", "{{DATE_RANGE}}", "{{SUMMARY}}", "{{CONTENT}}"],
  },
  performance_plan: {
    label: "수행평가 일정표",
    description: "교과별 수행평가 일정 및 충돌 점검표 자체 공문 양식(.hwpx)을 적용합니다.",
    placeholders: ["{{SCHOOL_NAME}}", "{{TITLE}}", "{{DATE_RANGE}}", "{{SUMMARY}}", "{{CONTENT}}"],
  },
  exam_schedule: {
    label: "정기고사 감독 배정표",
    description: "중간·기말고사 감독 배정표 및 이동수업 책상 이동 계획 양식(.hwpx)을 적용합니다.",
    placeholders: ["{{SCHOOL_NAME}}", "{{TITLE}}", "{{DATE_RANGE}}", "{{SUMMARY}}", "{{CONTENT}}"],
  },
  substitution_ledger: {
    label: "결·보강 처리 대장",
    description: "수업 결·보강 및 수업교환 처리 대장 자체 공문 양식(.hwpx)을 적용합니다.",
    placeholders: ["{{SCHOOL_NAME}}", "{{TITLE}}", "{{DATE_RANGE}}", "{{SUMMARY}}", "{{CONTENT}}"],
  },
};

function escapeXml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function inspectUploadedHwpx(
  buffer: Buffer
): Promise<{ valid: boolean; error?: string; detectedPlaceholders: string[] }> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const hasMimetype = Boolean(zip.file("mimetype"));
    const hasHeader = Boolean(zip.file("Contents/header.xml"));
    const sectionFile = zip.file("Contents/section0.xml");

    if (!hasMimetype || !hasHeader || !sectionFile) {
      return {
        valid: false,
        error:
          "올바른 한글 OWPML(.hwpx) 파일이 아닙니다. mimetype, Contents/header.xml, Contents/section0.xml이 포함되어야 합니다.",
        detectedPlaceholders: [],
      };
    }

    const sectionXml = await sectionFile.async("string");
    const matches = sectionXml.match(/\{\{[A-Z0-9_]+\}\}/g) ?? [];
    const detectedPlaceholders = Array.from(new Set(matches));

    return {
      valid: true,
      detectedPlaceholders,
    };
  } catch (err) {
    return {
      valid: false,
      error: `ZIP/HWPX 파싱 실패: ${err instanceof Error ? err.message : "unknown"}`,
      detectedPlaceholders: [],
    };
  }
}

export async function renderFromCustomHwpxTemplate(
  templateBuffer: Buffer,
  replacements: Record<string, string>
): Promise<Buffer> {
  const sourceZip = await JSZip.loadAsync(templateBuffer);
  const outZip = new JSZip();

  // OWPML 규격: mimetype을 압축하지 않고(STORE) 반드시 첫 번째 엔트리로 기록
  const mimetypeFile = sourceZip.file("mimetype");
  const mimetypeContent = mimetypeFile
    ? await mimetypeFile.async("nodebuffer")
    : Buffer.from("application/hwp+zip", "utf8");
  outZip.file("mimetype", mimetypeContent, { compression: "STORE" });

  const entries = Object.keys(sourceZip.files).sort();
  for (const name of entries) {
    if (name === "mimetype") continue;
    const entry = sourceZip.files[name];
    if (entry.dir) continue;

    if (name === "Contents/section0.xml") {
      let xml = await entry.async("string");
      for (const [key, value] of Object.entries(replacements)) {
        const token = key.startsWith("{{") ? key : `{{${key}}}`;
        xml = xml.split(token).join(escapeXml(value));
      }
      outZip.file(name, xml, { compression: "DEFLATE" });
    } else {
      const data = await entry.async("nodebuffer");
      outZip.file(name, data, { compression: "DEFLATE" });
    }
  }

  return outZip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}

export async function tryRenderWithCustomTemplate(
  db: GyomusilDatabase | undefined,
  key: CustomHwpxTemplateKey,
  replacements: Record<string, string>
): Promise<Buffer | null> {
  if (!db?.customHwpxTemplates?.length) return null;
  const tpl = db.customHwpxTemplates.find((t) => t.key === key);
  if (!tpl || tpl.detectedPlaceholders.length === 0) return null;

  const buffer = await readBinaryAsset(tpl.storagePath);
  if (!buffer) return null;

  return renderFromCustomHwpxTemplate(buffer, replacements);
}
