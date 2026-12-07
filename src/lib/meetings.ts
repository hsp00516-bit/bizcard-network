import "server-only";

import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 행사 이름 + 날짜가 같은 행사가 이미 있으면 그걸 쓰고, 없으면 새로 만든다.
 * (같은 행사에서 만난 사람끼리 3단계에서 "함께 만남"으로 묶기 위해)
 */
export async function findOrCreateEvent(
  supabase: Supabase,
  name: string,
  heldOn: string,
  location: string | null,
): Promise<string> {
  const { data: found } = await supabase
    .from("events")
    .select("id")
    .eq("name", name)
    .eq("held_on", heldOn)
    .limit(1)
    .maybeSingle<{ id: string }>();
  if (found) return found.id;

  const { data, error } = await supabase
    .from("events")
    .insert({ name, held_on: heldOn, location })
    .select("id")
    .single<{ id: string }>();
  if (error || !data) throw error ?? new Error("행사를 만들지 못했어요.");
  return data.id;
}

// 만남 기록이 하나도 안 남은 행사는 지운다 (행사 이름 추천 목록이 지저분해지지 않게)
export async function removeEventIfUnused(supabase: Supabase, eventId: string | null) {
  if (!eventId) return;
  const { count } = await supabase
    .from("meetings")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId);
  if (count === 0) await supabase.from("events").delete().eq("id", eventId);
}
