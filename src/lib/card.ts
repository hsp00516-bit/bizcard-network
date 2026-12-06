// 명함에서 읽어 오는 항목 (화면·서버 공용, 비밀값 없음)
import { normalizePhone } from "@/lib/format";

export const CARD_FIELDS = [
  { key: "name", label: "이름" },
  { key: "company", label: "회사/기관" },
  { key: "department", label: "부서" },
  { key: "title", label: "직함" },
  { key: "mobile", label: "휴대폰" },
  { key: "phone", label: "전화" },
  { key: "fax", label: "팩스" },
  { key: "email", label: "이메일" },
  { key: "address", label: "주소" },
  { key: "website", label: "웹사이트" },
] as const;

export type CardFieldKey = (typeof CARD_FIELDS)[number]["key"];
export type CardInfo = Record<CardFieldKey, string>;

export const PHONE_FIELDS: CardFieldKey[] = ["mobile", "phone", "fax"];

// 사진 속 명함 위치 (Gemini가 알려 줌). 좌표는 사진 기준 0~1000
export type TextTop = "up" | "right" | "down" | "left"; // 글자 머리가 향하는 쪽
export type CardCrop = { corners: { x: number; y: number }[]; textTop: TextTop };

// "홍 길 동", "홍길 동"처럼 띄어 읽힌 한글 이름(4글자 이하)을 "홍길동"으로.
// "마이클 잭슨" 같은 긴 이름은 그대로 둔다.
function joinSpacedKoreanName(name: string) {
  if (!/^[가-힣\s]+$/.test(name) || !/\s/.test(name)) return name;
  const joined = name.replace(/\s+/g, "");
  return joined.length <= 4 ? joined : name;
}

export function emptyCardInfo(): CardInfo {
  return Object.fromEntries(CARD_FIELDS.map((f) => [f.key, ""])) as CardInfo;
}

// 어디서 온 값이든 같은 규칙으로 정리한다:
// 문자열만 받기, 앞뒤 공백 제거, 전화번호 형식 통일, 이메일 소문자
export function cleanCardInfo(raw: unknown): CardInfo {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const info = Object.fromEntries(
    CARD_FIELDS.map((f) => {
      const v = typeof obj[f.key] === "string" ? (obj[f.key] as string).trim() : "";
      return [f.key, PHONE_FIELDS.includes(f.key) ? normalizePhone(v) : v];
    }),
  ) as CardInfo;
  info.email = info.email.toLowerCase();
  info.name = joinSpacedKoreanName(info.name);
  return info;
}
