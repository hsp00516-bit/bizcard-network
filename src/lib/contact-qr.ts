// QR 속 연락처 글자(vCard 또는 MECARD)를 명함 항목으로 바꾼다.
// 서버·브라우저 공용 (use client 아님). 전화번호 형식 통일은 cleanCardInfo가 한다.
import { cleanCardInfo, type CardInfo } from "@/lib/card";

export type QrParse = { info: CardInfo } | { error: string; text: string };

export function parseContactQr(raw: string): QrParse {
  const text = raw.trim();
  if (/^BEGIN:VCARD/i.test(text)) return finish(parseVcard(text), text);
  if (/^MECARD:/i.test(text)) return finish(parseMecard(text), text);
  return { error: "연락처 QR이 아니에요.", text };
}

function finish(fields: Partial<CardInfo>, text: string): QrParse {
  const info = cleanCardInfo(fields);
  if (!info.name && !info.mobile && !info.email) return { error: "QR에서 이름·연락처를 찾지 못했어요.", text };
  return { info };
}

// vCard 값의 \n \, \; \\ 되돌리기
const unescape = (v: string) => v.replace(/\\n/gi, "\n").replace(/\\([,;\\:])/g, "$1").trim();

// "a;b;c" 를 \; 는 그대로 두고 나누기
function splitSemi(v: string) {
  const parts: string[] = [];
  let cur = "";
  for (let i = 0; i < v.length; i++) {
    if (v[i] === "\\" && i + 1 < v.length) {
      cur += v[i] + v[i + 1];
      i++;
    } else if (v[i] === ";") {
      parts.push(cur);
      cur = "";
    } else cur += v[i];
  }
  parts.push(cur);
  return parts.map(unescape);
}

function decodeQuotedPrintable(v: string) {
  const bytes: number[] = [];
  const s = v.replace(/=\r?\n/g, "");
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "=" && /^[0-9A-F]{2}$/i.test(s.slice(i + 1, i + 3))) {
      bytes.push(parseInt(s.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(s.charCodeAt(i) & 0xff);
  }
  return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
}

function parseVcard(text: string): Partial<CardInfo> {
  // 줄 이어 쓰기(다음 줄이 공백으로 시작) 합치기
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const out: Partial<CardInfo> = {};
  const phones: { types: string; value: string }[] = [];
  let n = "";

  for (const line of lines) {
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const head = line.slice(0, colon).toUpperCase();
    let value = line.slice(colon + 1);
    const [nameWithGroup, ...params] = head.split(";");
    const prop = nameWithGroup.replace(/^.*\./, ""); // item1.TEL → TEL
    const paramText = params.join(";");
    if (/ENCODING=QUOTED-PRINTABLE/.test(paramText)) value = decodeQuotedPrintable(value);

    switch (prop) {
      case "FN":
        out.name = unescape(value);
        break;
      case "N": {
        const [family = "", given = ""] = splitSemi(value);
        // 한글 이름은 "성+이름" 붙여서, 영문은 "이름 성"
        n = /[가-힣]/.test(family + given) ? `${family}${given}` : [given, family].filter(Boolean).join(" ");
        break;
      }
      case "ORG": {
        const [company = "", ...dept] = splitSemi(value);
        out.company = company;
        out.department = dept.filter(Boolean).join(" ");
        break;
      }
      case "TITLE":
        out.title = unescape(value);
        break;
      case "TEL":
        phones.push({ types: paramText, value: unescape(value).replace(/^tel:/i, "") });
        break;
      case "EMAIL":
        if (!out.email) out.email = unescape(value);
        break;
      case "ADR":
        if (!out.address) out.address = splitSemi(value).filter(Boolean).join(" ");
        break;
      case "URL":
        if (!out.website) out.website = unescape(value);
        break;
    }
  }
  if (!out.name) out.name = n;
  assignPhones(out, phones);
  return out;
}

// 전화 종류 나누기: 휴대폰(CELL/MOBILE 또는 010) / 팩스 / 그 밖은 전화
function assignPhones(out: Partial<CardInfo>, phones: { types: string; value: string }[]) {
  for (const { types, value } of phones) {
    const digits = value.replace(/\D/g, "");
    if (/FAX/.test(types)) out.fax ||= value;
    else if (/CELL|MOBILE|IPHONE/.test(types) || /^(82)?0?1[016789]/.test(digits.replace(/^82/, "0"))) out.mobile ||= value;
    else out.phone ||= value;
  }
}

function parseMecard(text: string): Partial<CardInfo> {
  const body = text.replace(/^MECARD:/i, "");
  const out: Partial<CardInfo> = {};
  const phones: { types: string; value: string }[] = [];
  // 항목은 ; 로 구분, 값 속 \; \: 는 글자
  for (const part of splitSemi(body)) {
    const colon = part.indexOf(":");
    if (colon < 0) continue;
    const key = part.slice(0, colon).toUpperCase();
    const value = part.slice(colon + 1).trim();
    if (!value) continue;
    if (key === "N") {
      // "성,이름" 형식: 한글은 붙여서 "홍길동", 영문은 "John Smith"
      const parts = value.split(",").map((x) => x.trim()).filter(Boolean);
      out.name = /[가-힣]/.test(value) ? parts.join("") : parts.reverse().join(" ");
    }
    else if (key === "TEL") phones.push({ types: "", value });
    else if (key === "EMAIL") out.email ||= value;
    else if (key === "ADR") out.address ||= value.replace(/,/g, " ").trim();
    else if (key === "URL") out.website ||= value;
    else if (key === "ORG") out.company ||= value;
    else if (key === "TITLE") out.title ||= value;
  }
  assignPhones(out, phones);
  return out;
}
