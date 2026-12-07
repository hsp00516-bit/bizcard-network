// 내 명함을 남에게 줄 때(QR·공유·공개 링크) 넣을 수 있는 항목.
// 서버와 브라우저가 함께 쓰므로 "use client" 없이 둔다.
// 이름은 항상 넣고, 메모·명함 사진 원본은 여기 없다.
import type { VcardPerson } from "@/lib/vcard";

export const SHARE_OPTIONS = [
  { key: "company", label: "회사·부서", on: true },
  { key: "title", label: "직함", on: true },
  { key: "mobile", label: "휴대폰", on: true },
  { key: "phone", label: "회사 전화", on: true },
  { key: "email", label: "이메일", on: true },
  { key: "fax", label: "팩스", on: false },
  { key: "address", label: "주소", on: false },
  { key: "website", label: "웹사이트", on: false },
] as const;
export type ShareKey = (typeof SHARE_OPTIONS)[number]["key"];
export type ShareChoice = Record<ShareKey, boolean>;

export const SHARE_DEFAULTS = Object.fromEntries(SHARE_OPTIONS.map((o) => [o.key, o.on])) as ShareChoice;

export function isShareKey(v: unknown): v is ShareKey {
  return SHARE_OPTIONS.some((o) => o.key === v);
}

// 고른 항목만 남긴 내 정보
export function pickShareFields(me: VcardPerson, on: ShareChoice): VcardPerson {
  return {
    name: me.name,
    company: on.company ? me.company : null,
    department: on.company ? me.department : null,
    title: on.title ? me.title : null,
    mobile: on.mobile ? me.mobile : null,
    phone: on.phone ? me.phone : null,
    fax: on.fax ? me.fax : null,
    email: on.email ? me.email : null,
    address: on.address ? me.address : null,
    website: on.website ? me.website : null,
  };
}
