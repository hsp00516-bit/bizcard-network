// 한국 전화번호를 010-1234-5678 같은 형식으로 통일한다.
// 형식을 알 수 없는 번호(내선 포함 등)는 원래 글자를 그대로 돌려준다.
export function normalizePhone(raw: string | null | undefined): string {
  const original = (raw ?? "").trim();
  if (!original) return "";

  let digits = original.replace(/[^\d+]/g, "");
  // 국제번호 +82 10-... → 010-...
  if (digits.startsWith("+82")) {
    digits = "0" + digits.slice(3).replace(/^0/, "");
  }
  digits = digits.replace(/\D/g, "");

  let m: RegExpMatchArray | null;

  // 휴대폰: 010-1234-5678 / 011-123-4567
  if ((m = digits.match(/^(01\d)(\d{3,4})(\d{4})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  // 서울: 02-123-4567 / 02-1234-5678
  if ((m = digits.match(/^(02)(\d{3,4})(\d{4})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  // 안심번호 0505 등 (4자리 앞번호): 0505-123-4567
  if ((m = digits.match(/^(050\d)(\d{3,4})(\d{4})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  // 지역번호·인터넷전화(070): 031-123-4567 / 031-1234-5678
  if ((m = digits.match(/^(0\d{2})(\d{3,4})(\d{4})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  // 대표번호: 1588-1234
  if ((m = digits.match(/^(1[5-9]\d{2})(\d{4})$/))) return `${m[1]}-${m[2]}`;

  return original;
}
