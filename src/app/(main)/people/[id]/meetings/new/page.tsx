import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { MeetingForm } from "../meeting-form";
import { loadMeetingContext } from "../load";
import { PageSkeleton } from "@/components/skeleton";

export const metadata = { title: "만남 기록 추가 · 명함 네트워크" };

export default function NewMeetingPage({ params }: PageProps<"/people/[id]/meetings/new">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="만남 기록 추가" />
          <PageSkeleton />
        </>
      }
    >
      <NewMeetingContent params={params} />
    </Suspense>
  );
}

async function NewMeetingContent({ params }: { params: PageProps<"/people/[id]/meetings/new">["params"] }) {
  const { id } = await params;
  const { person, events } = await loadMeetingContext(id);
  return (
    <>
      <PageHeader title="만남 기록 추가" back={{ href: `/people/${id}?tab=meetings`, label: "사람 상세" }} />
      <MeetingForm personId={person.id} personName={person.name} meeting={null} events={events} />
    </>
  );
}
