import { scheduleFor, currentSlot } from "./schedule.mjs";
import { Agent } from "./Present";
import { Context, DashboardOptions } from "./Context";
import Briefing from "./Briefing";
import React, { useEffect, useRef, useState } from "react";
import {
  ShoppingBasket,
  Apple,
  Activity,
  Mail,
  Shirt,
  Headphones,
  ListChecks,
  PanelLeftOpen,
  PanelLeftClose,
  PanelRightOpen,
  PanelRightClose,
  UserRound,
  Settings,
  ChevronDown,
  Sunrise,
  Search,
  Bell,
  House,
  Clock,
  CloudSun,
  TrendingUp,
  SlidersHorizontal,
  Check,
  X,
  Info,
  WifiOff,
  ArrowUpRight,
} from "lucide-react";
import "./shell.css";
import { Navigation } from "./Displays";

const links = {
  HomeGoods: [
    "Home Goods",
    ShoppingBasket,
    "household inventory supplies restock consumables shopping",
  ],
  Fitness: [
    "Daily Fitness",
    Activity,
    "exercise workout activity minutes steps training miles gym",
  ],
  Nutrition: [
    "Daily Nutrition",
    Apple,
    "food water calories macros sugar carbs fat protein breakfast",
  ],
  Social: ["Social notifications", Bell, "alerts"],
  Messages: ["Global messages", Mail, "inbox chats"],
  Sleep: ["Go to sleep", Clock, "bedtime countdown"],
  Mail: ["Bob’s Daily Delights", Mail, "email gmail highlights"],
  Ride: ["Ride & layers", Shirt, "clothing weather commute"],
  Tasks: ["Today’s tasks", ListChecks, "to-do critical"],
  Books: ["Audible deals", Headphones, "books sale"],
  Clock: ["Clock", Clock, "time date"],
  Weather: ["Weather", CloudSun, "Austin forecast"],
  Stock: ["Markets", TrendingUp, "stock S&P 500"],
};

const wideScreen = matchMedia("(min-width: 1000px)");

export default function Shell({ children, visible, editing, edit, model }) {
  const [panel, open] = useState(null);
  const [wide, setWide] = useState(wideScreen.matches);
  const [pinned, pin] = useState(
    () => localStorage.getItem("horizon-nav") === "open",
  );
  const [detail, showDetail] = useState("");
  const left = wide ? pinned : panel === "left";
  const [settingsPinned, pinSettings] = useState(
    () => localStorage.getItem("horizon-settings") === "open",
  );
  const right = wide ? settingsPinned : panel === "right";
  function toggleRight(event) {
    if (!wide) return toggle("right", event);
    close();
    pinSettings(!settingsPinned);
    localStorage.setItem(
      "horizon-settings",
      settingsPinned ? "closed" : "open",
    );
  }
  const leftButton = useRef();
  const rightDrawer = useRef();
  useEffect(() => {
    function resize() {
      setWide(wideScreen.matches);
      open(null);
    }
    wideScreen.addEventListener("change", resize);
    return () => wideScreen.removeEventListener("change", resize);
  }, []);
  function toggleLeft(event) {
    if (!wide) return toggle("left", event);
    open(null);
    pin(!pinned);
    localStorage.setItem("horizon-nav", pinned ? "closed" : "open");
  }
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [unread, setUnread] = useState(
    () => !localStorage.getItem("horizon-sample-read"),
  );
  const search = useRef();
  const opener = useRef();
  const drawer = useRef();

  function close() {
    open(null);
    setQuery("");
    if (panel) opener.current?.focus();
  }
  function toggle(name, event) {
    if (panel === name) return close();
    showDetail("");
    opener.current = event.currentTarget;
    open(name);
  }
  useEffect(() => {
    function connection() {
      setOffline(!navigator.onLine);
    }
    window.addEventListener("offline", connection);
    window.addEventListener("online", connection);
    return () => {
      window.removeEventListener("offline", connection);
      window.removeEventListener("online", connection);
    };
  }, []);
  useEffect(() => {
    if (!panel) return;
    if (panel === "search") search.current.focus();
    else if (panel === "right") rightDrawer.current.focus();
    else if (panel === "left") leftButton.current.focus();
    else drawer.current.focus();
    function escape(e) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [panel]);

  function jump(id) {
    close();
    requestAnimationFrame(() => {
      const target = document.querySelector(
        '[gs-id="' + id + '"] .grid-stack-item-content',
      );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    });
  }
  const { board, config, display, pages, step, go } = model;
  const { global: g } = React.useContext(Context);
  const schedule = scheduleFor(display, g);
  const lastSlot = useRef(null);
  useEffect(() => {
    if (config || editing || panel) return;
    function check() {
      if (
        document.hidden ||
        document.querySelector("dialog[open], .left .options, .left form") ||
        document.activeElement.matches("input,textarea,select")
      )
        return;
      const slot = currentSlot(scheduleFor(display, g), new Date());
      if (!slot) {
        lastSlot.current = null;
        return;
      }
      const key = display.id + slot.key;
      if (key === lastSlot.current) return;
      lastSlot.current = key;
      if (slot.page !== board.id && pages.some((p) => p.id === slot.page))
        go(slot.page, false, true);
    }
    check();
    const timer = setInterval(check, 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [config, editing, panel, board.id, model.data, g]);
  useEffect(() => {
    if (
      !display.seconds ||
      schedule.length ||
      config ||
      editing ||
      panel ||
      right ||
      pages.length < 2
    )
      return;
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !document.querySelector("dialog[open]") &&
        !document.activeElement.matches("input, textarea, select") &&
        !document.querySelector(
          '.left .options, .left form, .treeRow[data-moving="true"]',
        )
      )
        step(1, true);
    }, display.seconds * 1000);
    return () => clearInterval(timer);
  }, [
    display.seconds,
    schedule.length,
    config,
    editing,
    panel,
    right,
    board.id,
    model.data,
  ]);
  const dashboards = model.data.boards.map((item) => ({
    label: item.name,
    Icon: House,
    key: item.id,
    keywords: "dashboard",
    action: () => {
      close();
      go(item.id);
    },
  }));
  const settings = {
    label: config ? "Back to dashboard" : "Configuration",
    Icon: Settings,
    action: () => {
      close();
      go(board.id, !config);
    },
  };
  const widgets = visible.map((id) => {
    const [label, Icon, keywords] = links[id];
    return { label, Icon, keywords, action: () => jump(id) };
  });
  const layout = {
    label: editing ? "Finish editing" : "Page display settings",
    Icon: editing ? Check : SlidersHorizontal,
    action: () => {
      close();
      edit(!editing);
      window.scrollTo(0, 0);
    },
  };
  const notifications = {
    label: "Notifications",
    Icon: Bell,
    keywords: "alerts",
    action: () => open("notifications"),
  };
  const results = [
    ...dashboards,
    settings,
    ...(config ? [] : [...widgets, layout]),
    notifications,
  ].filter(({ label, keywords = "" }) =>
    (label + " " + keywords).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function row({ label, Icon, action, key }) {
    return (
      <button className="row" key={key ?? label} onClick={action}>
        <Icon />
        {label}
        <ArrowUpRight />
      </button>
    );
  }

  const titles = {
    agent: "Val",
    notifications: "Notifications",
    profile: "Ben",
    search: "Search",
  };
  const popover = titles[panel];
  return (
    <>
      <div className="topbar">
        <button
          ref={leftButton}
          className="icon"
          aria-label={left ? "Close navigation" : "Open navigation"}
          aria-expanded={left}
          onClick={toggleLeft}
        >
          {left ? <PanelLeftClose /> : <PanelLeftOpen />}
        </button>
        <div className="brand">
          <Sunrise />
          Horizon
        </div>
        <button
          className="find"
          aria-label="Search dashboard"
          aria-expanded={panel === "search"}
          onClick={(e) => toggle("search", e)}
        >
          <Search />
          <span>Search dashboard</span>
        </button>
        <Agent
          page={board.id}
          blocked={config || editing || !!panel}
          expanded={panel === "agent"}
          onClick={(e) => toggle("agent", e)}
        />
        <button
          className="icon"
          aria-label="Notifications"
          aria-expanded={panel === "notifications"}
          onClick={(e) => toggle("notifications", e)}
        >
          <Bell />
          {(unread || offline) && <i />}
        </button>
        <button
          className="profile"
          aria-expanded={panel === "profile"}
          onClick={(e) => toggle("profile", e)}
        >
          <b>B</b>
          <span>
            Ben<small>Local profile</small>
          </span>
          <ChevronDown />
        </button>
        <button
          className="icon"
          aria-label={
            right ? "Close dashboard options" : "Open dashboard options"
          }
          aria-expanded={right}
          onClick={toggleRight}
        >
          {right ? <PanelRightClose /> : <PanelRightOpen />}
        </button>
      </div>
      {panel && <div className={"shade " + panel + "-shade"} onClick={close} />}
      <div
        className="drawer left"
        role="navigation"
        aria-label="Navigation"
        data-open={left}
        inert={!left || (wide && !!panel)}
      >
        <Navigation key={String(left)} model={model} close={close} />
      </div>
      <div
        className="drawer right"
        ref={rightDrawer}
        role="region"
        aria-label="Settings"
        tabIndex={-1}
        data-open={right}
        inert={!right || (wide && !!panel)}
      >
        <div className="drawerTitle">Dashboard options</div>
        <DashboardOptions model={model} />
        <h2>Quick actions</h2>
        {!config && row(layout)}
        {row(settings)}
        {row({
          label: "Search dashboard",
          Icon: Search,
          action: () => open("search"),
        })}
      </div>
      {popover && (
        <div
          className={"drawer popup " + panel + "-popup"}
          ref={drawer}
          role="dialog"
          aria-label={popover}
          tabIndex={-1}
        >
          <div className="drawerTitle">
            {popover}
            <button className="icon" aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          {panel === "search" && (
            <>
              <input
                ref={search}
                type="search"
                aria-label="Search widgets and actions"
                placeholder="Search widgets and actions"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    results[0]?.action();
                  }
                }}
              />
              {results.map(row)}
              {!results.length && <p>No matching widgets or actions.</p>}
            </>
          )}
          {panel === "agent" && (
            <>
              <small>
                Green · Active in the last 5 minutes. Amber · Idle or sleeping.
                Red · Bridge unavailable. Gray · No contact.
              </small>
              <Briefing key={board.id} page={board.id} />
              {row(settings)}
            </>
          )}
          {panel === "notifications" && (
            <>
              {offline && (
                <div role="alert" className="notice critical">
                  <WifiOff />
                  You're offline. Reconnect to refresh the dashboard.
                </div>
              )}
              <div className="notice">
                <Info />
                <div>
                  Widgets labeled Sample use illustrative data.
                  {unread && (
                    <button
                      onClick={() => {
                        localStorage.setItem("horizon-sample-read", "1");
                        setUnread(false);
                      }}
                    >
                      <Check />
                      Mark as read
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
          {panel === "profile" && (
            <>
              {row({
                label: "My profile",
                Icon: UserRound,
                action: () => showDetail("Ben · Local profile"),
              })}
              {row({
                label: "Preferences",
                Icon: Settings,
                action: () =>
                  showDetail(
                    "Language: English · Time zone: " +
                      Intl.DateTimeFormat().resolvedOptions().timeZone,
                  ),
              })}
              {detail && (
                <div className="notice" role="status">
                  {detail}
                </div>
              )}
            </>
          )}
        </div>
      )}
      <div
        className="stage"
        data-pinned={wide && left}
        data-settings={wide && right}
        inert={!!panel}
      >
        <div className="workspace">{children}</div>
        {!config && (
          <button
            className="edit"
            aria-label={layout.label}
            title={layout.label}
            onClick={layout.action}
          >
            {editing ? <Check /> : <SlidersHorizontal />}
          </button>
        )}
      </div>
    </>
  );
}
