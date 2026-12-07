import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { MeetingForm } from "../../meeting-form";
import { loadMeetingContext, UUID } from "../../load";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "만남 기록 수정 · 명함 네트워크" };

type Params = PageProps<"/people/[id]/meetings/[meetingId]/edit">["params"];

export default function EditMeetingPage({ params }: PageProps<"/people/[id]/meetings/[meetingId]/edit">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="만남 기록 수정" />
          <PageSkeleton />
        </>
      }
    >
      <EditMeetingContent params={params} />
    </Suspense>
  );
}

async function EditMeetingContent({ params }: { params: Params }) {
  const { id, meetingId } = await params;
  if (!UUID.test(meetingId)) notFound();
  const { supabase, person, events } = await loadMeetingContext(id);

  const { data: m } = await supabase
    .from("meetings")
    .select("id, met_on, location, notes, events(name)")
    .eq("id", meetingId)
    .eq("person_id", id)
    .maybeSingle<{ id: string; met_on: string; location: string | null; notes: string | null; events: { name: string } | null }>();
  if (!m) notFound();

  return (
    <>
      <PageHeader title="만남 기록 수정" back={{ href: `/people/${id}?tab=meetings`, label: "사람 상세" }} />
      <MeetingForm
        personId={person.id}
        personName={person.name}
        meeting={{
          id: m.id,
          met_on: m.met_on,
          event_name: m.events?.name ?? "",
          location: m.location ?? "",
          notes: m.notes ?? "",
        }}
        events={events}
      />
    </>
  );
}
