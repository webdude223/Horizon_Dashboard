import React, { useEffect, useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { request } from "./session";
import { names } from "./WidgetSettings";

export function WidgetManuals({ token, unlock }) {
  const [attempt, retry] = useState(0);
  const [guides, setGuides] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [selected, select] = useState("HomeGoods");
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  const [message, notify] = useState("");
  const guide = guides?.[selected];
  const draft = drafts[selected] ?? guide?.rules ?? "";
  const dirty = draft !== guide?.rules;
  const edit = (value) => {
    setDrafts((prev) => ({ ...prev, [selected]: value }));
    notify("");
  };
  useEffect(() => {
    if (!token) return;
    report("");
    let active = true;
    request(token, "/widget-manuals")
      .then((data) => {
        if (active) setGuides(data);
      })
      .catch((e) => {
        if (active) report(e.message);
      });
    return () => {
      active = false;
    };
  }, [token, attempt]);
  async function save() {
    report("");
    notify("");
    lock(true);
    try {
      const next = await request(token, "/widget-manuals", {
        widget: selected,
        version: guide.version,
        rules: draft,
      });
      setGuides((prev) => ({ ...prev, [selected]: next }));
      edit(next.rules);
      notify("Saved version " + next.version);
    } catch (e) {
      report(e.message);
    } finally {
      lock(false);
    }
  }
  if (!token)
    return (
      <button onClick={unlock}>
        Unlock AI agent settings to edit widget instructions
      </button>
    );
  return (
    <section className="widgetManuals integration">
      <h2>
        <BookOpen size={22} /> Widget instructions
      </h2>
      <p>
        Choose a widget to tell your agent what to show and how to interact with
        you. These instructions apply across all dashboards where the agent has
        access. Keep shared rules in AI agents.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          {!guides && (
            <button onClick={() => retry((n) => n + 1)}>
              Retry loading instructions
            </button>
          )}
        </p>
      )}
      {!guides ? (
        !error && <p>Loading instructions…</p>
      ) : (
        <div className="manualLayout">
          <div className="manualList" aria-label="Widgets" role="group">
            {Object.keys(guides)
              .sort((a, b) => (names[a] ?? a).localeCompare(names[b] ?? b))
              .map((id) => (
                <button
                  key={id}
                  disabled={busy}
                  aria-pressed={id === selected}
                  onClick={() => {
                    select(id);
                    notify("");
                    report("");
                  }}
                >
                  {names[id] ?? id}
                  {drafts[id] != null && drafts[id] !== guides[id].rules && (
                    <small>Edited</small>
                  )}
                  <ChevronRight size={15} />
                </button>
              ))}
          </div>
          {guide && (
            <div className="manualEditor">
              <h3>
                {names[selected] ?? selected}
                <small>Version {guide.version}</small>
              </h3>
              <label>
                AI agent instructions
                <textarea
                  key={selected}
                  maxLength={16000}
                  disabled={busy}
                  value={draft}
                  onChange={(e) => edit(e.target.value)}
                />
              </label>
              <div className="briefActions">
                <button
                  className="primaryAction"
                  disabled={busy || !dirty || !draft.trim()}
                  onClick={save}
                >
                  Save instructions
                </button>
                <button
                  disabled={!dirty || busy}
                  onClick={() => edit(guide.rules)}
                >
                  Discard edits
                </button>
                <small role="status">{message}</small>
              </div>
              <small>
                Agents must read saved changes before continuing. Keep
                credentials and personal details out of these instructions.
              </small>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
