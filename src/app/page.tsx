import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "./login/actions";

// 0단계 확인용 임시 첫 화면.
// 1단계에서 하단 탭 + 사람 목록 화면으로 바꾼다.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 py-8">
      <h1 className="mb-6 text-2xl font-bold">명함 네트워크</h1>
      <Suspense fallback={<p className="text-gray-500">불러오는 중…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

type OrgType = {
  id: string;
  parent_id: string | null;
  name: string;
  color: string | null;
  sort_order: number;
};

async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("org_types")
    .select("id, parent_id, name, color, sort_order")
    .order("sort_order");

  const orgTypes = (data ?? []) as OrgType[];
  const parents = orgTypes.filter((o) => !o.parent_id);
  const childrenOf = (id: string) => orgTypes.filter((o) => o.parent_id === id);

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl bg-blue-50 px-5 py-4">
        <p className="font-semibold text-blue-900">환영합니다!</p>
        <p className="text-sm text-blue-800">{user.email} 계정으로 로그인했어요.</p>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">조직 유형 ({parents.length}개)</h2>
        <p className="mb-3 text-sm text-gray-500">
          DB에서 불러온 목록입니다. 보이면 연결이 정상이에요.
        </p>

        {error ? (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            불러오기 실패: {error.message}
          </p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {parents.map((p) => (
              <li key={p.id} className="flex items-start gap-3 px-4 py-3">
                <span
                  className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: p.color ?? "#9CA3AF" }}
                />
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-gray-500">
                    {childrenOf(p.id)
                      .map((c) => c.name)
                      .join(", ")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form action={logout}>
        <button
          type="submit"
          className="h-12 w-full rounded-xl border border-gray-300 text-base font-medium text-gray-700 active:bg-gray-50"
        >
          로그아웃
        </button>
      </form>
    </div>
  );
}
