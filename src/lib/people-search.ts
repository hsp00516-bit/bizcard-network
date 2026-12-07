// 사람 찾기 조건: 이름·회사·휴대폰·전화.
// 숫자만 친 경우(하이픈 없이)는 저장된 010-1234-5678 의 하이픈을 건너뛰며 찾는다.
// (사람 목록 화면과 vCard 내보내기가 같은 규칙을 쓴다)
export function buildSearchFilter(query: string) {
  const safe = query.replace(/["\\]/g, "").slice(0, 50);
  const conditions = ["name", "company", "mobile", "phone"].map((c) => `${c}.ilike."%${safe}%"`);

  const digits = query.replace(/[\s\-.()]/g, "");
  if (/^\d{3,}$/.test(digits)) {
    const pattern = digits.split("").join("-?"); // 5432 → 5-?4-?3-?2
    conditions.push(`mobile.match."${pattern}"`, `phone.match."${pattern}"`);
  }
  return conditions.join(",");
}
