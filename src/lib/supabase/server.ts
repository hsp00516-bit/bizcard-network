import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";

// 서버(화면 만들기, 서버 액션)에서 쓰는 Supabase 연결.
// 로그인 정보는 쿠키에서 읽는다.
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase는 로그인 확인 중 현재 시각을 읽는다.
  // Next.js 16에 "여기부터는 요청마다 새로 처리"라고 알려 주는 표시.
  await io();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // 화면을 그리는 중에는 쿠키를 쓸 수 없다.
            // 로그인 유지(토큰 갱신)는 proxy가 대신 처리하므로 무시해도 된다.
          }
        },
      },
    },
  );
}
