import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { GyomusilDatabase, SubstitutionRecord } from "@/types/domain";
import { tryRenderWithCustomTemplate } from "@/lib/hwpx/custom-template";
import { WEEKDAY_LABELS, type SubstitutionFairnessRow } from "@/lib/substitutions/recommender";

const SKELETON_DIR = path.join(process.cwd(), "src", "lib", "hwpx", "skeleton");
const PAGE_CONTENT_WIDTH = 42520;

const STATUS_KO: Record<SubstitutionRecord["status"], string> = {
  OPEN: "배정대기",
  REQUESTED: "요청중",
  ACCEPTED: "배정완료",
  COMPLETED: "수업완료",
  CANCELLED: "취소",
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
  private current = 3000000001;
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
  const widths = ratios.map((r) => Math.floor((PAGE_CONTENT_WIDTH * r) / sum));
  const used = widths.reduce((a, b) => a + b, 0);
  widths[widths.length - 1] += PAGE_CONTENT_WIDTH - used;
  return widths;
}

function buildTable(
  ids: IdCounter,
  headers: string[],
  rows: string[][],
  ratios: number[]
): string {
  const colCount = headers.length;
  const colWidths = computeWidths(ratios);
  const allRows = [headers, ...rows];
  const rowCount = allRows.length;

  const trXml = allRows
    .map((cells, rowIdx) => {
      const isHeader = rowIdx === 0;
      const cellXml = cells
        .map((cellText, colIdx) => {
          const w = colWidths[colIdx];
          const bfRef = isHeader ? "4" : "3";
          const cpRef = isHeader ? "9" : "0";
          const ppRef = isHeader ? "21" : "22";
          return `      <hp:tc name="" header="${isHeader ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="${bfRef}">
        <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
          <hp:p id="${ids.next()}" paraPrIDRef="${ppRef}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
            <hp:run charPrIDRef="${cpRef}"><hp:t>${escapeXml(cellText || "")}</hp:t></hp:run>
          </hp:p>
        </hp:subList>
        <hp:cellAddr colAddr="${colIdx}" rowAddr="${rowIdx}"/>
        <hp:cellSpan colSpan="1" rowSpan="1"/>
        <hp:cellSz width="${w}" height="1800"/>
        <hp:cellMargin left="283" right="283" top="142" bottom="142"/>
      </hp:tc>`;
        })
        .join("\n");
      return `    <hp:tr>\n${cellXml}\n    </hp:tr>`;
    })
    .join("\n");

  const tblHeight = rowCount * 1800;
  return `  <hp:p id="${ids.next()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${ids.next()}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCount}" colCnt="${colCount}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${PAGE_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${tblHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="142" bottom="283"/>
        <hp:inMargin left="0" right="0" top="0" bottom="0"/>
${trXml}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function addSkeletonFolder(zip: JSZip, folderPath: string, prefix: string) {
  const entries = fs.readdirSync(folderPath, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(folderPath, entry.name);
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addSkeletonFolder(zip, full, rel);
    } else if (rel !== "mimetype" && rel !== "Contents/section0.xml") {
      zip.file(rel, fs.readFileSync(full), { compression: "DEFLATE" });
    }
  }
}

export async function generateSubstitutionsHwpx(
  db: GyomusilDatabase,
  records: SubstitutionRecord[],
  fairness: SubstitutionFairnessRow[]
): Promise<Buffer> {
  const customBuf = await tryRenderWithCustomTemplate(db, "substitution_ledger", {
    SCHOOL_NAME: db.school.name,
    TITLE: `${db.school.academicYear}학년도 ${db.school.semester}학기 결·보강 처리 대장`,
    DATE_RANGE: `${records.length}건`,
    SUMMARY: `배정완료 ${records.filter((r) => r.status === "ACCEPTED" || r.status === "COMPLETED").length}건 / 대기 ${records.filter((r) => r.status === "OPEN").length}건`,
    CONTENT: records
      .map(
        (r) =>
          `${r.date}(${WEEKDAY_LABELS[r.weekday]}) ${r.period}교시 ${r.className} ${r.subjectName} — 결강:${r.absentTeacherName} / 대강:${r.substituteTeacherName ?? "미배정"} (${STATUS_KO[r.status]})`
      )
      .join("\n"),
  });
  if (customBuf) return customBuf;

  const ids = new IdCounter();
  const paragraphs: string[] = [buildSecPrParagraph(ids)];
  paragraphs.push(buildParagraph(ids, `${db.school.name} 교무실 업무 보고`, "20", "11"));
  paragraphs.push(buildParagraph(ids, "결·보강 및 수업교환 처리 대장", "20", "12"));
  paragraphs.push(
    buildParagraph(
      ids,
      `총 ${records.length}건 | 보결(대강): ${records.filter((r) => r.kind === "SUBSTITUTE").length}건 | 수업교환: ${records.filter((r) => r.kind === "SWAP").length}건`,
      "23",
      "11"
    )
  );
  paragraphs.push(buildParagraph(ids, ""));

  paragraphs.push(buildParagraph(ids, "1. 결·보강 및 수업교환 상세 내역", "27", "13"));
  paragraphs.push(
    buildTable(
      ids,
      ["일자(요일)", "교시", "학반/과목", "결강 교사(사유)", "유형", "대강·교환 교사", "상태"],
      records.map((r) => [
        `${r.date}(${WEEKDAY_LABELS[r.weekday] ?? r.weekday})`,
        `${r.period}교시`,
        `${r.className} ${r.subjectName}`,
        `${r.absentTeacherName} (${r.absenceReason})`,
        r.kind === "SWAP" ? "수업교환" : "보결",
        r.substituteTeacherName ?? "-",
        STATUS_KO[r.status],
      ]),
      [1.7, 0.8, 1.8, 2.5, 0.9, 1.3, 1.0]
    )
  );
  paragraphs.push(buildParagraph(ids, ""));

  paragraphs.push(buildParagraph(ids, "2. 교사별 보결 누적 현황", "27", "13"));
  paragraphs.push(
    buildTable(
      ids,
      ["성명", "교과", "보결(대강)", "수업교환", "결강", "합계"],
      fairness.map((f) => [
        f.teacherName,
        f.subjectDept,
        `${f.substituteCount}회`,
        `${f.swapCount}회`,
        `${f.absentCount}회`,
        `${f.totalHandled}회`,
      ]),
      [1.6, 1.6, 1.2, 1.2, 1.2, 1.2]
    )
  );

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>
<hs:sec xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/chart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
${paragraphs.join("\n")}
</hs:sec>`;

  const zip = new JSZip();
  zip.file("mimetype", fs.readFileSync(path.join(SKELETON_DIR, "mimetype")), {
    compression: "STORE",
  });
  addSkeletonFolder(zip, SKELETON_DIR, "");
  zip.file("Contents/section0.xml", sectionXml, { compression: "DEFLATE" });

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
