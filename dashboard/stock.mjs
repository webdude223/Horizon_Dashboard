const DAY = 86400000;
export function localDay(now = new Date()) {
  return new Date(+now - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export const shift = (day, n) =>
  new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
export const days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
export function forecast(item, today, threshold) {
  const duration = days(item.purchased, item.runsOut);
  const left = days(today, item.runsOut);
  const percent = Math.max(0, Math.min(100, (100 * left) / duration));
  const order =
    item.buyBy ||
    shift(item.runsOut, -Math.max(1, Math.floor((duration * threshold) / 100)));
  return { ...item, order, left, percent, due: today >= order };
}
export function inventory(items, today, threshold) {
  return items
    .map((p) => forecast(p, today, threshold))
    .sort(
      (a, b) =>
        a.order.localeCompare(b.order) ||
        a.percent - b.percent ||
        a.name.localeCompare(b.name),
    );
}
