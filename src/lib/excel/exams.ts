import ExcelJS from "exceljs";
import type { ExamPlan, ExamRoomType, ExamScheduleResult } from "@/types/domain";

const ROOM_TYPE_KO: Record<ExamRoomType, string> = {
  HOMEROOM: "원적학반",
  MOVING_ELECTIVE: "선택과목 이동시험실",
  SELF_STUDY: "미응시 자습반",
};

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, size: 10, color: { argb: "FF111111" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F1EE" } };
  row.alignment = { vertical: "middle", horizontal: "center" };
  row.height = 24;
}

export async function generateExamScheduleExcel(
  schoolName: string,
  plan: ExamPlan,
  result: ExamScheduleResult
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gyomusil ERP";
  wb.created = new Date();

  // 1. 감독배정표
  const ws1 = wb.addWorksheet("감독배정표");
  ws1.addRow([`${schoolName} ${plan.title} 감독 배정표 (${plan.proctorsPerRoom}인 감독)`]);
  ws1.getRow(1).font = { bold: true, size: 13 };
  ws1.addRow([]);
  styleHeader(
    ws1.addRow(["고사일", "교시", "학년", "시험실", "유형", "과목명", "정감독", "부감독", "복도감독", "비고/경고"])
  );

  for (const a of result.assignments) {
    const hw = result.hallwayAssignments
      .filter((h) => h.date === a.date && h.period === a.period)
      .map((h) => h.proctorName)
      .join(", ");
    ws1.addRow([
      a.date,
      `${a.period}교시`,
      a.grade,
      a.roomName,
      ROOM_TYPE_KO[a.roomType],
      a.subjectName,
      a.primaryProctorName ?? "미배정",
      a.roomType === "SELF_STUDY" || plan.proctorsPerRoom === 1
        ? "-"
        : a.secondaryProctorName ?? "미배정",
      hw || "-",
      a.warnings.join(", "),
    ]);
  }
  ws1.columns.forEach((c, i) => {
    c.width = i === 5 || i === 9 ? 22 : i === 4 ? 18 : 14;
  });

  // 2. 교사별_감독형평성
  const ws2 = wb.addWorksheet("교사별_감독형평성");
  styleHeader(ws2.addRow(["교사명", "정감독", "부감독", "자습감독", "복도감독", "총 횟수"]));
  for (const f of result.fairness) {
    ws2.addRow([
      f.teacherName,
      f.mainCount,
      f.subCount,
      f.selfStudyCount,
      f.hallwayCount,
      f.totalCount,
    ]);
  }
  ws2.columns.forEach((c) => {
    c.width = 14;
  });

  // 3. 이동시험실_책걸상보충표
  const ws3 = wb.addWorksheet("이동시험실_책걸상보충표");
  styleHeader(
    ws3.addRow(["고사일", "교시", "시험실", "유형", "과목명", "응시인원", "기본 책상수", "과부족", "조치 안내"])
  );
  for (const d of result.deskTransferPlan) {
    ws3.addRow([
      d.date,
      `${d.period}교시`,
      d.roomName,
      ROOM_TYPE_KO[d.roomType],
      d.subjectName,
      d.examineeCount,
      d.roomDeskCapacity,
      d.deltaDesks > 0 ? `+${d.deltaDesks}` : d.deltaDesks,
      d.actionNote,
    ]);
  }
  ws3.columns.forEach((c, i) => {
    c.width = i === 8 ? 28 : i === 3 || i === 4 ? 20 : 13;
  });

  wb.worksheets.forEach((sheet, idx) => {
    sheet.eachRow((row, rowNumber) => {
      if (idx === 0 && rowNumber <= 2) return;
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

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
