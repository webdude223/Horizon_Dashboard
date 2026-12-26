import React, { useState, useEffect } from "react";
import { BookOpen, Copy, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { request } from "./Briefing";
import "./integrations.css";

function CopyButton({ text, label }) {
  const [result, set] = useState("");
  useEffect(() => set(""), [text]);
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            set("Copied");
          } catch {
            set("Clipboard unavailable. Select and copy the text manually.");
          }
        }}
      >
        <Copy size={15} />
        {label}
      </button>
      <span role="status">{result}</span>
    </>
  );
}
export function AgentTools({
  token,
  enabled,
  credential,
  hide,
  busy,
  update,
  pages,
}) {
  const [guide, load] = useState(null);
  const [draft, edit] = useState("");
  const [saving, save] = useState(false);
  const [message, tell] = useState("");
  const [error, report] = useState("");
  async function refresh() {
    save(true);
    report("");
    tell("");
    try {
      const result = await request(token, "/manual");
      load(result);
      edit(result.rules);
    } catch {
      report("Unable to load the manual. Check the owner connection.");
    } finally {
      save(false);
    }
  }
  useEffect(() => {
    refresh();
  }, [token]);
  useEffect(() => {
    if (guide || saving || !error) return;
    const timer = setTimeout(refresh, 5000);
    return () => clearTimeout(timer);
  }, [guide, saving, error, token]);
  const prompt = `Use my installed Horizon MCP connector. Work silently. Start each session by calling read_instructions and follow the current manual before taking action. Call list_pages, then list_widgets for the approved page and follow the instructions for each widget you use. Use only the authorized tools and respect manual overrides. For the first connection, verify access without changing any widgets. If the connector is unavailable, ask me to check installation. Never ask for API keys in chat.`;
  return (
    <>
      <details className="integration">
        <summary>
          <KeyRound /> How to connect your AI agent{" "}
          <small>{enabled ? "Key issued" : "Setup required"}</small>
        </summary>
        <ol>
          <li>
            <strong>Choose pages.</strong> Use the page checkboxes below.{" "}
            {pages.length
              ? pages.length + " authorized."
              : "No pages authorized yet."}{" "}
            Each page includes its widgets unless you disable individual ones.
          </li>
          <li>
            <strong>Install Horizon in your agent’s MCP settings.</strong>{" "}
            Select Streamable HTTP. On this computer use{" "}
            <code>http://127.0.0.1:8787/mcp</code>. For cloud agents, use your
            private tunnel connector or a secured HTTPS endpoint. Localhost only
            works on this computer.
          </li>
          <li>
            <strong>Authorize the connector.</strong> This installation has one
            agent key. Use the key in the connector’s secure bearer token field
            or your tunnel’s secret store. A tunnel that supplies authorization
            already needs no second key. Keep your owner key private.
          </li>
        </ol>
        <div className="connectionBox">
          {credential ? (
            <>
              <strong>Save this agent key now</strong>
              <p>
                It cannot be displayed again once dismissed or after leaving
                Configuration.
              </p>
              <input
                aria-label="New agent key"
                type="password"
                readOnly
                value={credential}
                onFocus={(e) => e.target.select()}
              />
              <CopyButton label="Copy agent key" text={credential} />{" "}
              <button onClick={hide}>I saved it</button>
            </>
          ) : (
            <p>
              {enabled
                ? "A key has already been issued. Keep the installed connector as it is. If the key is lost, revoke it, generate another, and update the connector."
                : "Generate a dedicated key here, then save it in your connector."}
            </p>
          )}
          <button
            disabled={busy}
            onClick={() => {
              if (
                !enabled ||
                window.confirm(
                  "Revoke the agent key? The current connector and tunnel will stop working until you install a new key.",
                )
              )
                update("/agent", { action: enabled ? "revoke" : "issue" });
            }}
          >
            {enabled ? "Revoke agent key" : "Generate agent key"}
          </button>
        </div>
        <p>
          <strong>Copy these instructions and give them to your agent.</strong>{" "}
          This text contains no credentials. A prompt alone cannot install a
          connector.
        </p>
        <div className="connectionBox">{prompt}</div>
        <CopyButton label="Copy instructions" text={prompt} />
        <p>
          Check Recent activity for manual retrieval and page discovery. If the
          tools are missing, refresh the connector’s tool list.
        </p>
      </details>
      <details className="integration" open>
        <summary>
          <BookOpen /> AI agent instruction manual{" "}
          <small>{guide && "Version " + guide.version}</small>
        </summary>
        <p>
          These rules apply across Horizon. Edit individual widget instructions
          in Configuration → Widgets. Agents receive the global rules on
          connection and must retrieve each new version before continuing. Keep
          passwords, keys and private data out of this shared manual.
        </p>
        {guide && (
          <>
            <textarea
              aria-label="Agent instructions"
              maxLength={16000}
              value={draft}
              disabled={saving}
              onChange={(e) => {
                edit(e.target.value);
                tell("");
              }}
            />
            <div className="briefActions">
              <button
                className="primaryAction"
                disabled={
                  saving || !draft.trim() || draft.trim() === guide.rules
                }
                onClick={async () => {
                  save(true);
                  report("");
                  tell("");
                  try {
                    const result = await request(token, "/manual", {
                      version: guide.version,
                      rules: draft,
                    });
                    load(result);
                    edit(result.rules);
                    tell("Saved version " + result.version);
                  } catch (e) {
                    report(e.message);
                  } finally {
                    save(false);
                  }
                }}
              >
                Save instructions
              </button>
              <button
                disabled={saving || guide.rules === draft}
                onClick={() => {
                  edit(guide.rules);
                  tell("");
                }}
              >
                Discard edits
              </button>
              <small role="status">{message}</small>
            </div>
          </>
        )}
        {error && (
          <p role="alert">
            {error}{" "}
            <button disabled={saving} onClick={refresh}>
              Reload saved manual
            </button>
          </p>
        )}
      </details>
    </>
  );
}

const services = [
  [
    "x",
    "X / Twitter",
    "User ID",
    "Client ID",
    "User access token",
    "Use user authorization for direct messages, replies and mentions. Request dm.read, users.read and tweet.read as needed.",
    "https://docs.x.com/x-api/users/get-mentions",
  ],
  [
    "facebook",
    "Facebook",
    "Page ID",
    "App ID",
    "Page access token",
    "Use a Facebook Page. Messenger and Page comments require approved permissions. Personal inboxes are outside this setup.",
    "https://developers.facebook.com/docs/graph-api/reference/page/conversations",
  ],
  [
    "instagram",
    "Instagram",
    "Professional account ID",
    "App ID",
    "Instagram user access token",
    "Use Instagram Login with an eligible professional account and permissions for messages and comments.",
    "https://developers.facebook.com/docs/instagram-platform/",
  ],
  [
    "tiktok",
    "TikTok",
    "Open ID",
    "Client key",
    "User access token",
    "Requires an eligible API product. Standard sign-in alone cannot provide an inbox. Event choices record your preferences only.",
    "https://developers.tiktok.com/docs/scopes-overview/",
  ],
];

function Service({ service, info, store, busy }) {
  const [name, title, account, app, token, hint, url] = service;
  const [status, tell] = useState("");
  const [error, report] = useState("");
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const events = fields.getAll("events");
    if (!events.length) return report("Choose at least one event type.");
    if (
      info &&
      !window.confirm(
        "Replace the saved credentials and event choices for " + title + "?",
      )
    )
      return;
    const data = Object.fromEntries(
      [...fields].filter(([key, value]) => key !== "events" && value.trim()),
    );
    report("");
    tell("");
    try {
      await store({ action: "save", provider: name, ...data, events });
      form.reset();
      tell("Saved locally. Provider access has not been tested.");
    } catch (err) {
      report(err.message);
    }
  }
  return (
    <details className="integration">
      <summary>
        {title}
        <small>
          {info?.unavailable
            ? "Vault unavailable"
            : info
              ? "Saved · Unverified"
              : "Not configured"}
        </small>
      </summary>
      <p>
        {hint}{" "}
        <a href={url} target="_blank" rel="noreferrer">
          Provider documentation
        </a>
      </p>
      {info && (
        <p>
          Last saved {new Date(info.updated).toLocaleString()}. Replacing
          credentials clears any omitted optional fields.
        </p>
      )}
      <form autoComplete="off" onSubmit={submit}>
        <fieldset disabled={busy} key={info?.updated ?? "empty"}>
          <div className="secretFields">
            {[
              [account, "account", true],
              [token, "token", true],
              [app, "appId"],
              ["Client or app secret", "secret"],
              ["Refresh token", "refresh"],
            ].map(([label, key, required]) => (
              <label key={key}>
                {label}
                {!required && " (optional)"}
                <input
                  name={key}
                  type={
                    key === "account" || key === "appId" ? "text" : "password"
                  }
                  autoComplete="off"
                  maxLength={
                    key === "account" ? 200 : key === "appId" ? 256 : 4096
                  }
                  required={!!required}
                />
              </label>
            ))}
          </div>
          <div className="briefActions">
            {["Messages", "Comments", "Notifications"].map((label) => (
              <label key={label}>
                <input
                  type="checkbox"
                  name="events"
                  value={label.toLowerCase()}
                  defaultChecked={
                    !info || info.events?.includes(label.toLowerCase())
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <button type="submit" className="primaryAction">
            {info ? "Replace credentials" : "Save credentials"}
          </button>
          {info && (
            <button
              type="button"
              onClick={async () => {
                if (
                  !window.confirm(
                    "Remove " +
                      title +
                      " credentials from Horizon? Revoke the token with the provider separately.",
                  )
                )
                  return;
                report("");
                tell("");
                try {
                  await store({ provider: name, action: "remove" });
                  tell("Removed from Horizon.");
                } catch (err) {
                  report(err.message);
                }
              }}
            >
              <Trash2 size={15} />
              Remove
            </button>
          )}
        </fieldset>
      </form>
      {error && <p role="alert">{error}</p>}
      <p role="status">{status}</p>
    </details>
  );
}
export function SocialSettings({ token, unlock }) {
  const [saved, set] = useState(null);
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  useEffect(() => {
    if (!token) return;
    let mounted = true,
      timer;
    async function load() {
      try {
        const result = await request(token, "/social");
        if (mounted) {
          set(result);
          report("");
        }
      } catch {
        if (!mounted) return;
        report("Unable to load credentials. Retrying the owner connection…");
        timer = setTimeout(load, 5000);
      }
    }
    load();
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [token]);
  async function store(body) {
    lock(true);
    try {
      set(await request(token, "/social", body));
    } finally {
      lock(false);
    }
  }
  return (
    <article className="briefing valSettings">
      <div className="briefBar">
        <ShieldCheck />
        <strong>Social accounts</strong>
      </div>
      <p>
        Store provider credentials and choose which events to include later. No
        messages are fetched or sent. Saved secrets are encrypted on the server
        and hidden from agents.
      </p>
      {!token ? (
        <button onClick={unlock}>Unlock with owner key in AI agents</button>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : !saved ? (
        <p>Loading…</p>
      ) : (
        services.map((service) => (
          <Service
            key={service[0]}
            service={service}
            info={saved.find((row) => row.provider === service[0])}
            store={store}
            busy={busy}
          />
        ))
      )}
    </article>
  );
}
