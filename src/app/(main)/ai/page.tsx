import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronRight, Route, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { QuestionForm } from "./question-form";
import { ConnectSuggestions, type ConnectItem } from "./connect-suggestions";
import { BlockSkeleton } from "@/components/skeleton";

export const metadata = { title: "AI 추천 · 명함 네트워크" };

export default function AiPage() {
  return (
    <>
      <PageHeader title="AI 추천" />
      <div className="flex flex-col gap-4 px-4 py-4">
        <section className="card flex flex-col gap-3 p-4">
          <SectionTitle icon={<Sparkles size={18} />} tone="bg-brand-50 text-brand-600" title="누구를 만나면 좋을까요?">
            하고 싶은 일을 적으면 내가 만난 사람 중에서 순서대로 추천해 줘요.
          </SectionTitle>
          <QuestionForm />
        </section>
        <section className="card flex flex-col gap-3 p-4">
          <SectionTitle icon={<Route size={18} />} tone="bg-emerald-50 text-emerald-600" title="소개 경로 찾기">
            아직 모르는 사람이나 기관을 적으면, 내 네트워크에서 누구를 거쳐 소개받으면 좋을지 찾아 줘요.
          </SectionTitle>
          <QuestionForm mode="path" />
        </section>
        <Suspense fallback={<BlockSkeleton />}>
          <Connections />
        </Suspense>
        <Suspense fallback={<BlockSkeleton />}>
          <History />
        </Suspense>
      </div>
    </>
  );
}

async function Connections() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("relationships")
    .select(
      "id, ai_reason, relationship_types(name), a:people!person_a_id(id, name, company), b:people!person_b_id(id, name, company)",
    )
    .eq("source", "ai")
    .eq("status", "suggested")
    .order("created_at", { ascending: false });
  if (error) console.error("[연결 추천 목록]", error);

  type Row = {
    id: string;
    ai_reason: string | null;
    relationship_types: { name: string } | null;
    a: ConnectItem["a"] | null;
    b: ConnectItem["b"] | null;
  };
  const items: ConnectItem[] = ((data ?? []) as unknown as Row[])
    .filter((r) => r.a && r.b)
    .map((r) => ({ id: r.id, type: r.relationship_types?.name ?? null, reason: r.ai_reason, a: r.a!, b: r.b! }));

  return <ConnectSuggestions items={items} />;
}

async function History() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("ai_queries")
    .select("id, kind, question, created_at, answer")
    .in("kind", ["question", "path"])
    .order("created_at", { ascending: false })
    .limit(30);
  const rows = (data ?? []) as {
    id: string;
    kind: string;
    question: string;
    created_at: string;
    answer: { picks?: unknown[]; routes?: unknown[] };
  }[];
  if (rows.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-sm font-semibold text-gray-500">지난 질문</h2>
      <ul className="divide-y divide-gray-100 rounded-xl bg-white shadow-card">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/ai/q/${r.id}`} className="flex items-center gap-2 px-4 py-3 active:bg-gray-50">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5">
                  {r.kind === "path" && (
                    <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-medium text-emerald-700">
                      경로
                    </span>
                  )}
                  <span className="truncate text-sm font-medium">{r.question}</span>
                </p>
                <p className="text-xs text-gray-400">
                  {new Date(r.created_at).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })} ·{" "}
                  {r.kind === "path"
                    ? `경로 ${r.answer?.routes?.length ?? 0}개`
                    : `추천 ${r.answer?.picks?.length ?? 0}명`}
                </p>
              </div>
              <ChevronRight size={18} className="shrink-0 text-gray-300" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SectionTitle({ icon, tone, title, children }: { icon: ReactNode; tone: string; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <h2 className="font-bold">{title}</h2>
        <p className="mt-0.5 text-sm text-gray-500">{children}</p>
      </div>
    </div>
  );
}
