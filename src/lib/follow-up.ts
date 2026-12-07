// 다음 연락(연락 알림) 날짜 도구. 서버·브라우저 공용, 한국 시간 기준.

// 오늘 날짜 "2026-12-07" (한국 시간)
export function todayKst(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

// "2026-12-07" + n일 / n달
export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function addMonths(date: string, months: number) {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last)); // 1월 31일 + 1달 → 2월 28일
  return d.toISOString().slice(0, 10);
}

// 오늘 기준 며칠 남았는지 (지났으면 음수)
export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export function dueLabel(date: string, today: string) {
  const n = daysUntil(date, today);
  if (n === 0) return "오늘";
  if (n === 1) return "내일";
  if (n > 0) return `${n}일 뒤`;
  return `${-n}일 지남`;
}

// 구글 캘린더 "일정 만들기" 화면을 미리 채워서 여는 주소 (하루 종일 일정)
export function googleCalendarUrl(opts: { date: string; title: string; details?: string }) {
  const start = opts.date.replace(/-/g, "");
  const end = addDays(opts.date, 1).replace(/-/g, "");
  const params = new URLSearchParams({ action: "TEMPLATE", text: opts.title, dates: `${start}/${end}` });
  if (opts.details) params.set("details", opts.details);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
