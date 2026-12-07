import "server-only";

import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptToken, googleConfig, refreshAccessToken } from "@/lib/google/oauth";
import { splitName } from "@/lib/vcard";

/**
 * 구글 주소록 동기화 (앱 → 구글, 한 방향). People API 사용.
 * - 이미 짝지어진 사람: 구글 연락처를 앱 내용으로 고침
 * - 짝이 없는 사람: 구글에 같은 휴대폰·이메일 연락처가 있으면 짝짓고(중복 방지), 없으면 새로 만듦
 * - 모두 "명함 네트워크" 라벨을 붙임 (다른 라벨은 건드리지 않음)
 * 메모·명함 사진은 보내지 않는다.
 */

const API = "https://people.googleapis.com/v1";
export const GROUP_NAME = "명함 네트워크";
const FIELDS = "names,organizations,phoneNumbers,emailAddresses,addresses,urls";
const BATCH = 200; // 구글이 한 번에 받는 최대 개수

export type SyncPerson = {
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
  google_resource_name: string | null;
};
export const SYNC_COLUMNS =
  "id, name, company, department, title, mobile, phone, fax, email, address, website, google_resource_name";

export type SyncResult = { created: number; linked: number; updated: number; failed: number };

class GoogleApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function g<T>(token: string, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path.startsWith("http") ? path : `${API}/${path}`, {
    method: init.method ?? "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new GoogleApiError(res.status, `구글 주소록 요청 실패 (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

// ── 연결 정보 → 접근 토큰 ──────────
export async function getGoogleSession(supabase: SupabaseClient) {
  const cfg = googleConfig();
  if (!cfg) return null;
  const { data: conn } = await supabase
    .from("google_connections")
    .select("user_id, refresh_token_enc, contact_group")
    .maybeSingle();
  if (!conn) return null;
  const token = await refreshAccessToken(decryptToken(conn.refresh_token_enc as string, cfg.key), cfg);
  return { token, userId: conn.user_id as string, group: (conn.contact_group as string | null) ?? null };
}

// "명함 네트워크" 라벨 찾기 / 없으면 만들기
async function ensureGroup(supabase: SupabaseClient, token: string, saved: string | null, userId: string) {
  const list = await g<{ contactGroups?: { resourceName: string; name: string; groupType?: string }[] }>(
    token,
    "contactGroups?pageSize=1000",
  );
  const groups = list.contactGroups ?? [];
  let rn = groups.find((x) => x.resourceName === saved)?.resourceName ?? groups.find((x) => x.name === GROUP_NAME)?.resourceName;
  if (!rn) {
    const made = await g<{ resourceName: string }>(token, "contactGroups", {
      method: "POST",
      body: { contactGroup: { name: GROUP_NAME } },
    });
    rn = made.resourceName;
  }
  if (rn !== saved) await supabase.from("google_connections").update({ contact_group: rn }).eq("user_id", userId);
  return rn;
}

// 앱의 사람 → 구글 연락처 모양 (비어 있는 칸은 빈 배열 = 구글에서도 비움)
function toGooglePerson(p: SyncPerson) {
  const { family, given } = splitName(p.name);
  const phones = [
    p.mobile && { value: p.mobile, type: "mobile" },
    p.phone && { value: p.phone, type: "work" },
    p.fax && { value: p.fax, type: "workFax" },
  ].filter(Boolean);
  return {
    names: [{ givenName: given, familyName: family }],
    organizations: p.company || p.department || p.title ? [{ name: p.company ?? "", department: p.department ?? "", title: p.title ?? "", type: "work" }] : [],
    phoneNumbers: phones,
    emailAddresses: p.email ? [{ value: p.email, type: "work" }] : [],
    addresses: p.address ? [{ streetAddress: p.address, type: "work" }] : [],
    urls: p.website ? [{ value: p.website, type: "work" }] : [],
  };
}

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").replace(/^82(?=10)/, "0");

// 구글 주소록 전체에서 휴대폰·이메일 → 연락처 id 찾기표 (짝짓기용)
async function indexExisting(token: string) {
  const byPhone = new Map<string, string>();
  const byEmail = new Map<string, string>();
  let pageToken = "";
  do {
    const page = await g<{
      connections?: { resourceName: string; phoneNumbers?: { value: string }[]; emailAddresses?: { value: string }[] }[];
      nextPageToken?: string;
    }>(token, `people/me/connections?personFields=phoneNumbers,emailAddresses&pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ""}`);
    for (const c of page.connections ?? []) {
      for (const ph of c.phoneNumbers ?? []) {
        const d = digits(ph.value);
        if (d.length >= 9 && !byPhone.has(d)) byPhone.set(d, c.resourceName);
      }
      for (const em of c.emailAddresses ?? []) {
        const e = em.value.trim().toLowerCase();
        if (e && !byEmail.has(e)) byEmail.set(e, c.resourceName);
      }
    }
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return { byPhone, byEmail };
}

const chunks = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/** 여러 사람을 구글 주소록에 반영. 사람별 결과는 people 표의 google_* 칸에 저장 */
export async function syncPeople(supabase: SupabaseClient, people: SyncPerson[]): Promise<SyncResult> {
  const result: SyncResult = { created: 0, linked: 0, updated: 0, failed: 0 };
  const session = await getGoogleSession(supabase);
  if (!session) throw new Error("구글 주소록이 연결되어 있지 않아요.");
  const { token } = session;
  const group = await ensureGroup(supabase, token, session.group, session.userId);
  if (people.length === 0) return result;

  const saveLink = (id: string, rn: string, etag: string | null) =>
    supabase
      .from("people")
      .update({ google_resource_name: rn, google_etag: etag, google_synced_at: new Date().toISOString() })
      .eq("id", id);

  // ① 이미 짝지어진 사람: 지금 구글 버전(etag)을 받아 와서 고친다. 구글에서 지워졌으면 짝 없음으로.
  const linked = people.filter((p) => p.google_resource_name);
  const unlinked = people.filter((p) => !p.google_resource_name);
  const toUpdate: { p: SyncPerson; rn: string; etag: string }[] = [];
  for (const part of chunks(linked, BATCH)) {
    const qs = part.map((p) => `resourceNames=${encodeURIComponent(p.google_resource_name!)}`).join("&");
    const got = await g<{ responses?: { requestedResourceName: string; person?: { etag: string } }[] }>(
      token,
      `people:batchGet?${qs}&personFields=metadata`,
    );
    const etagOf = new Map((got.responses ?? []).filter((r) => r.person).map((r) => [r.requestedResourceName, r.person!.etag]));
    for (const p of part) {
      const etag = etagOf.get(p.google_resource_name!);
      if (etag) toUpdate.push({ p, rn: p.google_resource_name!, etag });
      else unlinked.push({ ...p, google_resource_name: null }); // 구글에서 지워진 연락처 → 다시 짝짓기/만들기
    }
  }

  // ② 짝 없는 사람: 휴대폰 → 이메일 순으로 기존 구글 연락처와 짝짓기
  const toCreate: SyncPerson[] = [];
  const linkedIds = new Set<string>(); // 이번에 기존 구글 연락처와 짝지은 사람
  if (unlinked.length) {
    const { byPhone, byEmail } = await indexExisting(token);
    const used = new Set(toUpdate.map((u) => u.rn));
    const toLink: SyncPerson[] = [];
    const linkRn = new Map<string, string>();
    for (const p of unlinked) {
      const rn =
        (digits(p.mobile).length >= 9 ? byPhone.get(digits(p.mobile)) : undefined) ??
        (p.email ? byEmail.get(p.email.trim().toLowerCase()) : undefined);
      if (rn && !used.has(rn)) {
        used.add(rn);
        toLink.push(p);
        linkRn.set(p.id, rn);
      } else toCreate.push(p);
    }
    for (const part of chunks(toLink, BATCH)) {
      const qs = part.map((p) => `resourceNames=${encodeURIComponent(linkRn.get(p.id)!)}`).join("&");
      const got = await g<{ responses?: { requestedResourceName: string; person?: { etag: string } }[] }>(
        token,
        `people:batchGet?${qs}&personFields=metadata`,
      );
      const etagOf = new Map((got.responses ?? []).filter((r) => r.person).map((r) => [r.requestedResourceName, r.person!.etag]));
      for (const p of part) {
        const rn = linkRn.get(p.id)!;
        const etag = etagOf.get(rn);
        if (etag) {
          toUpdate.push({ p, rn, etag });
          linkedIds.add(p.id);
        } else toCreate.push(p);
      }
    }
  }

  // ③ 고치기 (한 번에 200명씩)
  const touched: string[] = [];
  for (const part of chunks(toUpdate, BATCH)) {
    try {
      const res = await g<{ updateResult?: Record<string, { person?: { etag: string }; httpStatusCode?: number }> }>(
        token,
        "people:batchUpdateContacts",
        {
          method: "POST",
          body: {
            contacts: Object.fromEntries(part.map((u) => [u.rn, { ...toGooglePerson(u.p), etag: u.etag }])),
            updateMask: FIELDS,
            readMask: "metadata",
          },
        },
      );
      for (const u of part) {
        const r = res.updateResult?.[u.rn];
        if (r?.person) {
          await saveLink(u.p.id, u.rn, r.person.etag);
          touched.push(u.rn);
          if (linkedIds.has(u.p.id)) result.linked++;
          else result.updated++;
        } else result.failed++;
      }
    } catch (e) {
      console.error("[구글 연락처 고치기 실패]", e);
      result.failed += part.length;
    }
  }

  // ④ 새로 만들기
  for (const part of chunks(toCreate, BATCH)) {
    try {
      const res = await g<{ createdPeople?: { person?: { resourceName: string; etag: string } }[] }>(
        token,
        "people:batchCreateContacts",
        { method: "POST", body: { contacts: part.map((p) => ({ contactPerson: toGooglePerson(p) })), readMask: "metadata" } },
      );
      const created = res.createdPeople ?? [];
      for (let i = 0; i < part.length; i++) {
        const person = created[i]?.person;
        if (person) {
          await saveLink(part[i].id, person.resourceName, person.etag);
          touched.push(person.resourceName);
          result.created++;
        } else result.failed++;
      }
    } catch (e) {
      console.error("[구글 연락처 만들기 실패]", e);
      result.failed += part.length;
    }
  }

  // ⑤ "명함 네트워크" 라벨 붙이기 (이미 붙어 있으면 그대로)
  for (const part of chunks(touched, 1000)) {
    await g(token, `${group}/members:modify`, { method: "POST", body: { resourceNamesToAdd: part } });
  }

  await supabase
    .from("google_connections")
    .update({ last_synced_at: new Date().toISOString() })
    .eq("user_id", session.userId);
  return result;
}

// ── 자동 동기화 (G-3): 저장·수정 응답을 먼저 보내고 뒤에서 구글에 반영. 실패해도 앱 저장에는 영향 없음 ──────────

/** 한 사람을 구글 주소록에 반영 (구글이 연결 안 돼 있으면 아무것도 안 함) */
export function syncPersonLater(supabase: SupabaseClient, personId: string) {
  after(async () => {
    try {
      const { data: conn } = await supabase.from("google_connections").select("user_id").maybeSingle();
      if (!conn) return;
      const { data: p } = await supabase
        .from("people")
        .select(SYNC_COLUMNS)
        .eq("id", personId)
        .eq("is_me", false)
        .maybeSingle();
      if (!p) return;
      const r = await syncPeople(supabase, [p as SyncPerson]);
      if (r.failed) console.error("[구글 자동 동기화 실패]", personId, r);
    } catch (e) {
      console.error("[구글 자동 동기화 실패]", e);
    }
  });
}

/** 앱에서 지운 사람: 구글 연락처는 남기고 "명함 네트워크" 라벨만 뗀다 */
export function unlabelLater(supabase: SupabaseClient, resourceName: string | null) {
  if (!resourceName) return;
  after(async () => {
    try {
      const session = await getGoogleSession(supabase);
      if (!session?.group) return;
      await g(session.token, `${session.group}/members:modify`, {
        method: "POST",
        body: { resourceNamesToRemove: [resourceName] },
      });
    } catch (e) {
      console.error("[구글 라벨 떼기 실패]", e);
    }
  });
}
