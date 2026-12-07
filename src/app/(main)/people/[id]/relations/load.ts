import "server-only";

import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { PersonOption, TypeOption } from "./relation-form";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 관계 화면 공용: 이 사람, 고를 수 있는 사람들, 관계 유형
export async function loadRelationContext(personId: string) {
  if (!UUID.test(personId)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: people }, { data: types }] = await Promise.all([
    supabase.from("people").select("id, name, company, title").eq("is_me", false).order("name"),
    supabase.from("relationship_types").select("id, name, is_directed, is_active").order("sort_order").order("name"),
  ]);
  const all = (people ?? []) as PersonOption[];
  const person = all.find((p) => p.id === personId);
  if (!person) notFound();
  return {
    supabase,
    person,
    others: all.filter((p) => p.id !== personId),
    types: (types ?? []) as TypeOption[],
  };
}
