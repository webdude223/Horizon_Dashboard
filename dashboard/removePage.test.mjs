import test from "node:test";
import assert from "node:assert/strict";
import { removePage } from "./removePage.mjs";
const data = {
  displays: [
    { id: "main", starts: { Morning: "home", Night: "notes" } },
    { id: "other" },
  ],
  boards: [
    { id: "home", display: "main" },
    { id: "away", display: "other" },
    { id: "notes", display: "main" },
  ],
};
test("delete page keeps other displays and removes scheduled references", () => {
  const { next, neighbor } = removePage(data, "home");
  assert.equal(neighbor, "notes");
  assert.deepEqual(next.displays[0].starts, { Night: "notes" });
  assert.deepEqual(
    next.boards.map((b) => b.id),
    ["away", "notes"],
  );
  assert.equal(removePage(data, "notes").neighbor, "home");
  assert.equal(removePage(next, "notes"), null);
  assert.equal(removePage(next, "home"), null);
});
