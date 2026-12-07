import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  CALLBACK_PATH,
  emailFromIdToken,
  encryptToken,
  exchangeCode,
  googleConfig,
  STATE_COOKIE,
} from "@/lib/google/oauth";

// 구글 동의 화면에서 돌아오는 곳: 받은 코드를 갱신 토큰으로 바꿔 암호화해서 저장
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = url.origin;
  const back = (result: string) => {
    const res = NextResponse.redirect(`${origin}/settings?google=${result}`);
    res.cookies.delete(STATE_COOKIE);
    return res;
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  if (url.searchParams.get("error")) return back("denied"); // 내가 "취소"를 누른 경우
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || state !== request.cookies.get(STATE_COOKIE)?.value) return back("error");

  const cfg = googleConfig();
  if (!cfg) return back("nokey");

  try {
    const tokens = await exchangeCode(code, origin + CALLBACK_PATH, cfg);
    if (!tokens.refresh_token) return back("norefresh");
    const { error } = await supabase.from("google_connections").upsert({
      user_id: user.id,
      google_email: emailFromIdToken(tokens.id_token),
      refresh_token_enc: encryptToken(tokens.refresh_token, cfg.key),
    });
    if (error) throw error;
  } catch (e) {
    console.error("[구글 연결 실패]", e);
    return back("error");
  }
  return back("ok");
}
