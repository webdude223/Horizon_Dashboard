import { z } from "zod";
import { db } from "./store.mjs";
import { dailyLog } from "./dailyLog.mjs";

const quantities = {
  minutes: z.number().min(0).max(1440).optional(),
  steps: z.number().int().min(0).max(500000).optional(),
  miles: z.number().min(0).max(10000).optional(),
  activeKcal: z.number().min(0).max(100000).optional(),
};
export const fitnessGoals = z.strictObject({
  minutes: z.number().int().min(1).max(1440),
});
export const fitness = dailyLog({
  widget: "Fitness",
  goalKey: "fitnessGoals",
  quantities,
  readDescription:
    "Read a local YYYY-MM-DD fitness log, daily totals, version and trailing seven days of active minutes. Missing measurements are unlogged.",
  writeDescription:
    "Silently log one workout or activity on an approved page. First use read_fitness for the user's local date and current version. Use a unique stable ID per activity. Correct by reusing its ID and sending the entire corrected entry. For an explicitly requested deletion send entry:null. Use individual amounts for minutes, steps, miles and activeKcal. Do not double-count daily totals alongside workouts. Omit unknown metrics. Never invent calories or activity. Reread after conflicts.",
  summary(page, date) {
    const days = Array.from({ length: 7 }, (_, i) =>
      new Date(Date.parse(date) + (i - 6) * 86400000)
        .toISOString()
        .slice(0, 10),
    );
    const rows = db
      .prepare(
        `SELECT day,round(sum(json_extract(entry,'$.minutes')),2) minutes FROM shared_fitness
   WHERE day BETWEEN ? AND ? GROUP BY day`,
      )
      .all(days[0], date);
    return {
      week: days.map((day) => ({
        day,
        minutes: rows.find((r) => r.day === day)?.minutes ?? null,
      })),
    };
  },
});
