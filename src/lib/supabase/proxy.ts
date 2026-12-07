import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// 로그인 없이 들어갈 수 있는 주소
const PUBLIC_PATHS = ["/login"];
// 로그인 여부와 상관없이 여는 주소: 공개 명함 링크 (보안 규칙 예외, 내 명함 1장만)
// + 매일 아침 알림 예약 작업 (로그인 대신 CRON_SECRET으로 직접 확인)
const OPEN_PATHS = ["/c/", "/api/cron/"];

// 모든 요청 앞에서 실행되는 문지기:
// 1) 로그인 상태를 갱신해서 계속 유지시키고
// 2) 로그인 안 했으면 /login 으로, 이미 로그인했는데 /login 이면 첫 화면으로 보낸다.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            response.headers.set(key, value),
          );
        },
      },
    },
  );

  // 이 호출이 로그인 토큰을 확인·갱신한다. 지우지 말 것.
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims);

  const path = request.nextUrl.pathname;
  if (OPEN_PATHS.some((p) => path.startsWith(p))) return response;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  if (!isLoggedIn && !isPublic) {
    return redirectKeepingCookies(request, response, "/login");
  }
  if (isLoggedIn && isPublic) {
    return redirectKeepingCookies(request, response, "/people");
  }
  return response;
}

function redirectKeepingCookies(
  request: NextRequest,
  from: NextResponse,
  to: string,
) {
  const url = request.nextUrl.clone();
  url.pathname = to;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}
