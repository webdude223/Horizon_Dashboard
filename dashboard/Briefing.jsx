import { pollDashboard } from "./refresh.mjs";
import { AgentTools } from "./Integrations";
import React, { useEffect, useState } from "react";
import { AudioLines, LockKeyhole, FileKey } from "lucide-react";
import "./briefing.css";

const api = "http://127.0.0.1:8787/api";
import { storage, request, login, logout, expired } from "./session";
export { storage, request };
const example = {
  title: "Today",
  items: ["One short update"],
  view: "summary",
  priority: "normal",
  position: "top",
};
const prompt =
  "Val, prepare a Horizon briefing for me. Return only JSON matching this example. Use 1–6 plain text items of up to 240 characters each, a title up to 80 characters, view summary or list, priority normal or important, and position top or bottom. " +
  JSON.stringify(example);

// One shared, authenticated event stream per unlocked dashboard tab.
// Keep the timer as a fallback for dropped or buffered connections.
export function listenForChanges(key) {
  const controller = new AbortController();
  let retry;
  async function listen() {
    try {
      const response = await fetch(api + "/changes", {
        headers: { Authorization: "Bearer " + key },
        signal: controller.signal,
      });
      if ([401, 403].includes(response.status)) return expired(key);
      if (!response.ok) throw Error("Dashboard stream unavailable");
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let buffer = "";
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        const messages = (buffer + value).split("\n\n");
        buffer = messages.pop();
        if (messages.includes("data: logout")) return expired(key);
        if (messages.some((m) => m === "data: refresh" || m === ": connected"))
          window.dispatchEvent(new Event("horizon-change"));
      }
    } catch {
      // Normal during bridge restart or tab disconnect.
    }
    if (!controller.signal.aborted) retry = setTimeout(listen, 3000);
  }
  listen();
  return () => {
    controller.abort();
    clearTimeout(retry);
  };
}

export function watchDashboard(load) {
  let pending = false,
    dirty = false,
    stopped = false;
  async function refresh() {
    if (stopped || document.hidden) return;
    if (pending) {
      dirty = true;
      return;
    }
    pending = true;
    try {
      await load();
    } finally {
      pending = false;
      if (dirty) {
        dirty = false;
        refresh();
      }
    }
  }
  refresh();
  const stopTimer = pollDashboard(refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("horizon-change", refresh);
  return () => {
    stopTimer();
    document.removeEventListener("visibilitychange", refresh);
    stopped = true;

    window.removeEventListener("focus", refresh);
    window.removeEventListener("horizon-change", refresh);
  };
}

function useBriefing(page, key) {
  const [data, setData] = useState(null);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (!key) return;
    let active = true;
    async function refresh() {
      try {
        const result = await request(
          key,
          "/briefing?page=" + encodeURIComponent(page),
        );
        if (active) {
          setData((old) =>
            old?.state.version > result.state.version ? old : result,
          );
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      }
    }
    const stop = watchDashboard(refresh);
    return () => {
      active = false;
      stop();
    };
  }, [page, key]);
  return { data, offline, setData };
}

function Content({ state }) {
  return (
    <>
      <h2>{state.title}</h2>
      {state.view === "list" ? (
        <ul>
          {state.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      ) : (
        <p>{state.items.join(" ")}</p>
      )}
      {state.updated && (
        <small>
          {state.actor} · {new Date(state.updated).toLocaleString()}
        </small>
      )}
    </>
  );
}

export default function Briefing({ page }) {
  const { data, offline } = useBriefing(page, sessionStorage.getItem(storage));
  if (offline || !data?.allowed || !data.state.items.length) return null;
  const { state } = data;
  return (
    <article
      className="briefing"
      aria-label="Val briefing"
      aria-live="polite"
      data-version={state.version}
      data-position={state.position}
      data-priority={state.priority}
    >
      <div className="briefBar">
        <AudioLines />
        <strong>Val</strong>
        <small>Briefing · v{state.version}</small>
        {state.priority === "important" && <b>Important</b>}
      </div>
      <Content state={state} />
    </article>
  );
}

export function ValSettings({ model, onAuth }) {
  const [key, setKey] = useState(() => sessionStorage.getItem(storage));
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [credential, setCredential] = useState("");
  const [selected, select] = useState(model.board.id);
  const { boards, displays } = model.data;
  const page = boards.find((b) => b.id === selected) ?? model.board;
  useEffect(() => {
    if (!key) return;
    let active = true;
    async function refresh() {
      try {
        const result = await request(key, "/access");
        if (active) {
          setSettings(result);
          setError((old) =>
            old.startsWith("Unable to refresh permissions") ? "" : old,
          );
        }
      } catch {
        if (active)
          setError(
            "Unable to refresh permissions. Check your connection or reconnect.",
          );
      }
    }
    const stop = watchDashboard(refresh);
    return () => {
      active = false;
      stop();
    };
  }, [key, busy]);
  async function disconnect() {
    try {
      await logout(key);
    } catch {
      setError("Could not sign out. Check the server connection and retry.");
    }
  }
  async function pair(input) {
    setError("");
    setBusy(true);
    try {
      if (input instanceof File && input.size > 128)
        throw Error("Choose the owner key text file.");
      const owner = (
        typeof input === "string" ? input : await input.text()
      ).trim();
      if (!/^[\w-]{43}$/.test(owner))
        throw Error("Enter a valid Horizon owner key.");
      const token = await login(owner);
      const result = await request(token, "/access");
      onAuth(token);
      setKey(token);
      setSettings(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function update(path, body) {
    setBusy(true);
    setError("");
    try {
      const { credential: issued, ...result } = await request(key, path, body);
      setSettings(result);
      if (path === "/agent") setCredential(issued ?? "");
      if (body.allowed) select(body.page);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="briefing valSettings">
      <div className="briefBar">
        <AudioLines />
        <strong>AI agents · Owner controls</strong>
        {key && (
          <button disabled={busy} onClick={disconnect}>
            Sign out of this session
          </button>
        )}
      </div>
      {!key && (
        <>
          <small>
            Unlock system-wide permissions with your Horizon owner key.
          </small>
          <form
            className="keyForm"
            onSubmit={(e) => {
              e.preventDefault();
              pair(e.currentTarget.elements.token.value);
            }}
          >
            <input
              type="password"
              name="token"
              required
              autoComplete="off"
              aria-label="Owner key"
              placeholder="Paste owner key"
            />
            <button disabled={busy}>Connect</button>
            <label>
              <FileKey size={16} />
              Choose file
              <input
                disabled={busy}
                type="file"
                accept=".txt,.key,text/plain"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) pair(file);
                  e.target.value = "";
                }}
              />
            </label>
          </form>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {settings && (
        <>
          <AgentTools
            token={key}
            enabled={settings.enabled}
            pages={settings.pages}
            credential={credential}
            hide={() => setCredential("")}
            busy={busy}
            update={update}
          />
          <h2>Page access</h2>
          <small>
            Widget data is shared across your displays. Val can manage it
            through any checked page where that widget is enabled. Presentation
            commands stay on the requested page. Local notes, manual drafts and
            Gmail picks stay private. Page access changes save immediately.
          </small>
          <div className="accessGroups">
            {displays.map((d) => (
              <fieldset key={d.id}>
                <legend>{d.name}</legend>
                {boards
                  .filter((b) => b.display === d.id)
                  .map((b) => {
                    const allowed = settings.pages.some(
                      (entry) => entry.page === b.id,
                    );
                    return (
                      <div className="accessRow" key={b.id}>
                        <label>
                          <input
                            type="checkbox"
                            checked={allowed}
                            disabled={busy}
                            onChange={(e) =>
                              update("/access", {
                                page: b.id,
                                label: d.name + " / " + b.name,
                                allowed: e.target.checked,
                              })
                            }
                          />
                          {b.name}
                        </label>
                        <button
                          aria-pressed={page.id === b.id}
                          onClick={() => select(b.id)}
                        >
                          Briefing
                        </button>
                      </div>
                    );
                  })}
              </fieldset>
            ))}
          </div>
          <details>
            <summary>Legacy briefing · {page.name}</summary>
            <Editor key={page.id} page={page} token={key} />
          </details>
          <details>
            <summary>Recent activity</summary>
            {settings.activity.map((entry) => (
              <small key={entry.id}>
                {entry.time} UTC · {entry.actor} · {entry.action}
              </small>
            ))}
          </details>
        </>
      )}
    </article>
  );
}

function Editor({ page, token }) {
  const { data, setData, offline } = useBriefing(page.id, token);
  const state = data?.state;
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  async function save(body) {
    setBusy(true);
    setError("");
    try {
      const result = await request(token, "/briefing", {
        ...body,
        page: page.id,
      });
      setData(result);
      setDraft(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function edit() {
    const { title, items, view, priority, position, version } = state;
    setDraft({
      version,
      text: JSON.stringify(
        items.length ? { title, items, view, priority, position } : example,
        null,
        2,
      ),
    });
    setError("");
  }
  function publish() {
    try {
      save({
        version: draft.version,
        locked: true,
        brief: JSON.parse(draft.text),
      });
    } catch {
      setError("Paste a valid JSON object.");
    }
  }

  if (offline) return <p role="alert">Unable to load this briefing.</p>;
  if (!state) return null;
  return (
    <div className="briefPanel">
      <div className="briefBar">
        <strong>{page.name} · Briefing</strong>
        {state.locked && (
          <small>
            <LockKeyhole size={14} />
            Paused
          </small>
        )}
      </div>
      <Content state={state} />
      <div className="briefActions">
        <button
          disabled={busy}
          onClick={() =>
            save({ version: state.version, locked: !state.locked })
          }
        >
          {state.locked ? "Resume updates" : "Pause updates"}
        </button>
        <button disabled={busy} onClick={edit}>
          Edit or import
        </button>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(prompt);
              setCopied(true);
            } catch {
              window.prompt("Copy for Val", prompt);
            }
          }}
        >
          {copied ? "Copied" : "Copy prompt for Val"}
        </button>
      </div>
      {draft && (
        <>
          <textarea
            aria-label="Briefing JSON"
            value={draft.text}
            onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          />
          <div className="briefActions">
            <button
              disabled={busy || draft.version !== state.version}
              onClick={publish}
            >
              Save and pause updates
            </button>
            <button
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
          {draft.version !== state.version && (
            <p>
              The briefing changed. Copy your edits and reopen the editor to
              review the latest version.
            </p>
          )}
        </>
      )}

      {error && <p role="alert">{error}</p>}
    </div>
  );
}
