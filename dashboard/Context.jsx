import { request, storage } from "./session";
import React, { createContext, useContext, useEffect, useState } from "react";
import { Moon, MessagesSquare, BellRing, Star } from "lucide-react";
import { names } from "./WidgetSettings";
import "./context.css";

export const periods = ["Morning", "Afternoon", "Night"];
export const Context = createContext(null);
const defaults = {
  location: "Austin, TX",
  morning: "06:00",
  afternoon: "12:00",
  night: "18:00",
  contacts: [],
  alerts: "vip",
  apps: "",
  mute: "",
  quiet: true,
};
export function useContextSettings(board) {
  const [global, setGlobal] = useState(() => ({
    ...defaults,
    ...JSON.parse(localStorage.getItem("horizon-global")),
  }));
  const [time, tick] = useState(new Date());
  const token = sessionStorage.getItem(storage);
  useEffect(() => {
    if (!token) return;
    let active = true;
    const saved = JSON.parse(localStorage.getItem("horizon-global"))?.location;
    const load = saved
      ? request(token, "/widget-location", { location: saved, initial: true })
      : request(token, "/widget-location");
    load
      .then(({ location }) => {
        if (active && location) setGlobal((prev) => ({ ...prev, location }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.querySelector("dialog[open], .cardBack")) tick(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);
  function update(patch) {
    const next = { ...global, ...patch };
    localStorage.setItem("horizon-global", JSON.stringify(next));
    setGlobal(next);
  }
  const clock = time.toTimeString().slice(0, 5);
  const automatic =
    clock < global.morning || clock >= global.night
      ? "Night"
      : clock < global.afternoon
        ? "Morning"
        : "Afternoon";
  // Adopt the existing visible set once. Time still controls email filters.
  const period = automatic;
  const catalog = Object.keys(names);
  const legacyPeriod = board.preview || period;
  const prior =
    board[legacyPeriod] ??
    catalog.filter((id) =>
      legacyPeriod === "Night"
        ? !["Social", "Stock", "Ride", "Weather"].includes(id)
        : id !== "Sleep",
    );
  const active =
    board.widgets ??
    (board.selected ?? catalog).filter((id) => prior.includes(id));
  return { period, automatic, global, update, active, time };
}
export function DashboardOptions({ model }) {
  const { board, patch } = model;
  const [copied, copy] = useState(null);
  const { active } = useContext(Context);
  const catalog = Object.keys(names);
  function update(changes) {
    patch("boards", board.id, changes);
  }
  function toggle(list, id) {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }
  return (
    <div className="viewOptions">
      <form
        key={board.id}
        onSubmit={(e) => {
          e.preventDefault();
          const name = e.currentTarget.elements.title.value.trim();
          if (name) update({ name });
        }}
      >
        <label>
          Title
          <input
            name="title"
            aria-label="Dashboard title"
            defaultValue={board.name}
            required
            maxLength={48}
          />
        </label>
        <button>Save title</button>
      </form>
      <label>
        <input
          type="checkbox"
          checked={!!board.input}
          onChange={(e) => update({ input: e.target.checked })}
        />
        Show notes input
      </label>
      <button
        onClick={async () => {
          const url =
            location.origin + location.pathname + "#/dashboard/" + board.id;
          try {
            await navigator.clipboard.writeText(url);
            copy(board.id);
          } catch {
            window.prompt("Local dashboard link", url);
          }
        }}
      >
        {copied === board.id ? "Copied" : "Copy dashboard link"}
      </button>
      <details open>
        <summary>Widgets</summary>
        <label>
          <input
            type="checkbox"
            checked={active.length === catalog.length}
            onChange={(e) =>
              update({
                widgets: e.target.checked ? catalog : [],
                lastHidden: null,
              })
            }
          />
          All widgets
        </label>
        {catalog.map((id) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={active.includes(id)}
              onChange={() =>
                update({
                  widgets: toggle(active, id),
                  lastHidden: active.includes(id) ? id : null,
                })
              }
            />
            {names[id]}
          </label>
        ))}
      </details>
    </div>
  );
}

function parseContacts(text) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((line) =>
      line
        .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
        .map((s) => s.trim().replace(/^"|"$/g, "").replaceAll('""', '"')),
    );
  const fields = lines[0].map((x) => x.toLowerCase());
  const address = fields.findIndex((x) =>
    /^(handle|email|e-mail( 1 - value)?|email 1 - value|phone|phone 1 - value)$/.test(
      x,
    ),
  );
  const name = fields.findIndex((x) => x === "name" || x === "first name");
  return lines
    .slice(address >= 0 ? 1 : 0)
    .map((row) => ({
      name: row[name < 0 ? 0 : name],
      handle: row[address < 0 ? 1 : address],
      vip: false,
    }))
    .filter((c) => c.name && c.handle);
}
export function GlobalSettings() {
  const { global: g, update } = useContext(Context);
  const [error, setError] = useState("");
  const [locationError, reportLocation] = useState("");
  const [hours, setHours] = useState({
    morning: g.morning,
    afternoon: g.afternoon,
    night: g.night,
  });
  function add(rows) {
    const contacts = new Map(
      g.contacts.map((c) => [c.handle.toLowerCase(), c]),
    );
    for (const row of rows)
      if (!contacts.has(row.handle.toLowerCase()))
        contacts.set(row.handle.toLowerCase(), row);
    update({ contacts: [...contacts.values()] });
  }
  return (
    <div className="systemSettings">
      <details open>
        <summary>Location</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const location = e.currentTarget.elements.city.value.trim();
            if (!location) return;
            try {
              const token = sessionStorage.getItem(storage);
              if (token) await request(token, "/widget-location", { location });
              update({ location });
              reportLocation("");
            } catch {
              reportLocation(
                "Could not save the shared location. Please retry.",
              );
            }
          }}
        >
          <label>
            City and state or ZIP
            <input
              key={g.location}
              name="city"
              defaultValue={g.location}
              required
              maxLength={100}
              placeholder="Austin, TX"
            />
          </label>
          <button>Save location</button>
          {locationError && <span role="alert">{locationError}</span>}
        </form>
        <small>
          Weather and Ride &amp; Layers use {g.location} unless you set a
          location on the widget. Open-Meteo receives the city or ZIP for
          forecasts.
        </small>
      </details>
      <details>
        <summary>Email &amp; notification filter hours</summary>
        <small>
          These times control email modes and quiet hours only. Use Daily view
          schedule to switch dashboards.
        </small>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            update(hours);
          }}
        >
          {periods.map((p) => {
            const key = p.toLowerCase();
            return (
              <label key={p}>
                {p} starts
                <input
                  type="time"
                  required
                  value={hours[key]}
                  onChange={(e) =>
                    setHours({ ...hours, [key]: e.target.value })
                  }
                />
              </label>
            );
          })}
          {hours.morning < hours.afternoon && hours.afternoon < hours.night ? (
            <button>Save hours</button>
          ) : (
            <small>Enter start times in chronological order.</small>
          )}
        </form>
      </details>
      <details>
        <summary>Contacts & VIPs · {g.contacts.length}</summary>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const values = Object.fromEntries(new FormData(form));
            if (values.name.trim() && values.handle.trim())
              add([
                {
                  name: values.name.trim(),
                  handle: values.handle.trim(),
                  vip: false,
                },
              ]);
            form.reset();
          }}
        >
          <input name="name" placeholder="Name" required />
          <input name="handle" placeholder="Email, phone or handle" required />
          <button>Add contact</button>
        </form>
        <label>
          Import CSV · Name, Email or Handle
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files[0];
              e.target.value = "";
              if (!file) return;
              try {
                if (file.size > 1000000)
                  throw Error("Choose a CSV under 1 MB.");
                const rows = parseContacts(await file.text());
                if (!rows.length)
                  throw Error(
                    "Use a Name column and an Email or Handle column.",
                  );
                add(rows);
                setError("");
              } catch (err) {
                setError(err.message);
              }
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {g.contacts.map((c) => (
          <div className="contact" key={c.handle}>
            <button
              aria-label={"VIP " + c.name}
              aria-pressed={c.vip}
              onClick={() =>
                update({
                  contacts: g.contacts.map((x) =>
                    x === c ? { ...c, vip: !c.vip } : x,
                  ),
                })
              }
            >
              <Star fill={c.vip ? "gold" : "none"} />
              VIP
            </button>
            <span>
              {c.name} · {c.handle}
            </span>
            <button
              onClick={() =>
                update({ contacts: g.contacts.filter((x) => x !== c) })
              }
            >
              Remove
            </button>
          </div>
        ))}
      </details>
      <details>
        <summary>Social & message filters</summary>
        <label>
          Social alerts
          <select
            value={g.alerts}
            onChange={(e) => update({ alerts: e.target.value })}
          >
            <option value="off">Off</option>
            <option value="vip">VIPs only</option>
            <option value="urgent">Urgent or VIP</option>
            <option value="direct">Direct messages and mentions</option>
            <option value="all">All</option>
          </select>
        </label>
        <label>
          Allowed apps
          <input
            placeholder="All apps or comma-separated names"
            value={g.apps}
            onChange={(e) => update({ apps: e.target.value })}
          />
        </label>
        <label>
          Mute words or senders
          <input
            placeholder="Comma-separated"
            value={g.mute}
            onChange={(e) => update({ mute: e.target.value })}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={g.quiet}
            onChange={(e) => update({ quiet: e.target.checked })}
          />
          Only show VIP messages and alerts at night
        </label>
        <small>
          These feeds use items Val publishes from connected services. Contacts
          stay in this browser.
        </small>
      </details>
    </div>
  );
}

function words(s) {
  return s
    .split(",")
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}
const sample = [
  ["Signal", "Jamie", "Ride on Saturday?", "direct"],
  ["Discord", "Bike club", "New meetup route", "mention"],
  ["Instagram", "Alex", "Sent you a photo", "direct"],
].map(([app, sender, message, kind], i) => ({
  app,
  sender,
  message,
  kind,
  sent: new Date(Date.now() - 3600000 * i).toISOString(),
  urgent: i === 0,
}));
function Feed({ social, live, content, options }) {
  const { global: g, period } = useContext(Context);
  const [sort, group] = useState(options.sort);
  const [expanded, show] = useState(null);
  const apps = words(g.apps),
    muted = words(g.mute);
  const source = live ? (content?.items ?? []) : sample;
  const items = source
    .map((m) => ({
      ...m,
      vip: g.contacts.some(
        (c) =>
          c.vip &&
          c.handle.toLowerCase() === (m.handle || m.sender).toLowerCase(),
      ),
    }))
    .filter((m) => {
      if (apps.length && !apps.includes(m.app.toLowerCase())) return false;
      if (
        muted.some((s) =>
          (m.sender + " " + m.message + " " + (m.handle || ""))
            .toLowerCase()
            .includes(s),
        )
      )
        return false;
      if ((options.vip || (period === "Night" && g.quiet)) && !m.vip)
        return false;
      if (!social) return true;
      return {
        off: false,
        vip: m.vip,
        urgent: m.vip || m.urgent,
        direct: ["direct", "mention"].includes(m.kind),
        all: true,
      }[g.alerts];
    });
  items.sort(
    (a, b) =>
      Number(b.vip) - Number(a.vip) ||
      (sort === "date" ? 0 : a[sort].localeCompare(b[sort])) ||
      Date.parse(b.sent) - Date.parse(a.sent),
  );
  return (
    <section className={"daily feed " + (social ? "social" : "messages")}>
      <header>
        {social ? <BellRing /> : <MessagesSquare />}
        {social ? names.Social : names.Messages}
        <small>{live ? items.length : "Sample"}</small>
      </header>
      <div className="sort">
        {["app", "date", "sender"].map((k) => (
          <button key={k} aria-pressed={sort === k} onClick={() => group(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="rows">
        {items.slice(0, options.limit).map((m, i) => (
          <button
            className="feedItem"
            key={i}
            onClick={() => show(expanded === i ? null : i)}
          >
            <b>
              {m.vip && "★ "}
              {m.sender}
            </b>
            <small>
              {m.app} ·{" "}
              {new Date(m.sent).toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </small>
            <span className={expanded === i ? "" : "short"}>{m.message}</span>
          </button>
        ))}
        {!items.length && (
          <p>
            {social ? "No alerts pass your filters." : "No messages to review."}
          </p>
        )}
      </div>
    </section>
  );
}
export function Social(props) {
  return <Feed {...props} social />;
}
export function Messages(props) {
  return <Feed {...props} />;
}
export function Sleep({ options, content }) {
  const { time } = useContext(Context);
  const [h, m] = options.bedtime.split(":").map(Number);
  let left = h * 60 + m - time.getHours() * 60 - time.getMinutes();
  if (left < -180) left += 1440;
  return (
    <section className="nightCard daily">
      <header>
        <Moon />
        Go to sleep <small>{options.bedtime}</small>
      </header>
      <strong>
        {left <= 0
          ? "Bedtime"
          : Math.floor(left / 60) + "h " + (left % 60) + "m"}
      </strong>
      <div>
        {left <= 0
          ? "Time to turn in"
          : left <= options.warn
            ? "Start winding down"
            : "Until bedtime"}
      </div>
      <small>{content?.reminder || options.reminder}</small>
    </section>
  );
}
