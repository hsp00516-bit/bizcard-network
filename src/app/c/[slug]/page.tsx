import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Building2, Globe, Mail, MapPin, Phone, Printer, Smartphone, UserPlus } from "lucide-react";
import { loadPublicCard } from "@/lib/supabase/anon";
import { CardHero } from "@/components/card-hero";
import { Skeleton } from "@/components/skeleton";

// 공개 명함 페이지: 링크를 받은 사람이 로그인 없이 보는 화면 (검색엔진에는 안 나오게)
export const metadata = {
  title: "명함",
  robots: { index: false, follow: false },
};

export default function PublicCardPage({ params }: PageProps<"/c/[slug]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-4 pb-10 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="aspect-[1.75] w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        }
      >
        <Card params={params} />
      </Suspense>
    </main>
  );
}

async function Card({ params }: { params: PageProps<"/c/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  if (!card) notFound();
  const p = card.person;

  const photos = [
    card.front && { label: "앞면", side: "front" as const, url: card.front },
    card.back && { label: "뒷면", side: "back" as const, url: card.back },
  ].filter((x): x is { label: string; side: "front" | "back"; url: string } => Boolean(x));

  const website = p.website ? (/^https?:\/\//i.test(p.website) ? p.website : `https://${p.website}`) : null;
  const rows = [
    p.mobile && { icon: <Smartphone size={18} />, label: "휴대폰", value: p.mobile, href: `tel:${p.mobile}` },
    p.phone && { icon: <Phone size={18} />, label: "전화", value: p.phone, href: `tel:${p.phone}` },
    p.email && { icon: <Mail size={18} />, label: "이메일", value: p.email, href: `mailto:${p.email}` },
    p.fax && { icon: <Printer size={18} />, label: "팩스", value: p.fax },
    p.address && { icon: <MapPin size={18} />, label: "주소", value: p.address },
    website && { icon: <Globe size={18} />, label: "웹사이트", value: p.website!, href: website },
  ].filter(Boolean) as { icon: React.ReactNode; label: string; value: string; href?: string }[];

  return (
    <>
      {photos.length > 0 && <CardHero photos={photos} />}

      <section className="card p-5">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="text-2xl font-bold">{p.name}</span>
          {p.title && <span className="text-gray-500">{p.title}</span>}
        </p>
        {(p.company || p.department) && (
          <p className="mt-1 flex items-start gap-1.5 text-gray-700">
            <Building2 size={16} className="mt-1 shrink-0 text-gray-400" />
            <span>
              {p.company}
              {p.department && <span className="text-gray-500"> · {p.department}</span>}
            </span>
          </p>
        )}

        <a
          href={`/c/${slug}/vcard`}
          className="mt-5 flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-semibold text-white active:bg-brand-700"
        >
          <UserPlus size={19} /> 연락처에 저장
        </a>
      </section>

      {rows.length > 0 && (
        <ul className="card divide-y divide-gray-100">
          {rows.map((r) => (
            <li key={r.label}>
              {r.href ? (
                <a
                  href={r.href}
                  {...(r.label === "웹사이트" ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex items-center gap-3 px-4 py-3.5 active:bg-gray-50"
                >
                  <span className="text-brand-600">{r.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-gray-400">{r.label}</span>
                    <span className="block break-all text-brand-700">{r.value}</span>
                  </span>
                </a>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3.5">
                  <span className="text-gray-400">{r.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-gray-400">{r.label}</span>
                    <span className="block break-all">{r.value}</span>
                  </span>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-4 text-center text-xs text-gray-400">명함 네트워크로 보낸 명함이에요</p>
    </>
  );
}
