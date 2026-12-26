import { PurchaseHistory, PurchasePreview } from "./PurchaseReview";
import React, { useEffect, useState } from "react";
import {
  Heart,
  PackageOpen,
  ShoppingBasket,
  Cat,
  Milk,
  Shirt,
  Coffee,
  Toilet,
  Brush,
  SoapDispenserDroplet,
  Trash2,
  Wind,
  GlassWater,
  Plus,
  ArrowUpRight,
  ChevronDown,
  Check,
  RotateCcw,
  Pencil,
} from "lucide-react";
import { days, inventory, localDay, shift } from "./stock.mjs";
import { request, storage } from "./session";
import "./home-goods.css";

const samples = [
  ["Cat food", 21, 2, 24.99],
  ["Dishwasher detergent", 30, 4, 3.99],
  ["Coffee beans", 21, 6, 14.5],
  ["Laundry detergent", 45, 16, 17.99],
  ["Milk", 7, 4, 3.49],
  ["Toilet paper", 32, 20, 18.99],
  ["Hand soap", 35, 26, 5.49],
  ["Trash bags", 60, 47, 11.99],
  ["Toothpaste", 50, 44, 4.79],
  ["Air filters", 90, 90, 19.95],
];
function preview(today) {
  return samples.map(([name, duration, left, price], id) => ({
    id: String(id),
    name,
    purchased: shift(today, left - duration),
    runsOut: shift(today, left),
    price,
  }));
}
const icons = [
  [/cat|kibble|pet food/i, Cat],
  [/coffee|tea\b/i, Coffee],
  [/laundry|dryer/i, Shirt],
  [/milk/i, Milk],
  [/toilet|tissue/i, Toilet],
  [/soap|detergent|shampoo/i, SoapDispenserDroplet],
  [/trash|garbage/i, Trash2],
  [/air filter/i, Wind],
  [/tooth|brush/i, Brush],
  [/water/i, GlassWater],
];
const nice = (date) =>
  new Date(date + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
function Gauge({ name, percent }) {
  const Icon =
    icons.find(([pattern]) => pattern.test(name))?.[1] ?? PackageOpen;
  const color =
    "hsl(" + percent * 1.39 + " 72% " + (percent > 60 ? 35 : 45) + "%)";
  return (
    <span
      className="supplyRing"
      style={{ "--stockColor": color, "--supply": percent + "%" }}
    >
      <Icon size={17} />
    </span>
  );
}
function usePrices(page, version, auto) {
  const [prices, set] = useState([]);
  useEffect(() => {
    if (!auto) {
      set([]);
      return;
    }
    let active = true,
      timer;
    async function load() {
      let delay = 6 * 3600000;
      try {
        const data = await request(
          sessionStorage.getItem(storage),
          "/home-goods/prices?page=" + page,
        );
        if (active) set(data.prices);
        if (data.loading) delay = 10000;
      } catch {
        delay = 60000;
      }
      if (active) timer = setTimeout(load, delay);
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, version, auto]);
  return prices;
}
function Editor({ draft, busy, save, cancel }) {
  const { item } = draft;
  const [wish, setWish] = useState(!!item.wish);
  const [start, change] = useState(item.purchased || localDay());
  const [end, until] = useState(item.runsOut || shift(start, 30));
  const [duration, period] = useState(days(start, end));
  return (
    <form
      className="supplyForm"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const product = {
          name: data.get("name").trim(),
          ...(wish
            ? { wish: true }
            : { purchased: start, runsOut: end, listed: data.has("listed") }),
        };
        for (const key of ["url", "buyBy", "price"])
          if (data.get(key)?.trim())
            product[key] =
              key === "price" ? Number(data.get(key)) : data.get(key).trim();
        save(draft, product);
      }}
    >
      <label>
        Item name
        <input
          autoFocus
          required
          name="name"
          maxLength={90}
          defaultValue={item.name}
        />
      </label>
      <label className="wideField">
        <input
          type="checkbox"
          checked={wish}
          onChange={(e) => setWish(e.target.checked)}
        />{" "}
        Wish list · Save for later without tracking supply
      </label>
      {!wish && (
        <>
          <label>
            Purchase date
            <input
              required
              type="date"
              value={start}
              onChange={(e) => {
                const v = e.target.value;
                change(v);
                if (v && duration) until(shift(v, duration));
              }}
            />
          </label>
          <label>
            Supply in days
            <input
              required
              min={1}
              max={36500}
              type="number"
              value={duration}
              onChange={(e) => {
                const n = e.target.value;
                period(n);
                if (start && n && +n > 0 && +n <= 36500)
                  until(shift(start, +n));
              }}
            />
          </label>
          <label>
            Runs out
            <input
              required
              type="date"
              min={start ? shift(start, 1) : undefined}
              value={end}
              onChange={(e) => {
                const v = e.target.value;
                until(v);
                if (v && start) period(days(start, v));
              }}
            />
          </label>
          <label>
            Buy by · optional
            <input
              type="date"
              name="buyBy"
              max={end}
              defaultValue={item.buyBy}
            />
          </label>
        </>
      )}
      <label>
        Fallback price · USD
        <input
          type="number"
          name="price"
          min="0"
          step=".01"
          max="999999"
          defaultValue={item.price}
        />
      </label>
      <label className="wideField">
        Product link · optional
        <input
          name="url"
          type="url"
          pattern="https://.*"
          placeholder="https://"
          maxLength="1800"
          defaultValue={item.url}
        />
      </label>
      {!wish && (
        <label className="wideField">
          <input name="listed" type="checkbox" defaultChecked={item.listed} />{" "}
          On shopping list
        </label>
      )}
      <div className="goodsActions wideField">
        <button disabled={busy || (!wish && (!start || !end || end <= start))}>
          Save item
        </button>
        <button type="button" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        {item.id && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("Remove " + item.name + " from Home Goods?"))
                save(draft, null);
            }}
          >
            Remove
          </button>
        )}
      </div>
    </form>
  );
}
const views = {
  all: "All",
  due: "Due",
  shopping_list: "Shopping list",
  wish_list: "Wish list",
  orders: "Orders",
};
export function HomeGoods({
  page,
  options,
  content,
  version,
  expanded,
  item: focus,
  command,
}) {
  const token = sessionStorage.getItem(storage);
  const [today, tick] = useState(() => localDay());
  const [draft, edit] = useState(null);
  const [selected, select] = useState(focus);
  const [busy, lock] = useState(false);
  const [error, report] = useState("");
  const [filter, choose] = useState("All");
  const [local, set] = useState(null);
  useEffect(() => {
    const refresh = () => tick(localDay());
    const timer = setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const data = local && local.version > (version ?? 0) ? local : content;
  const rev = Math.max(local?.version ?? 0, version ?? 0);
  const sample = !data && options.preview;
  const items = data?.items ?? (sample ? preview(today) : []);
  const [demo, previewCart] = useState(false);
  useEffect(() => {
    if (!expanded || !command?.at) return;
    if (command.view === "preview_checkout") {
      previewCart(true);
      return;
    }
    previewCart(false);
    choose(views[command.view] ?? "All");
    select(command.item ?? null);
    report("");
  }, [expanded, command]);
  const wishes = items.filter((i) => i.wish);
  const stocks = inventory(
    items.filter((i) => !i.wish),
    today,
    options.reorderAt,
  );
  const eligible =
    !!token && options.autoPrices && !sample && items.some((p) => p.url);
  const prices = usePrices(page, rev, eligible);
  const due = stocks.filter((s) => s.due);
  const listed = stocks.filter((s) => s.listed);
  const all = [...stocks, ...wishes];
  const visible = !expanded
    ? all.slice(0, options.goodsRows)
    : filter === "Shopping list"
      ? listed
      : filter === "Due"
        ? due
        : filter === "Wish list"
          ? wishes
          : all;
  useEffect(() => {
    if (expanded && focus && selected === focus)
      document
        .querySelector(".goodsFull .stockEntry.open")
        ?.scrollIntoView({ block: "nearest" });
  }, [expanded, focus, selected, filter, version]);
  async function save({ item, version }, next) {
    lock(true);
    report("");
    try {
      const saved = await request(token, "/home-goods", {
        page,
        version,
        item: next,
        id: item.id ?? crypto.randomUUID(),
      });
      set(saved);
      edit(null);
      select(null);
      choose(next?.wish ? "Wish list" : "All");
      window.dispatchEvent(new Event("horizon-change"));
    } catch (err) {
      report(err.message);
    } finally {
      lock(false);
    }
  }
  function begin(item) {
    edit({ item, version: rev });
    report("");
  }
  return (
    <section className={"goods" + (expanded ? " goodsFull" : "")}>
      <header>
        <ShoppingBasket />
        Home Goods<small>{sample ? "Preview" : items.length + " items"}</small>
      </header>
      <div className="supplySummary">
        <b>
          {due.length} to reorder{wishes.length > 0 && " · ♡ " + wishes.length}
        </b>
        <span>
          {sample ? "Example prices" : listed.length + " on shopping list"}
        </span>
      </div>
      {expanded && !draft && (
        <div className="goodsActions">
          {Object.values(views).map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => choose(f)}
            >
              {f}
            </button>
          ))}
          {filter !== "Orders" && (
            <button
              disabled={!token || busy}
              onClick={() =>
                begin({
                  name: "",
                  wish: filter === "Wish list",
                  purchased: today,
                  runsOut: shift(today, 30),
                })
              }
            >
              <Plus />
              Add item
            </button>
          )}
          <button onClick={() => previewCart(true)}>Preview checkout</button>
          {demo && <PurchasePreview close={() => previewCart(false)} />}
        </div>
      )}
      {expanded && sample && (
        <small>
          Example inventory only. Add your first item to replace the preview.
        </small>
      )}
      {error && <div role="alert">{error}</div>}
      {expanded && filter === "Orders" ? (
        <PurchaseHistory key={page} page={page} />
      ) : draft ? (
        <Editor
          {...{ draft, save, busy }}
          cancel={() => {
            edit(null);
            report("");
          }}
        />
      ) : (
        <div className="supplyList" key={filter}>
          {visible.map((s) => {
            const p = items.find((p) => p.id === s.id);
            const { id, ...fields } = p;
            const quote =
              eligible && prices.find((q) => q.id === p.id && q.url === p.url);
            const cost = quote?.price ?? p.price;
            const open = expanded && (selected === s.id || selected === s.name);
            const Tag = expanded ? "button" : "div";
            return (
              <div key={s.id} className={"stockEntry" + (open ? " open" : "")}>
                <Tag
                  className="stockLine"
                  {...(expanded
                    ? {
                        "aria-expanded": open,
                        onClick: () => select(open ? null : s.id),
                      }
                    : {})}
                >
                  {s.wish ? (
                    <Heart size={30} color="#ba436b" fill="#ffdce6" />
                  ) : (
                    <Gauge name={s.name} percent={s.percent} />
                  )}
                  <span className="stockName">
                    <strong title={s.name}>{s.name}</strong>
                    <small className={s.due ? "needsStock" : ""}>
                      {s.wish ? (
                        "Wish list · Someday"
                      ) : (
                        <>
                          {s.listed
                            ? "Listed · "
                            : s.left <= 0
                              ? "Out · "
                              : s.due
                                ? "Reorder · "
                                : ""}
                          {s.order < today ? "Due " : "Buy by "}
                          {nice(s.order)}
                        </>
                      )}
                    </small>
                  </span>
                  <span className="stockCost">
                    <strong>
                      {cost != null
                        ? (quote?.from ? "From " : "") + "$" + cost.toFixed(2)
                        : "—"}
                    </strong>
                    {!s.wish && <small>{Math.round(s.percent)}% left</small>}
                  </span>
                  {expanded && <ChevronDown size={16} />}
                </Tag>
                {open && (
                  <div className="stockDetails">
                    {!s.wish && (
                      <p>
                        Purchased {nice(s.purchased)} ·{" "}
                        {days(s.purchased, s.runsOut)} days of supply · Runs out{" "}
                        {nice(s.runsOut)}
                      </p>
                    )}
                    <p>
                      {sample
                        ? "Example price"
                        : quote
                          ? "Store price checked " +
                            new Date(quote.checked).toLocaleString()
                          : p.price != null
                            ? "Saved price · No live quote"
                            : "No price available"}
                    </p>
                    {!sample && (
                      <div className="goodsActions">
                        {!p.wish && (
                          <>
                            <button
                              disabled={busy}
                              onClick={() =>
                                save(
                                  { item: p, version: rev },
                                  { ...fields, listed: !p.listed },
                                )
                              }
                            >
                              <Check />
                              {p.listed ? "Unlist" : "Add to shopping list"}
                            </button>
                            <button
                              disabled={busy}
                              onClick={() =>
                                begin({
                                  ...p,
                                  purchased: today,
                                  runsOut: shift(
                                    today,
                                    days(p.purchased, p.runsOut),
                                  ),
                                  buyBy: undefined,
                                  listed: false,
                                })
                              }
                            >
                              <RotateCcw />
                              Refill
                            </button>
                          </>
                        )}
                        <button disabled={busy} onClick={() => begin(p)}>
                          <Pencil />
                          Edit
                        </button>
                        {p.url && (
                          <a
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View {new URL(p.url).hostname}
                            <ArrowUpRight />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!visible.length && (
            <p>
              {!token
                ? "Unlock Horizon to see your supplies."
                : filter === "Wish list"
                  ? "Save an idea with Add item or ask Val to add a wish."
                  : !items.length
                    ? "Add a supply or ask Val to log one."
                    : filter === "Due"
                      ? "Nothing due yet."
                      : "Your shopping list is empty."}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
