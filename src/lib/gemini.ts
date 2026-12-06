import "server-only"; // 이 파일이 브라우저 쪽에 섞이면 빌드가 멈춘다 (API 키 보호)

import { CARD_FIELDS, PHONE_FIELDS, type CardInfo } from "@/lib/card";
import { normalizePhone } from "@/lib/format";

// 사용할 Gemini 모델 (앞에서부터 시도, 혼잡하면 다음 모델로)
// 2026-12 측정: 최신 gemini-3.8-flash는 혼잡해서 39~90초 걸리거나 실패 →
// 1.9초에 정확했던 gemini-3.5-flash를 기본으로 쓴다. 3.8이 안정되면 맨 앞에 추가.
export const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.1-flash-lite"] as const;

const REQUEST_TIMEOUT_MS = 30_000;

export type ImageInput = { mimeType: string; base64: string; side: "앞면" | "뒷면" };

const OCR_PROMPT = `너는 한국 명함을 읽는 OCR 도우미다.
첨부한 명함 사진(앞면, 있으면 뒷면)에 **실제로 인쇄된 글자만** 읽어서 JSON으로 돌려줘.

규칙:
- 사진에 보이지 않거나 없는 항목은 반드시 빈 문자열 ""로 둔다. 절대 추측하거나 지어내지 않는다.
  (예: 이메일 주소를 보고 웹사이트를 만들어 내지 않는다. 회사 이름으로 주소를 채우지 않는다.)
- 글자가 흐려서 확실하지 않으면 그 항목은 ""로 둔다.
- 앞면과 뒷면이 같은 사람의 명함이므로 정보를 합친다. 한글과 영문이 모두 있으면 한글을 우선한다.
- name: 사람 이름만 (직함 제외, 글자 사이 띄어쓰기 없이. 예: "홍 길 동" → "홍길동")
- company: 회사·기관 이름
- department: 부서·팀
- title: 직함·직위 (여러 개면 " / "로 연결)
- mobile: 휴대폰 번호 (010, 011 등으로 시작). M, Mobile, H.P, 휴대폰 표시가 붙은 번호
- phone: 사무실 전화 (T, Tel, 전화 표시). 여러 개면 대표 번호 하나
- fax: 팩스 (F, Fax 표시)
- email: 이메일
- address: 주소 (우편번호 제외, 한 줄로)
- website: 웹사이트 주소 (명함에 인쇄된 경우만)`;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: Object.fromEntries(CARD_FIELDS.map((f) => [f.key, { type: "STRING" }])),
  required: CARD_FIELDS.map((f) => f.key),
};

// 혼잡·일시 오류라서 다른 모델로 다시 시도해 볼 만한 경우
class RetryableError extends Error {}

async function callGemini(model: string, parts: unknown[], apiKey: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch (e) {
    throw new RetryableError(`${model} 응답 없음: ${e instanceof Error ? e.message : e}`);
  }

  if (!res.ok) {
    const body = (await res.text()).slice(0, 300);
    const msg = `${model} 요청 실패 (${res.status}): ${body}`;
    // 429: 너무 많은 요청, 5xx: 혼잡·서버 오류 → 다른 모델로
    if (res.status === 429 || res.status >= 500) throw new RetryableError(msg);
    throw new Error(msg);
  }

  const data = await res.json();
  const text: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");
  if (!text) throw new RetryableError(`${model}가 빈 응답을 보냈습니다.`);
  return text;
}

export async function extractCardInfo(
  images: ImageInput[],
): Promise<{ info: CardInfo; raw: unknown; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY가 .env.local에 없습니다.");

  const parts: unknown[] = [{ text: OCR_PROMPT }];
  for (const img of images) {
    parts.push({ text: `[${img.side}]` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }

  let text = "";
  let usedModel = "";
  let lastError: unknown;
  for (const model of GEMINI_MODELS) {
    try {
      text = await callGemini(model, parts, apiKey);
      usedModel = model;
      break;
    } catch (e) {
      lastError = e;
      if (!(e instanceof RetryableError)) throw e;
      console.warn("[Gemini] 다음 모델로 재시도:", e.message);
    }
  }
  if (!text) throw lastError;

  const raw = JSON.parse(text) as Record<string, unknown>;

  // 정리: 문자열만 받고 앞뒤 공백 제거, 전화번호 형식 통일
  const info = Object.fromEntries(
    CARD_FIELDS.map((f) => {
      const v = typeof raw[f.key] === "string" ? (raw[f.key] as string).trim() : "";
      return [f.key, PHONE_FIELDS.includes(f.key) ? normalizePhone(v) : v];
    }),
  ) as CardInfo;
  info.email = info.email.toLowerCase();

  return { info, raw, model: usedModel };
}
