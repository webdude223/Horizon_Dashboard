export const maxViews = 12;
export function scheduleFor(display, settings) {
  if (display.schedule) return display.schedule;
  return Object.entries(display.starts ?? {})
    .filter(([, page]) => page)
    .map(([period, page]) => ({ at: settings[period.toLowerCase()], page }))
    .sort((a, b) => a.at.localeCompare(b.at));
}
export function currentSlot(rows, now) {
  if (!rows.length) return null;
  const time = now.toTimeString().slice(0, 5);
  const sorted = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  const started = sorted.filter((row) => row.at <= time).at(-1);
  const row = started ?? sorted.at(-1);
  const day = new Date(now);
  if (!started) day.setDate(day.getDate() - 1);
  return { ...row, key: day.toDateString() + row.at + row.page };
}
export function validSchedule(rows, pages) {
  return (
    rows.length <= maxViews &&
    new Set(rows.map((r) => r.at)).size === rows.length &&
    rows.every(
      (row) =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(row.at) &&
        pages.some((p) => p.id === row.page),
    )
  );
}
