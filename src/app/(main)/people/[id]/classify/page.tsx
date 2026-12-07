import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadTaxonomy } from "@/lib/taxonomy";
import { PageHeader } from "@/components/page-header";
import { ClassifyForm } from "./classify-form";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "분류 · 명함 네트워크" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ClassifyPage({ params }: PageProps<"/people/[id]/classify">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="분류" />
          <PageSkeleton />
        </>
      }
    >
      <ClassifyContent params={params} />
    </Suspense>
  );
}

async function ClassifyContent({ params }: { params: PageProps<"/people/[id]/classify">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: person }, { data: chosen }, taxonomy] = await Promise.all([
    supabase
      .from("people")
      .select("id, name, company, title, org_type_id, role_id")
      .eq("id", id)
      .eq("is_me", false)
      .maybeSingle<{
        id: string;
        name: string;
        company: string | null;
        title: string | null;
        org_type_id: string | null;
        role_id: string | null;
      }>(),
    supabase.from("person_expertise").select("expertise_id").eq("person_id", id),
    loadTaxonomy(supabase),
  ]);
  if (!person) notFound();

  return (
    <>
      <PageHeader title="분류" back={{ href: `/people/${id}`, label: "사람 상세" }} />
      <ClassifyForm
        person={person}
        expertiseIds={(chosen ?? []).map((r) => r.expertise_id as string)}
        taxonomy={taxonomy}
      />
    </>
  );
}
