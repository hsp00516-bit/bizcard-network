import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { RelationForm } from "../../relation-form";
import { loadRelationContext, UUID } from "../../load";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "관계 수정 · 명함 네트워크" };

type Params = PageProps<"/people/[id]/relations/[relId]/edit">["params"];

export default function EditRelationPage({ params }: PageProps<"/people/[id]/relations/[relId]/edit">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="관계 수정" />
          <PageSkeleton />
        </>
      }
    >
      <EditRelationContent params={params} />
    </Suspense>
  );
}

async function EditRelationContent({ params }: { params: Params }) {
  const { id, relId } = await params;
  if (!UUID.test(relId)) notFound();
  const { supabase, person, others, types } = await loadRelationContext(id);

  const { data: rel } = await supabase
    .from("relationships")
    .select("id, person_a_id, person_b_id, relationship_type_id, notes")
    .eq("id", relId)
    .or(`person_a_id.eq.${id},person_b_id.eq.${id}`)
    .maybeSingle<{
      id: string;
      person_a_id: string;
      person_b_id: string;
      relationship_type_id: string | null;
      notes: string | null;
    }>();
  if (!rel) notFound();
  const otherId = rel.person_a_id === id ? rel.person_b_id : rel.person_a_id;
  const other = others.find((p) => p.id === otherId);
  if (!other) notFound();

  return (
    <>
      <PageHeader title="관계 수정" back={{ href: `/people/${id}?tab=relations`, label: "사람 상세" }} />
      <RelationForm
        person={person}
        people={others}
        types={types}
        relation={{
          id: rel.id,
          other,
          type_id: rel.relationship_type_id,
          forward: rel.person_a_id === id,
          notes: rel.notes ?? "",
        }}
      />
    </>
  );
}
