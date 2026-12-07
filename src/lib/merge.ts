// 두 사람 합치기: drop(지울 쪽)의 기록을 모두 keep(남길 쪽)으로 옮기고 drop을 지운다.
// 순서: keep 정보 고치기 → 명함·만남·분야·그룹·관계 옮기기 → 마지막에 drop 삭제
// (중간에 실패해도 기록이 사라지지 않도록, 지우기는 맨 끝에 한다)
import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { CARD_FIELDS, cleanCardInfo, type CardFieldKey } from "@/lib/card";

type Supabase = Awaited<ReturnType<typeof createClient>>;

type MergePerson = Record<CardFieldKey, string | null> & {
  id: string;
  memo: string | null;
  org_type_id: string | null;
  role_id: string | null;
  is_favorite: boolean;
  follow_up_on: string | null;
  follow_up_note: string | null;
  google_resource_name: string | null;
  google_etag: string | null;
};

const COLUMNS = `id, ${CARD_FIELDS.map((f) => f.key).join(", ")}, memo, org_type_id, role_id, is_favorite, follow_up_on, follow_up_note, google_resource_name, google_etag`;

export type MergeChoice = { fields: Partial<Record<CardFieldKey, "keep" | "drop">>; memo: "both" | "keep" | "drop" };

function check(error: { message: string } | null, step: string) {
  if (error) throw new Error(`${step}: ${error.message}`);
}

export async function mergePeople(
  supabase: Supabase,
  keepId: string,
  dropId: string,
  choice: MergeChoice,
): Promise<{ droppedGoogle: string | null }> {
  if (keepId === dropId) throw new Error("같은 사람끼리는 합칠 수 없어요.");
  const { data, error } = await supabase.from("people").select(COLUMNS).in("id", [keepId, dropId]).eq("is_me", false);
  check(error, "사람 읽기");
  const rows = (data ?? []) as unknown as MergePerson[];
  const keep = rows.find((r) => r.id === keepId);
  const drop = rows.find((r) => r.id === dropId);
  if (!keep || !drop) throw new Error("사람을 찾을 수 없어요.");

  // 1) 남길 사람 정보: 항목마다 고른 쪽 값 (고른 값이 비어 있으면 다른 쪽 값)
  const raw = Object.fromEntries(
    CARD_FIELDS.map(({ key }) => {
      const first = choice.fields[key] === "drop" ? drop : keep;
      const second = first === keep ? drop : keep;
      return [key, first[key] || second[key] || ""];
    }),
  );
  const info = cleanCardInfo(raw);
  const memo =
    choice.memo === "keep"
      ? keep.memo
      : choice.memo === "drop"
        ? drop.memo
        : [keep.memo, drop.memo].filter(Boolean).join("\n\n") || null;
  const followUps = [keep.follow_up_on, drop.follow_up_on].filter((d): d is string => Boolean(d)).sort();
  const followUpOn = followUps[0] ?? null;
  const takeGoogle = !keep.google_resource_name && drop.google_resource_name;

  const { error: upError } = await supabase
    .from("people")
    .update({
      ...Object.fromEntries(CARD_FIELDS.map(({ key }) => [key, info[key] || null])),
      memo,
      org_type_id: keep.org_type_id ?? drop.org_type_id,
      role_id: keep.role_id ?? drop.role_id,
      is_favorite: keep.is_favorite || drop.is_favorite,
      follow_up_on: followUpOn,
      follow_up_note: followUpOn === keep.follow_up_on ? keep.follow_up_note : drop.follow_up_note,
      ...(takeGoogle ? { google_resource_name: drop.google_resource_name, google_etag: drop.google_etag } : {}),
    })
    .eq("id", keepId);
  check(upError, "정보 저장");
  if (takeGoogle) {
    // 같은 구글 연락처를 두 사람이 가리키지 않게 drop 쪽 연결은 먼저 끊는다
    await supabase.from("people").update({ google_resource_name: null, google_etag: null }).eq("id", dropId);
  }

  // 2) 명함: 모두 keep으로. keep에 현재 명함이 있으면 drop 명함은 이력으로
  const { data: keepCurrent } = await supabase
    .from("business_cards")
    .select("id")
    .eq("person_id", keepId)
    .eq("is_current", true)
    .maybeSingle();
  if (keepCurrent) {
    const { error: e1 } = await supabase.from("business_cards").update({ is_current: false }).eq("person_id", dropId);
    check(e1, "명함 이력으로");
  }
  const { error: e2 } = await supabase.from("business_cards").update({ person_id: keepId }).eq("person_id", dropId);
  check(e2, "명함 옮기기");

  // 3) 만남: 같은 행사 기록이 이미 있으면 drop 쪽은 버리고, 나머지는 옮긴다
  const [{ data: keepMeet }, { data: dropMeet }] = await Promise.all([
    supabase.from("meetings").select("event_id").eq("person_id", keepId),
    supabase.from("meetings").select("id, event_id").eq("person_id", dropId),
  ]);
  const keepEvents = new Set((keepMeet ?? []).map((m) => m.event_id).filter(Boolean));
  const moveMeet = (dropMeet ?? []).filter((m) => !m.event_id || !keepEvents.has(m.event_id)).map((m) => m.id as string);
  if (moveMeet.length) {
    const { error: e3 } = await supabase.from("meetings").update({ person_id: keepId }).in("id", moveMeet);
    check(e3, "만남 옮기기");
  }

  // 4) 전문 분야·그룹: keep에 없는 것만 더하기 (drop 것은 drop 삭제 때 함께 지워짐)
  for (const [table, col] of [
    ["person_expertise", "expertise_id"],
    ["person_groups", "group_id"],
  ] as const) {
    const [{ data: k }, { data: d }] = await Promise.all([
      supabase.from(table).select(col).eq("person_id", keepId),
      supabase.from(table).select(col).eq("person_id", dropId),
    ]);
    const have = new Set((k ?? []).map((r) => (r as Record<string, string>)[col]));
    const add = (d ?? []).map((r) => (r as Record<string, string>)[col]).filter((v) => !have.has(v));
    if (add.length) {
      const { error: e4 } = await supabase.from(table).insert(add.map((v) => ({ person_id: keepId, [col]: v })));
      check(e4, `${table} 옮기기`);
    }
  }

  // 5) 관계: drop을 keep으로 바꿔 끼우기. 자기 자신과의 관계, 이미 있는 같은 관계는 정리
  const { data: rels, error: relErr } = await supabase
    .from("relationships")
    .select("id, person_a_id, person_b_id, relationship_type_id, status, relationship_types(is_directed)")
    .or(`person_a_id.eq.${dropId},person_b_id.eq.${dropId}`);
  check(relErr, "관계 읽기");
  type Rel = {
    id: string;
    person_a_id: string;
    person_b_id: string;
    relationship_type_id: string | null;
    status: string;
    relationship_types: { is_directed: boolean } | null;
  };
  for (const r of (rels ?? []) as unknown as Rel[]) {
    let a = r.person_a_id === dropId ? keepId : r.person_a_id;
    let b = r.person_b_id === dropId ? keepId : r.person_b_id;
    if (a === b) {
      await supabase.from("relationships").delete().eq("id", r.id);
      continue;
    }
    if (!r.relationship_types?.is_directed && a > b) [a, b] = [b, a]; // 방향 없는 관계는 id 작은 쪽이 a
    let dup = supabase
      .from("relationships")
      .select("id, status")
      .eq("person_a_id", a)
      .eq("person_b_id", b)
      .neq("id", r.id);
    dup = r.relationship_type_id ? dup.eq("relationship_type_id", r.relationship_type_id) : dup.is("relationship_type_id", null);
    const { data: existing } = await dup.maybeSingle<{ id: string; status: string }>();
    if (existing) {
      // 확정된 쪽을 남긴다
      if (r.status === "confirmed" && existing.status !== "confirmed") {
        await supabase.from("relationships").delete().eq("id", existing.id);
      } else {
        await supabase.from("relationships").delete().eq("id", r.id);
        continue;
      }
    }
    const { error: e5 } = await supabase.from("relationships").update({ person_a_id: a, person_b_id: b }).eq("id", r.id);
    check(e5, "관계 옮기기");
  }

  // 6) 마지막으로 drop 삭제 (남은 만남·분야·그룹 줄은 함께 지워짐)
  const { error: delErr } = await supabase.from("people").delete().eq("id", dropId).eq("is_me", false);
  check(delErr, "삭제");

  return { droppedGoogle: takeGoogle ? null : drop.google_resource_name };
}
