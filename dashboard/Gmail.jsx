import React, { createContext, useState, useEffect } from "react";

export const GmailPicks = createContext([]);
const endpoint = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
const metadataScope = "https://www.googleapis.com/auth/gmail.metadata";
const replyScopes = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
];
const validId = (id) =>
  /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id);
const savedClient = () => localStorage.getItem("gmail-client") || "";
function useGoogleSignIn(enabled) {
  const [ready, setReady] = useState(!!window.google?.accounts?.oauth2);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled || ready) return;
    if (window.google?.accounts?.oauth2) {
      setReady(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = () => setReady(true);
    script.onerror = () => setError("Google sign-in is unavailable.");
    document.head.appendChild(script);
    return () => script.remove();
  }, [enabled, ready]);
  return { ready, error };
}

function authorize(clientId, full) {
  const scopes = full ? replyScopes : [metadataScope];
  return new Promise((resolve, reject) => {
    const google = window.google.accounts.oauth2;
    const fail = () => reject(Error("Gmail connection was not completed."));
    google
      .initTokenClient({
        client_id: clientId,
        scope: scopes.join(" "),
        include_granted_scopes: false,
        error_callback: fail,
        callback(response) {
          if (!response.access_token) return fail();
          if (!google.hasGrantedAllScopes(response, ...scopes))
            return reject(
              Error(
                full
                  ? "Allow Gmail read and send to reply here."
                  : "Allow Gmail metadata to pick messages.",
              ),
            );
          resolve({
            token: response.access_token,
            expires: Date.now() + Number(response.expires_in) * 1000,
            full,
            messages: null,
          });
        },
      })
      .requestAccessToken();
  });
}

// Explicit user gesture only. Val never receives the browser's Google token.
export function GmailConnect({ connection, onReady }) {
  const clientId = savedClient();
  const { ready, error: signInError } = useGoogleSignIn(validId(clientId));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!validId(clientId))
    return (
      <small>
        For direct sending from this screen, add a Google client ID in
        Configuration → Gmail.
      </small>
    );
  async function connect() {
    setBusy(true);
    setError("");
    const previous = connection.current;
    try {
      const session = await authorize(clientId, true);
      if (connection.current !== previous) return;
      connection.current = session;
      onReady();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" disabled={!ready || busy} onClick={connect}>
        {busy ? "Connecting…" : "Connect Gmail to reply"}
      </button>
      {(signInError || error) && (
        <small role="alert">{signInError || error}</small>
      )}
    </>
  );
}

function usable(connection) {
  if (connection?.expires && Date.now() + 5000 >= connection.expires) {
    connection.token = null;
    connection.full = false;
  }
  return !!connection?.token;
}

async function inbox(token) {
  async function get(url) {
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
    });
    if (!res.ok)
      throw Error(
        "Gmail could not load. Check the Gmail API and metadata permission.",
      );
    return res.json();
  }
  const { messages = [] } = await get(
    endpoint + "?labelIds=INBOX&maxResults=10",
  );
  return Promise.all(
    messages.map(async ({ id }) => {
      const mail = await get(
        endpoint +
          "/" +
          id +
          "?format=metadata&metadataHeaders=From&metadataHeaders=Subject",
      );
      const header = (name) =>
        mail.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value;
      return {
        id,
        sender: header("from") || "Unknown sender",
        subject: header("subject") || "(No subject)",
        reason: "feedback",
      };
    }),
  );
}
export function Gmail({ picks, setPicks, connection }) {
  const [clientId, change] = useState(savedClient);
  const [messages, setMessages] = useState(connection.current.messages);
  const [error, setError] = useState("");
  const [full, setFull] = useState(!!connection.current.full);
  const [busy, setBusy] = useState(false);
  const [expanded, expand] = useState(false);
  const { ready, error: signInError } = useGoogleSignIn(
    expanded && validId(clientId),
  );

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const session = await authorize(clientId, full);
      localStorage.setItem("gmail-client", clientId);
      connection.current = session;
      setMessages(null);
      setPicks([]);
      const result = await inbox(session.token);
      if (connection.current === session) {
        session.messages = result;
        setMessages(result);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function clear() {
    if (connection.current.token)
      window.google?.accounts?.oauth2?.revoke(
        connection.current.token,
        () => {},
      );
    connection.current = { token: null, messages: null };
    setMessages(null);
    setPicks([]);
    setError("");
    localStorage.removeItem("gmail-client");
    change("");
  }
  return (
    <details
      className="briefing valSettings gmail"
      onToggle={(e) => expand(e.currentTarget.open)}
    >
      <summary>Gmail · Inbox and direct replies</summary>
      <p>
        Val can use your connected Gmail plugin after your approval. Connect
        here to read and send directly in this tab, or pick senders and subjects
        from your ten most recent inbox messages. Enable “Include Gmail picks”
        on the email widget. Picks stay in memory until reload and are private
        to this tab.
      </p>
      <small>
        Enable the Gmail API in Google Cloud and register {location.origin} as a
        web client origin. Enter the public client ID only.
      </small>
      <label className="task">
        <input
          type="checkbox"
          checked={full}
          disabled={busy}
          onChange={(e) => setFull(e.target.checked)}
        />
        Allow opening Gmail messages and images, and sending replies after
        review
      </label>
      <div className="keyForm">
        <input
          aria-label="Google OAuth client ID"
          placeholder="Google OAuth web client ID"
          value={clientId}
          disabled={busy || !!messages}
          onChange={(e) => change(e.target.value.trim())}
        />
        <button
          disabled={!ready || busy || !validId(clientId)}
          onClick={connect}
        >
          {busy
            ? "Connecting…"
            : messages
              ? "Reconnect Gmail"
              : "Connect Gmail"}
        </button>
        <button disabled={busy} onClick={clear}>
          Clear connection
        </button>
      </div>
      {(signInError || error) && <p role="alert">{signInError || error}</p>}
      {messages?.length === 0 && <p>Inbox is empty.</p>}
      {messages?.map((mail) => (
        <label className="task" key={mail.id}>
          <input
            type="checkbox"
            checked={picks.some((p) => p.id === mail.id)}
            onChange={(e) =>
              setPicks(
                e.target.checked
                  ? [...picks, mail]
                  : picks.filter((p) => p.id !== mail.id),
              )
            }
          />
          {mail.sender} — {mail.subject}
        </label>
      ))}
    </details>
  );
}

export const GoogleConnection = createContext(null);
function decode(value) {
  return value.replaceAll("-", "+").replaceAll("_", "/");
}
async function google(token, path, body) {
  const res = await fetch(endpoint + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const error = Error(
      res.status === 401
        ? "Gmail authorization expired."
        : "Gmail could not complete the request.",
    );
    error.status = res.status;
    throw error;
  }
  return res.json();
}
export async function openEmail(connection, id) {
  if (
    !usable(connection) ||
    !connection.full ||
    !id ||
    !/^[a-zA-Z0-9_-]+$/.test(id)
  )
    return null;
  const token = connection.token;
  const mail = await google(token, "/" + id + "?format=full").catch((e) => {
    if (e.status !== 401) throw e;
    connection.token = null;
    connection.full = false;
    return null;
  });
  if (!mail) return null;
  if (mail.id !== id) throw Error("Gmail returned a different message.");
  const header = (name) =>
    mail.payload.headers?.find((h) => h.name.toLowerCase() === name)?.value ||
    "";
  const sender = header("from");
  // Never infer a recipient from an agent-supplied sender or draft.
  const target = (header("reply-to") || sender).trim();
  const address = (
    target.match(/^(?:"[^"\r\n]*"|[^,@<>\r\n]*)\s*<([^<>]+)>$/)?.[1] || target
  ).trim();
  const recipient = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)
    ? address
    : null;
  const parts = [];
  function collect(part) {
    parts.push(part);
    part.parts?.forEach(collect);
  }
  collect(mail.payload);
  async function data(part) {
    if (part.body.data) return decode(part.body.data);
    if (!part.body.attachmentId) return "";
    const attachment = await google(
      token,
      "/" + id + "/attachments/" + encodeURIComponent(part.body.attachmentId),
    );
    return decode(attachment.data);
  }
  const plain = parts.find(
    (p) => p.mimeType === "text/plain" && p.body.size < 1000000 && !p.filename,
  );
  const part =
    plain ||
    parts.find(
      (p) => p.mimeType === "text/html" && p.body.size < 1000000 && !p.filename,
    );
  let body = part
    ? new TextDecoder().decode(
        Uint8Array.from(atob(await data(part)), (x) => x.charCodeAt(0)),
      )
    : "";
  if (part && !plain) {
    // Inert template only. Never insert email HTML or remote images into the page.
    const template = document.createElement("template");
    template.innerHTML = body;
    template.content
      .querySelectorAll("style,script,title,head,noscript")
      .forEach((el) => el.remove());
    template.content
      .querySelectorAll("p,div,br,li,tr")
      .forEach((el) => el.after("\n"));
    body = template.content.textContent
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }
  // Fetch inline images together. A missing attachment should not prevent a reply.
  const images = await Promise.all(
    parts
      .filter(
        (p) =>
          /^image\/(png|jpeg|webp|gif)$/.test(p.mimeType) &&
          p.body.size < 5000000,
      )
      .slice(0, 5)
      .map(async (p) => {
        const bytes = await data(p).catch(() => "");
        return bytes ? "data:" + p.mimeType + ";base64," + bytes : "";
      }),
  );
  return {
    recipient,
    sender,
    body,
    images: images.filter(Boolean),
    subject: header("subject"),
    threadId: mail.threadId,
    messageId: header("message-id"),
    token,
  };
}
function encoded(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
export async function sendReply(connection, mail, reply) {
  if (
    !usable(connection) ||
    !reply.trim() ||
    !mail.recipient ||
    mail.token !== connection.token ||
    !connection.full
  )
    throw Error("Reopen the original Gmail message before sending.");
  const subject = mail.subject.replace(/[\r\n]/g, " ");
  const fields = [
    "To: " + mail.recipient,
    "Subject: =?UTF-8?B?" +
      encoded(/^re:/i.test(subject) ? subject : "Re: " + subject) +
      "?=",
  ];
  if (/^<[^<>\s]+>$/.test(mail.messageId))
    fields.push(
      "In-Reply-To: " + mail.messageId,
      "References: " + mail.messageId,
    );
  fields.push(
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    encoded(reply)
      .match(/.{1,76}/g)
      .join("\r\n"),
  );
  const raw = encoded(fields.join("\r\n"))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return google(mail.token, "/send", { raw, threadId: mail.threadId });
}
