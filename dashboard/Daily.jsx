import { taskDate, taskGroups } from "./widgetViews.mjs";
import { storage, request } from "./Briefing";
import { useFeed, Source } from "./Feed";
import React, { useState, useEffect, useContext, useRef } from "react";
import { Reply } from "./Reply";
import { Context } from "./Context";
import {
  Mail as Envelope,
  CloudSun,
  ArrowUpRight,
  ArrowDownLeft,
  Shirt,
  CheckCheck,
  Headphones,
  Flag,
} from "lucide-react";
import { GmailPicks } from "./Gmail";
import { names } from "./WidgetSettings";

function localDate() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
function useToday() {
  const [today, set] = useState(localDate);
  useEffect(() => {
    const timer = setInterval(() => set(localDate()), 30000);
    return () => clearInterval(timer);
  }, []);
  return today;
}
function hour(time) {
  const [h, m] = time.split(":");
  return (
    (+h % 12 || 12) + (m === "00" ? "" : ":" + m) + (+h < 12 ? " AM" : " PM")
  );
}
const mailKey = (m) =>
  m.gmailId || m.id || JSON.stringify([m.sender, m.subject]);

export function Mail({
  options,
  content,
  enabled,
  live,
  offline,
  expanded,
  item,
  command,
  version,
  returnHome,
}) {
  const { period } = useContext(Context);
  const mode = options[period.toLowerCase() + "Mode"] || "all";
  const [selected, show] = useState(null);
  const picks = useContext(GmailPicks);
  const gmail = options.gmail ? picks : [];
  const curated = content?.items ?? [];
  const messages = [
    ...curated,
    ...gmail.filter((m) => !curated.some((x) => x.gmailId === m.id)),
  ];
  const current = messages.find((m) => mailKey(m) === selected);
  const [unfiltered, reveal] = useState(false);
  useEffect(() => reveal(false), [mode, period, options.critical]);
  const filtered = messages
    .filter((m) => mode === "all" || mode === (m.mode ?? "work"))
    .filter((x) => !options.critical || x.reason === "critical");
  const items = (unfiltered ? messages : filtered).slice(
    0,
    expanded ? messages.length : options.limit,
  );
  const [remote, setRemote] = useState(null);
  useEffect(() => {
    if (!current) return;
    function receive({ detail }) {
      if (detail.item === current.gmailId || detail.item === current.subject)
        setRemote(detail);
    }
    window.addEventListener("mail-command", receive);
    return () => window.removeEventListener("mail-command", receive);
  }, [current]);
  const presented = useRef(null);
  useEffect(() => {
    if (!expanded || !item || presented.current === command?.at) return;
    const match = curated.find((m) => m.gmailId === item || m.subject === item);
    if (match) {
      presented.current = command.at;
      setRemote(command);
      show(mailKey(match));
    }
  }, [item, expanded, content, command]);
  useEffect(() => {
    if (selected && !current) show(null);
  }, [current, selected]);
  return (
    <section className="daily mail">
      <header>
        <Envelope />
        {names.Mail}
        <small>
          {filtered.length < messages.length ? (
            <button className="showPicks" onClick={() => reveal(!unfiltered)}>
              {unfiltered
                ? "Restore filter"
                : "Show all (" + messages.length + ")"}
            </button>
          ) : (
            (curated.length ? "Val · " : "") + items.length
          )}
        </small>
      </header>
      {offline && (
        <small role="status">
          {live
            ? "Showing last saved mail · Reconnecting…"
            : "Mail unavailable · Reconnecting…"}
        </small>
      )}
      <div className="rows">
        {items.map((m, i) => (
          <button
            className="mailRow"
            key={i}
            title={m.sender + " — " + m.subject}
            data-unread={!!m.unread}
            onClick={() => {
              setRemote(null);
              show(mailKey(m));
            }}
          >
            <b className={"stamp shade" + (i % 4)}>{m.sender[0]}</b>
            <strong>{m.sender}</strong>
            <span>{m.subject}</span>
            {m.reason === "critical" ? (
              <Flag aria-label="Critical" size={14} fill="currentColor" />
            ) : (
              <ArrowUpRight />
            )}
          </button>
        ))}
        {!items.length && !offline && (
          <p>
            {!live
              ? "Loading mail…"
              : messages.length
                ? "No matches for " +
                  [mode !== "all" && mode, options.critical && "critical only"]
                    .filter(Boolean)
                    .join(" · ") +
                  "."
                : enabled
                  ? "Waiting for Val’s picks."
                  : "No shared highlights yet."}
          </p>
        )}
      </div>
      {current && (
        <Reply
          key={selected}
          message={current}
          version={version}
          remote={remote}
          returnHome={returnHome}
          compose={remote?.compose ? remote.at : undefined}
          reviewRequest={
            remote?.review && remote.version === version
              ? { at: remote.at, draft: current.draft }
              : undefined
          }
          close={() => {
            setRemote(null);
            show(null);
          }}
        />
      )}
    </section>
  );
}

export function Ride({ options, content }) {
  const today = useToday();
  const { data: report, error } = useFeed(
    "Ride",
    options,
    content?.date === today ? content : null,
  );
  const degrees = (n) => (options.celsius ? Math.round(((n - 32) * 5) / 9) : n);
  return (
    <section className="daily ride">
      <header>
        <CloudSun />
        {names.Ride}
        <small>
          {report?.city || options.location || options.defaultLocation}
        </small>
      </header>
      {report ? (
        <div className="rows">
          <div className="legs">
            {[report.outbound, report.return].map((leg, i) => (
              <div key={i}>
                <small>
                  {i ? <ArrowDownLeft /> : <ArrowUpRight />}
                  {hour(i ? options.home : options.depart)}
                </small>
                <strong>
                  {options.celsius
                    ? Math.round(((leg.fahrenheit - 32) * 5) / 9)
                    : leg.fahrenheit}
                  °{options.celsius ? "C" : "F"}
                </strong>
                <small>{leg.conditions}</small>
                <b>{leg.wear}</b>
              </div>
            ))}
          </div>
          <div className="wear">
            <Shirt />
            <div>
              <b>Working outside</b>
              <p>
                {report.low != null && (
                  <>
                    Feels like {degrees(report.low)}–{degrees(report.high)}°
                    {options.celsius ? "C" : "F"}.{" "}
                  </>
                )}
                {report.outdoors}
              </p>
              <Source data={report} error={error} />
            </div>
          </div>
        </div>
      ) : (
        <p>{error || "Loading commute forecast…"}</p>
      )}
    </section>
  );
}

const exampleTasks = [
  "Approve the revised estimate",
  "Confirm the parts pickup",
  "Send the team tomorrow’s schedule",
  "Review workshop plans",
].map((title, i) => ({
  id: String(i),
  title,
  critical: i < 3,
  due: ["09:30", "12:00", "15:30", "16:30"][i],
}));
function Dots({ labels, index, choose }) {
  if (labels.length < 2) return null;
  return (
    <div className="slideDots">
      {labels.map((label, i) => (
        <button
          key={i}
          aria-label={label}
          title={label}
          aria-pressed={i === index}
          onClick={() => choose(i)}
        />
      ))}
    </div>
  );
}
export function Tasks({ options, content, live, page, checks, version }) {
  const today = useToday();
  const key = "tasks-" + page + "-demo";
  const [saved, set] = useState(() => {
    const old = JSON.parse(localStorage.getItem(key));
    return old?.date ? { [old.date]: old.ids } : (old ?? {});
  });
  const [index, choose] = useState(0);
  const [paused, pause] = useState(false);
  const [time, tick] = useState(() => new Date().toTimeString().slice(0, 5));
  useEffect(() => {
    const timer = setInterval(
      () => tick(new Date().toTimeString().slice(0, 5)),
      15000,
    );
    return () => clearInterval(timer);
  }, []);
  const [problem, report] = useState("");
  const [busy, lock] = useState(false);
  const migrated = useRef(new Set());
  useEffect(() => {
    if (!live || !content) return;
    // Carry forward existing checkmarks once. A stored uncheck always wins.
    for (const k of Object.keys(localStorage).filter(
      (key) => key.startsWith("tasks-") && key.endsWith("-live"),
    )) {
      const old = JSON.parse(localStorage.getItem(k));
      for (const item of content.items) {
        const day = taskDate(item, content.date);
        if (!(old?.date === day ? old.ids : old?.[day])?.includes(item.id))
          continue;
        const task = item.id,
          ref = JSON.stringify([day, task]);
        if (
          migrated.current.has(ref) ||
          checks?.some((c) => c.day === day && c.task === task)
        )
          continue;
        migrated.current.add(ref);
        request(sessionStorage.getItem(storage), "/task-check", {
          task,
          day,
          done: true,
          initial: true,
          version,
        }).catch(() => migrated.current.delete(ref));
      }
    }
  }, [live, version]);
  async function toggle(t) {
    if (live) {
      lock(true);
      report("");
      try {
        await request(sessionStorage.getItem(storage), "/task-check", {
          task: t.id,
          day: t.date,
          done: !t.done,
          version,
        });
        window.dispatchEvent(new Event("horizon-change"));
      } catch (e) {
        report(e.message);
      } finally {
        lock(false);
      }
      return;
    }

    const ids = saved[t.date] ?? [];
    const next = {
      ...saved,
      [t.date]: t.done ? ids.filter((id) => id !== t.id) : [...ids, t.id],
    };
    localStorage.setItem(key, JSON.stringify(next));
    set(next);
  }
  const tasks = (live ? (content?.items ?? []) : exampleTasks)
    .filter((t) => !options.critical || t.critical)
    .map((t) => {
      const date = taskDate(t, content?.date ?? today);
      return {
        ...t,
        date,
        done: live
          ? !!checks?.find((c) => c.day === date && c.task === t.id)?.done
          : !!saved[date]?.includes(t.id),
      };
    });
  const groups = taskGroups(tasks, today, time, options.daysAhead);
  const labels = [
    names.Tasks,
    "Past due",
    "Next " + options.daysAhead + (options.daysAhead === 1 ? " day" : " days"),
  ];
  const active = options.rotateTasks ? index : 0;
  const items = groups[active];
  const done = items.filter((t) => t.done).length;
  const visible = items
    .filter((t) => !options.hide || !t.done)
    .slice(0, options.limit);
  const next = [1, 2]
    .map((n) => (active + n) % 3)
    .find((i) => groups[i].some((t) => !options.hide || !t.done));
  useEffect(() => {
    if (paused || !options.rotateTasks || next === undefined) return;
    const timer = setTimeout(() => choose(next), 8000);
    return () => clearTimeout(timer);
  }, [paused, options.rotateTasks, next, active]);
  return (
    <section
      className="daily tasks"
      onMouseEnter={() => pause(true)}
      onMouseLeave={() => pause(false)}
    >
      <header>
        <CheckCheck />
        {labels[active]}
        <small>
          {!live && "Sample · "}
          {done}/{items.length}
        </small>
      </header>
      {problem && <small role="alert">{problem}</small>}
      <progress max={items.length || 1} value={done} />
      <div className="rows">
        {visible.map((t) => (
          <label key={JSON.stringify([t.date, t.id])} className="task">
            <input
              type="checkbox"
              disabled={busy}
              checked={t.done}
              onChange={() => toggle(t)}
            />
            <span>{t.title}</span>
            <small>
              {t.date !== today &&
                new Date(t.date + "T12:00").toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}{" "}
              {t.due && hour(t.due)}
            </small>
          </label>
        ))}
        {!visible.length && (
          <p>
            {done
              ? "All caught up."
              : [
                  "No tasks due today.",
                  "Nothing past due.",
                  "No upcoming tasks.",
                ][active]}
          </p>
        )}
      </div>
      {options.rotateTasks && (
        <Dots labels={labels} index={active} choose={choose} />
      )}
    </section>
  );
}

const sampleBooks = [
  {
    title: "The Hobbit",
    author: "J.R.R. Tolkien",
    sampleCover: "51U7W9O0UKL",
    price: 7.49,
    discount: 50,
  },
  {
    title: "Dune",
    author: "Frank Herbert",
    sampleCover: "41rrXYM-wHL",
    price: 5.99,
    discount: 60,
  },
  {
    title: "Project Hail Mary",
    author: "Andy Weir",
    sampleCover: "51POf8gOyLL",
    price: 4.99,
    discount: 75,
  },
];
function displayTitle(book) {
  return /^demo:/i.test(book.title)
    ? book.title
        .replace(/^demo:\s*/i, "")
        .replace(/\s*\([^()]*price[^()]*\)$/i, "")
    : book.title;
}
function Cover({ book }) {
  const title = displayTitle(book);
  const { author, asin, sampleCover } = book;
  const [src, set] = useState(null);
  const token = sessionStorage.getItem(storage);
  useEffect(() => {
    let active = true;
    set(null);
    if (sampleCover)
      set(
        "https://m.media-amazon.com/images/I/" + sampleCover + "._SL500_.jpg",
      );
    else if (token) {
      const query = new URLSearchParams({
        title,
        author,
        ...(asin ? { asin } : {}),
      });
      request(token, "/audiobook-cover?" + query)
        .then((data) => {
          if (active) set(data.url);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [title, author, asin, token, sampleCover]);
  return (
    <div className="album">
      {src ? (
        <img
          src={src}
          referrerPolicy="no-referrer"
          alt={title + " audiobook cover"}
          onError={() => set(null)}
        />
      ) : (
        <Headphones aria-label="Cover unavailable" />
      )}
    </div>
  );
}
export function Books({ options, content, live, expanded, item }) {
  const today = useToday();
  const books = (live ? (content?.items ?? []) : sampleBooks).filter(
    (b) => b.discount >= options.minimum && (!b.expires || b.expires >= today),
  );
  const [index, set] = useState(() =>
    Math.max(
      0,
      books.findIndex((b) => b.title === item),
    ),
  );
  const [paused, pause] = useState(false);
  const count = books.length;
  useEffect(() => {
    if (expanded || !options.rotate || paused || count < 2) return;
    const timer = setInterval(
      () => set((i) => (i + 1) % count),
      options.rotate * 1000,
    );
    return () => clearInterval(timer);
  }, [options.rotate, paused, count, expanded, index]);
  const book = books[index % count];
  if (expanded && book)
    return (
      <div className="library">
        <div>
          <Cover key={book.title} book={book} />
          <b>{book.title}</b>
          <small>{book.author}</small>
        </div>
        <div>
          <h2>Audible deals {live ? "" : "· Sample"}</h2>
          {books.map((entry, i) => (
            <button
              key={i}
              aria-pressed={book === entry}
              onClick={() => set(i)}
            >
              <span>
                {entry.title}
                <small>{entry.author}</small>
              </span>
              <span>
                ${entry.price.toFixed(2)}
                <small>{entry.discount}% off</small>
              </span>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <section
      className="daily books"
      onMouseEnter={() => pause(true)}
      onMouseLeave={() => pause(false)}
    >
      <header>
        <Headphones />
        {names.Books}
        <small>
          {!live
            ? "Sample"
            : book && /^demo:/i.test(book.title)
              ? "Demo price"
              : "USD"}
        </small>
      </header>
      {book ? (
        <>
          <div className="sale" key={book.title}>
            <Cover book={book} />
            <div className="offer">
              <em>{book.discount}% off</em>
              <strong>${book.price.toFixed(2)}</strong>
              <b title={book.title}>{displayTitle(book)}</b>
              <small>{book.author}</small>
            </div>
          </div>
          <Dots
            labels={books.map(displayTitle)}
            index={index % count}
            choose={set}
          />
        </>
      ) : (
        <p>No current deals match your settings.</p>
      )}
    </section>
  );
}
