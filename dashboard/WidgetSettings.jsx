import { GoalFields, nutritionDefaults } from "./Nutrition";
import { freshSinceFive } from "./widgetViews.mjs";
import { Modal } from "./Present";
import React, { useState, useEffect, useRef } from "react";
import { request, storage, watchDashboard } from "./Briefing";
import { Maximize2, Settings2, Check, Grip, X } from "lucide-react";
import "./cards.css";

export const names = {
  Clock: "Clock",
  Weather: "Weather",
  Stock: "Markets",
  Mail: "Bob’s Daily Delights",
  Ride: "Ride & layers",
  Tasks: "Today’s tasks",
  Books: "Audible deals",
  Social: "Social notifications",
  Messages: "Global messages",
  Sleep: "Go to sleep",
  Nutrition: "Daily Nutrition",
  Fitness: "Daily Fitness",
  HomeGoods: "Home Goods",
};
const initial = {
  HomeGoods: { goodsRows: 10, reorderAt: 15, autoPrices: true, preview: true },
  Nutrition: nutritionDefaults,
  Fitness: { fitnessGoals: { minutes: 30 }, chart: true },
  Clock: { military: false, date: true },
  Weather: { automatic: true, location: "", celsius: false, forecast: true },
  Stock: { automatic: true, symbol: "^GSPC", graph: true, change: true },
  Mail: {
    morningMode: "all",
    afternoonMode: "all",
    nightMode: "all",
    limit: 5,
    critical: false,
    gmail: false,
  },
  Ride: {
    automatic: true,
    depart: "08:00",
    home: "17:00",
    location: "",
    celsius: false,
  },
  Tasks: {
    limit: 6,
    critical: false,
    hide: false,
    rotateTasks: true,
    daysAhead: 3,
  },
  Messages: { limit: 10, vip: false, sort: "date" },
  Social: { limit: 5, vip: false, sort: "date" },
  Sleep: {
    bedtime: "22:30",
    warn: 45,
    reminder: "Put tomorrow’s essentials by the door.",
  },
  Books: { rotate: 8, minimum: 0 },
};
function preferences(id, options) {
  const keys = {
    HomeGoods: ["goodsRows", "reorderAt"],
    Nutrition: ["goals"],
    Fitness: ["fitnessGoals"],
    Ride: ["depart", "home", "location", "automatic", "celsius"],
    Weather: ["location", "automatic", "forecast", "celsius"],
    Stock: ["symbol", "automatic", "graph", "change"],
    Mail: ["limit", "critical", "morningMode", "afternoonMode", "nightMode"],
    Sleep: ["bedtime", "reminder"],
    Messages: ["limit"],
    Social: ["limit"],
    Tasks: ["limit", "critical", "rotateTasks", "daysAhead"],
    Books: ["minimum"],
  };
  return Object.fromEntries(
    (keys[id] ?? [])
      .filter((k) => options[k] !== "")
      .map((k) => [k, options[k]]),
  );
}

export function useWidgets(page, defaultLocation) {
  const token = sessionStorage.getItem(storage);
  const key = "widget-settings-" + page;
  const [options, setOptions] = useState(
    () => JSON.parse(localStorage.getItem(key)) ?? {},
  );
  const [server, setServer] = useState(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const serial = useRef(0);
  useEffect(() => {
    if (!token) return;
    let active = true;
    let retry,
      delay = 3000;
    async function load() {
      clearTimeout(retry);
      const id = serial.current;
      try {
        const state = await request(token, "/widgets?page=" + page);
        if (active && id === serial.current) {
          setServer(state);
          setOffline(false);
          delay = 3000;
          setError("");
        }
      } catch {
        if (active && id === serial.current) {
          // Keep the last authenticated snapshot while the bridge is temporarily unreachable.
          // Session expiry still clears the session and reloads through request().
          setOffline(true);
          retry = setTimeout(() => {
            if (active) window.dispatchEvent(new Event("horizon-change"));
          }, delay);
          delay = Math.min(delay * 2, 60000);
          setError("Check the owner connection in Configuration.");
        }
      }
    }
    const stop = watchDashboard(load);
    return () => {
      active = false;
      clearTimeout(retry);
      stop();
    };
  }, [page, token]);
  async function save(id, next, allowed, version) {
    setBusy(true);
    serial.current++;
    try {
      if (token) {
        const state = await request(token, "/widgets", {
          page,
          widget: id,
          allowed: server?.granted ? allowed : undefined,
          version,
          prefs: preferences(id, next),
        });
        setServer(state);
      }
      const updated = { ...options, [id]: next };
      localStorage.setItem(key, JSON.stringify(updated));
      setOptions(updated);
      setError("");
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      serial.current++;
      setBusy(false);
    }
  }
  function settings(id) {
    const info = server?.widgets[id];
    const enabled = !!(server?.granted && info?.allowed);
    const optionsForCard = {
      ...initial[id],
      ...options[id],
      ...info?.prefs,
    };
    if (id === "Ride" || id === "Weather")
      optionsForCard.defaultLocation = server?.location ?? defaultLocation;
    return {
      options: optionsForCard,
      version: info?.version,
      publishedAt: info?.publishedAt,
      enabled,
      content: info?.payload,
      live: !!info,
      checks: server?.checks,
    };
  }
  return {
    settings,
    save,
    busy,
    error,
    granted: server?.granted,
    page,
    offline,
  };
}

function Back({ id, model, close }) {
  const { options, enabled, version } = model.settings(id);
  const openedVersion = useRef(version);
  const [values, set] = useState(options);
  const [allowed, allow] = useState(enabled);
  function toggle(key, label) {
    return (
      <label>
        {label}
        <input
          type="checkbox"
          checked={values[key]}
          onChange={(e) => set({ ...values, [key]: e.target.checked })}
        />
      </label>
    );
  }
  function select(key, label, choices) {
    return (
      <label>
        {label}
        <select
          value={values[key]}
          onChange={(e) => set({ ...values, [key]: Number(e.target.value) })}
        >
          {choices.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function time(key, label) {
    return (
      <label>
        {label}
        <input
          type="time"
          required
          value={values[key]}
          onChange={(e) => set({ ...values, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <form
      className="cardBack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await model.save(id, values, allowed, openedVersion.current))
          close();
      }}
    >
      <div>
        <strong>{names[id]}</strong>
        <button
          aria-label="Cancel widget settings"
          type="button"
          onClick={close}
        >
          <X />
        </button>
      </div>
      {id === "HomeGoods" && (
        <>
          {select(
            "goodsRows",
            "Items on dashboard",
            [3, 5, 8, 10, 12, 15, 20].map((n) => [n, n]),
          )}
          {select(
            "reorderAt",
            "Reorder at",
            [5, 10, 15, 20, 25, 30, 40, 50].map((n) => [n, n + "%"]),
          )}
          {toggle("autoPrices", "Check store prices")}
          <small>
            Checks supported product links every 6 hours while open. Blueland,
            Target, Chewy, Walmart and Home Depot pages need a public USD offer.
            Saved prices are the fallback.
          </small>
          {toggle("preview", "Show examples before first item")}
          <small>
            Supply estimates decrease evenly between purchase and run-out dates.
            Adding to the shopping list never places an order.
          </small>
        </>
      )}
      {id === "Fitness" && (
        <>
          <label>
            Active minutes goal
            <input
              type="number"
              required
              min="1"
              max="1440"
              value={values.fitnessGoals.minutes}
              onChange={(e) =>
                set({
                  ...values,
                  fitnessGoals: {
                    minutes:
                      e.target.value === "" ? "" : Number(e.target.value),
                  },
                })
              }
            />
          </label>
          {toggle("chart", "Show seven-day chart")}
          <small>
            The trail fills with logged minutes. Expand to add or edit workouts.
          </small>
        </>
      )}
      {id === "Nutrition" && (
        <>
          <GoalFields values={values} set={set} />
          {toggle("showSugar", "Show sugar")}
          <small>
            Leave a goal blank to track intake without a target. Carbs appear
            when logged.
          </small>
        </>
      )}
      {id === "Clock" && (
        <>
          {toggle("military", "24-hour clock")}
          {toggle("date", "Show date")}
        </>
      )}
      {["Weather", "Stock", "Ride"].includes(id) &&
        toggle("automatic", "Automatic updates")}
      {id === "Weather" && (
        <label>
          City or ZIP
          <input
            placeholder={"Use " + options.defaultLocation}
            maxLength={100}
            value={values.location}
            onChange={(e) => set({ ...values, location: e.target.value })}
          />
        </label>
      )}
      {id === "Stock" && (
        <label>
          Ticker
          <input
            required
            maxLength={22}
            pattern="[A-Za-z0-9^][A-Za-z0-9.=\-]*"
            value={values.symbol}
            onChange={(e) =>
              set({ ...values, symbol: e.target.value.toUpperCase() })
            }
          />
        </label>
      )}
      {id === "Weather" && (
        <>
          {toggle("celsius", "Use Celsius")}
          {toggle("forecast", "Hourly forecast")}
        </>
      )}
      {id === "Stock" && (
        <>
          {toggle("graph", "Price chart")}
          {toggle("change", "Show change")}
        </>
      )}
      {(id === "Mail" || id === "Tasks") && (
        <>
          {select(
            "limit",
            "Show up to",
            Array.from({ length: 6 }, (_, i) => [i + 5, i + 5]),
          )}
          {toggle("critical", "Critical only")}
        </>
      )}
      {id === "Mail" && toggle("gmail", "Include Gmail picks")}
      {id === "Tasks" && (
        <>
          {toggle("hide", "Hide completed")}
          {toggle("rotateTasks", "Rotate today, past due & upcoming")}
          {values.rotateTasks &&
            select(
              "daysAhead",
              "Look ahead",
              Array.from({ length: 7 }, (_, i) => [
                i + 1,
                i === 0 ? "1 day" : i + 1 + " days",
              ]),
            )}
        </>
      )}
      {id === "Ride" && (
        <>
          {time("depart", "Ride to work")}
          {time("home", "Ride home")}
          <label>
            Location
            <input
              placeholder={"Use " + options.defaultLocation}
              maxLength={100}
              value={values.location}
              onChange={(e) => set({ ...values, location: e.target.value })}
            />
          </label>
          {toggle("celsius", "Use Celsius")}
        </>
      )}
      {id === "Books" && (
        <>
          {select("rotate", "Rotate every", [
            [0, "Manual"],
            [5, "5 seconds"],
            [8, "8 seconds"],
            [15, "15 seconds"],
          ])}
          {select(
            "minimum",
            "Minimum discount",
            [0, 10, 25, 50, 75].map((n) => [n, n ? n + "%" : "Any"]),
          )}
        </>
      )}
      {id === "Mail" &&
        ["morning", "afternoon", "night"].map((p) => (
          <label key={p}>
            {p} emails
            <select
              value={values[p + "Mode"]}
              onChange={(e) => set({ ...values, [p + "Mode"]: e.target.value })}
            >
              {["work", "personal", "packages", "all"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        ))}
      {id === "Sleep" && (
        <>
          {time("bedtime", "Bedtime")}
          {select(
            "warn",
            "Wind down",
            [15, 30, 45, 60].map((n) => [n, n + " min"]),
          )}
          <label>
            Reminder
            <input
              value={values.reminder}
              onChange={(e) => set({ ...values, reminder: e.target.value })}
            />
          </label>
        </>
      )}
      {["Social", "Messages"].includes(id) && (
        <>
          {toggle("vip", "VIP only")}
          {select("limit", "Show up to", [
            [5, 5],
            [10, 10],
          ])}
          <label>
            Sort by
            <select
              value={values.sort}
              onChange={(e) => set({ ...values, sort: e.target.value })}
            >
              {["app", "date", "sender"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        Allow Val to manage this widget
        <input
          type="checkbox"
          disabled={!model.granted}
          checked={allowed}
          onChange={(e) => allow(e.target.checked)}
        />
      </label>
      {!model.granted && (
        <a href={"#/configure/" + model.page + "/agents"}>
          Unlock Val and enable page access in Configuration
        </a>
      )}
      {model.error && <small role="alert">{model.error}</small>}
      <button className="saveWidget" disabled={model.busy}>
        <Check /> Save
      </button>
    </form>
  );
}

export function Card({ id, Widget, theme, model, editing, remove }) {
  const [back, flip] = useState(false);
  const [detail, expand] = useState(null);
  const ref = useRef();
  const { options, enabled, content, version, publishedAt, live, checks } =
    model.settings(id);
  const fresh = freshSinceFive(publishedAt);
  const label =
    (fresh ? "Val updated this widget" : "No Val update") +
    " since 5 AM" +
    (publishedAt
      ? " · Last published " + new Date(publishedAt).toLocaleString()
      : "");
  useEffect(() => {
    const card = ref.current.closest(".grid-stack-item");
    function present(e) {
      if (enabled && !editing) {
        if (id === "Mail" && e.detail.item) {
          const found = content?.items.find(
            (m) => m.gmailId === e.detail.item || m.subject === e.detail.item,
          );
          if (!found) return; // Wait for the matching payload on the next tick.
        }
        e.preventDefault();
        expand(e.detail);
      }
    }
    card.addEventListener("present", present);
    return () => card.removeEventListener("present", present);
  }, [enabled, editing, id, content]);

  const flipped = editing && back;
  useEffect(() => {
    if (!editing) flip(false);
  }, [editing]);

  return (
    <>
      <div
        ref={ref}
        className="grid-stack-item-content"
        tabIndex={-1}
        aria-label={names[id]}
      >
        <div className="rotor" data-flip={flipped}>
          <div className="face" inert={flipped}>
            {(enabled || publishedAt != null) && (
              <span
                className="valFresh"
                data-fresh={fresh}
                role="img"
                aria-label={label}
                title={label}
              />
            )}
            <Widget
              {...{
                theme,
                options,
                content,
                enabled,
                live,
                offline: model.offline,
                checks,
                version,
                page: model.page,
              }}
            />
          </div>
          <div className="reverse" inert={!flipped}>
            {flipped && (
              <Back
                key={String(model.granted)}
                id={id}
                model={model}
                close={() => flip(false)}
              />
            )}
          </div>
        </div>
      </div>
      {!editing && (
        <button
          className="expandWidget"
          aria-label={"Expand " + names[id]}
          onClick={() => expand({})}
        >
          <Maximize2 />
        </button>
      )}
      {detail && (
        <Modal close={() => expand(null)} label={names[id]}>
          <div className={"expandedWidget " + theme}>
            <Widget
              {...{
                theme,
                options,
                content,
                enabled,
                live,
                offline: model.offline,
                checks,
                page: model.page,
                expanded: true,
                returnHome: () => expand(null),
                item: detail.item,
                command: detail,
                version,
              }}
            />
          </div>
        </Modal>
      )}
      {editing && !flipped && (
        <div className="tools">
          <span className="drag">
            <Grip />
            {id}
          </span>
          <button
            aria-label={"Settings for " + names[id]}
            onClick={() => flip(true)}
          >
            <Settings2 />
          </button>
          <button
            aria-label={"Hide " + names[id]}
            title="Hide widget"
            onClick={remove}
          >
            <X />
          </button>
        </div>
      )}
    </>
  );
}
