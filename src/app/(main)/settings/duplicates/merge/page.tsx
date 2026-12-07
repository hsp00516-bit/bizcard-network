import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CARD_FIELDS, type CardFieldKey } from "@/lib/card";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/skeleton";
import { MergeForm, PersonPicker, type MergeSide } from "./merge-form";

export const metadata = { title: "사람 합치기 · 명함 네트워크" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function MergePage({ searchParams }: PageProps<"/settings/duplicates/merge">) {
  return (
    <>
      <PageHeader title="사람 합치기" back={{ href: "/settings/duplicates", label: "중복 정리" }} />
      <Suspense fallback={<PageSkeleton />}>
        <Loaded searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Loaded({ searchParams }: { searchParams: PageProps<"/settings/duplicates/merge">["searchParams"] }) {
  const { keep, drop } = await searchParams;
  if (typeof keep !== "string" || !UUID.test(keep)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // 합칠 상대를 아직 안 골랐으면 고르는 화면
  if (typeof drop !== "string" || !UUID.test(drop) || drop === keep) {
    const { data } = await supabase
      .from("people")
      .select("id, name, company, mobile")
      .eq("is_me", false)
      .order("name");
    const all = (data ?? []) as { id: string; name: string; company: string | null; mobile: string | null }[];
    const me = all.find((p) => p.id === keep);
    if (!me) notFound();
    return <PersonPicker keep={me} others={all.filter((p) => p.id !== keep)} />;
  }

  const cols = `id, ${CARD_FIELDS.map((f) => f.key).join(", ")}, memo, created_at`;
  const [{ data: people }, ...counts] = await Promise.all([
    supabase.from("people").select(cols).in("id", [keep, drop]).eq("is_me", false),
    ...[keep, drop].flatMap((id) => [
      supabase.from("business_cards").select("id", { count: "exact", head: true }).eq("person_id", id),
      supabase.from("meetings").select("id", { count: "exact", head: true }).eq("person_id", id),
      supabase
        .from("relationships")
        .select("id", { count: "exact", head: true })
        .eq("status", "confirmed")
        .or(`person_a_id.eq.${id},person_b_id.eq.${id}`),
    ]),
  ]);
  type Row = Record<CardFieldKey, string | null> & { id: string; memo: string | null; created_at: string };
  const rows = (people ?? []) as unknown as Row[];
  const k = rows.find((r) => r.id === keep);
  const d = rows.find((r) => r.id === drop);
  if (!k || !d) notFound();

  const side = (r: Row, i: number): MergeSide => ({
    ...r,
    cards: counts[i * 3].count ?? 0,
    meetings: counts[i * 3 + 1].count ?? 0,
    relations: counts[i * 3 + 2].count ?? 0,
  });
  return <MergeForm keep={side(k, 0)} drop={side(d, 1)} />;
}
