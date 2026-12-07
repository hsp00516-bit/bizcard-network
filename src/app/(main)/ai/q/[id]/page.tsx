import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronRight, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { describeOrgType, loadTaxonomy } from "@/lib/taxonomy";
import type { QuestionAnswer } from "@/lib/recommend";
import { PageHeader } from "@/components/page-header";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteQuery } from "../../actions";

export const metadata = { title: "AI 추천 결과 · 명함 네트워크" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function AnswerPage({ params }: PageProps<"/ai/q/[id]">) {
  return (
    <>
      <PageHeader title="AI 추천 결과" back={{ href: "/ai", label: "AI 추천" }} />
      <Suspense fallback={<p className="px-5 py-8 text-gray-500">불러오는 중…</p>}>
        <Answer params={params} />
      </Suspense>
    </>
  );
}

async function Answer({ params }: { params: PageProps<"/ai/q/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: row } = await supabase
    .from("ai_queries")
    .select("id, question, answer, created_at")
    .eq("id", id)
    .eq("kind", "question")
    .maybeSingle();
  if (!row) notFound();
  const answer = row.answer as QuestionAnswer;
  const picks = answer.picks ?? [];

  const [{ data: people }, tax] = await Promise.all([
    picks.length
      ? supabase
          .from("people")
          .select("id, name, company, title, org_type_id")
          .in(
            "id",
            picks.map((p) => p.person_id),
          )
      : Promise.resolve({ data: [] }),
    loadTaxonomy(supabase),
  ]);
  type P = { id: string; name: string; company: string | null; title: string | null; org_type_id: string | null };
  const byId = new Map(((people ?? []) as P[]).map((p) => [p.id, p]));

  return (
    <div className="flex flex-col gap-6 px-5 py-5">
      <section className="rounded-2xl bg-gray-50 px-4 py-3">
        <p className="text-xs text-gray-400">
          {new Date(row.created_at as string).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}에 물어본 질문
        </p>
        <p className="mt-1 font-medium">{row.question as string}</p>
      </section>

      {answer.summary && (
        <section className="flex flex-col gap-1">
          <h2 className="font-semibold">AI 조언</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">{answer.summary}</p>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">만나면 좋을 사람 (순서대로)</h2>
        {picks.length === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 px-4 py-4 text-sm text-gray-500">
            지금 내 네트워크에서는 딱 맞는 사람을 찾지 못했어요. 분류·메모·만남 기록을 더 채우면 추천이 좋아져요.
          </p>
        ) : (
          <ol className="flex flex-col gap-2">
            {picks.map((pick, i) => {
              const p = byId.get(pick.person_id);
              const org = p ? describeOrgType(tax, p.org_type_id) : null;
              const body = (
                <>
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-900 text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5">
                      {org && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: org.color }} />}
                      <span className="font-semibold">{p ? p.name : "지운 사람"}</span>
                    </p>
                    {p && (
                      <p className="truncate text-sm text-gray-500">
                        {[p.company, p.title].filter(Boolean).join(" · ") || "소속 정보 없음"}
                      </p>
                    )}
                    <p className="mt-1.5 text-sm leading-relaxed text-gray-700">{pick.reason}</p>
                  </div>
                  {p && <ChevronRight size={18} className="mt-1 shrink-0 text-gray-300" />}
                </>
              );
              return (
                <li key={pick.person_id}>
                  {p ? (
                    <Link
                      href={`/people/${p.id}`}
                      className="flex gap-3 rounded-2xl border border-gray-200 px-4 py-3 active:bg-gray-50"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="flex gap-3 rounded-2xl border border-gray-200 px-4 py-3 opacity-60">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <p className="text-xs text-gray-400">
        {answer.people_count}명 중에서 골랐어요 · {answer.model}
        {answer.usage && ` · 토큰 ${(answer.usage.input + answer.usage.output + answer.usage.thinking).toLocaleString()}`}
      </p>

      <section className="border-t border-gray-100 pt-5">
        <ConfirmButton
          title="이 질문을 지울까요?"
          message="질문과 AI 답이 지워져요. 사람 정보는 그대로예요."
          action={deleteQuery.bind(null, row.id as string)}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 text-sm font-medium text-red-600 active:bg-red-50"
        >
          <Trash2 size={16} /> 이 질문 지우기
        </ConfirmButton>
      </section>
    </div>
  );
}
