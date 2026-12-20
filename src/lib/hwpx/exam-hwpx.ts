import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { ExamPlan, ExamRoomType, ExamScheduleResult, GyomusilDatabase } from "@/types/domain";
import { tryRenderWithCustomTemplate } from "@/lib/hwpx/custom-template";

const SKELETON_DIR = path.join(process.cwd(), "src", "lib", "hwpx", "skeleton");
const PAGE_CONTENT_WIDTH = 42520;

const ROOM_TYPE_KO: Record<ExamRoomType, string> = {
  HOMEROOM: "원적학반",
  MOVING_ELECTIVE: "이동시험실",
  SELF_STUDY: "자습반",
};

function escapeXml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

class IdCounter {
  private current = 1000000001;
  next(): string {
    const val = this.current;
    this.current += 1;
    return String(val);
  }
}

function buildSecPrParagraph(ids: IdCounter): string {
  return `  <hp:p id="${ids.next()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:secPr id="" textDirection="HORIZONTAL" spaceColumns="1134" tabStop="8000" tabStopVal="4000" tabStopUnit="HWPUNIT" outlineShapeIDRef="1" memoShapeIDRef="0" textVerticalWidthHead="0" masterPageCnt="0">
        <hp:grid lineGrid="0" charGrid="0" wonggojiFormat="0"/>
        <hp:startNum pageStartsOn="BOTH" page="0" pic="0" tbl="0" equation="0"/>
        <hp:visibility hideFirstHeader="0" hideFirstFooter="0" hideFirstMasterPage="0" border="SHOW_ALL" fill="SHOW_ALL" hideFirstPageNum="0" hideFirstEmptyLine="0" showLineNumber="0"/>
        <hp:lineNumberShape restartType="0" countBy="0" distance="0" startNumber="0"/>
        <hp:pagePr landscape="WIDELY" width="59528" height="84186" gutterType="LEFT_ONLY">
          <hp:margin header="4252" footer="4252" gutter="0" left="8504" right="8504" top="5668" bottom="4252"/>
        </hp:pagePr>
        <hp:footNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="-1" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="283" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="EACH_COLUMN" beneathText="0"/>
        </hp:footNotePr>
        <hp:endNotePr>
          <hp:autoNumFormat type="DIGIT" userChar="" prefixChar="" suffixChar=")" supscript="0"/>
          <hp:noteLine length="14692344" type="SOLID" width="0.12 mm" color="#000000"/>
          <hp:noteSpacing betweenNotes="0" belowLine="567" aboveLine="850"/>
          <hp:numbering type="CONTINUOUS" newNum="1"/>
          <hp:placement place="END_OF_DOCUMENT" beneathText="0"/>
        </hp:endNotePr>
        <hp:pageBorderFill type="BOTH" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
          <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
        </hp:pageBorderFill>
        <hp:pageBorderFill type="EVEN" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
          <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
        </hp:pageBorderFill>
        <hp:pageBorderFill type="ODD" borderFillIDRef="1" textBorder="PAPER" headerInside="0" footerInside="0" fillArea="PAPER">
          <hp:offset left="1417" right="1417" top="1417" bottom="1417"/>
        </hp:pageBorderFill>
      </hp:secPr>
      <hp:ctrl>
        <hp:colPr id="" type="NEWSPAPER" layout="LEFT" colCount="1" sameSz="1" sameGap="0"/>
      </hp:ctrl>
    </hp:run>
    <hp:run charPrIDRef="0"><hp:t/></hp:run>
  </hp:p>`;
}

function buildParagraph(ids: IdCounter, text: string, paraPr = "0", charPr = "0"): string {
  if (!text) {
    return `  <hp:p id="${ids.next()}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPr}"><hp:t/></hp:run></hp:p>`;
  }
  return `  <hp:p id="${ids.next()}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${charPr}"><hp:t>${escapeXml(text)}</hp:t></hp:run></hp:p>`;
}

function computeWidths(ratios: number[]): number[] {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const w = ratios.map((r) => Math.floor((PAGE_CONTENT_WIDTH * r) / sum));
  const used = w.reduce((a, b) => a + b, 0);
  w[w.length - 1] += PAGE_CONTENT_WIDTH - used;
  return w;
}

function buildTable(
  ids: IdCounter,
  headers: string[],
  rows: string[][],
  ratios: number[]
): string {
  const colCnt = headers.length;
  const bodyRows = rows.length > 0 ? rows : [Array(colCnt).fill("-")];
  const rowCnt = bodyRows.length + 1;
  const colWidths = computeWidths(ratios);
  const totalHeight = 2600 + bodyRows.length * 2400;
  const tblId = ids.next();

  const renderRow = (cells: string[], rowAddr: number, isHeader: boolean) => {
    const tcs = cells
      .map((cell, colAddr) => {
        const clean = String(cell ?? "").trim() || "-";
        return `        <hp:tc name="" header="${isHeader ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="${isHeader ? "4" : "3"}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
            <hp:p id="${ids.next()}" paraPrIDRef="${isHeader ? "21" : "22"}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
              <hp:run charPrIDRef="${isHeader ? "9" : "0"}"><hp:t>${escapeXml(clean)}</hp:t></hp:run>
            </hp:p>
          </hp:subList>
          <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
          <hp:cellSpan colSpan="1" rowSpan="1"/>
          <hp:cellSz width="${colWidths[colAddr]}" height="${isHeader ? 2600 : 2400}"/>
          <hp:cellMargin left="120" right="120" top="80" bottom="80"/>
        </hp:tc>`;
      })
      .join("\n");
    return `      <hp:tr>\n${tcs}\n      </hp:tr>`;
  };

  return `  <hp:p id="${ids.next()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${PAGE_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="120"/>
        <hp:inMargin left="0" right="0" top="0" bottom="0"/>
${[renderRow(headers, 0, true), ...bodyRows.map((r, i) => renderRow(r, i + 1, false))].join("\n")}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function collectSkeletonFiles(dir: string, prefix = ""): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectSkeletonFiles(abs, rel));
    else results.push(rel);
  }
  return results;
}

export async function generateExamScheduleHwpx(
  schoolName: string,
  plan: ExamPlan,
  result: ExamScheduleResult,
  db?: GyomusilDatabase
): Promise<Buffer> {
  const title = `${plan.title} 감독배정 및 이동시험실 운영표`;
  const customBuf = await tryRenderWithCustomTemplate(db, "exam_schedule", {
    SCHOOL_NAME: schoolName,
    TITLE: title,
    DATE_RANGE: `${plan.startDate} ~ ${plan.endDate}`,
    SUMMARY: `시험실 ${result.assignments.length}건 / 연동 제외 ${result.syncedExclusionsCount}건`,
    CONTENT: result.assignments
      .map(
        (a) =>
          `${a.date} ${a.period}교시 ${a.roomName} ${a.subjectName} — 정:${a.primaryProctorName ?? "미배정"} / 부:${a.secondaryProctorName ?? "-"}`
      )
      .join("\n"),
  });
  if (customBuf) return customBuf;

  const ids = new IdCounter();

  const blocks: string[] = [
    buildSecPrParagraph(ids),
    buildParagraph(ids, `${schoolName} 평가계 · 교무기획부`, "20", "11"),
    buildParagraph(ids, title, "20", "12"),
    buildParagraph(
      ids,
      `생성일: ${result.generatedAt.slice(0, 10)}  |  감독방식: ${plan.proctorsPerRoom}인 감독  |  연동 제외 응답: ${result.syncedExclusionsCount}건`,
      "23",
      "11"
    ),
    buildParagraph(ids, "", "0", "0"),
    buildParagraph(ids, "1. 시험실별 감독 배정표", "27", "13"),
    buildTable(
      ids,
      ["고사일", "교시", "시험실", "구분", "과목명", "정감독", "부감독"],
      result.assignments.map((a) => [
        a.date,
        `${a.period}교시`,
        a.roomName,
        ROOM_TYPE_KO[a.roomType],
        a.subjectName,
        a.primaryProctorName ?? "미배정",
        a.roomType === "SELF_STUDY" || plan.proctorsPerRoom === 1
          ? "-"
          : a.secondaryProctorName ?? "미배정",
      ]),
      [15, 10, 18, 13, 20, 12, 12]
    ),
    buildParagraph(ids, "", "0", "0"),
    buildParagraph(ids, "2. 교시별 복도감독 배정 현황", "27", "13"),
    buildTable(
      ids,
      ["고사일", "교시", "담당 교사", "담당 구역"],
      result.hallwayAssignments.map((h) => [h.date, `${h.period}교시`, h.proctorName, h.zone]),
      [20, 15, 20, 45]
    ),
    buildParagraph(ids, "", "0", "0"),
    buildParagraph(ids, "3. 선택과목 이동시험실 및 책걸상 보충 안내표", "27", "13"),
    buildTable(
      ids,
      ["고사일", "교시", "시험실", "과목명", "응시/기본", "조치 안내"],
      result.deskTransferPlan.map((d) => [
        d.date,
        `${d.period}교시`,
        d.roomName,
        d.subjectName,
        `${d.examineeCount}/${d.roomDeskCapacity}`,
        d.actionNote,
      ]),
      [15, 9, 18, 20, 13, 25]
    ),
    buildParagraph(ids, "", "0", "0"),
    buildParagraph(ids, "4. 교사별 감독 횟수 형평성 집계", "27", "13"),
    buildTable(
      ids,
      ["교사명", "정감독", "부감독", "자습", "복도", "합계"],
      result.fairness.map((f) => [
        f.teacherName,
        String(f.mainCount),
        String(f.subCount),
        String(f.selfStudyCount),
        String(f.hallwayCount),
        String(f.totalCount),
      ]),
      [25, 15, 15, 15, 15, 15]
    ),
  ];

  const sectionXml = `<?xml version='1.0' encoding='UTF-8'?>
<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
${blocks.join("\n")}
</hs:sec>`;

  const zip = new JSZip();
  zip.file("mimetype", fs.readFileSync(path.join(SKELETON_DIR, "mimetype")), {
    compression: "STORE",
  });

  for (const relPath of collectSkeletonFiles(SKELETON_DIR)) {
    if (relPath === "mimetype") continue;
    if (relPath === "Contents/section0.xml") {
      zip.file(relPath, Buffer.from(sectionXml, "utf8"), { compression: "DEFLATE" });
      continue;
    }
    if (relPath === "Preview/PrvText.txt") {
      zip.file(
        relPath,
        Buffer.from(`${title}\n총 ${result.assignments.length}개 시험실 배정`, "utf8"),
        { compression: "DEFLATE" }
      );
      continue;
    }
    if (relPath === "Contents/content.hpf") {
      const hpf = fs
        .readFileSync(path.join(SKELETON_DIR, relPath), "utf8")
        .replace(/<opf:title>[^<]*<\/opf:title>/, `<opf:title>${escapeXml(title)}</opf:title>`);
      zip.file(relPath, Buffer.from(hpf, "utf8"), { compression: "DEFLATE" });
      continue;
    }
    zip.file(relPath, fs.readFileSync(path.join(SKELETON_DIR, relPath)), {
      compression: "DEFLATE",
    });
  }

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
