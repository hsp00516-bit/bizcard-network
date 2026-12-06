// 명함에서 읽어 오는 항목 (화면·서버 공용, 비밀값 없음)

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
