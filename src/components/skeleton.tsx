// 불러오는 동안 내용 자리에 보여 주는 회색 상자들 (글자 "불러오는 중…" 대신)

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-gray-200/80 ${className}`} aria-hidden="true" />;
}

// 사람 목록 모양
export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card mx-4 mt-3 divide-y divide-gray-100" role="status" aria-label="불러오는 중">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="h-11 w-11 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

// 상세·입력 화면 모양 (카드 몇 개)
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-4 py-4" role="status" aria-label="불러오는 중">
      <div className="card flex flex-col gap-3 p-4">
        <Skeleton className="h-6 w-1/3" />
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-11 w-full" />
      </div>
      <div className="card flex flex-col gap-3 p-4">
        <Skeleton className="h-4 w-1/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  );
}

// 카드 안 작은 덩어리
export function BlockSkeleton({ lines = 2 }: { lines?: number }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="불러오는 중">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={`h-4 ${i === lines - 1 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}
