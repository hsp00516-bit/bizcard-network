import "server-only"; // 이 파일이 브라우저 쪽에 섞이면 빌드가 멈춘다 (API 키 보호)

import { CARD_FIELDS, cleanCardInfo, type CardCrop, type CardInfo, type TextTop } from "@/lib/card";

// 사용할 Gemini 모델 (앞에서부터 시도, 혼잡하거나 느리면 다음 모델로)
// 2026-12 측정: gemini-3.8-flash는 혼잡해서 39~90초/실패 → 보류.
// gemini-3.5-flash가 기본(2~4초), 혼잡할 때가 잦아서 lite 모델 두 개를 예비로 둔다.
export const GEMINI_MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;

// 정상 응답은 2~5초. 혼잡한 모델이 수십 초 붙잡지 않도록 10초 넘으면 다음 모델로
const REQUEST_TIMEOUT_MS = 10_000;

// 명함 읽기의 생각 정도 (undefined = 모델 기본값)
const OCR_THINKING: ThinkingLevel | undefined = "low"; // 2026-12 측정: 기본값과 결과 같고 19원→7원, 7.7초→2.9초

export type ImageInput = { mimeType: string; base64: string; side: "앞면" | "뒷면" };

const OCR_PROMPT = `너는 한국 명함을 읽는 OCR 도우미다.
첨부한 명함 사진(앞면, 있으면 뒷면)에 **실제로 인쇄된 글자만** 읽어서 JSON으로 돌려줘.

[글자 읽기 규칙]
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
- website: 웹사이트 주소 (명함에 인쇄된 경우만)

[명함 위치 찾기] 사진마다(front_* 는 [앞면] 사진, back_* 는 [뒷면] 사진. 뒷면 사진이 없으면 back_corners는 빈 배열):
- *_corners: 사진 속 명함 종이의 네 모서리 좌표 4개. 그 사진 전체 기준 0~1000 정규화 값
  (x: 왼쪽→오른쪽, y: 위→아래). 순서는 상관없다.
  손가락 등에 가려진 모서리는 보이는 변을 연장해 추정한다. 배경의 다른 종이·물건은 무시한다.
  명함을 찾을 수 없으면 빈 배열.
- *_text_top: 명함 글자의 윗부분(글자 머리)이 사진의 어느 쪽을 향하는가.
  글자가 똑바로 보이면 "up", 글자 머리가 사진 오른쪽을 향하면 "right", 거꾸로면 "down", 왼쪽을 향하면 "left".`;

const POINT = {
  type: "OBJECT",
  properties: { x: { type: "INTEGER" }, y: { type: "INTEGER" } },
  required: ["x", "y"],
};
const TEXT_TOP = { type: "STRING", enum: ["up", "right", "down", "left"] };

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    ...Object.fromEntries(CARD_FIELDS.map((f) => [f.key, { type: "STRING" }])),
    front_corners: { type: "ARRAY", items: POINT },
    front_text_top: TEXT_TOP,
    back_corners: { type: "ARRAY", items: POINT },
    back_text_top: TEXT_TOP,
  },
  required: [...CARD_FIELDS.map((f) => f.key), "front_corners", "front_text_top"],
};

// 혼잡·일시 오류라서 다른 모델로 다시 시도해 볼 만한 경우
class RetryableError extends Error {}

export type GeminiUsage = { input: number; output: number; thinking: number };

// 답하기 전에 "생각"을 얼마나 할지. 생각 토큰도 출력 요금($9/100만)이라 비용 대부분을 차지한다.
// 정하지 않으면 모델 기본값(많이 생각함).
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";

async function callGemini(
  model: string,
  parts: unknown[],
  apiKey: string,
  schema: object,
  timeoutMs = REQUEST_TIMEOUT_MS,
  thinking?: ThinkingLevel,
): Promise<{ text: string; usage: GeminiUsage }> {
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
            responseSchema: schema,
            ...(thinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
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
    // 이 모델이 고른 생각 정도를 지원하지 않으면 기본 설정으로 다시
    if (res.status === 400 && thinking && /think/i.test(body)) {
      console.warn(`[Gemini] ${model}는 thinkingLevel=${thinking} 미지원 → 기본값으로 재시도`);
      return callGemini(model, parts, apiKey, schema, timeoutMs);
    }
    throw new Error(msg);
  }

  const data = await res.json();
  const text: string = (data?.candidates?.[0]?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("");
  if (!text) throw new RetryableError(`${model}가 빈 응답을 보냈습니다.`);
  const u = data?.usageMetadata ?? {};
  return {
    text,
    usage: {
      input: Number(u.promptTokenCount ?? 0),
      output: Number(u.candidatesTokenCount ?? 0),
      thinking: Number(u.thoughtsTokenCount ?? 0),
    },
  };
}

// Gemini가 준 모서리·방향 값 검사 (이상하면 null → 자르지 않고 원본 사용)
function parseCrop(corners: unknown, textTop: unknown): CardCrop | null {
  if (!Array.isArray(corners) || corners.length !== 4) return null;
  const points = corners.map((p) => {
    const o = (p ?? {}) as Record<string, unknown>;
    return { x: Number(o.x), y: Number(o.y) };
  });
  if (!points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= -50 && p.x <= 1050 && p.y >= -50 && p.y <= 1050)) {
    return null;
  }
  const top: TextTop = ["up", "right", "down", "left"].includes(String(textTop)) ? (textTop as TextTop) : "up";
  return { corners: points, textTop: top };
}

/**
 * Gemini에게 정해진 모양(schema)의 JSON 답을 받는다.
 * 혼잡하면 GEMINI_MODELS 순서대로 다음 모델로 다시 시도한다.
 */
export async function generateJson(
  parts: unknown[],
  schema: object,
  options: { timeoutMs?: number; thinking?: ThinkingLevel } = {},
): Promise<{ data: Record<string, unknown>; model: string; usage: GeminiUsage }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY가 .env.local에 없습니다.");

  let lastError: unknown;
  for (const model of GEMINI_MODELS) {
    try {
      // 비용 측정 스크립트용: GEMINI_THINKING_TEST 가 있으면 그 값으로 (앱에서는 쓰지 않음)
      const test = process.env.GEMINI_THINKING_TEST;
      const thinking = test === "default" ? undefined : ((test as ThinkingLevel | undefined) ?? options.thinking);
      const { text, usage } = await callGemini(model, parts, apiKey, schema, options.timeoutMs, thinking);
      return { data: JSON.parse(text) as Record<string, unknown>, model, usage };
    } catch (e) {
      lastError = e;
      if (!(e instanceof RetryableError)) throw e;
      console.warn("[Gemini] 다음 모델로 재시도:", e.message);
    }
  }
  throw lastError;
}

export async function extractCardInfo(images: ImageInput[]): Promise<{
  info: CardInfo;
  crop: { front: CardCrop | null; back: CardCrop | null };
  raw: unknown;
  model: string;
  usage: GeminiUsage;
}> {
  const parts: unknown[] = [{ text: OCR_PROMPT }];
  for (const img of images) {
    parts.push({ text: `[${img.side}]` });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.base64 } });
  }

  const { data: raw, model: usedModel, usage } = await generateJson(parts, RESPONSE_SCHEMA, { thinking: OCR_THINKING });
  const hasBack = images.some((i) => i.side === "뒷면");
  // 2026-12 측정: lite 모델은 모서리·글자 방향을 자주 틀림 → 기본 모델 답일 때만 자르기
  const trustCrop = usedModel === GEMINI_MODELS[0];
  return {
    info: cleanCardInfo(raw),
    crop: {
      front: trustCrop ? parseCrop(raw.front_corners, raw.front_text_top) : null,
      back: trustCrop && hasBack ? parseCrop(raw.back_corners, raw.back_text_top) : null,
    },
    raw,
    model: usedModel,
    usage,
  };
}
