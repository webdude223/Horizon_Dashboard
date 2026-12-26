import React, { useId } from "react";
import { Activity, Flame, Footprints, Route } from "lucide-react";
import { DailyLog } from "./DailyLog";
import "./fitness.css";

const metrics = [
  ["minutes", "Active time", "min"],
  ["steps", "Steps", "steps", Footprints],
  ["miles", "Distance", "mi", Route],
  ["activeKcal", "Active energy", "kcal", Flame],
];
const fmt = (n) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const describe = (entry) =>
  metrics
    .filter(([key]) => entry[key] != null)
    .map(([key, , unit]) => fmt(entry[key]) + " " + unit)
    .join(" · ");

function Trail({ progress }) {
  const sky = useId();
  const path =
    "M-12 149 Q103 153 158 131 T282 115 Q360 106 307 98 T340 79 Q373 78 361 70 T401 47";
  return (
    <svg
      className="fitArt"
      viewBox="0 0 480 160"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={sky} x2=".94" y2=".4">
          <stop stopColor="#103745" />
          <stop offset=".6" stopColor="#226775" />
          <stop offset="1" stopColor="#fbad7d" />
        </linearGradient>
      </defs>
      <path fill={"url(#" + sky + ")"} d="M0 0H480V160H0Z" />
      <circle cx="336" cy="67" r="39" fill="#ffe8ae" opacity=".14" />
      <circle cx="336" cy="67" r="27" fill="#ffe5ac" />
      <path
        fill="#679797"
        d="M140 123L243 51L270 66L287 60L348 96L435 47L480 66V160H140Z"
      />
      <path
        fill="#32767a"
        d="M95 148L264 78L295 88L326 73L351 87L401 42L428 60L442 59L480 84V160H95Z"
      />
      <path
        fill="#fff1cd"
        d="M370 70L401 42L428 60L411 56L402 61L397 53L390 62L384 61Z"
      />
      <path
        fill="#154a54"
        d="M0 122L92 104L202 120L314 93L361 100L443 73L480 82V160H0Z"
      />
      <path fill="#0d303e" d="M0 125Q90 107 208 137T480 94V160H0Z" />
      {Array.from({ length: 28 }, (_, i) => {
        const h = 12 + ((i * 19) % 27);
        return (
          <path
            key={i}
            fill="#0d303e"
            transform={
              "translate(" + (355 + i * 5) + " " + (145 - i * 1.6) + ")"
            }
            d={"M-7 0L0 -" + h + "L7 0Z"}
          />
        );
      })}
      <path
        d={path}
        stroke="#caf8ea"
        fill="none"
        strokeDasharray="3 6"
        strokeWidth="2"
        opacity=".72"
      />
      <path
        d={path}
        pathLength="100"
        stroke="#b9ff65"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeDasharray="100"
        strokeDashoffset={100 - progress}
        style={{ transition: "stroke-dashoffset .7s" }}
      />
      <path stroke="#fff" strokeWidth="2" d="M401 45V17" />
      <path d="M402 17L423 23L402 30Z" fill="#c5ff79" />
    </svg>
  );
}
function Summary({ current, options }) {
  const { totals, week, entries } = current;
  const goal = options.fitnessGoals.minutes;
  const pct = Math.round(((totals.minutes ?? 0) * 100) / goal);
  const peak = Math.max(goal, ...week.map((d) => d.minutes ?? 0));
  return (
    <>
      <div className="fitScene">
        <Trail progress={Math.min(100, pct)} />
        <div className="fitMin">
          <span>Active minutes</span>
          <strong>
            {fmt(totals.minutes)}
            <small> / {goal}</small>
          </strong>
          <span>
            {totals.minutes == null
              ? "No time logged"
              : pct >= 100
                ? "Summit reached · " + pct + "%"
                : pct + "% of goal"}
          </span>
        </div>
      </div>
      <div className="fitStats">
        {metrics.slice(1).map(([key, label, unit, Icon]) => (
          <div key={key}>
            <small>
              <Icon size={15} />
              {label}
            </small>
            <b>{fmt(totals[key])}</b> {key !== "steps" && <span>{unit}</span>}
          </div>
        ))}
      </div>
      {options.chart && (
        <div className="fitWeek">
          <div>
            Last 7 days{" "}
            <span>
              {fmt(week.reduce((n, d) => n + (d.minutes ?? 0), 0))} min logged
            </span>
          </div>
          <div className="fitBars">
            {week.map((d) => {
              const text =
                d.day +
                " · " +
                (d.minutes == null ? "Unlogged" : fmt(d.minutes) + " min");
              return (
                <div key={d.day} title={text} role="img" aria-label={text}>
                  <div>
                    <i
                      style={{ height: ((d.minutes ?? 0) * 100) / peak + "%" }}
                    />
                  </div>
                  {new Date(d.day + "T12:00").toLocaleDateString("en-US", {
                    weekday: "short",
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="fitLatest">
        {entries.length ? (
          <>
            <b>{entries[0].label}</b>
            <span>{describe(entries[0])}</span>
          </>
        ) : (
          <span>Ask Val to log a workout or expand to add one.</span>
        )}
      </div>
    </>
  );
}
export function Fitness(props) {
  return (
    <DailyLog
      {...props}
      resource="fitness"
      title="Daily Fitness"
      Icon={Activity}
      metrics={metrics}
      placeholder="Walk, ride, strength session…"
      Summary={Summary}
      describe={describe}
    />
  );
}
