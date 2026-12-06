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
  return info;
}
