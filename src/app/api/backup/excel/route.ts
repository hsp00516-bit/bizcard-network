import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";
import { todayKst } from "@/lib/follow-up";

// 데이터 백업: 내 모든 기록을 엑셀 파일 하나로 (로그인한 본인만, 다른 곳으로 보내지 않음)
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("로그인이 필요해요.", { status: 401 });

  const [people, cards, meetings, relations, expertise, groups, personGroups, taxonomy] = await Promise.all([
    supabase.from("people").select("*").order("name"),
    supabase.from("business_cards").select("*").order("received_on", { ascending: false }),
    supabase.from("meetings").select("*, events(name)").order("met_on", { ascending: false }),
    supabase
      .from("relationships")
      .select("person_a_id, person_b_id, notes, created_at, relationship_types(name, is_directed)")
      .eq("status", "confirmed"),
    supabase.from("person_expertise").select("person_id, expertise_id"),
    supabase.from("groups").select("id, name"),
    supabase.from("person_groups").select("person_id, group_id"),
    loadTaxonomy(supabase),
  ]);
  const failed = [people, cards, meetings, relations, expertise].find((r) => r.error);
  if (failed?.error) {
    console.error("[백업 실패]", failed.error);
    return new Response("백업 파일을 만들지 못했어요.", { status: 500 });
  }

  type P = Record<string, unknown> & { id: string; name: string; is_me: boolean };
  const all = (people.data ?? []) as P[];
  const nameOf = new Map(all.map((p) => [p.id, p.is_me ? "나" : p.name]));
  const expName = new Map(taxonomy.expertise.map((e) => [e.id, e.name]));
  const groupName = new Map((groups.data ?? []).map((g) => [g.id as string, g.name as string]));
  const listBy = (rows: { person_id: string }[] | null, valueOf: (r: never) => string | undefined) => {
    const m = new Map<string, string[]>();
    for (const r of rows ?? []) {
      const v = valueOf(r as never);
      if (v) m.set(r.person_id, [...(m.get(r.person_id) ?? []), v]);
    }
    return m;
  };
  const expOf = listBy(expertise.data, (r: { expertise_id: string }) => expName.get(r.expertise_id));
  const groupsOf = listBy(personGroups.data, (r: { group_id: string }) => groupName.get(r.group_id));
  const date = (v: unknown) =>
    typeof v === "string" && v ? new Date(v).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }) : "";
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

  const wb = new ExcelJS.Workbook();
  wb.creator = "명함 네트워크";
  wb.created = new Date();

  function sheet(name: string, columns: { header: string; width: number }[], rows: string[][]) {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = columns.map((c) => ({ header: c.header, width: c.width }));
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEFF" } };
    for (const r of rows) ws.addRow(r).alignment = { vertical: "top", wrapText: true };
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  }

  const personCols = [
    { header: "이름", width: 12 },
    { header: "회사/기관", width: 22 },
    { header: "부서", width: 16 },
    { header: "직함", width: 12 },
    { header: "휴대폰", width: 15 },
    { header: "전화", width: 15 },
    { header: "팩스", width: 15 },
    { header: "이메일", width: 26 },
    { header: "주소", width: 30 },
    { header: "웹사이트", width: 22 },
  ];
  const personFields = (p: Record<string, unknown>) =>
    ["name", "company", "department", "title", "mobile", "phone", "fax", "email", "address", "website"].map((k) => s(p[k]));

  const others = all.filter((p) => !p.is_me);
  sheet(
    "사람",
    [
      ...personCols,
      { header: "메모", width: 40 },
      { header: "조직 유형", width: 22 },
      { header: "전문 분야", width: 26 },
      { header: "역할", width: 12 },
      { header: "그룹", width: 20 },
      { header: "즐겨찾기", width: 8 },
      { header: "다음 연락", width: 12 },
      { header: "다음 연락 메모", width: 24 },
      { header: "등록일", width: 12 },
    ],
    others.map((p) => {
      const org = describeOrgType(taxonomy, (p.org_type_id as string | null) ?? null);
      return [
        ...personFields(p),
        s(p.memo),
        org ? [org.group, org.sub].filter(Boolean).join(" > ") : "",
        (expOf.get(p.id) ?? []).join(", "),
        taxonomy.roles.find((r) => r.id === p.role_id)?.name ?? "",
        (groupsOf.get(p.id) ?? []).join(", "),
        p.is_favorite ? "★" : "",
        s(p.follow_up_on),
        s(p.follow_up_note),
        date(p.created_at),
      ];
    }),
  );

  sheet(
    "명함 이력",
    [{ header: "사람", width: 12 }, { header: "받은 날짜", width: 12 }, { header: "현재 명함", width: 9 }, ...personCols.slice(0, 10)],
    ((cards.data ?? []) as Record<string, unknown>[]).map((c) => [
      nameOf.get(c.person_id as string) ?? "",
      s(c.received_on),
      c.is_current ? "현재" : "",
      ...personFields(c),
    ]),
  );

  sheet(
    "만남 기록",
    [
      { header: "날짜", width: 12 },
      { header: "사람", width: 12 },
      { header: "행사", width: 24 },
      { header: "장소", width: 20 },
      { header: "대화 메모", width: 50 },
    ],
    ((meetings.data ?? []) as Record<string, unknown>[]).map((m) => [
      s(m.met_on),
      nameOf.get(m.person_id as string) ?? "",
      s((m.events as { name?: string } | null)?.name),
      s(m.location),
      s(m.notes),
    ]),
  );

  sheet(
    "관계",
    [
      { header: "사람 A", width: 12 },
      { header: "관계 유형", width: 14 },
      { header: "사람 B", width: 12 },
      { header: "방향", width: 8 },
      { header: "메모", width: 36 },
      { header: "기록일", width: 12 },
    ],
    ((relations.data ?? []) as unknown as {
      person_a_id: string;
      person_b_id: string;
      notes: string | null;
      created_at: string;
      relationship_types: { name: string; is_directed: boolean } | null;
    }[]).map((r) => [
      nameOf.get(r.person_a_id) ?? "",
      r.relationship_types?.name ?? "",
      nameOf.get(r.person_b_id) ?? "",
      r.relationship_types?.is_directed ? "A → B" : "",
      s(r.notes),
      date(r.created_at),
    ]),
  );

  const me = all.find((p) => p.is_me);
  sheet("내 명함", personCols, me && me.name !== "나" ? [personFields(me)] : []);

  const buffer = await wb.xlsx.writeBuffer();
  const filename = encodeURIComponent(`명함네트워크_백업_${todayKst()}.xlsx`);
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="backup.xlsx"; filename*=UTF-8''${filename}`,
      "Cache-Control": "no-store",
    },
  });
}
