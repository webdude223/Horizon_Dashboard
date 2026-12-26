import test from "node:test";
import assert from "node:assert/strict";
import { forecast, inventory, shift } from "./stock.mjs";
const item = {
  name: "Cat food",
  purchased: "2026-01-20",
  runsOut: "2026-02-10",
};
test("three-week supply starts full, hits reorder range, then stops at zero", () => {
  assert.equal(forecast(item, item.purchased, 15).percent, 100);
  const stock = forecast(item, "2026-02-07", 15);
  assert.equal(stock.order, "2026-02-07");
  assert(stock.due && stock.percent < 15);
  assert.equal(forecast(item, "2026-02-12", 15).percent, 0);
  assert.equal(forecast(item, "2026-02-07", 10).due, false);
  assert.equal(shift("2026-03-07", 3), "2026-03-10");
});
test("explicit buy date overrides calculated priority", () => {
  const other = { ...item, name: "Soap", buyBy: "2026-02-01" };
  assert.equal(inventory([item, other], "2026-02-01", 15)[0].name, "Soap");
});
