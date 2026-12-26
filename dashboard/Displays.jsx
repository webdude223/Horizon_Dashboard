import { WidgetManuals } from "./WidgetManuals";
import { AppNotes, GeneralControls, Locations } from "./DisplayControls";
import { maxViews } from "./schedule.mjs";
import { SocialSettings } from "./Integrations";
import { GlobalSettings } from "./Context";
import { Gmail } from "./Gmail";
import { removePage } from "./removePage.mjs";
import { ValSettings, storage, request } from "./Briefing";
import React, { useState, useEffect } from "react";
import {
  Monitor,
  Bot,
  Cable,
  Ellipsis,
  Plus,
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  Pencil,
  Trash2,
  LayoutDashboard,
  NotebookPen,
  Check,
} from "lucide-react";
import "./displays.css";

const storageKey = "horizon-displays-v1";
const initial = {
  categories: [{ id: "personal", name: "Personal" }],
  displays: [
    { id: "main", name: "Main display", category: "personal", seconds: 0 },
  ],
  boards: [
    {
      id: "home",
      name: "Dashboard",
      display: "main",
      theme: localStorage.getItem("theme") || "Pop",
    },
    { id: "notes", name: "Notes", display: "main", theme: "Pop", input: true },
  ],
};

export function useDisplays(edit) {
  const [data, setData] = useState(() => {
    const saved = JSON.parse(localStorage.getItem(storageKey)) ?? initial;
    const home =
      saved.boards.find((b) => b.id === "home") ??
      saved.boards.find((b) => b.display === "main");
    let changed = false;
    for (const [widget, flag] of [
      ["Nutrition", "nutritionAdded"],
      ["Fitness", "fitnessAdded"],
      ["HomeGoods", "homeGoodsAdded"],
    ]) {
      if (saved[flag]) continue;
      if (home?.widgets && !home.widgets.includes(widget))
        home.widgets.push(widget);
      saved[flag] = true;
      changed = true;
    }
    if (!changed) return saved;
    localStorage.setItem(storageKey, JSON.stringify(saved));
    return saved;
  });
  const [route, setRoute] = useState(location.hash);
  useEffect(() => {
    function navigate() {
      edit(false);
      setRoute(location.hash);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const [, page, id] = route.split("/");
  const config = page === "configure";
  const assigned = localStorage.getItem("horizon-assignment");
  const board =
    data.boards.find((b) => b.id === id) ??
    data.boards.find((b) => b.display === assigned) ??
    data.boards[0];
  const display = data.displays.find((d) => d.id === board.display);
  const pages = data.boards.filter((b) => b.display === display.id);
  const index = pages.indexOf(board);
  function go(target, settings = false, replace = false) {
    const hash = "#/" + (settings ? "configure" : "dashboard") + "/" + target;
    edit(false);
    if (replace) history.replaceState(null, "", hash);
    else if (location.hash !== hash) history.pushState(null, "", hash);
    setRoute(hash);
    window.scrollTo(0, 0);
  }
  function update(next) {
    localStorage.setItem(storageKey, JSON.stringify(next));
    setData(next);
  }
  function patch(group, id, changes) {
    update({
      ...data,
      [group]: data[group].map((item) =>
        item.id === id ? { ...item, ...changes } : item,
      ),
    });
  }
  function add(group, parent, name, input) {
    if (
      group === "boards" &&
      data.boards.filter((b) => b.display === parent).length >= maxViews
    )
      return;
    const id = crypto.randomUUID();
    if (group === "categories")
      update({ ...data, categories: [...data.categories, { id, name }] });
    else if (group === "displays") {
      const first = {
        id: crypto.randomUUID(),
        display: id,
        name: "Dashboard",
        theme: board.theme,
        layoutName: board.layoutName,
        lightAt: board.lightAt,
        darkAt: board.darkAt,
      };
      update({
        ...data,
        displays: [
          ...data.displays,
          { id, name, category: parent, seconds: 0 },
        ],
        boards: [...data.boards, first],
      });
      go(first.id);
    } else {
      update({
        ...data,
        boards: [
          ...data.boards,
          {
            id,
            name,
            display: parent,
            theme: board.theme,
            layoutName: board.layoutName,
            lightAt: board.lightAt,
            darkAt: board.darkAt,
            input,
          },
        ],
      });
      go(id);
    }
  }
  function move(item, index) {
    const list = data.boards.filter((b) => b.display === item.display);
    if (!list[index] || list[index] === item) return;
    list.splice(list.indexOf(item), 1);
    list.splice(index, 0, item);
    let position = 0;
    const boards = data.boards.map((b) =>
      b.display === item.display ? list[position++] : b,
    );
    update({ ...data, boards });
  }
  function discard(id) {
    const result = removePage(data, id);
    if (!result) return;
    update(result.next);
    if (board.id === id) go(result.neighbor, config, true);
  }
  function step(delta, automatic = false) {
    go(
      pages[(index + delta + pages.length) % pages.length].id,
      false,
      automatic,
    );
  }
  return {
    data,
    display,
    board,
    pages,
    config,
    go,
    patch,
    add,
    move,
    discard,
    step,
  };
}

function DeletePage({ item, display, last, model, close }) {
  const [confirming, confirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = React.useRef(model);
  latest.current = model;
  const key = sessionStorage.getItem(storage);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      if (key) {
        const { pages } = await request(key, "/access");
        const grant = pages.find((p) => p.page === item.id);
        if (grant)
          await request(key, "/access", {
            page: item.id,
            label: grant.label,
            allowed: false,
          });
      }
      latest.current.discard(item.id);
      close();
    } catch {
      setError(
        "Page kept. Check the owner connection in Configuration and try again.",
      );
      setBusy(false);
    }
  }
  if (!confirming || last)
    return (
      <>
        <button
          className="deletePage"
          disabled={last}
          onClick={() => confirm(true)}
        >
          <Trash2 /> Delete page
        </button>
        {last && <small>Add another page before deleting the last one.</small>}
      </>
    );
  return (
    <div
      className="confirmPage"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) {
          e.stopPropagation();
          confirm(false);
        }
      }}
    >
      <strong>
        Delete “{item.menuLabel ?? item.name}” from {display.name}?
      </strong>
      <small>
        {key
          ? "This removes the page and revokes Val’s access."
          : "This removes the page locally. Unlock Configuration first to also revoke Val’s access."}
      </small>
      {error && <small role="alert">{error}</small>}
      <button autoFocus disabled={busy} onClick={() => confirm(false)}>
        Cancel
      </button>
      <button className="deletePage" disabled={busy} onClick={remove}>
        <Trash2 />
        {busy ? "Deleting…" : "Confirm delete"}
      </button>
    </div>
  );
}

export function Navigation({ model, close }) {
  const { data, board, config, go, add, patch, move } = model;
  const [form, setForm] = useState(null);
  const [menu, setMenu] = useState(null);
  const [folded, fold] = useState([]);
  const [drag, setDrag] = useState(null);
  function startDrag(event, item, index) {
    if (event.button !== 0 || !event.isPrimary) return;
    setMenu(null);
    setForm(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      item,
      index,
      target: index,
      start: event.clientY,
      originTop: event.currentTarget.closest(".treeRow").getBoundingClientRect()
        .top,
      offset: 0,
    });
  }
  function trackDrag(event) {
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId))
      return;
    const group = event.currentTarget.closest(".displayGroup");
    const sidebar = group.closest(".left");
    const bounds = sidebar.getBoundingClientRect();
    if (event.clientY < bounds.top + 30) sidebar.scrollTop -= 12;
    if (event.clientY > bounds.bottom - 30) sidebar.scrollTop += 12;
    const rows = Array.from(group.querySelectorAll(".treeRow"));
    const positions = rows.map((row) =>
      row.parentElement.getBoundingClientRect(),
    );
    const target = positions.filter(
      (box, i) => i !== drag.index && event.clientY > box.top + box.height / 2,
    ).length;
    const origin = positions[drag.index];
    const offset = event.clientY - drag.start + drag.originTop - origin.top;
    setDrag({ ...drag, target, offset });
  }
  function visit(id, settings = false) {
    setMenu(null);
    setForm(null);
    close();
    go(id, settings);
  }
  function create(group, parent) {
    setMenu(null);
    setForm({ group, parent });
  }
  function submit(e) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const name = fields.get("name").trim();
    if (!name) return;
    if (form.item) patch(form.group, form.item.id, { menuLabel: name });
    else {
      add(form.group, form.parent, name, fields.has("input"));
      fold(folded.filter((id) => id !== form.parent));
      if (form.group !== "categories") close();
    }
    setForm(null);
  }
  function editor(group, parent, item) {
    if (form?.group !== group || form.parent !== parent || form.item !== item)
      return null;
    const label = {
      categories: "Category",
      displays: "Display",
      boards: "Dashboard",
    }[group];
    return (
      <form className="nameForm" onSubmit={submit}>
        <input
          autoFocus
          required
          pattern=".*\S.*"
          name="name"
          maxLength={48}
          defaultValue={item?.menuLabel ?? item?.name}
          aria-label={label + " name"}
          placeholder={label + " name"}
        />
        {group === "boards" && !item && (
          <label>
            <input type="checkbox" name="input" /> Include notes input
          </label>
        )}
        <div>
          <button type="submit">
            <Check />
            {item ? "Save" : "Add"}
          </button>
          <button type="button" onClick={() => setForm(null)}>
            Cancel
          </button>
        </div>
      </form>
    );
  }
  return (
    <>
      <div className="treeTitle">
        Displays
        <button
          title="Add category"
          aria-label="Add category"
          onClick={() => create("categories")}
        >
          <Plus />
        </button>
      </div>
      {editor("categories")}
      {data.categories.map((category) => (
        <div key={category.id} className="category">
          <div className="treeTitle">
            {category.name}
            <button
              title="Add display"
              aria-label={"Add display to " + category.name}
              onClick={() => create("displays", category.id)}
            >
              <Plus />
            </button>
          </div>
          {editor("displays", category.id)}
          {data.displays
            .filter((d) => d.category === category.id)
            .map((d) => {
              const list = data.boards.filter((b) => b.display === d.id);
              const expanded = !folded.includes(d.id);
              return (
                <div key={d.id} className="displayGroup">
                  <button
                    className="displayName"
                    aria-expanded={expanded}
                    onClick={() =>
                      fold(
                        expanded
                          ? [...folded, d.id]
                          : folded.filter((id) => id !== d.id),
                      )
                    }
                  >
                    <Monitor />
                    <span>{d.name}</span>
                    <ChevronDown />
                  </button>
                  {expanded && (
                    <>
                      {list.map((item, i) => (
                        <div key={item.id}>
                          <div
                            className="treeRow"
                            style={
                              drag?.item === item
                                ? {
                                    transform:
                                      "translateY(" + drag.offset + "px)",
                                  }
                                : undefined
                            }
                            data-moving={drag?.item === item}
                            data-drop={
                              drag?.item.display === d.id &&
                              drag.target === i &&
                              drag.index !== i
                                ? i < drag.index
                                  ? "before"
                                  : "after"
                                : undefined
                            }
                            data-active={!config && item.id === board.id}
                          >
                            {list.length > 1 && (
                              <button
                                className="reorder"
                                aria-label={"Drag to reorder " + item.name}
                                title="Drag to reorder"
                                onPointerDown={(e) => startDrag(e, item, i)}
                                onPointerMove={trackDrag}
                                onPointerUp={() => {
                                  if (drag) move(item, drag.target);
                                  setDrag(null);
                                }}
                                onLostPointerCapture={() => setDrag(null)}
                                onKeyDown={(e) => {
                                  if (
                                    e.key === "ArrowUp" ||
                                    e.key === "ArrowDown"
                                  ) {
                                    e.preventDefault();
                                    move(
                                      item,
                                      i + (e.key === "ArrowUp" ? -1 : 1),
                                    );
                                  }
                                }}
                              >
                                <Menu />
                              </button>
                            )}
                            <button
                              className="boardLink"
                              onClick={() => visit(item.id)}
                            >
                              <span>{item.menuLabel ?? item.name}</span>
                            </button>
                            <button
                              aria-label={
                                "Options for " + (item.menuLabel ?? item.name)
                              }
                              aria-expanded={menu === item.id}
                              onClick={() => {
                                setForm(null);
                                setMenu(menu === item.id ? null : item.id);
                              }}
                            >
                              <Ellipsis />
                            </button>
                          </div>
                          {menu === item.id && (
                            <div className="options">
                              <button
                                onClick={() => {
                                  setForm({ group: "boards", item });
                                  setMenu(null);
                                }}
                              >
                                <Pencil />
                                Rename menu item
                              </button>
                              {item.menuLabel && (
                                <button
                                  onClick={() => {
                                    patch("boards", item.id, {
                                      menuLabel: null,
                                    });
                                    setMenu(null);
                                  }}
                                >
                                  Use dashboard title
                                </button>
                              )}
                              <DeletePage
                                item={item}
                                display={d}
                                last={list.length === 1}
                                model={model}
                                close={() => setMenu(null)}
                              />
                            </div>
                          )}
                          {editor("boards", undefined, item)}
                        </div>
                      ))}
                      <button
                        className="newBoard"
                        disabled={list.length >= maxViews}
                        onClick={() => create("boards", d.id)}
                      >
                        <Plus />
                        {list.length >= maxViews
                          ? "12 views · Limit reached"
                          : "Add dashboard"}
                      </button>
                      {editor("boards", d.id)}
                    </>
                  )}
                </div>
              );
            })}
        </div>
      ))}
      <button className="addCategory" onClick={() => create("categories")}>
        <Plus />
        New category
      </button>
      <button
        className="configure"
        aria-pressed={config}
        onClick={() => visit(board.id, !config)}
      >
        {config ? (
          <>
            <LayoutDashboard />
            Back to dashboard
          </>
        ) : (
          <>
            <Settings />
            Configuration
          </>
        )}
      </button>
    </>
  );
}

export function Pager({ model }) {
  const { pages, board, go, step } = model;
  useEffect(() => {
    const dot = document.querySelector(".dots [aria-current]");
    if (dot)
      dot.parentElement.scrollLeft =
        dot.offsetLeft -
        dot.parentElement.offsetLeft -
        (dot.parentElement.clientWidth - dot.offsetWidth) / 2;
  }, [board.id, pages.length]);
  if (pages.length < 2) return null;
  return (
    <div className="pager">
      <button aria-label="Previous dashboard" onClick={() => step(-1)}>
        <ChevronLeft />
      </button>
      <div className="dots">
        {pages.map((b) => (
          <button
            key={b.id}
            aria-label={"Show " + b.name}
            title={b.name}
            aria-current={b === board ? "page" : undefined}
            onClick={() => go(b.id)}
          >
            <i />
          </button>
        ))}
      </div>
      <button aria-label="Next dashboard" onClick={() => step(1)}>
        <ChevronRight />
      </button>
    </div>
  );
}

export function Notes({ board }) {
  const key = "horizon-note-" + board.id;
  const [text, setText] = useState(() => localStorage.getItem(key) || "");
  return (
    <label className="notes">
      <NotebookPen />
      Notes
      <textarea
        placeholder="Write a note…"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          localStorage.setItem(key, e.target.value);
        }}
      />
      <small>Saved in this browser</small>
    </label>
  );
}

const configTabs = [
  ["displays", "Displays", Monitor],
  ["general", "General", Settings],
  ["agents", "AI agents", Bot],
  ["widgets", "Widgets", LayoutDashboard],
  ["connections", "Connections", Cable],
  ["notes", "Notes", NotebookPen],
];
export function Configuration({ model, picks, setPicks, connection }) {
  const { board, data, patch, go } = model;
  const [token, setToken] = useState(() => sessionStorage.getItem(storage));
  const [current, select] = useState(
    () =>
      location.hash.split("/")[3] ||
      sessionStorage.getItem("config-tab") ||
      "displays",
  );
  const [target, chooseDisplay] = useState(model.display.id);
  const active = configTabs.some(([id]) => id === current)
    ? current
    : "displays";
  function switchTab(id) {
    sessionStorage.setItem("config-tab", id);
    history.replaceState(null, "", "#/configure/" + board.id + "/" + id);
    select(id);
  }
  return (
    <div className="configuration">
      <nav>
        <h1>Configuration</h1>
        <button onClick={() => go(board.id)}>
          <ChevronLeft />
          Dashboard
        </button>
      </nav>
      <div className="configTabs" role="tablist" aria-label="Configuration">
        {configTabs.map(([id, label, Icon], index) => (
          <button
            key={id}
            id={"tab-" + id}
            role="tab"
            aria-controls={"panel-" + id}
            aria-selected={active === id}
            tabIndex={active === id ? 0 : -1}
            onClick={() => switchTab(id)}
            onKeyDown={(e) => {
              const n = configTabs.length;
              const to = {
                ArrowLeft: (index + n - 1) % n,
                ArrowRight: (index + 1) % n,
                Home: 0,
                End: n - 1,
              }[e.key];
              if (typeof to !== "number") return;
              e.preventDefault();
              switchTab(configTabs[to][0]);
              e.currentTarget.parentElement.children[to].focus();
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="panel-displays"
        aria-labelledby="tab-displays"
        className="configPanel"
        hidden={active !== "displays"}
      >
        <Locations
          token={token}
          key={token ? "on" : "off"}
          model={model}
          unlock={() => switchTab("agents")}
        />
        <div className="settingsCards">
          {data.displays.map((display) => (
            <div key={display.id}>
              <h2>
                <Monitor />
                {display.name}
              </h2>
              <label>
                Category
                <select
                  value={display.category}
                  onChange={(e) =>
                    patch("displays", display.id, { category: e.target.value })
                  }
                >
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Automatic rotation
                <select
                  value={display.seconds}
                  onChange={(e) =>
                    patch("displays", display.id, {
                      seconds: Number(e.target.value),
                    })
                  }
                >
                  {[0, 10, 30, 60, 300].map((n) => (
                    <option key={n} value={n}>
                      {n ? n + " seconds" : "Off"}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                {data.boards.filter((b) => b.display === display.id).length}/12
                views · Rotation pauses when a daily schedule is set.
              </small>
              <button
                onClick={() => {
                  chooseDisplay(display.id);
                  switchTab("general");
                }}
              >
                Manage daily schedule
              </button>
            </div>
          ))}
        </div>
      </div>
      <div
        role="tabpanel"
        id="panel-general"
        aria-labelledby="tab-general"
        className="configPanel"
        hidden={active !== "general"}
      >
        <GeneralControls
          model={model}
          selected={target}
          select={chooseDisplay}
        />
        <GlobalSettings />
      </div>
      <div
        role="tabpanel"
        id="panel-notes"
        className="configPanel"
        aria-labelledby="tab-notes"
        hidden={active !== "notes"}
      >
        <AppNotes />
      </div>
      <div
        role="tabpanel"
        id="panel-agents"
        aria-labelledby="tab-agents"
        className="configPanel"
        hidden={active !== "agents"}
      >
        <ValSettings model={model} onAuth={setToken} />
      </div>
      <div
        role="tabpanel"
        id="panel-widgets"
        aria-labelledby="tab-widgets"
        className="configPanel"
        hidden={active !== "widgets"}
      >
        <WidgetManuals
          key={token ? "on" : "off"}
          token={token}
          unlock={() => switchTab("agents")}
        />
      </div>
      <div
        role="tabpanel"
        id="panel-connections"
        aria-labelledby="tab-connections"
        className="configPanel"
        hidden={active !== "connections"}
      >
        <Gmail connection={connection} picks={picks} setPicks={setPicks} />
        <SocialSettings
          key={token ? "unlocked" : "locked"}
          token={token}
          unlock={() => switchTab("agents")}
        />
      </div>
    </div>
  );
}
