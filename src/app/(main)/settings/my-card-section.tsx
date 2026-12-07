import Link from "next/link";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Camera, Globe, IdCard, Mail, Pencil, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { CardHero } from "@/components/card-hero";
import { MyCardShare } from "./my-card-share";
import { PublicCardControls } from "./public-card-controls";
import { isShareKey } from "@/lib/share-fields";

const BUCKET = "card-images";
const SIGNED_URL_SECONDS = 60 * 60;

type Me = {
  id: string;
  name: string;
  company: string | null;
  department: string | null;
  title: string | null;
  mobile: string | null;
  phone: string | null;
  fax: string | null;
  email: string | null;
  address: string | null;
  website: string | null;
};
type Card = { id: string; front_image_path: string | null; back_image_path: string | null };

// 내 명함 탭 맨 위: 내 명함 사진과 정보 (없으면 등록 안내)
export async function MyCardSection() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("people")
    .select("id, name, company, department, title, mobile, phone, fax, email, address, website")
    .eq("is_me", true)
    .maybeSingle<Me>();
  const { data: card } = me
    ? await supabase
        .from("business_cards")
        .select("id, front_image_path, back_image_path")
        .eq("person_id", me.id)
        .eq("is_current", true)
        .maybeSingle<Card>()
    : { data: null };

  // 아직 등록 전: 처음 만들어 둔 "나" 행만 있음
  if (!me || (!card && me.name === "나")) {
    return (
      <section className="card flex flex-col items-center gap-3 px-5 py-7 text-center">
        <div className="flex h-16 w-24 items-center justify-center rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/40 text-brand-300">
          <IdCard size={30} strokeWidth={1.5} />
        </div>
        <div>
          <p className="font-bold">내 명함을 등록해 보세요</p>
          <p className="mt-1 text-sm text-gray-500">등록해 두면 만난 사람에게 QR로 바로 전달할 수 있어요</p>
        </div>
        <Link
          href="/settings/my-card/new"
          className="mt-1 flex h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white active:bg-brand-700"
        >
          <Camera size={17} /> 내 명함 찍어서 등록
        </Link>
      </section>
    );
  }

  const sides = [
    { label: "앞면", side: "front" as const, path: card?.front_image_path ?? null },
    { label: "뒷면", side: "back" as const, path: card?.back_image_path ?? null },
  ].filter((p): p is { label: string; side: "front" | "back"; path: string } => Boolean(p.path));
  let photos: { label: string; side: "front" | "back"; url: string }[] = [];
  if (sides.length > 0) {
    const { data: signed } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(sides.map((s) => s.path), SIGNED_URL_SECONDS);
    const urlOf = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
    photos = sides
      .filter((s) => urlOf.has(s.path))
      .map((s) => ({ label: s.label, side: s.side, url: urlOf.get(s.path)! }));
  }

  return (
    <section className="flex flex-col gap-3">
      <CardHero photos={photos} cardId={card?.id} />
      <div className="card p-4">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-xl font-bold">{me.name}</span>
          {me.title && <span className="text-sm text-gray-500">{me.title}</span>}
        </p>
        <p className="mt-0.5 font-medium text-gray-800">{me.company || "소속 정보 없음"}</p>
        {me.department && <p className="text-sm text-gray-500">{me.department}</p>}
        <div className="mt-3 flex flex-col gap-1 border-t border-gray-100 pt-3 text-sm text-gray-600">
          <p className="flex items-center gap-2">
            <Phone size={14} className="text-gray-400" /> {me.mobile || <span className="text-gray-300">휴대폰 없음</span>}
          </p>
          <p className="flex items-center gap-2 break-all">
            <Mail size={14} className="shrink-0 text-gray-400" /> {me.email || <span className="text-gray-300">이메일 없음</span>}
          </p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link
            href="/settings/my-card/edit"
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50"
          >
            <Pencil size={15} /> 정보 고치기
          </Link>
          <Link
            href="/settings/my-card/new"
            className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-gray-300 bg-white text-sm font-medium text-gray-700 active:bg-gray-50"
          >
            <Camera size={15} /> 새 명함으로 바꾸기
          </Link>
        </div>
      </div>
      <div className="card p-4">
        <MyCardShare me={me} />
      </div>
      <PublicCardBox />
    </section>
  );
}

// 공개 명함 링크 (로그인 없이 내 명함 1장만 볼 수 있는 주소)
async function PublicCardBox() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("public_cards")
    .select("slug, enabled, data, updated_at")
    .maybeSingle<{ slug: string; enabled: boolean; data: Record<string, unknown>; updated_at: string }>();

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const link = data?.enabled && host ? `${proto}://${host}/c/${data.slug}` : null;
  // 지금 공개 중인 항목: 값이 들어 있는 칸 (회사·부서는 company로)
  const chosen = data
    ? Object.entries(data.data)
        .filter(([, v]) => v)
        .map(([k]) => (k === "department" ? "company" : k))
        .filter(isShareKey)
    : null;

  return (
    <div className="card p-4">
      <h3 className="mb-3 flex items-center gap-2 font-bold">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
          <Globe size={16} />
        </span>
        공개 명함 링크
        {link && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">공개 중</span>}
      </h3>
      {error ? (
        <p className="text-sm text-amber-700">
          DB 추가가 필요해요. Supabase에서 공개 명함 SQL(20261208000000_public_card.sql)을 실행해 주세요.
        </p>
      ) : (
        <PublicCardControls link={link} chosen={data?.enabled ? chosen : null} updatedAt={data?.enabled ? data.updated_at : null} />
      )}
    </div>
  );
}
