import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadGroups } from "@/lib/groups";
import { PageHeader } from "@/components/page-header";
import { ListSkeleton } from "@/components/skeleton";
import { GroupEditor } from "./group-editor";

export const metadata = { title: "그룹 관리 · 명함 네트워크" };

export default function GroupsPage() {
  return (
    <>
      <PageHeader title="그룹 관리" back={{ href: "/settings", label: "내 명함" }} />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <Loaded />
      </Suspense>
    </>
  );
}

async function Loaded() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [groups, { data: links }] = await Promise.all([
    loadGroups(supabase),
    supabase.from("person_groups").select("group_id"),
  ]);
  const counts: Record<string, number> = {};
  for (const l of links ?? []) counts[l.group_id as string] = (counts[l.group_id as string] ?? 0) + 1;
  return <GroupEditor groups={groups} counts={counts} />;
}
