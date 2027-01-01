/** Dates as people in Sri Lanka read them ("31 Dec 2026"), whatever time zone the server runs in. */
const ZONE = { timeZone: "Asia/Colombo", day: "numeric", month: "short", year: "numeric" } as const;

export function formatDate(d: Date): string {
  return d.toLocaleDateString("en-GB", ZONE);
}

/** "31 Dec 2026, 14:05" */
export function formatDateTime(d: Date): string {
  const time = d.toLocaleTimeString("en-GB", { timeZone: ZONE.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return `${formatDate(d)}, ${time}`;
}
