// 그룹 (내가 이름 붙이는 묶음). 서버·브라우저 공용.
import type { createClient } from "@/lib/supabase/server";

export type Group = { id: string; name: string; color: string | null };

export const GROUP_COLORS = ["#2D5BFF", "#7C3AED", "#16A34A", "#EA580C", "#DC2626", "#0891B2", "#CA8A04", "#DB2777", "#6B7280"];

export async function loadGroups(supabase: Awaited<ReturnType<typeof createClient>>): Promise<Group[]> {
  const { data, error } = await supabase
    .from("groups")
    .select("id, name, color")
    .order("sort_order")
    .order("name");
  if (error) console.error("[그룹 불러오기 실패]", error);
  return (data ?? []) as Group[];
}
