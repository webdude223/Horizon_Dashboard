import React from "react";
import { Apple } from "lucide-react";
import { DailyLog } from "./DailyLog";
import { NutritionSummary, metrics, amounts } from "./NutritionSummary";
export { nutritionDefaults, GoalFields } from "./NutritionSummary";
import "./nutrition.css";

export function Nutrition(props) {
  return (
    <DailyLog
      {...props}
      resource="nutrition"
      title="Daily Nutrition"
      Icon={Apple}
      metrics={metrics}
      placeholder="Meal or drink"
      Summary={NutritionSummary}
      describe={(e) =>
        amounts(props.options.showSugar ? e : { ...e, sugar: undefined })
      }
    />
  );
}
