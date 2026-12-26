import { isPresent, awakeFor, setPresence } from "./refresh.mjs";
import React, { useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Bot, X } from "lucide-react";
import { listenForChanges, request, storage, watchDashboard } from "./Briefing";

export function Modal({ children, close, label }) {
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      className="message presentation"
      aria-label={label}
      onClose={close}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close();
      }}
    >
      <article>
        <button
          className="closeDialog"
          aria-label="Close"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        {children}
      </article>
    </dialog>,
    document.body,
  );
}

export function Agent({ page, blocked, onClick, expanded }) {
  const [status, set] = useState(null);
  const token = sessionStorage.getItem(storage);
  useEffect(() => (token ? listenForChanges(token) : undefined), [token]);
  useEffect(() => {
    if (!token) {
      set(null);
      return;
    }
    let active = true;
    async function check() {
      try {
        const result = await request(token, "/presence");
        if (!active) return;
        set(result);
        const target = result.show;
        if (!target || blocked || target.page !== page || document.hidden)
          return;
        if (sessionStorage.getItem("presented") === String(target.at)) return;
        const dialog = document.querySelector("dialog[open]");
        const navigatingGoods =
          target.widget === "HomeGoods" &&
          dialog?.querySelector(".goodsFull") &&
          !dialog.querySelector(".supplyForm") &&
          !document.querySelector("dialog[open].checkout:not([data-preview])");
        if (dialog && !navigatingGoods) {
          const reply = document.querySelector("dialog[open] .reply");
          if (reply && target.widget === "Mail" && target.item) {
            window.dispatchEvent(
              new CustomEvent("mail-command", { detail: target }),
            );
          }
          if (
            reply ||
            target.widget !== "Mail" ||
            !target.item ||
            !dialog.querySelector(".expandedWidget .mail")
          ) {
            sessionStorage.setItem("presented", String(target.at));
            return;
          }
        }
        const card = document.querySelector('[gs-id="' + target.widget + '"]');
        if (!card) return;
        const event = new CustomEvent("present", {
          detail: target,
          cancelable: true,
        });
        card.dispatchEvent(event);
        if (event.defaultPrevented)
          sessionStorage.setItem("presented", String(target.at));
      } catch {
        if (active) set({ failed: true });
      }
    }
    const stop = watchDashboard(check);
    return () => {
      active = false;
      stop();
    };
  }, [page, blocked, token]);
  const age = Date.now() - (status?.presence?.at || 0);
  const mode = status?.presence?.mode;
  const awake = isPresent(status);
  const [, redraw] = useState(0);
  useEffect(() => {
    setPresence(awake);
    if (!awake) return;
    const delay = age < 15000 ? 15000 : awakeFor;
    const timer = setTimeout(() => redraw((n) => n + 1), delay - age + 1);
    return () => clearTimeout(timer);
  }, [awake, status, age]);
  useEffect(() => () => setPresence(false), []);
  const moving =
    awake && age < 15000 && ["talking", "presenting"].includes(mode);
  const connected = status?.connected && !!mode;
  const color = status?.failed
    ? "red"
    : !connected
      ? "gray"
      : awake
        ? "green"
        : "#e9b500";
  const lastSeen = connected
    ? " · Last contact " + new Date(status.presence.at).toLocaleString()
    : "";
  const label = status?.failed
    ? "Bridge unavailable"
    : !token
      ? "Owner session disconnected"
      : !connected
        ? "No agent connected"
        : !awake
          ? "Waiting for Val"
          : moving
            ? mode
            : "Val is awake";
  return (
    <button
      title={label + lastSeen}
      aria-label={"Agent · " + label + lastSeen}
      aria-expanded={expanded}
      className={"icon agent " + (moving ? "wiggle" : "")}
      onClick={onClick}
    >
      <Bot />
      {!awake && <sup>zZ</sup>}
      {moving && (
        <span className="activityBadge">
          {mode === "talking" ? "Talking" : "Presenting"}
        </span>
      )}
      <i style={{ background: color }} />
    </button>
  );
}
