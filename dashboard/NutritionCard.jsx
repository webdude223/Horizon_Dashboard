import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Apple, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import {
  NutritionSummary,
  amounts,
  nutritionDefaults,
} from "./NutritionSummary";
import css from "./nutrition.css?inline";

const style = document.createElement("style");
style.textContent =
  css +
  `
body { margin:0; font: 15px system-ui,sans-serif; }
main { container-type:inline-size; max-width:720px; margin:auto; }
section.nutrition { display:grid; border-radius:18px; gap:16px; }
header,button { display:flex; align-items:center; gap:6px; }
header strong { margin-right:auto; }
button { border:0; background:transparent; cursor:pointer; padding:7px; }
button:disabled { opacity:.5; }
small { color:var(--sub); }
.meal { display:grid; gap:3px; overflow-wrap:anywhere; }
@container (width < 380px) {
 .nutriOverview { grid-template-columns:1fr; gap:12px; }
 .calRing { width:138px; }
}
`;
document.head.append(style);
function Card() {
  const [day, setDay] = useState(window.openai?.toolOutput);
  const [theme, setTheme] = useState(window.openai?.theme);
  const [mode, setMode] = useState(window.openai?.displayMode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const full = mode === "fullscreen";
  function update(next) {
    if (!next?.entries || !next.totals) return;
    setDay((old) =>
      old?.page === next.page &&
      old.date === next.date &&
      old.version > next.version
        ? old
        : next,
    );
    setError("");
  }
  useEffect(() => {
    function receive({ detail: { globals } }) {
      update(globals.toolOutput);
      if (globals.theme) setTheme(globals.theme);
      if (globals.displayMode) setMode(globals.displayMode);
    }
    window.addEventListener("openai:set_globals", receive);
    update(window.openai?.toolOutput);
    return () => window.removeEventListener("openai:set_globals", receive);
  }, []);
  async function refresh() {
    setBusy(true);
    try {
      const result = await window.openai.callTool("read_nutrition", {
        page: day.page,
        date: day.date,
      });
      if (result.isError || !result.structuredContent?.entries) throw Error();
      update(result.structuredContent);
    } catch {
      setError(
        "Couldn’t refresh. Showing the last result. Ask Horizon to show this day again.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function expand() {
    try {
      await window.openai.requestDisplayMode({
        mode: full ? "inline" : "fullscreen",
      });
    } catch {
      setError("Fullscreen is unavailable here.");
    }
  }
  if (!day?.entries) return <p role="status">Waiting for Horizon…</p>;
  const options = {
    ...nutritionDefaults,
    goals: day.goals ?? nutritionDefaults.goals,
  };
  return (
    <main className={theme === "dark" ? "Noir" : ""}>
      <section className="nutrition">
        <header>
          <Apple size={20} />
          <strong>Daily Nutrition</strong>
          {window.openai?.callTool && (
            <button
              aria-label="Refresh nutrition"
              disabled={busy}
              onClick={refresh}
            >
              <RefreshCw size={18} />
            </button>
          )}
          {window.openai?.requestDisplayMode && (
            <button aria-label={full ? "Collapse" : "Expand"} onClick={expand}>
              {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          )}
        </header>
        <small aria-live="polite">
          {day.date}
          {busy ? " · Refreshing…" : ""}
        </small>
        {error && <div role="alert">{error}</div>}
        <NutritionSummary current={day} options={options} />
        {day.entries.length > 0 && (
          <details open={full || undefined}>
            <summary>Daily log · {day.entries.length}</summary>
            {day.entries.map((entry) => (
              <p className="meal" key={entry.id}>
                <strong>{entry.label}</strong>
                <small>{amounts(entry)}</small>
              </p>
            ))}
          </details>
        )}
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<Card />);
