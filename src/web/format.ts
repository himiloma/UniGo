// Display formatters shared by all features. Dates are shown in Hong Kong time.
const HK = 'Asia/Hong_Kong';

const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: HK }); // YYYY-MM-DD

/** "10:42 am" */
export function formatTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString('en-GB', { timeZone: HK, hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
}

/** "16 Nov 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: HK, day: 'numeric', month: 'short', year: 'numeric' });
}

/** "16 Nov" (for tight rows; use formatDate where the year fits) */
export function formatDayMonth(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: HK, day: 'numeric', month: 'short' });
}

/** "Today, 10:42 am" / "Yesterday, 6:05 pm" / "12 Nov, 9:00 am" */
export function formatDateTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const key = dayKey(date);
  let day: string;
  if (key === dayKey(now)) day = 'Today';
  else if (key === dayKey(new Date(now.getTime() - 86_400_000))) day = 'Yesterday';
  else day = date.toLocaleDateString('en-GB', { timeZone: HK, day: 'numeric', month: 'short' });
  return `${day}, ${formatTime(iso)}`;
}

/** "110 pts" / "1 pt" */
export function formatPoints(points: number): string {
  return `${points.toLocaleString('en-US')} ${Math.abs(points) === 1 ? 'pt' : 'pts'}`;
}

/** "+10" / "−100" (real minus sign) */
export function formatDelta(delta: number): string {
  return delta >= 0 ? `+${delta}` : `−${Math.abs(delta)}`;
}
