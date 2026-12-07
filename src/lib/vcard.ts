// 연락처 파일(vCard 3.0, .vcf) 만들기. 휴대폰 연락처 앱·구글 주소록이 읽을 수 있다.
// 메모·명함 사진은 넣지 않는다 (휴대폰 연락처는 구글 계정으로 동기화되므로 개인 메모 보호).

export type VcardPerson = {
  name: string;
  company: string | null;
  department: string | null;
  title: string | null;
  mobile: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
};

const TWO_CHAR_SURNAMES = ["남궁", "황보", "제갈", "선우", "독고", "사공", "서문", "동방", "어금", "망절"];

// "홍길동" → 성 "홍", 이름 "길동" / "남궁민수" → "남궁", "민수" / "John Smith" → "Smith", "John"
export function splitName(full: string): { family: string; given: string } {
  const name = full.trim();
  if (/^[가-힣]{2,5}$/.test(name)) {
    if (name.length >= 4 && TWO_CHAR_SURNAMES.includes(name.slice(0, 2))) {
      return { family: name.slice(0, 2), given: name.slice(2) };
    }
    return { family: name.slice(0, 1), given: name.slice(1) };
  }
  const parts = name.split(/\s+/);
  if (parts.length >= 2 && /^[A-Za-z]/.test(name)) {
    return { family: parts.at(-1)!, given: parts.slice(0, -1).join(" ") };
  }
  return { family: "", given: name };
}

// vCard 특수문자 처리: \ , ; 줄바꿈
const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n|\r\n?/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

export function toVcard(p: VcardPerson): string {
  const { family, given } = splitName(p.name);
  const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${esc(family)};${esc(given)};;;`, `FN:${esc(p.name.trim())}`];
  if (p.company || p.department) lines.push(`ORG:${esc(p.company ?? "")}${p.department ? `;${esc(p.department)}` : ""}`);
  if (p.title) lines.push(`TITLE:${esc(p.title)}`);
  if (p.mobile) lines.push(`TEL;TYPE=CELL:${esc(p.mobile)}`);
  if (p.phone) lines.push(`TEL;TYPE=WORK,VOICE:${esc(p.phone)}`);
  if (p.fax) lines.push(`TEL;TYPE=WORK,FAX:${esc(p.fax)}`);
  if (p.email) lines.push(`EMAIL;TYPE=INTERNET,WORK:${esc(p.email)}`);
  if (p.address) lines.push(`ADR;TYPE=WORK:;;${esc(p.address)};;;;`);
  if (p.website) lines.push(`URL:${esc(/^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

export function toVcardFile(people: VcardPerson[]): string {
  return people.map(toVcard).join("\r\n") + "\r\n";
}
