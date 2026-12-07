"use server";

import { createClient } from "@/lib/supabase/server";

export type RecentEvent = { name: string; held_on: string | null; location: string | null };

// 행사명 추천용: 최근 행사 목록
export async function listRecentEvents(): Promise<RecentEvent[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];
  const { data } = await supabase
    .from("events")
    .select("name, held_on, location")
    .order("held_on", { ascending: false, nullsFirst: false })
    .limit(50);
  return (data ?? []) as RecentEvent[];
}
