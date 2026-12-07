import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { RelationForm } from "../relation-form";
import { loadRelationContext } from "../load";

export const metadata = { title: "관계 추가 · 명함 네트워크" };

export default function NewRelationPage({ params }: PageProps<"/people/[id]/relations/new">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="관계 추가" />
          <p className="px-5 py-8 text-gray-500">불러오는 중…</p>
        </>
      }
    >
      <NewRelationContent params={params} />
    </Suspense>
  );
}

async function NewRelationContent({ params }: { params: PageProps<"/people/[id]/relations/new">["params"] }) {
  const { id } = await params;
  const { person, others, types } = await loadRelationContext(id);
  return (
    <>
      <PageHeader title="관계 추가" back={{ href: `/people/${id}`, label: "사람 상세" }} />
      <RelationForm person={person} people={others} types={types} relation={null} />
    </>
  );
}
