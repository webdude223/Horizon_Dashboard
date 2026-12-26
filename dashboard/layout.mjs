// Widths are whole columns. Preserve each grid's custom spans independently.
export function snapLayout(active, columns, prior = [], oldColumns = columns) {
  const order = prior
    .filter((item) => active.includes(item.id))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  // Leave an existing exact layout alone on reload (including deliberate spans).
  if (
    columns === oldColumns &&
    active.length === prior.length &&
    order.length === active.length &&
    order.every(
      (card, index) =>
        card.x >= 0 &&
        card.x + card.w <= columns &&
        card.y >= 0 &&
        card.w >= 1 &&
        card.h >= 4 &&
        order
          .slice(0, index)
          .every(
            (other) =>
              other.x + other.w <= card.x ||
              card.x + card.w <= other.x ||
              other.y + other.h <= card.y,
          ),
    )
  )
    return order;
  const rows = [];
  const result = [];
  for (const id of [...new Set([...order.map((item) => item.id), ...active])]) {
    const saved = order.find((item) => item.id === id);
    // A single tile stays single when increasing density. Keep full-width banners.
    let w = id === "Clock" ? columns : 1;
    if (saved) {
      if (oldColumns === 12)
        w = Math.max(1, Math.floor((saved.w * columns) / 12));
      else w = saved.w === oldColumns ? columns : Math.min(columns, saved.w);
    }
    const h = Math.max(
      4,
      saved?.h ??
        (id === "HomeGoods"
          ? 8
          : ["Fitness", "Nutrition"].includes(id)
            ? 6
            : ["Mail", "Ride", "Social", "Messages"].includes(id)
              ? 5
              : 4),
    );
    // Fill the earliest slot that fits the entire rectangle, including tall cards.
    const mask = (1 << w) - 1;
    place: for (let y = 0; ; y++) {
      for (let x = 0; x <= columns - w; x++) {
        const occupied = mask << x;
        if (rows.slice(y, y + h).some((row) => row & occupied)) continue;
        for (let i = y; i < y + h; i++) rows[i] = (rows[i] ?? 0) | occupied;
        result.push({ id, x, y, w, h });
        break place;
      }
    }
  }
  return result;
}
