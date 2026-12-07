import { redirect } from "next/navigation";
import { CheckCircle2, ContactRound, Unplug } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { googleConfig } from "@/lib/google/oauth";
import { ConfirmButton } from "@/components/confirm-button";
import { disconnectGoogle } from "./google-actions";
import { GoogleSyncButton } from "./google-sync-button";

const MESSAGES: Record<string, { text: string; error?: boolean }> = {
  ok: { text: "구글 주소록이 연결됐어요." },
  denied: { text: "구글 화면에서 취소했어요. 다시 연결하려면 아래 버튼을 눌러 주세요.", error: true },
  nokey: { text: "구글 키가 아직 설정되지 않았어요 (.env.local / Vercel 환경변수).", error: true },
  norefresh: { text: "구글이 권한을 다 주지 않았어요. 다시 연결해 주세요.", error: true },
  error: { text: "연결하지 못했어요. 잠시 후 다시 시도해 주세요.", error: true },
};

export async function GoogleSection({ status }: { status: Promise<string | undefined> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [msgKey, { data: conn, error }, { count }] = await Promise.all([
    status,
    supabase.from("google_connections").select("google_email, last_synced_at").maybeSingle(),
    supabase.from("people").select("id", { count: "exact", head: true }).eq("is_me", false),
  ]);
  const message = msgKey ? MESSAGES[msgKey] : null;
  const hasKeys = googleConfig() !== null;

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 px-4 py-4">
      {message && (
        <p className={`rounded-lg px-3 py-2 text-sm ${message.error ? "bg-red-50 text-red-700" : "bg-green-50 text-green-700"}`}>
          {message.text}
        </p>
      )}

      {error ? (
        <p className="text-sm text-red-600">
          DB 준비가 아직 안 됐어요. Supabase에서 구글 주소록용 SQL을 먼저 실행해 주세요.
        </p>
      ) : conn ? (
        <>
          <p className="flex items-center gap-2 text-sm">
            <CheckCircle2 size={18} className="shrink-0 text-green-600" />
            <span className="min-w-0">
              <b className="break-all">{conn.google_email ?? "구글 계정"}</b>에 연결됨
            </span>
          </p>
          <p className="text-xs text-gray-500">
            {conn.last_synced_at
              ? `마지막 동기화: ${new Date(conn.last_synced_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}`
              : "아직 동기화하지 않았어요."}
          </p>
          <GoogleSyncButton count={count ?? 0} />
          <p className="text-xs text-gray-500">
            구글에 같은 휴대폰·이메일 연락처가 있으면 새로 만들지 않고 그 연락처를 앱 내용으로 고쳐요. 모두 &lsquo;명함 네트워크&rsquo; 라벨이 붙어요.
          </p>
          <ConfirmButton
            title="구글 주소록 연결을 끊을까요?"
            message="앱이 더 이상 구글 주소록을 바꾸지 않아요. 이미 구글에 저장된 연락처는 그대로 남아요."
            confirmLabel="연결 끊기"
            action={disconnectGoogle}
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-300 text-sm text-gray-600 active:bg-gray-50"
          >
            <Unplug size={16} /> 연결 끊기
          </ConfirmButton>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-600">
            연결하면 앱에서 저장·수정한 명함이 구글 주소록(휴대폰 연락처)에 자동으로 들어가요. 메모·사진은 보내지 않아요.
          </p>
          {hasKeys ? (
            // 구글 화면으로 이동해야 하므로 일반 링크 (앱 안 이동 아님)
            <a
              href="/api/google/connect"
              className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-blue-600 text-sm font-semibold text-white active:bg-blue-700"
            >
              <ContactRound size={17} /> 구글 주소록 연결
            </a>
          ) : (
            <p className="text-sm text-amber-700">구글 키를 설정하면 연결 버튼이 나타나요.</p>
          )}
        </>
      )}
    </div>
  );
}
