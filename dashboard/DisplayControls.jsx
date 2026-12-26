import { intervalFor, units } from "./refresh.mjs";
import { watchDashboard } from "./Briefing";
import React, { useState, useEffect, useContext } from "react";
import { request, expired } from "./session";
import { Context } from "./Context";
import {
  scheduleFor,
  currentSlot,
  validSchedule,
  maxViews,
} from "./schedule.mjs";
import { Plus, Trash2, Monitor, Clock3, RefreshCw } from "lucide-react";
import "./display-controls.css";

function RefreshInterval({ mode, label }) {
  const { global: g, update } = useContext(Context);
  const { unit, amount } = intervalFor(g, mode);
  const [draft, edit] = useState(null);
  const max = 86400 / units[unit];
  function save(n, u) {
    if (!Number.isInteger(n) || n < 1 || n * units[u] > 86400) return;
    update({
      refresh: { ...g.refresh, [mode]: { amount: n, unit: u } },
      refreshTimes: undefined,
      refreshSeconds: mode === "present" ? undefined : g.refreshSeconds,
    });
    window.dispatchEvent(new Event("refresh-settings"));
  }
  return (
    <div className="refreshInterval" role="group" aria-label={label}>
      <strong>{label}</strong>
      <div>
        <input
          aria-label={label + " interval"}
          type="number"
          min={1}
          max={max}
          step={1}
          required
          value={draft ?? amount}
          onChange={(e) => {
            edit(e.target.value);
            save(Number(e.target.value), unit);
          }}
          onBlur={() => edit(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.target.blur();
          }}
        />
        <select
          aria-label={label + " unit"}
          value={unit}
          onChange={(e) => {
            const u = e.target.value;
            save(Math.min(amount, 86400 / units[u]), u);
          }}
        >
          {Object.keys(units).map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>
      {draft !== null &&
        (!Number.isInteger(+draft) || +draft < 1 || +draft > max) && (
          <small role="alert">Enter a whole number from 1 to {max}.</small>
        )}
    </div>
  );
}
export function GeneralControls({ model, selected, select }) {
  const display = model.data.displays.find((d) => d.id === selected);
  return (
    <div className="systemSettings controls">
      <details open>
        <summary>
          <span>
            <RefreshCw />
            Display refresh
          </span>
        </summary>
        <p>
          Choose how often this browser checks for dashboard updates. Live
          changes still arrive immediately.
        </p>
        <div className="refreshGrid">
          <RefreshInterval mode="present" label="Agent present" />
          <RefreshInterval mode="away" label="Agent away" />
        </div>
        <small>
          Saved automatically on this browser. Away starts when the agent goes
          to sleep or after five minutes without contact. Weather and market
          feeds keep their own schedules.
        </small>
      </details>
      <details open>
        <summary>
          <span>
            <Clock3 />
            Daily view schedule
          </span>
        </summary>
        <p>
          Choose a display and add a row for each time it should switch
          dashboards. For example, show your commute at 7 AM and your work
          dashboard at 8 AM. The schedule repeats daily in local time. Use the
          arrows or dots to override it until the next switch.
        </p>
        <label>
          Display
          <select value={selected} onChange={(e) => select(e.target.value)}>
            {model.data.displays.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        {model.data.displays.map((d) => (
          <div key={d.id} hidden={d !== display}>
            <Schedule display={d} model={model} />
          </div>
        ))}
      </details>
    </div>
  );
}
function Schedule({ model, display }) {
  const { global: g, time } = useContext(Context);
  const pages = model.data.boards.filter((p) => p.display === display.id);
  const saved = scheduleFor(display, g);
  const [draft, edit] = useState(null);
  const rows = draft ?? saved;
  const current = currentSlot(saved, time);
  const valid = validSchedule(rows, pages);
  function patch(i, value) {
    edit(rows.map((r, j) => (i === j ? { ...r, ...value } : r)));
  }
  return (
    <>
      <div className="scheduleTable">
        <div>
          <strong>Start time</strong>
          <strong>Dashboard view</strong>
          <small>{rows.length}/12</small>
        </div>
        {rows.map((row, i) => (
          <div key={i}>
            <input
              aria-label={"Start time " + (i + 1)}
              type="time"
              value={row.at}
              onChange={(e) => patch(i, { at: e.target.value })}
            />
            <select
              aria-label={"Dashboard view " + (i + 1)}
              value={row.page}
              onChange={(e) => patch(i, { page: e.target.value })}
            >
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={"Remove switch " + (i + 1)}
              onClick={() => edit(rows.filter((_, j) => i !== j))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      <div className="scheduleActions">
        <button
          disabled={rows.length >= maxViews}
          onClick={() =>
            edit([
              ...rows,
              { at: "", page: pages[rows.length % pages.length].id },
            ])
          }
        >
          <Plus size={16} />
          Add switch
        </button>
        <button
          disabled={!draft || !valid}
          onClick={() => {
            model.patch("displays", display.id, {
              schedule: [...rows].sort((a, b) => a.at.localeCompare(b.at)),
              starts: undefined,
            });
            edit(null);
          }}
        >
          Save schedule
        </button>
        {draft && <button onClick={() => edit(null)}>Cancel</button>}
      </div>
      <small role="status">
        {!valid
          ? "Choose a different start time and a valid view for every row."
          : draft
            ? "Unsaved changes"
            : current
              ? "Scheduled now · " +
                pages.find((p) => p.id === current.page)?.name +
                " · Automatic rotation paused"
              : "No timed switches. Add views in the left sidebar."}
      </small>
    </>
  );
}

export function Locations({ model, token, unlock }) {
  const [sessions, set] = useState([]);
  const [error, report] = useState("");
  const [busy, lock] = useState(false);
  const [target, choose] = useState(model.display.id);
  const [label, name] = useState("");
  const [kind, type] = useState(model.display.screen ?? "computer");
  const [edited, edit] = useState(false);
  const current = sessions.find((s) => s.current);
  const display = model.data.displays.find((d) => d.id === target);
  useEffect(() => {
    if (!token || busy) return;
    let active = true;
    async function refresh() {
      try {
        const result = await request(token, "/sessions");
        if (!active) return;
        set(result);
        report("");
        if (!edited && result[0]?.label) {
          const s = result[0];
          name(s.label);
          type(s.kind);
          if (model.data.displays.some((d) => d.id === s.display))
            choose(s.display);
        }
      } catch {
        if (active) report("Could not load sessions. Check your connection.");
      }
    }
    const stop = watchDashboard(refresh);
    return () => {
      active = false;
      stop();
    };
  }, [token, busy, edited, model.data.displays]);
  async function send(body) {
    lock(true);
    report("");
    try {
      const result = await request(token, "/sessions", body);
      if (!result.some((s) => s.current)) return expired(token);
      set(result);
      if (body.action === "register") {
        localStorage.setItem("horizon-device", body.device);
        localStorage.setItem("horizon-assignment", target);
        model.patch("displays", target, { screen: kind });
        edit(false);
      }
    } catch (e) {
      report(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="systemSettings controls">
      <details open>
        <summary>
          <span>
            <Monitor />
            Devices &amp; sign-ins
          </span>
        </summary>
        <p>
          Register this browser manually to choose its default display. Other
          computers and TVs can use a different name and display on the same
          Horizon server. Each browser keeps its own layouts and schedules.
        </p>
        {!token ? (
          <button onClick={unlock}>Unlock with owner key</button>
        ) : (
          <>
            <form
              onChange={() => edit(true)}
              onSubmit={(e) => {
                e.preventDefault();
                send({
                  action: "register",
                  device:
                    localStorage.getItem("horizon-device") ||
                    crypto.randomUUID(),
                  label: label.trim(),
                  kind,
                  display: target,
                  title: display.name,
                });
              }}
            >
              <label>
                Device name
                <input
                  required
                  maxLength={48}
                  value={label}
                  placeholder="Living room TV"
                  onChange={(e) => name(e.target.value)}
                />
              </label>
              <label>
                Type
                <select value={kind} onChange={(e) => type(e.target.value)}>
                  <option value="tv">TV</option>
                  <option value="computer">Computer</option>
                  <option value="phone">Phone</option>
                </select>
              </label>
              <label>
                Default display
                <select value={target} onChange={(e) => choose(e.target.value)}>
                  {model.data.displays.map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={
                  busy || !label.trim() || (!edited && !!current?.label)
                }
              >
                {current?.label
                  ? "Update registration"
                  : "Register this browser"}
              </button>
            </form>
            <h3>Signed-in locations</h3>
            {sessions.map((s) => (
              <div className="sessionRow" key={s.id}>
                <div>
                  <strong>
                    {s.label || "Unregistered browser"}
                    {s.current ? " · This session" : ""}
                  </strong>
                  <small>
                    {[s.title, s.kind, s.source, s.id.slice(0, 8)]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                  <small>Last active {new Date(s.seen).toLocaleString()}</small>
                </div>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Sign out " +
                          (s.current ? "this session" : s.label || s.source) +
                          "?",
                      )
                    )
                      send({ action: "logout", id: s.id });
                  }}
                >
                  Sign out
                </button>
              </div>
            ))}
            <button
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "Log out of all Horizon browser sessions, including this one? Your owner key will be needed to sign in again. Val stays connected.",
                  )
                )
                  send({ action: "logoutAll" });
              }}
            >
              Log out of all locations
            </button>
            <small>
              Sessions expire after 30 days. Signing out leaves saved local
              layouts and notes on the device.
            </small>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </details>
    </div>
  );
}
export function AppNotes() {
  const [notes, set] = useState(
    () => localStorage.getItem("horizon-app-notes") ?? "",
  );
  return (
    <article className="briefing glossary">
      <h2>How Horizon fits together</h2>
      <p>
        Horizon is designed for a TV first. You can also run it on a phone or
        computer. Give each screen its own display so two TVs can show different
        things.
      </p>
      <dl>
        {[
          [
            "Display",
            "A named destination for a physical screen, such as the kitchen TV. Register this browser in Displays to link it manually.",
          ],
          [
            "Dashboard or view",
            "One page of widgets on a display. Create up to 12 from the left sidebar. Arrows and dots move between views.",
          ],
          [
            "Schedule entry",
            "A local time and a target view. Add up to 12 daily switches in General. A view can appear more than once.",
          ],
          [
            "Rotation",
            "Cycles through views every few seconds when there is no daily schedule.",
          ],
          ["Refresh", "Checks for updated content without changing views."],
          [
            "Session",
            "One signed-in browser session. Review these in Displays, including sessions without a registered device.",
          ],
        ].map(([word, detail]) => (
          <React.Fragment key={word}>
            <dt>{word}</dt>
            <dd>{detail}</dd>
          </React.Fragment>
        ))}
      </dl>
      <label>
        My notes
        <textarea
          value={notes}
          onChange={(e) => {
            set(e.target.value);
            localStorage.setItem("horizon-app-notes", e.target.value);
          }}
          placeholder="Ideas for this setup…"
        />
      </label>
      <small>Saved in this browser.</small>
    </article>
  );
}
