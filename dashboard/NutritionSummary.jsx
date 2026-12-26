import React from "react";
import {
  Flame,
  Droplet,
  Beef,
  Wheat,
  Candy,
  Avocado,
} from "lucide-react";
export const nutritionDefaults = {
  goals: { calories: 2330, protein: 200, fat: 170, water: 128 },
  showSugar: true,
};
export const metrics = [
  ["calories", "Calories", "kcal", "#f46847", Flame],
  ["protein", "Protein", "g", "#8b62db", Beef],
  ["fat", "Fat", "g", "#dfa325", Avocado],
  ["carbs", "Carbs", "g", "#1ea485", Wheat],
  ["water", "Water", "fl oz", "#338ded", Droplet],
  ["sugar", "Sugar", "g", "#e56094", Candy],
];
const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export function amounts(entry) {
  return metrics
    .filter(([key]) => entry[key] != null)
    .map(
      ([key, label, unit]) =>
        "+" +
        fmt(entry[key]) +
        " " +
        unit +
        (key === "calories" || key === "water"
          ? ""
          : " " + label.toLowerCase()),
    )
    .join(" · ");
}
export function GoalFields({ values, set }) {
  return (
    <>
      {metrics.map(([key, label, unit]) => (
        <label key={key}>
          {label} goal · {unit}
          <input
            type="number"
            aria-label={label + " goal"}
            placeholder="Set goal"
            min="0.01"
            max="100000"
            step="0.01"
            value={values.goals[key] ?? ""}
            onChange={(e) => {
              const goals = { ...values.goals };
              if (e.target.value === "") delete goals[key];
              else goals[key] = Number(e.target.value);
              set({ ...values, goals });
            }}
          />
        </label>
      ))}
    </>
  );
}
function Meter({ metric, value, goal }) {
  const [key, label, unit, color, Icon] = metric;
  const pct = goal && value != null ? Math.round((value / goal) * 100) : null;
  const percent = pct == null ? "—" : fmt(pct) + "%";
  const ratio = Math.min(100, pct ?? 0);
  const amount = value == null ? "Unlogged" : fmt(value);
  const target = goal
    ? " / " + fmt(goal) + " " + unit
    : value == null
      ? "Goal unset"
      : " " + unit;
  if (key === "calories")
    return (
      <div
        className="calRing"
        style={{ "--meter": color }}
        aria-label={amount + target + " calories"}
      >
        <svg className="arc" viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="54" pathLength="100" />
          <circle
            cx="60"
            cy="60"
            r="54"
            pathLength="100"
            strokeDasharray={ratio + " 100"}
            strokeLinecap={ratio ? "round" : "butt"}
          />
        </svg>
        <Flame size={20} fill="currentColor" />
        <strong>{value == null ? "—" : amount}</strong>
        <span>{goal ? "of " + fmt(goal) + " kcal" : "kcal"}</span>
        <b>{value == null ? "Unlogged" : percent}</b>
      </div>
    );
  return (
    <div className="macro" style={{ "--meter": color }}>
      <div>
        <Icon size={16} />
        <b>{label}</b>
        <small>{goal ? percent : "Goal unset"}</small>
      </div>
      <div className="macroTrack" aria-label={label + " progress"}>
        <i style={{ width: ratio + "%" }} />
      </div>
      <span>
        {amount}
        {goal || value != null ? target : ""}
      </span>
    </div>
  );
}
export function NutritionSummary({ current, options }) {
  const latest = current?.entries[0];
  const visible = metrics.filter(
    ([k]) =>
      (k !== "sugar" || options.showSugar) &&
      (k !== "carbs" || current?.totals.carbs != null),
  );
  return (
    <>
      <div className="nutriOverview">
        <Meter
          metric={metrics[0]}
          goal={options.goals.calories}
          value={current.totals.calories}
        />
        <div className="macroList">
          {visible.slice(1).map((m) => (
            <Meter
              key={m[0]}
              metric={m}
              goal={options.goals[m[0]]}
              value={current.totals[m[0]]}
            />
          ))}
        </div>
      </div>
      <div className="latestMeal">
        {latest ? (
          <>
            <b>Latest · {latest.label}</b>
            <span>
              {amounts(
                options.showSugar ? latest : { ...latest, sugar: undefined },
              )}
            </span>
          </>
        ) : (
          <b>No food or water logged yet</b>
        )}
      </div>
    </>
  );
}
