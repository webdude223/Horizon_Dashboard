import React, { useEffect, useState } from "react";
import { Plus, Pencil, ChevronLeft, ChevronRight } from "lucide-react";
import { request, storage } from "./session";
function day(offset = 0, base = new Date()) {
  const date = new Date(base);
  date.setDate(date.getDate() + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function DailyLog({
  options,
  page,
  expanded,
  version,
  resource,
  Icon,
  title,
  metrics,
  Summary,
  describe,
  placeholder,
}) {
  const token = sessionStorage.getItem(storage);
  const [today, tick] = useState(() => day());
  const [past, select] = useState(null);
  const date = past ?? today;
  const [log, store] = useState(null);
  const [draft, edit] = useState(null);
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  const [retry, reload] = useState(0);
  useEffect(() => {
    function update() {
      tick(day());
    }
    const now = new Date(),
      next = new Date();
    next.setHours(24, 0, 0, 0);
    const timer = setTimeout(update, next - now + 25);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [today]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    request(token, "/" + resource + "?" + new URLSearchParams({ page, date }))
      .then((data) => {
        if (live) {
          store(data);
          report("");
        }
      })
      .catch(() => {
        if (live) report("Could not load this day.");
      });
    return () => {
      live = false;
    };
  }, [date, version, page, token, retry]);
  const current = log?.date === date && log.page === page ? log : null;
  function change(offset) {
    const next = day(offset, new Date(date + "T12:00"));
    select(next === today ? null : next);
  }
  async function write(entry) {
    lock(true);
    report("");
    try {
      const updated = await request(token, "/" + resource, {
        page,
        date: draft.date,
        id: draft.id,
        version: draft.version,
        entry,
      });
      store(updated);
      edit(null);
      reload((n) => n + 1);
    } catch (err) {
      report(err.message);
    } finally {
      lock(false);
    }
  }
  function start(item) {
    edit({
      id: item?.id ?? crypto.randomUUID(),
      item,
      date,
      version: current.version,
    });
    report("");
  }
  return (
    <section className={"dayLog " + resource}>
      <header>
        <Icon />
        {title}
        <small>{date === today ? "Today" : date}</small>
      </header>
      {!token ? (
        <p>Unlock Horizon in Configuration to access this log.</p>
      ) : (
        <>
          {error && (
            <div role="alert">
              {error}{" "}
              <button
                onClick={() => {
                  edit(null);
                  reload((n) => n + 1);
                }}
              >
                Reload
              </button>
            </div>
          )}
          {current ? (
            <Summary current={current} options={options} />
          ) : (
            !error && <p>Loading log…</p>
          )}
          {expanded && (
            <>
              <div className="logTools">
                <button
                  disabled={!!draft}
                  aria-label="Previous day"
                  onClick={() => change(-1)}
                >
                  <ChevronLeft />
                </button>
                <span>
                  {new Date(date + "T12:00").toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
                <button
                  aria-label="Next day"
                  disabled={!!draft || !past}
                  onClick={() => change(1)}
                >
                  <ChevronRight />
                </button>
                <button disabled={!!draft || !current} onClick={() => start()}>
                  <Plus />
                  Add entry
                </button>
              </div>
              {draft ? (
                <form
                  ref={(node) => {
                    if (node) node.scrollIntoView({ block: "nearest" });
                  }}
                  className="mealForm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    const entry = { label: data.get("label").trim() };
                    for (const [key] of metrics)
                      if (data.get(key) !== "")
                        entry[key] = Number(data.get(key));
                    write(entry);
                  }}
                >
                  <strong>
                    {draft.item ? "Correct entry" : "New entry"} · {draft.date}
                  </strong>
                  <input
                    required
                    maxLength={140}
                    name="label"
                    placeholder={placeholder}
                    aria-label={placeholder}
                    defaultValue={draft.item?.label}
                  />
                  <div>
                    {metrics.map(([key, label, unit]) => (
                      <label key={key}>
                        {label} · {unit}
                        <input
                          name={key}
                          type="number"
                          min="0"
                          step={key === "steps" ? "1" : "0.01"}
                          max={
                            key === "steps"
                              ? 500000
                              : key === "minutes"
                                ? 1440
                                : key === "miles"
                                  ? 10000
                                  : 100000
                          }
                          placeholder="Unlogged"
                          defaultValue={draft.item?.[key]}
                        />
                      </label>
                    ))}
                  </div>
                  <button disabled={busy}>Save</button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      edit(null);
                      report("");
                    }}
                  >
                    Cancel
                  </button>
                  {draft.item && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (confirm("Remove this entry from the daily log?"))
                          write(null);
                      }}
                    >
                      Remove
                    </button>
                  )}
                </form>
              ) : (
                current?.entries.map((e) => (
                  <button
                    className="mealRow"
                    key={e.id}
                    onClick={() => start(e)}
                  >
                    <span>
                      {e.label}
                      <small>{describe(e)}</small>
                    </span>
                    <Pencil size={16} />
                  </button>
                ))
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
