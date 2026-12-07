import { loadPublicCard } from "@/lib/supabase/anon";
import { toVcardFile } from "@/lib/vcard";

// 공개 명함 → 연락처 파일(.vcf). 휴대폰에서 열면 연락처 추가 화면이 뜬다.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const card = await loadPublicCard(slug);
  if (!card) return new Response("명함을 찾을 수 없어요.", { status: 404 });

  const filename = encodeURIComponent(`${card.person.name}.vcf`);
  return new Response(toVcardFile([card.person]), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `attachment; filename="contact.vcf"; filename*=UTF-8''${filename}`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
