import { PurchaseReview } from "./PurchaseReview";
import { HomeGoods } from "./HomeGoods";
import { Fitness } from "./Fitness";
import { Nutrition } from "./Nutrition";
import { migrate } from "./session";
import { ValSettings } from "./Briefing";
import React, { useLayoutEffect, useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { snapLayout } from "./layout.mjs";
import { GridStack } from "gridstack";
import "gridstack/dist/gridstack.min.css";
import "@fontsource-variable/manrope";
import {
  Mountain,
  Monitor,
  Tv,
  Smartphone,
  Minus,
  Clock3,
  Eclipse,
  Blocks,
  RotateCcw,
  Plus,
} from "lucide-react";
import { Clock, Weather, Stock } from "./widgets";
import "./style.css";
import { useDisplays, Pager, Configuration, Notes } from "./Displays";
import Shell from "./Shell";
import {
  Context,
  useContextSettings,
  Social,
  Messages,
  Sleep,
} from "./Context";

import { Mail, Ride, Tasks, Books } from "./Daily";
import { Card, names, useWidgets } from "./WidgetSettings";
import { GoogleConnection, GmailPicks } from "./Gmail";
import "./display-mode.css";
const widgets = {
  Clock,
  Weather,
  Stock,
  Mail,
  Ride,
  Tasks,
  Books,
  Social,
  Messages,
  Sleep,
  Nutrition,
  Fitness,
  HomeGoods,
};
const themes = {
  Vista: Mountain,
  Noir: Eclipse,
  Pop: Blocks,
  System: Monitor,
  "Time of day": Clock3,
};
const darkSystem = matchMedia("(prefers-color-scheme: dark)");
function useTheme({ theme, lightAt = "07:00", darkAt = "19:00" }) {
  const [systemDark, setSystemDark] = useState(darkSystem.matches);
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    function sync() {
      setSystemDark(darkSystem.matches);
      setNow(new Date());
    }
    sync();
    darkSystem.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    const timer = theme === "Time of day" ? setInterval(sync, 10000) : null;
    return () => {
      clearInterval(timer);
      darkSystem.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [theme]);
  if (theme === "System") return systemDark ? "Noir" : "Pop";
  if (theme !== "Time of day") return theme;
  const time = now.toTimeString().slice(0, 5);
  const light =
    lightAt < darkAt
      ? time >= lightAt && time < darkAt
      : time >= lightAt || time < darkAt;
  return light ? "Pop" : "Noir";
}
const screens = {
  tv: { title: "TV", icon: Tv, defaultZoom: 130 },
  computer: { title: "Computer", icon: Monitor, defaultZoom: 100 },
  phone: { title: "Phone", icon: Smartphone, defaultZoom: 100 },
};

function ScreenSettings({ display, patch, screen, zoom }) {
  const { defaultZoom } = screens[screen];
  function magnify(value) {
    patch("displays", display.id, {
      magnification: { ...display.magnification, [screen]: value },
    });
  }
  return (
    <div className="screenSettings">
      <div className="screenChoice">
        <strong>{display.name} · Screen</strong>
        <div className="themes" role="group" aria-label="Screen type">
          {Object.entries(screens).map(([id, { title, icon: Icon }]) => (
            <button
              key={id}
              aria-pressed={id === screen}
              onClick={() => patch("displays", display.id, { screen: id })}
            >
              <Icon />
              {title}
            </button>
          ))}
        </div>
      </div>
      <div className="screenChoice">
        <strong>Magnification</strong>
        <div className="scaleButtons" role="group" aria-label="Magnification">
          <button
            aria-label="Zoom out"
            disabled={zoom <= 80}
            onClick={() => magnify(zoom - 10)}
          >
            <Minus />
          </button>
          <output aria-live="polite">{zoom}%</output>
          <button
            aria-label="Zoom in"
            disabled={zoom >= 170}
            onClick={() => magnify(zoom + 10)}
          >
            <Plus />
          </button>
          <button
            disabled={zoom === defaultZoom}
            onClick={() => magnify(defaultZoom)}
          >
            Reset
          </button>
        </div>
      </div>
      <small>
        {screen === "tv"
          ? "Larger widgets and fewer controls for voice use."
          : screen === "phone"
            ? "One column for smaller screens."
            : "Full controls with a responsive layout."}{" "}
        Applies to all pages on this display.
      </small>
    </div>
  );
}

function DisplaySettings({ board, patch, display, screen, zoom, columns }) {
  const { lightAt = "07:00", darkAt = "19:00" } = board;
  function update(changes) {
    patch("boards", board.id, changes);
  }
  return (
    <div className="appearance">
      <ScreenSettings {...{ display, patch, screen, zoom }} />
      <h2>Page display settings</h2>
      <div className="screenChoice">
        <strong>Columns</strong>
        <div className="themes columns" role="group" aria-label="Columns">
          {[2, 3, 4].map((n) => (
            <button
              key={n}
              aria-label={n + " columns"}
              aria-pressed={(columns === 1 ? board.columns : columns) === n}
              onClick={() => update({ columns: n })}
            >
              <span aria-hidden="true">
                {Array.from({ length: n }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              {n}
            </button>
          ))}
        </div>
        {columns === 1 && (
          <small>
            One column on small screens. This choice applies to wider screens.
          </small>
        )}
      </div>
      <div className="themes">
        {Object.entries(themes).map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={name === board.theme}
            onClick={() =>
              update({
                theme: name,
                layoutName: presets[name]
                  ? name
                  : (board.layoutName ??
                    (presets[board.theme] ? board.theme : "Pop")),
              })
            }
          >
            <Icon />
            {name}
          </button>
        ))}
      </div>
      {board.theme === "System" && (
        <small>
          Follows your device appearance. Light uses Pop and dark uses Noir.
        </small>
      )}
      {board.theme === "Time of day" && (
        <div className="schedule">
          <label>
            Light · Pop
            <input
              type="time"
              value={lightAt}
              onChange={(e) =>
                e.target.value && update({ lightAt: e.target.value })
              }
            />
          </label>
          <label>
            Dark · Noir
            <input
              type="time"
              value={darkAt}
              onChange={(e) =>
                e.target.value && update({ darkAt: e.target.value })
              }
            />
          </label>
          {lightAt === darkAt ? (
            <small>Choose different start times to switch modes.</small>
          ) : null}
        </div>
      )}
    </div>
  );
}
const presets = {
  Vista: [
    [0, 0, 12, 5],
    [0, 5, 6, 4],
    [6, 5, 6, 4],
  ],
  Noir: [
    [0, 0, 6, 8],
    [6, 0, 6, 4],
    [6, 4, 6, 4],
  ],
  Pop: [
    [5, 0, 7, 4],
    [0, 0, 5, 8],
    [5, 4, 7, 4],
  ],
};
function Board({
  theme,
  editing,
  mobile,
  columns,
  scale,
  setVisible,
  board,
  patch,
  context,
}) {
  const { active, period } = context;
  function setActive(ids, lastHidden = null) {
    if (lastHidden) {
      localStorage.setItem(
        key + "-undo",
        JSON.stringify({ id: lastHidden, items: current.current }),
      );
    }
    patch("boards", board.id, { widgets: ids, lastHidden });
  }
  const layoutName = board.layoutName ?? (presets[board.theme] ? theme : "Pop");
  const baseKey =
    "horizon-v1-" +
    (board.id === "home" ? "" : board.id + "-") +
    layoutName +
    (mobile ? "-phone" : "-wide");
  const model = useWidgets(board.id, context.global.location);
  const key = baseKey + "-columns-" + columns;
  function undoHide(id) {
    const before = JSON.parse(localStorage.getItem(key + "-undo"));
    if (
      before?.id === id &&
      before.items.length === active.length + 1 &&
      before.items.every((it) => it.id === id || active.includes(it.id))
    ) {
      localStorage.setItem(key, JSON.stringify(before.items));
    }
    setActive([...active, id]);
  }
  const ordered = Object.keys(widgets).filter((id) => active.includes(id));
  const [items, setItems] = useState(() => {
    const read = (k) => JSON.parse(localStorage.getItem(k));
    const saved = read(key);
    if (saved) return snapLayout(ordered, columns, saved);
    const previous = Number(localStorage.getItem(baseKey + "-last-grid"));
    if (previous)
      return snapLayout(
        ordered,
        columns,
        read(baseKey + "-columns-" + previous) ?? [],
        previous,
      );
    const old =
      baseKey + "-" + (board.preview || period) + "-" + active.join(".");
    const large = window.innerWidth >= 1200;
    const prior =
      read(old + (large ? "-large" : "")) ??
      read(old + (large ? "" : "-large")) ??
      read(baseKey) ??
      [];
    return snapLayout(ordered, columns, prior, 12);
  });
  const [revision, refresh] = useState(0);
  const root = useRef();
  const grid = useRef();
  const current = useRef(items);
  const cellHeight = Math.round((mobile ? 74 : 78) * scale);
  function persist(next) {
    setVisible(next.map((item) => item.id));
    current.current = next;
    setItems(next);
    localStorage.setItem(key, JSON.stringify(next));
    localStorage.setItem(baseKey + "-last-grid", String(columns));
  }
  function replace(next) {
    localStorage.removeItem(key + "-undo");
    persist(next);
    refresh((n) => n + 1);
  }
  useLayoutEffect(() => {
    const layout = GridStack.init(
      {
        column: columns,
        margin: 10,
        cellHeight,
        handle: ".drag",
        alwaysShowResizeHandle: true,
        staticGrid: !editing,
        resizable: { handles: mobile ? "s" : "se" },
      },
      root.current,
    );
    grid.current = layout;
    function savePositions() {
      persist(
        current.current.map((item) => {
          const { x, y, w, h } = layout.engine.nodes.find(
            (node) => node.id === item.id,
          );
          return { id: item.id, x, y, w, h };
        }),
      );
    }
    savePositions();
    let alive = true;
    layout.on("dragstop resizestop", () => {
      // Let GridStack finish the interaction before closing holes.
      queueMicrotask(() => {
        if (!alive) return;
        localStorage.removeItem(key + "-undo");
        layout.compact();
        savePositions();
      });
    });
    return () => {
      alive = false;
      layout.destroy(false);
    };
  }, [revision]);
  useLayoutEffect(() => {
    grid.current.cellHeight(cellHeight);
  }, [cellHeight]);
  useLayoutEffect(() => {
    grid.current.setStatic(!editing);
  }, [editing, revision]);
  const missing = Object.keys(widgets).filter((id) => !active.includes(id));
  const undo = missing.includes(board.lastHidden) ? board.lastHidden : null;
  return (
    <>
      {editing && (
        <aside>
          <span>
            {mobile
              ? "Drag to reorder. Resize from the bottom."
              : "Drag by the handle. Resize from the lower right."}
          </span>
          {undo && (
            <button className="undoWidget" onClick={() => undoHide(undo)}>
              <RotateCcw />
              Undo hide · {names[undo]}
            </button>
          )}
          {missing
            .filter((id) => id !== undo)
            .map((id) => (
              <button key={id} onClick={() => setActive([...active, id])}>
                <Plus />
                {names[id]}
              </button>
            ))}
          <button onClick={() => replace(snapLayout(ordered, columns))}>
            <RotateCcw />
            Reset layout
          </button>
        </aside>
      )}
      <div className="grid-stack" key={revision} ref={root}>
        {items.map(({ id, x, y, w, h }) => {
          const Widget = widgets[id];
          return (
            <div
              className="grid-stack-item"
              key={id}
              gs-id={id}
              gs-x={x}
              gs-y={y}
              gs-w={w}
              gs-h={h}
              gs-min-w="1"
              gs-min-h="4"
            >
              <Card
                {...{ id, Widget, theme, model, editing }}
                remove={() =>
                  setActive(
                    active.filter((item) => item !== id),
                    id,
                  )
                }
              />
            </div>
          );
        })}
      </div>
    </>
  );
}

function App() {
  const connection = useRef({ token: null, messages: null });
  const [picks, setPicks] = useState([]);
  const [visible, setVisible] = useState([]);
  const [editing, edit] = useState(false);
  const model = useDisplays(edit);
  const { board, config, patch, display } = model;
  const theme = useTheme(board);
  const context = useContextSettings(board);
  const [width, setWidth] = useState(window.innerWidth);
  const screen = display.screen ?? (width <= 740 ? "phone" : "computer");
  const zoom = display.magnification?.[screen] ?? screens[screen].defaultZoom;
  const scale = zoom / 100;
  const [available, setAvailable] = useState(width);
  useLayoutEffect(() => {
    const stage = document.querySelector(".stage");
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  const mobile = screen === "phone" || available / scale <= 740;
  const columns = mobile
    ? 1
    : (board.columns ?? (available / scale >= 1200 ? 3 : 2));
  useLayoutEffect(() => {
    if (!config && !board.widgets)
      patch("boards", board.id, { widgets: context.active });
  }, [config, board.id]);
  useLayoutEffect(() => {
    // Modals render outside <main> and share the display's reading scale.
    document.documentElement.dataset.screen = screen;
    document.documentElement.style.setProperty("--display-scale", scale);
  }, [screen, scale]);
  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return (
    <Context.Provider value={context}>
      <main className={theme} data-view={config ? "config" : "dashboard"}>
        <Shell {...{ visible, editing, edit, model }}>
          {config ? (
            <Configuration
              key={board.id}
              model={model}
              connection={connection}
              picks={picks}
              setPicks={setPicks}
            />
          ) : (
            <>
              {context.active.includes("HomeGoods") && (
                <PurchaseReview key={board.id} page={board.id} />
              )}
              <nav className="boardNav">
                <h1 title={board.name}>{board.name}</h1>
                <small>{context.period}</small>
              </nav>
              {editing && (
                <DisplaySettings
                  {...{ board, patch, display, screen, zoom, columns }}
                />
              )}
              {board.input && <Notes key={board.id} board={board} />}
              <div className="homeFlow">
                {!context.active.length && (
                  <p>Choose widgets in the right menu to show them here.</p>
                )}
                <GoogleConnection.Provider value={connection}>
                  <GmailPicks.Provider value={picks}>
                    <Board
                      key={
                        board.id +
                        theme +
                        mobile +
                        columns +
                        context.active.join(",")
                      }
                      {...{
                        theme,
                        mobile,
                        columns,
                        scale,
                        editing,
                        setVisible,
                        board,
                        patch,
                        context,
                      }}
                    />
                  </GmailPicks.Provider>
                </GoogleConnection.Provider>
              </div>
              <Pager model={model} />
            </>
          )}
        </Shell>
      </main>
    </Context.Provider>
  );
}
function Start() {
  const [locked, lock] = useState(() => !!sessionStorage.getItem("signed-out"));
  if (locked)
    return (
      <main className="signedOut">
        <h1>Horizon · Signed out</h1>
        <ValSettings
          model={{ board: {}, data: { boards: [], displays: [] } }}
          onAuth={() => lock(false)}
        />
      </main>
    );
  return <App />;
}
migrate().then(() =>
  createRoot(document.getElementById("root")).render(<Start />),
);
