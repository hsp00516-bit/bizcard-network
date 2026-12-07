import { createClient } from "@supabase/supabase-js";
import type { VcardPerson } from "@/lib/vcard";

// 로그인 없는 손님용 연결 (공개 명함 페이지 전용).
// RLS 때문에 표는 아무것도 못 읽고, get_public_card 함수로 "정확한 링크의 켜진 명함 1장"만 받을 수 있다.
function anonClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type PublicCard = { person: VcardPerson; front: string | null; back: string | null };

const SLUG = /^[A-Za-z0-9_-]{20,64}$/;

export async function loadPublicCard(slug: string): Promise<PublicCard | null> {
  if (!SLUG.test(slug)) return null;
  const { data, error } = await anonClient().rpc("get_public_card", { p_slug: slug });
  if (error) {
    console.error("[공개 명함 불러오기 실패]", error.message);
    return null;
  }
  const row = (data as { data: Partial<VcardPerson>; front_image: string | null; back_image: string | null }[] | null)?.[0];
  if (!row?.data?.name) return null;

  const base = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/public-cards/`;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const d = row.data;
  return {
    person: {
      name: String(d.name),
      company: str(d.company),
      department: str(d.department),
      title: str(d.title),
      mobile: str(d.mobile),
      phone: str(d.phone),
      fax: str(d.fax),
      email: str(d.email),
      address: str(d.address),
      website: str(d.website),
    },
    front: row.front_image ? base + row.front_image : null,
    back: row.back_image ? base + row.back_image : null,
  };
}
