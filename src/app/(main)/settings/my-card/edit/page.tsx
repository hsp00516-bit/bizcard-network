import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CardFieldKey } from "@/lib/card";
import { PageHeader } from "@/components/page-header";
import { PageSkeleton } from "@/components/skeleton";
import { MyCardForm } from "./my-card-form";

export const metadata = { title: "내 정보 고치기 · 명함 네트워크" };

export default function EditMyCardPage() {
  return (
    <>
      <PageHeader title="내 정보 고치기" back={{ href: "/settings", label: "내 명함" }} />
      <Suspense fallback={<PageSkeleton />}>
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

  const { data: me } = await supabase
    .from("people")
    .select("name, company, department, title, mobile, phone, fax, email, address, website")
    .eq("is_me", true)
    .maybeSingle<Record<CardFieldKey, string | null>>();
  if (!me) redirect("/settings/my-card/new");
  // 처음 만들어 둔 "나" 이름은 비워서 보여 준다
  return <MyCardForm me={{ ...me, name: me.name === "나" ? "" : me.name }} />;
}
