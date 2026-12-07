import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildAuthUrl, CALLBACK_PATH, googleConfig, STATE_COOKIE } from "@/lib/google/oauth";

// 설정 → "구글 주소록 연결" → 구글 동의 화면으로 보낸다
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const origin = new URL(request.url).origin;
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const cfg = googleConfig();
  if (!cfg) return NextResponse.redirect(`${origin}/settings?google=nokey`);

  // 다른 사이트가 끼어들지 못하게 무작위 확인값을 쿠키에 두고, 돌아올 때 비교한다
  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(buildAuthUrl(cfg.clientId, origin + CALLBACK_PATH, state));
  res.cookies.set(STATE_COOKIE, state, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
