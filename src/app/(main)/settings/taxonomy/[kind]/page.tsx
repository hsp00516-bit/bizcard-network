import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadTaxonomy } from "@/lib/taxonomy";
import { PageHeader } from "@/components/page-header";
import { isTaxonomyKind, TAXONOMY_KINDS } from "../kinds";
import { FlatEditor, OrgEditor } from "./taxonomy-editor";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "분류 관리 · 명함 네트워크" };

export default function TaxonomyPage({ params }: PageProps<"/settings/taxonomy/[kind]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="분류 관리" />
          <PageSkeleton />
        </>
      }
    >
      <TaxonomyContent params={params} />
    </Suspense>
  );
}

async function TaxonomyContent({ params }: { params: PageProps<"/settings/taxonomy/[kind]">["params"] }) {
  const { kind } = await params;
  if (!isTaxonomyKind(kind)) notFound();
  const info = TAXONOMY_KINDS[kind];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let body: React.ReactNode;
  if (kind === "org") {
    const tax = await loadTaxonomy(supabase);
    body = <OrgEditor groups={tax.orgGroups} />;
  } else {
    const { data } = await supabase.from(info.table).select("id, name, is_active").order("sort_order").order("name");
    body = <FlatEditor kind={kind} items={(data ?? []) as { id: string; name: string; is_active: boolean }[]} />;
  }

  return (
    <>
      <PageHeader title={info.title} back={{ href: "/settings", label: "내 명함" }} />
      <div className="flex flex-col gap-4 px-5 py-5">
        <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
          <p>{info.hint}</p>
          <p className="mt-1 text-xs text-gray-500">
            이름을 누르면 고칠 수 있어요. 👁 숨기면 고르는 목록에서만 빠지고, 이미 고른 사람의 분류는 그대로 남아요.
          </p>
        </div>
        {body}
      </div>
    </>
  );
}
