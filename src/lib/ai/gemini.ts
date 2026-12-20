import type { GyomusilDatabase, RegulationArticle } from "@/types/domain";
import { searchRegulations } from "@/lib/regulations/search";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

async function callGemini(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const resp = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 1200,
        },
      }),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function answerRegulationQuestion(
  db: GyomusilDatabase,
  question: string
): Promise<{
  mode: "gemini" | "local_grounded";
  answer: string;
  citations: RegulationArticle[];
}> {
  const searchRes = searchRegulations(db.regulations, question, "ALL");
  const citations = searchRes.hits.slice(0, 5).map((m) => m.article);

  if (citations.length === 0) {
    return {
      mode: "local_grounded",
      answer:
        "등록된 학교 학칙·교무규정에서 관련 조항을 찾지 못했습니다. /regulations 메뉴에서 학교 실제 규정집(.hwpx)을 업로드하거나 키워드를 바꾸어 다시 질문해 주세요.",
      citations: [],
    };
  }

  const contextText = citations
    .map((c) => `[${c.docTitle} ${c.articleNo} - ${c.title}]\n${c.content}`)
    .join("\n\n");

  const aiAnswer = await callGemini(
    [
      `당신은 대한민국 일반계 고등학교(${db.school.name})의 교무실 규정 안내 비서입니다.`,
      "반드시 아래 제공된 [학교 규정 근거] 안에서만 정확하게 답변하고, 각 근거마다 [문서명 제N조]를 명시하세요.",
      "근거에 없는 내용은 추측하지 말고 '규정집에서 직접 확인 필요'라고 안내하세요.",
      "학생 개인정보를 요구하지 말고, 간결한 실무 한국어로 정리하세요.",
      "",
      "[학교 규정 근거]",
      contextText,
      "",
      `[교사 질문]\n${question}`,
    ].join("\n")
  );

  if (aiAnswer) {
    return { mode: "gemini", answer: aiAnswer, citations };
  }

  const fallbackLines = [
    `질문하신 "${question}"에 대한 우리 학교 규정 근거 요약입니다. (로컬 근거 검색 모드 — GEMINI_API_KEY 설정 시 자연어 AI 요약 활성화)`,
    "",
    ...citations.map(
      (c, idx) => `${idx + 1}. [${c.docTitle} ${c.articleNo}] ${c.title}\n   - ${c.content}`
    ),
  ];
  return {
    mode: "local_grounded",
    answer: fallbackLines.join("\n"),
    citations,
  };
}

export type DraftDocType = "기안문" | "가정통신문" | "학부모안내문자" | "회의안내";

export async function generateOfficialDraft(
  db: GyomusilDatabase,
  input: {
    docType: DraftDocType;
    title: string;
    audience: string;
    keyPoints: string;
    eventDate?: string;
    deptName?: string;
  }
): Promise<{ mode: "gemini" | "local_template"; draft: string }> {
  const dept = input.deptName?.trim() || "교무기획부";
  const dateInfo = input.eventDate?.trim() || `${db.school.academicYear}학년도 ${db.school.semester}학기`;

  const aiDraft = await callGemini(
    [
      `당신은 대한민국 일반계 고등학교(${db.school.name}) ${dept} 교무 행정 작성 도우미입니다.`,
      `아래 정보를 바탕으로 바로 공문/안내문으로 활용할 수 있는 깔끔한 한국어 '${input.docType}' 초안을 작성하세요.`,
      "불필요한 이모지나 마크다운 기호(#, **) 없이 깔끔한 평문 공문 형식으로 작성하세요.",
      "",
      `- 문서 종류: ${input.docType}`,
      `- 제목: ${input.title}`,
      `- 발신 부서: ${dept}`,
      `- 대상: ${input.audience}`,
      `- 일시/기한: ${dateInfo}`,
      `- 핵심 내용:\n${input.keyPoints}`,
    ].join("\n")
  );

  if (aiDraft) {
    return { mode: "gemini", draft: aiDraft };
  }

  const bullets = input.keyPoints
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => `  - ${l}`)
    .join("\n");

  if (input.docType === "가정통신문") {
    return {
      mode: "local_template",
      draft: [
        `[${db.school.name} 가정통신문]`,
        `제목: ${input.title}`,
        `발신: ${db.school.name} ${dept}`,
        `대상: ${input.audience}`,
        "",
        "학부모님께 안녕하십니까?",
        `본교 교육활동에 늘 관심과 성원을 보내주시는 학부모님께 감사드리며, 아래와 같이 안내 말씀을 드립니다.`,
        "",
        "1. 일시/기한: " + dateInfo,
        "2. 주요 안내 사항",
        bullets || `  - ${input.keyPoints}`,
        "",
        `문의 사항이 있으실 경우 ${db.school.name} ${dept}로 연락하여 주시기 바랍니다.`,
        "",
        `${new Date().toISOString().slice(0, 10)}`,
        `${db.school.name}장`,
      ].join("\n"),
    };
  }

  if (input.docType === "학부모안내문자") {
    return {
      mode: "local_template",
      draft: [
        `[${db.school.name}] ${input.title}`,
        `대상: ${input.audience}`,
        `일시/기한: ${dateInfo}`,
        bullets.replace(/^  - /gm, "· "),
        `문의: ${db.school.name} ${dept}`,
      ].join("\n"),
    };
  }

  return {
    mode: "local_template",
    draft: [
      `제목: ${input.title}`,
      `발신: ${db.school.name} ${dept}`,
      `수신: ${input.audience}`,
      "",
      `1. 관련: ${db.school.academicYear}학년도 ${db.school.semester}학기 학교교육계획`,
      `2. 위 호와 관련하여 아래와 같이 ${input.docType === "회의안내" ? "회의를 개최" : "업무를 추진"}하고자 합니다.`,
      `  가. 일시/기한: ${dateInfo}`,
      `  나. 대상: ${input.audience}`,
      "  다. 주요 내용:",
      bullets || `    - ${input.keyPoints}`,
      "",
      "3. 협조 사항: 기한 내 관련 자료를 Gyomusil 교무 ERP에 제출하여 주시기 바랍니다.  끝.",
    ].join("\n"),
  };
}
