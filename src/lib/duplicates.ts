// 같은 사람이 두 번 저장된 것 같은 짝 찾기 (서버·브라우저 공용, DB 안 씀)
// 기준: 같은 휴대폰번호 / 같은 이메일 / 같은 이름+회사

export type DupPerson = {
  id: string;
  name: string;
  company: string | null;
  mobile: string | null;
  email: string | null;
  created_at: string;
};
export type DupPair = { a: DupPerson; b: DupPerson; reasons: string[] };

const norm = (v: string | null | undefined) => (v ?? "").toLowerCase().replace(/주식회사|\(주\)|[\s()㈜.\-]/g, "");

export function findDuplicatePairs(people: DupPerson[]): DupPair[] {
  const pairs = new Map<string, DupPair>();
  const keyed: [string, (p: DupPerson) => string][] = [
    ["휴대폰 같음", (p) => (p.mobile ?? "").replace(/\D/g, "")],
    ["이메일 같음", (p) => (p.email ?? "").trim().toLowerCase()],
    ["이름·회사 같음", (p) => (norm(p.name) && norm(p.company) ? `${norm(p.name)}|${norm(p.company)}` : "")],
  ];
  for (const [reason, keyOf] of keyed) {
    const groups = new Map<string, DupPerson[]>();
    for (const p of people) {
      const k = keyOf(p);
      if (k.length < 3) continue;
      groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    for (const list of groups.values()) {
      // 먼저 등록한 사람을 a(남길 쪽 기본값)로
      const sorted = [...list].sort((x, y) => x.created_at.localeCompare(y.created_at));
      for (let i = 0; i < sorted.length; i++)
        for (let j = i + 1; j < sorted.length; j++) {
          const id = `${sorted[i].id}|${sorted[j].id}`;
          const pair = pairs.get(id) ?? { a: sorted[i], b: sorted[j], reasons: [] };
          if (!pair.reasons.includes(reason)) pair.reasons.push(reason);
          pairs.set(id, pair);
        }
    }
  }
  return [...pairs.values()];
}
