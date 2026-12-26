import assert from "node:assert/strict";
import { snapLayout } from "./layout.mjs";
const ids = [
  "Clock",
  "Ride",
  "Mail",
  "Tasks",
  "Books",
  "Messages",
  "Sleep",
  "Stock",
  "Weather",
  "Social",
];
const two = snapLayout(ids, 2);
const four = snapLayout(ids, 4, two, 2);
assert.deepEqual(
  four.slice(0, 5).map((x) => x.w),
  [4, 1, 1, 1, 1],
);
assert.equal(new Set(four.slice(1, 5).map((x) => x.x)).size, 4);
for (const columns of [1, 2, 3, 4]) {
  for (let n = 0; n < 100; n++) {
    const prior = ids.map((id, i) => ({
      id,
      x: i % columns,
      y: i,
      w: 1 + ((n + i) % columns),
      h: 4 + ((n * i) % 4),
    }));
    const layout = snapLayout(ids, columns, prior);
    const used = new Set();
    assert.equal(layout.length, ids.length);
    for (const { x, y, w, h } of layout) {
      assert(x >= 0 && x + w <= columns);
      for (let i = x; i < x + w; i++)
        for (let j = y; j < y + h; j++) {
          const cell = i + "," + j;
          assert(!used.has(cell));
          used.add(cell);
        }
    }
    assert.deepEqual(
      snapLayout(ids, columns, layout),
      layout.slice().sort((a, b) => a.y - b.y || a.x - b.x),
    );
  }
}
console.log("Passed layout density, bounds, overlap and repeat layout tests");
