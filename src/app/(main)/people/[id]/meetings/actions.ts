"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DATE_RE, findOrCreateEvent, removeEventIfUnused } from "@/lib/meetings";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MeetingState = { error?: string } | undefined;

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return supabase;
}

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim() || null;

// ── 만남 기록 추가·수정 (meetingId가 없으면 추가) ────────────────
export async function saveMeeting(
  personId: string,
  meetingId: string | null,
  _prev: MeetingState,
  formData: FormData,
): Promise<MeetingState> {
  if (!UUID.test(personId) || (meetingId && !UUID.test(meetingId))) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  const metOn = String(formData.get("met_on") ?? "");
  if (!DATE_RE.test(metOn)) return { error: "날짜를 입력해 주세요." };
  const eventName = text(formData, "event_name");
  const location = text(formData, "location");
  const notes = text(formData, "notes");

  // 수정이면 예전 행사를 기억해 둔다 (바뀌면 안 쓰는 행사 정리)
  let oldEventId: string | null = null;
  if (meetingId) {
    const { data: old } = await supabase
      .from("meetings")
      .select("event_id")
      .eq("id", meetingId)
      .eq("person_id", personId)
      .maybeSingle<{ event_id: string | null }>();
    if (!old) return { error: "만남 기록을 찾을 수 없어요." };
    oldEventId = old.event_id;
  }

  try {
    const eventId = eventName ? await findOrCreateEvent(supabase, eventName, metOn, location) : null;
    const row = { person_id: personId, met_on: metOn, event_id: eventId, location, notes };
    const { error } = meetingId
      ? await supabase.from("meetings").update(row).eq("id", meetingId).eq("person_id", personId)
      : await supabase.from("meetings").insert(row);
    if (error) throw error;
    if (oldEventId && oldEventId !== eventId) await removeEventIfUnused(supabase, oldEventId);
  } catch (e) {
    console.error("[만남 기록 저장 실패]", e);
    return { error: "저장하지 못했어요. 다시 시도해 주세요." };
  }

  revalidatePath(`/people/${personId}`, "layout");
  redirect(`/people/${personId}?tab=meetings`);
}

// ── 만남 기록 삭제 ─────────────────────────────────────
export async function deleteMeeting(personId: string, meetingId: string): Promise<MeetingState> {
  if (!UUID.test(personId) || !UUID.test(meetingId)) return { error: "잘못된 요청이에요." };
  const supabase = await requireUser();

  const { data, error } = await supabase
    .from("meetings")
    .delete()
    .eq("id", meetingId)
    .eq("person_id", personId)
    .select("event_id");
  if (error || !data?.length) {
    console.error("[만남 기록 삭제 실패]", error);
    return { error: "삭제하지 못했어요. 다시 시도해 주세요." };
  }
  await removeEventIfUnused(supabase, data[0].event_id);

  revalidatePath(`/people/${personId}`, "layout");
  redirect(`/people/${personId}?tab=meetings`);
}
