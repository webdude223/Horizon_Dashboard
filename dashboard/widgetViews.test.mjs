import test from "node:test";
import assert from "node:assert/strict";
import {
  freshSinceFive,
  taskDate,
  taskGroups,
  weatherScene,
} from "./widgetViews.mjs";
test("Val resets at local 5 AM even across midnight", () => {
  const last = new Date(2026, 11, 25, 21).getTime();
  const reset = new Date(2026, 11, 26, 5);
  assert(freshSinceFive(last, new Date(reset - 1)));
  assert(!freshSinceFive(last, reset));
  assert(freshSinceFive(reset.getTime(), reset));
  assert(!freshSinceFive(null, reset));
});
test("Weather photo grid", () => {
  const conditions = [
    "Sunny",
    "Partly cloudy",
    "Overcast",
    "Freezing rain",
    "Thunderstorms",
    "Snow",
    "Fog",
    "Clear",
    "Partly cloudy",
  ];
  conditions.forEach((conditions, i) =>
    assert.equal(weatherScene({ conditions, daytime: i < 7 }), i),
  );
});
test("Task schedule spans calendar years and excludes completed overdue items", () => {
  const today = "2026-12-31";
  const legacy = { title: "DEMO · Fri Jan 1: Sample" };
  assert.equal(taskDate(legacy, today), "2027-01-01");
  assert.equal(taskDate({ ...legacy, dueDate: today }, today), today);
  const tasks = [
    { date: today, due: "08:00" },
    { date: today },
    { date: "2026-12-30", done: true },
    { date: "2027-01-01" },
    { date: "2027-01-04" },
  ];
  const groups = taskGroups(tasks, today, "10:30", 3);
  assert.deepEqual(groups, [[tasks[0], tasks[1]], [tasks[0]], [tasks[3]]]);
});
