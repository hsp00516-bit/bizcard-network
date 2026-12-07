import type { InputHTMLAttributes } from "react";
import type { CardFieldKey } from "@/lib/card";

// 항목별 휴대폰 키보드·입력 형식 (명함 확인 화면·수정 화면 공용)
export const CARD_INPUT_PROPS: Partial<Record<CardFieldKey, InputHTMLAttributes<HTMLInputElement>>> = {
  mobile: { type: "tel", inputMode: "tel", placeholder: "010-1234-5678" },
  phone: { type: "tel", inputMode: "tel" },
  fax: { type: "tel", inputMode: "tel" },
  email: { type: "email", inputMode: "email", autoCapitalize: "off" },
  website: { type: "text", inputMode: "url", autoCapitalize: "off" },
};

export const FIELD_INPUT_CLASS =
  "h-11 rounded-lg border border-gray-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100";
