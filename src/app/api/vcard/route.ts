import { createClient } from "@/lib/supabase/server";
import { buildSearchFilter } from "@/lib/people-search";
import { toVcardFile, type VcardPerson } from "@/lib/vcard";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS = "name, company, department, title, mobile, phone, fax, email, address, website";

/**
 * 연락처 파일(.vcf) 내려받기 (로그인한 나만)
 *   /api/vcard?id=사람id → 한 사람
 *   /api/vcard?q=검색어  → 검색 결과
 *   /api/vcard           → 전체
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("로그인이 필요해요.", { status: 401 });

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  const q = (url.searchParams.get("q") ?? "").trim();

  let req = supabase.from("people").select(FIELDS).eq("is_me", false).order("name");
  if (id) {
    if (!UUID.test(id)) return new Response("잘못된 요청이에요.", { status: 400 });
    req = req.eq("id", id);
  } else if (q) {
    req = req.or(buildSearchFilter(q));
  }

  const { data, error } = await req;
  if (error) {
    console.error("[vCard 내보내기 실패]", error);
    return new Response("내보내지 못했어요.", { status: 500 });
  }
  const people = (data ?? []) as VcardPerson[];
  if (people.length === 0) return new Response("내보낼 사람이 없어요.", { status: 404 });

  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }); // 2026-12-07
  const filename = id ? `${people[0].name}.vcf` : q ? `명함_검색_${q}_${today}.vcf` : `명함_전체_${today}.vcf`;
  const safeName = filename.replace(/[\\/:*?"<>|]/g, "_");

  return new Response(toVcardFile(people), {
    headers: {
      "content-type": "text/vcard; charset=utf-8",
      "content-disposition": `attachment; filename="contact.vcf"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
      "cache-control": "private, no-store",
    },
  });
}
