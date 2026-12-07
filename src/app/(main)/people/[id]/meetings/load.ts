import "server-only";

import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { EventOption } from "./meeting-form";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 만남 기록 화면 공용: 사람 이름 + 행사 이름 추천 목록
export async function loadMeetingContext(personId: string) {
  if (!UUID.test(personId)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: person }, { data: events }] = await Promise.all([
    supabase
      .from("people")
      .select("id, name")
      .eq("id", personId)
      .eq("is_me", false)
      .maybeSingle<{ id: string; name: string }>(),
    supabase
      .from("events")
      .select("name, held_on, location")
      .order("held_on", { ascending: false, nullsFirst: false })
      .limit(100),
  ]);
  if (!person) notFound();
  return { supabase, person, events: (events ?? []) as EventOption[] };
}
