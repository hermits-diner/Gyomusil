import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { CreditSupportProgram, GyomusilDatabase } from "@/types/domain";

const SKELETON_DIR = path.join(process.cwd(), "src", "lib", "hwpx", "skeleton");
const PAGE_CONTENT_WIDTH = 42520;

function escapeXml(text: string): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

class IdCounter {
  private current = 4000000001;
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
  w[w.length - 1] += PAGE_CONTENT_WIDTH - w.reduce((a, b) => a + b, 0);
  return w;
}

function buildTable(ids: IdCounter, headers: string[], rows: string[][], ratios: number[]): string {
  const colCnt = headers.length;
  const bodyRows = rows.length > 0 ? rows : [Array(colCnt).fill("-")];
  const rowCnt = bodyRows.length + 1;
  const colWidths = computeWidths(ratios);
  const totalHeight = 2600 + bodyRows.length * 2400;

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
      <hp:tbl id="${ids.next()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${PAGE_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="120" bottom="120"/>
        <hp:inMargin left="0" right="0" top="0" bottom="0"/>
${[renderRow(headers, 0, true), ...bodyRows.map((r, i) => renderRow(r, i + 1, false))].join("\n")}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function addSkeletonFolder(zip: JSZip, dir: string, prefix = "") {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) addSkeletonFolder(zip, full, rel);
    else if (rel !== "mimetype" && rel !== "Contents/section0.xml") {
      zip.file(rel, fs.readFileSync(full), { compression: "DEFLATE" });
    }
  }
}

export async function generateCreditSupportHwpx(
  db: GyomusilDatabase,
  programs: CreditSupportProgram[]
): Promise<Buffer> {
  const ids = new IdCounter();
  const blocks: string[] = [
    buildSecPrParagraph(ids),
    buildParagraph(ids, `${db.school.name} 교육과정부 · 고교학점제 지원`, "20", "11"),
    buildParagraph(ids, "최소 성취수준 보장지도(최성보) 운영 결과 보고서", "20", "12"),
    buildParagraph(
      ids,
      `${db.school.academicYear}학년도 ${db.school.semester}학기 | 운영 반: ${programs.length}개 | 대상 학생은 비식별 코드 기준 집계`,
      "23",
      "11"
    ),
    buildParagraph(ids, ""),
    buildParagraph(ids, "1. 과목별 예방·보충지도 운영 현황", "27", "13"),
    buildTable(
      ids,
      ["학년/과목", "구분", "지도교사", "시수(완료/기준)", "이수(완료/대상)", "상태"],
      programs.map((p) => [
        `${p.grade} ${p.subjectName}`,
        p.type,
        p.teacherName,
        `${p.sessions.filter((s) => s.status === "DONE").length}/${p.requiredHours}시수`,
        `${p.completedStudentCodes.length}/${p.targetStudentCodes.length}명`,
        p.status,
      ]),
      [22, 12, 13, 18, 18, 17]
    ),
    buildParagraph(ids, ""),
    buildParagraph(ids, "2. 차시별 지도 일지", "27", "13"),
    buildTable(
      ids,
      ["과목/유형", "지도일", "시간", "지도 주제", "출석/대상", "수당연동"],
      programs.flatMap((p) =>
        p.sessions.map((s) => [
          `${p.subjectName}(${p.type})`,
          s.date,
          `${s.startTime}~${s.endTime}`,
          s.topic,
          `${s.attendedCount}/${s.targetCount}`,
          s.linkedAllowanceActivityId ? "연동" : "-",
        ])
      ),
      [20, 13, 15, 29, 12, 11]
    ),
  ];

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/chart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
${blocks.join("\n")}
</hs:sec>`;

  const zip = new JSZip();
  zip.file("mimetype", fs.readFileSync(path.join(SKELETON_DIR, "mimetype")), {
    compression: "STORE",
  });
  addSkeletonFolder(zip, SKELETON_DIR);
  zip.file("Contents/section0.xml", sectionXml, { compression: "DEFLATE" });

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
