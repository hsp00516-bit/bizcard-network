"use client";

import dynamic from "next/dynamic";
import type { MapFilters, MapLink, MapPerson } from "./types";
import { Skeleton } from "@/components/skeleton";

// 지도 그리는 도구는 브라우저에서만 돌아가므로 서버에서는 불러오지 않는다
const MapCanvas = dynamic(() => import("./map-canvas").then((m) => m.MapCanvas), {
  ssr: false,
  loading: () => <Skeleton className="m-4 h-[60vh] rounded-2xl" />,
});

export function NetworkMap(props: { people: MapPerson[]; relations: MapLink[]; filters: MapFilters }) {
  return <MapCanvas {...props} />;
}
