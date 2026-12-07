import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { EditForm, type EditablePerson } from "./edit-form";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "사람 정보 수정 · 명함 네트워크" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditPersonPage({ params }: PageProps<"/people/[id]/edit">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="사람 정보 수정" />
          <PageSkeleton />
        </>
      }
    >
      <EditPersonContent params={params} />
    </Suspense>
  );
}

async function EditPersonContent({ params }: { params: PageProps<"/people/[id]/edit">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: person }, { count }] = await Promise.all([
    supabase
      .from("people")
      .select("id, name, company, department, title, mobile, phone, fax, email, address, website, memo")
      .eq("id", id)
      .eq("is_me", false)
      .maybeSingle<EditablePerson>(),
    supabase.from("business_cards").select("id", { count: "exact", head: true }).eq("person_id", id),
  ]);
  if (!person) notFound();

  return (
    <>
      <PageHeader title="사람 정보 수정" back={{ href: `/people/${id}`, label: "사람 상세" }} />
      <EditForm person={person} cardCount={count ?? 0} />
    </>
  );
}
