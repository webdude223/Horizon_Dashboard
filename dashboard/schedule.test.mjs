import test from "node:test";
import assert from "node:assert/strict";
import {
  currentSlot,
  validSchedule,
  scheduleFor,
  maxViews,
} from "./schedule.mjs";
import { removePage } from "./removePage.mjs";
const views = [
  { id: "home", display: "main" },
  { id: "notes", display: "main" },
];
const rows = [
  { at: "20:15", page: "notes" },
  { at: "08:00", page: "home" },
];
test("schedule switches at the minute and carries over past midnight", () => {
  const at = (day, hour, minute = 0) =>
    currentSlot(rows, new Date(2026, 11, day, hour, minute));
  assert.equal(at(24, 21).key, at(25, 7, 59).key);
  assert.equal(at(25, 7, 59).page, "notes");
  assert.equal(at(25, 8).page, "home");
  assert.equal(at(25, 20, 14).page, "home");
  assert.equal(at(25, 20, 15).page, "notes");
  assert.notEqual(at(25, 8).key, at(26, 8).key);
  assert.equal(currentSlot([], new Date()), null);
});
test("validate boundaries, duplicates, and unknown views", () => {
  const dozen = Array.from({ length: 12 }, (_, i) => ({
    at: String(i).padStart(2, "0") + ":30",
    page: "home",
  }));
  assert.equal(maxViews, 12);
  assert(validSchedule(dozen, views));
  assert(!validSchedule([...dozen, ...rows.slice(0, 1)], views));
  assert(!validSchedule([...rows, rows[0]], views));
  assert(!validSchedule([{ at: "24:00", page: "home" }], views));
  assert(!validSchedule([{ at: "08:00", page: "other" }], views));
  assert(validSchedule([], views));
});
test("migrate legacy start times and clean up deleted views", () => {
  const old = { starts: { Morning: "home", Night: "notes", Afternoon: "" } };
  assert.deepEqual(scheduleFor(old, { morning: "08:00", night: "20:15" }), [
    rows[1],
    rows[0],
  ]);
  assert.deepEqual(scheduleFor({ ...old, schedule: [] }, {}), []);
  const result = removePage(
    { boards: views, displays: [{ id: "main", schedule: rows }] },
    "notes",
  );
  assert.deepEqual(result.next.displays[0].schedule, [rows[1]]);
});
