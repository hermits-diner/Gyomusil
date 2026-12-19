import ExcelJS from "exceljs";
import type { Collection, GyomusilDatabase, Submission } from "@/types/domain";

const STATUS_KO: Record<string, string> = {
  NOT_STARTED: "미제출",
  DRAFT: "임시저장",
  SUBMITTED: "제출완료",
  APPROVED: "승인완료",
  REJECTED: "반려(수정요청)",
};

function formatScalar(val: unknown): string {
  if (val === undefined || val === null) return "";
  if (typeof val === "boolean") return val ? "예" : "아니오";
  if (Array.isArray(val)) return val.join(", ");
  return String(val);
}

function safeSheetName(name: string, fallback: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, "_").trim();
  return (cleaned || fallback).slice(0, 31);
}

export async function generateCollectionExcelBuffer(
  db: GyomusilDatabase,
  collection: Collection,
  submissions: Submission[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gyomusil ERP";
  wb.created = new Date();

  const subByTarget = new Map(submissions.map((s) => [s.targetId, s]));
  const scalarFields = collection.fields.filter(
    (f) => f.fieldType !== "TABLE" && f.fieldType !== "FILE"
  );
  const fileFields = collection.fields.filter((f) => f.fieldType === "FILE");
  const tableFields = collection.fields.filter((f) => f.fieldType === "TABLE");

  // 1. 취합_요약 시트
  const summaryWs = wb.addWorksheet("취합_요약");
  summaryWs.addRow([`${db.school.name} 교무실 취합 결과 요약`]);
  summaryWs.getRow(1).font = { bold: true, size: 14 };
  summaryWs.addRow([
    "취합 제목",
    collection.title,
    "담당자",
    collection.creatorName,
    "마감일시",
    collection.dueAt.slice(0, 16).replace("T", " "),
  ]);
  summaryWs.addRow([]);

  const summaryHeaders = [
    "대상",
    "구분/직책",
    "제출상태",
    "제출자",
    "제출일시",
    ...scalarFields.map((f) => f.label),
    ...fileFields.map((f) => `${f.label}(파일)`),
    "최근 검수 의견",
  ];
  const headerRow = summaryWs.addRow(summaryHeaders);
  headerRow.font = { bold: true, size: 10, color: { argb: "FF111111" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center" };
  headerRow.height = 24;

  for (const target of collection.targets) {
    const sub = subByTarget.get(target.id);
    const status = sub ? sub.status : "NOT_STARTED";
    const latestReview = sub?.reviews[0];

    summaryWs.addRow([
      target.label,
      target.subLabel ?? "",
      STATUS_KO[status] ?? status,
      sub?.submittedByName ?? "",
      sub?.submittedAt ? sub.submittedAt.slice(0, 16).replace("T", " ") : "",
      ...scalarFields.map((f) => formatScalar(sub?.answers[f.fieldKey])),
      ...fileFields.map((f) =>
        sub
          ? sub.files
              .filter((file) => file.fieldKey === f.fieldKey)
              .map((file) => file.originalName)
              .join(", ")
          : ""
      ),
      latestReview ? `[${latestReview.action === "APPROVE" ? "승인" : "반려"}] ${latestReview.comment}` : "",
    ]);
  }

  summaryWs.columns.forEach((col, i) => {
    col.width = i < 2 ? 18 : i < 5 ? 16 : 24;
  });

  // 2. 표/행 추가 필드별 합본 시트
  tableFields.forEach((field, idx) => {
    const ws = wb.addWorksheet(safeSheetName(field.label, `표합본_${idx + 1}`));
    const cols = field.columns ?? [];
    const isBudgetTable =
      cols.some((c) => c.key === "qty") && cols.some((c) => c.key === "unit_price");

    const headers = [
      "제출 대상",
      "제출자",
      "상태",
      ...cols.map((c) => c.label),
      ...(isBudgetTable ? ["산출금액(원)"] : []),
    ];
    const r1 = ws.addRow(headers);
    r1.font = { bold: true, size: 10, color: { argb: "FF111111" } };
    r1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
    r1.alignment = { vertical: "middle", horizontal: "center" };
    r1.height = 24;

    let grandTotal = 0;

    for (const target of collection.targets) {
      const sub = subByTarget.get(target.id);
      if (!sub || sub.status === "DRAFT") continue;
      const rows = sub.answers[field.fieldKey];
      if (!Array.isArray(rows)) continue;

      for (const item of rows) {
        if (!item || typeof item !== "object") continue;
        const record = item as Record<string, string | number | boolean>;
        const values = cols.map((c) => record[c.key] ?? "");

        if (isBudgetTable) {
          const qty = Number(record["qty"] ?? 0);
          const price = Number(record["unit_price"] ?? 0);
          const subtotal = Number.isFinite(qty * price) ? qty * price : 0;
          grandTotal += subtotal;
          ws.addRow([
            target.label,
            sub.submittedByName ?? "",
            STATUS_KO[sub.status] ?? sub.status,
            ...values,
            subtotal,
          ]);
        } else {
          ws.addRow([
            target.label,
            sub.submittedByName ?? "",
            STATUS_KO[sub.status] ?? sub.status,
            ...values,
          ]);
        }
      }
    }

    if (isBudgetTable) {
      const totalRow = ws.addRow([
        "합계",
        "",
        "",
        ...cols.map(() => ""),
        grandTotal,
      ]);
      totalRow.font = { bold: true };
    }

    ws.columns.forEach((col, i) => {
      col.width = i < 3 ? 16 : 22;
    });
    ws.views = [{ state: "frozen", ySplit: 1 }];
  });

  // 공통 테두리 적용
  wb.worksheets.forEach((ws) => {
    ws.eachRow((row, rowIdx) => {
      if (ws.name === "취합_요약" && rowIdx < 4) return;
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E2DF" } },
          bottom: { style: "thin", color: { argb: "FFE2E2DF" } },
          left: { style: "thin", color: { argb: "FFE2E2DF" } },
          right: { style: "thin", color: { argb: "FFE2E2DF" } },
        };
      });
    });
  });

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
