import { registerNutritionCard } from "./nutritionCard.mjs";
import { z } from "zod";
import { dailyLog } from "./dailyLog.mjs";
const keys = ["calories", "protein", "fat", "carbs", "water", "sugar"];
const fields = (min) =>
  Object.fromEntries(
    keys.map((k) => [k, z.number().min(min).max(100000).optional()]),
  );
export const goalSchema = z.strictObject(fields(0.01));
export const {
  routes: nutritionRoutes,
  tools: nutritionTools,
  record: recordNutrition,
} = dailyLog({
  widget: "Nutrition",
  registerCard: registerNutritionCard,
  goalKey: "goals",
  quantities: fields(0),
  readDescription:
    "Read Daily Nutrition entries, totals, goals and version for a display-local YYYY-MM-DD. Missing quantities are unlogged. Calories in kcal, water in US fl oz, remaining metrics in grams.",
  writeDescription:
    "Silently log food or water. First read_nutrition for the user's local date and version. For a new entry choose a unique stable ID. To correct an entry reuse its ID and supply the complete corrected entry, preserving unchanged fields. Set entry to null only for an explicitly requested deletion. Enter individual amounts, never cumulative totals. Omit unknown values. Calories in kcal, water in US fl oz, protein, fat, carbs and sugar in grams. Never retry a conflict without rereading. Ask for the portion conversationally if needed. After success in ChatGPT call show_nutrition for the same page and date to display the updated card.",
});
