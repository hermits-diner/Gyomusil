import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import type { Collection, GyomusilDatabase, Submission } from "@/types/domain";
import { tryRenderWithCustomTemplate } from "@/lib/hwpx/custom-template";

const SKELETON_DIR = path.join(process.cwd(), "src", "lib", "hwpx", "skeleton");
const PAGE_CONTENT_WIDTH = 42520; // A4 (59528) - left/right margin (8504 * 2)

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

function computeColumnWidths(ratios: number[]): number[] {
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
  const colCnt = headers.length;
  const bodyRows = rows.length > 0 ? rows : [Array(colCnt).fill("-")];
  const rowCnt = bodyRows.length + 1;
  const colWidths = computeColumnWidths(ratios);
  const headerHeight = 2600;
  const bodyHeight = 2500;
  const totalHeight = headerHeight + bodyRows.length * bodyHeight;
  const tblId = ids.next();

  const renderRow = (cells: string[], rowAddr: number, isHeader: boolean) => {
    const borderFill = isHeader ? "4" : "3";
    const paraPr = isHeader ? "21" : "22";
    const charPr = isHeader ? "9" : "0";
    const height = isHeader ? headerHeight : bodyHeight;

    const tcs = cells
      .map((cell, colAddr) => {
        const cleanText = String(cell ?? "").trim() || "-";
        return `        <hp:tc name="" header="${isHeader ? 1 : 0}" hasMargin="0" protect="0" editable="0" dirty="1" borderFillIDRef="${borderFill}">
          <hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">
            <hp:p id="${ids.next()}" paraPrIDRef="${paraPr}" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
              <hp:run charPrIDRef="${charPr}"><hp:t>${escapeXml(cleanText)}</hp:t></hp:run>
            </hp:p>
          </hp:subList>
          <hp:cellAddr colAddr="${colAddr}" rowAddr="${rowAddr}"/>
          <hp:cellSpan colSpan="1" rowSpan="1"/>
          <hp:cellSz width="${colWidths[colAddr]}" height="${height}"/>
          <hp:cellMargin left="142" right="142" top="85" bottom="85"/>
        </hp:tc>`;
      })
      .join("\n");

    return `      <hp:tr>\n${tcs}\n      </hp:tr>`;
  };

  const allTrs = [
    renderRow(headers, 0, true),
    ...bodyRows.map((r, idx) => renderRow(r, idx + 1, false)),
  ].join("\n");

  return `  <hp:p id="${ids.next()}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">
    <hp:run charPrIDRef="0">
      <hp:tbl id="${tblId}" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="${rowCnt}" colCnt="${colCnt}" cellSpacing="0" borderFillIDRef="3" noAdjust="0">
        <hp:sz width="${PAGE_CONTENT_WIDTH}" widthRelTo="ABSOLUTE" height="${totalHeight}" heightRelTo="ABSOLUTE" protect="0"/>
        <hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/>
        <hp:outMargin left="0" right="0" top="142" bottom="142"/>
        <hp:inMargin left="0" right="0" top="0" bottom="0"/>
${allTrs}
      </hp:tbl>
    </hp:run>
  </hp:p>`;
}

function buildSectionXml(
  db: GyomusilDatabase,
  collection: Collection,
  submissions: Submission[]
): { sectionXml: string; previewText: string } {
  const ids = new IdCounter();
  const subByTarget = new Map(submissions.map((s) => [s.targetId, s]));
  const nowDate = new Date().toISOString().slice(0, 10);
  const submittedCount = collection.targets.filter((t) => {
    const s = subByTarget.get(t.id);
    return s && s.status !== "DRAFT";
  }).length;
  const missingLabels = collection.targets
    .filter((t) => {
      const s = subByTarget.get(t.id);
      return !s || s.status === "DRAFT";
    })
    .map((t) => t.label);

  const blocks: string[] = [
    buildSecPrParagraph(ids),
    buildParagraph(ids, `${db.school.name} 교무실 취합 보고서`, "20", "11"),
    buildParagraph(ids, collection.title, "20", "12"),
    buildParagraph(
      ids,
      `작성일: ${nowDate}  |  주관: ${collection.creatorName}  |  제출현황: ${submittedCount}/${collection.targets.length}`,
      "23",
      "11"
    ),
    buildParagraph(ids, "", "0", "0"),
  ];

  const previewLines: string[] = [collection.title, `${db.school.name} (${nowDate})`];

  if (collection.hwpxProfile === "WEEKLY_PLAN") {
    blocks.push(buildParagraph(ids, "1. 부서별 주간 주요 추진 업무", "27", "13"));
    const rows: string[][] = [];
    const agendas: string[][] = [];

    for (const target of collection.targets) {
      const sub = subByTarget.get(target.id);
      if (!sub || sub.status === "DRAFT") continue;
      const items = sub.answers["weekly_items"];
      if (Array.isArray(items)) {
        for (const item of items) {
          const rec = item as Record<string, string>;
          rows.push([
            target.label,
            `${rec.date || ""} (${rec.day || ""})`,
            rec.time_or_period || "-",
            rec.task || "-",
            rec.audience || "-",
            rec.place || "-",
          ]);
        }
      }
      const agenda = String(sub.answers["meeting_agenda"] ?? "").trim();
      if (agenda) {
        agendas.push([target.label, sub.submittedByName ?? "-", agenda]);
      }
    }

    rows.sort((a, b) => a[1].localeCompare(b[1]));
    blocks.push(
      buildTable(
        ids,
        ["부서", "일자(요일)", "시간/교시", "추진 내용", "대상", "장소/비고"],
        rows,
        [14, 16, 13, 30, 14, 13]
      )
    );
    blocks.push(buildParagraph(ids, "", "0", "0"));
    blocks.push(buildParagraph(ids, "2. 부장회의·교직원회의 협조 및 전달사항", "27", "13"));
    blocks.push(buildTable(ids, ["부서", "작성자", "협조 및 전달사항"], agendas, [18, 14, 68]));
    blocks.push(buildParagraph(ids, "", "0", "0"));
    blocks.push(buildParagraph(ids, "3. 미제출 부서 현황", "27", "13"));
    blocks.push(
      buildParagraph(
        ids,
        missingLabels.length > 0
          ? `□ 미제출 부서 (${missingLabels.length}개): ${missingLabels.join(", ")}`
          : "□ 전 부서 제출 완료",
        "24",
        "0"
      )
    );
    previewLines.push(`추진 업무 ${rows.length}건, 협조사항 ${agendas.length}건`);
  } else if (collection.hwpxProfile === "PERFORMANCE_ASSESSMENT") {
    blocks.push(buildParagraph(ids, "1. 교과별 수행평가 실시 계획 통합표", "27", "13"));
    const rows: string[][] = [];
    const conflictMap = new Map<string, string[]>();

    for (const target of collection.targets) {
      const sub = subByTarget.get(target.id);
      if (!sub || sub.status === "DRAFT") continue;
      const items = sub.answers["assessment_schedule"];
      if (Array.isArray(items)) {
        for (const item of items) {
          const rec = item as Record<string, string | number>;
          const grade = String(rec.grade ?? "");
          const plannedDate = String(rec.planned_date ?? "");
          const subjectName = String(rec.subject_name ?? "");
          rows.push([
            target.label,
            grade,
            subjectName,
            String(rec.area_name ?? ""),
            `${rec.weight_pct ?? ""}%`,
            plannedDate,
          ]);
          if (grade && plannedDate) {
            const k = `${plannedDate} | ${grade}`;
            const arr = conflictMap.get(k) ?? [];
            arr.push(subjectName);
            conflictMap.set(k, arr);
          }
        }
      }
    }

    rows.sort((a, b) => a[5].localeCompare(b[5]) || a[1].localeCompare(b[1]));
    blocks.push(
      buildTable(
        ids,
        ["교과", "학년", "과목명", "평가 영역명", "비율", "실시 예정일"],
        rows,
        [13, 11, 18, 32, 10, 16]
      )
    );
    blocks.push(buildParagraph(ids, "", "0", "0"));
    blocks.push(buildParagraph(ids, "2. 동일 일자·학년 수행평가 집중(충돌) 점검", "27", "13"));

    const conflicts = Array.from(conflictMap.entries()).filter(([, list]) => list.length >= 2);
    if (conflicts.length === 0) {
      blocks.push(buildParagraph(ids, "□ 동일 날짜에 중복 집중된 학년 일정이 없습니다.", "24", "0"));
    } else {
      for (const [key, list] of conflicts) {
        const level = list.length >= 3 ? "[주의-3건이상]" : "[참고-2건]";
        blocks.push(
          buildParagraph(ids, `□ ${level} ${key}: ${list.join(", ")} (총 ${list.length}건)`, "24", "0")
        );
      }
    }
    previewLines.push(`수행평가 계획 ${rows.length}건, 중복 일자 ${conflicts.length}건`);
  } else {
    blocks.push(buildParagraph(ids, "1. 취합 응답 요약표", "27", "13"));
    const firstScalar = collection.fields.find((f) => f.fieldType !== "TABLE" && f.fieldType !== "FILE");
    const summaryRows = collection.targets.map((t) => {
      const s = subByTarget.get(t.id);
      return [
        t.label,
        s ? s.status : "미제출",
        s?.submittedByName ?? "-",
        firstScalar && s ? String(s.answers[firstScalar.fieldKey] ?? "-") : "-",
      ];
    });
    blocks.push(
      buildTable(
        ids,
        ["대상", "상태", "제출자", firstScalar?.label ?? "주요 응답"],
        summaryRows,
        [22, 16, 16, 46]
      )
    );
    previewLines.push(`총 ${collection.targets.length}건 중 ${submittedCount}건 제출`);
  }

  const sectionXml = `<?xml version='1.0' encoding='UTF-8'?>
<hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:ha="http://www.hancom.co.kr/hwpml/2011/app" xmlns:hp10="http://www.hancom.co.kr/hwpml/2016/paragraph" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" xmlns:hhs="http://www.hancom.co.kr/hwpml/2011/history" xmlns:hm="http://www.hancom.co.kr/hwpml/2011/master-page" xmlns:hpf="http://www.hancom.co.kr/schema/2011/hpf" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf/" xmlns:ooxmlchart="http://www.hancom.co.kr/hwpml/2016/ooxmlchart" xmlns:hwpunitchar="http://www.hancom.co.kr/hwpml/2016/HwpUnitChar" xmlns:epub="http://www.idpf.org/2007/ops" xmlns:config="urn:oasis:names:tc:opendocument:xmlns:config:1.0">
${blocks.join("\n")}
</hs:sec>`;

  return { sectionXml, previewText: previewLines.join("\n") };
}

function collectSkeletonFiles(dir: string, prefix = ""): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSkeletonFiles(abs, rel));
    } else {
      results.push(rel);
    }
  }
  return results;
}

export async function generateCollectionHwpxBuffer(
  db: GyomusilDatabase,
  collection: Collection,
  submissions: Submission[]
): Promise<Buffer> {
  const tplKey =
    collection.hwpxProfile === "WEEKLY_PLAN"
      ? "weekly_plan"
      : collection.hwpxProfile === "PERFORMANCE_ASSESSMENT"
      ? "performance_plan"
      : null;

  if (tplKey) {
    const customBuf = await tryRenderWithCustomTemplate(db, tplKey, {
      SCHOOL_NAME: db.school.name,
      TITLE: collection.title,
      DATE_RANGE: collection.dueAt,
      SUMMARY: `대상 ${collection.targets.length} / 제출 ${submissions.filter((s) => s.status !== "DRAFT").length}`,
      CONTENT: submissions
        .filter((s) => s.status !== "DRAFT")
        .map((s) => `${s.submittedByName ?? "제출자"}: ${JSON.stringify(s.answers)}`)
        .join("\n"),
    });
    if (customBuf) return customBuf;
  }

  const zip = new JSZip();

  // OWPML 필수 규칙: mimetype은 반드시 첫 번째 엔트리이며 비압축(STORE)이어야 함
  const mimetypeContent = fs.readFileSync(path.join(SKELETON_DIR, "mimetype"));
  zip.file("mimetype", mimetypeContent, { compression: "STORE" });

  const { sectionXml, previewText } = buildSectionXml(db, collection, submissions);
  const files = collectSkeletonFiles(SKELETON_DIR);

  for (const relPath of files) {
    if (relPath === "mimetype") continue;
    if (relPath === "Contents/section0.xml") {
      zip.file(relPath, Buffer.from(sectionXml, "utf8"), { compression: "DEFLATE" });
      continue;
    }
    if (relPath === "Preview/PrvText.txt") {
      zip.file(relPath, Buffer.from(previewText, "utf8"), { compression: "DEFLATE" });
      continue;
    }
    if (relPath === "Contents/content.hpf") {
      let hpf = fs.readFileSync(path.join(SKELETON_DIR, relPath), "utf8");
      hpf = hpf.replace(
        /<opf:title>[^<]*<\/opf:title>/,
        `<opf:title>${escapeXml(collection.title)}</opf:title>`
      );
      zip.file(relPath, Buffer.from(hpf, "utf8"), { compression: "DEFLATE" });
      continue;
    }
    const raw = fs.readFileSync(path.join(SKELETON_DIR, relPath));
    zip.file(relPath, raw, { compression: "DEFLATE" });
  }

  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
