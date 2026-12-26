import { readShared } from "./sharedWidgets.mjs";
import { z } from "zod";
import { audit, canAccess, db, pageId } from "./store.mjs";

// Table identifiers come only from the fixed widget registry.
export function dailyLog({
  widget,
  quantities,
  goalKey,
  readDescription,
  writeDescription,
  summary,
  registerCard,
}) {
  const table = widget.toLowerCase();
  if (!["nutrition", "fitness"].includes(table)) throw Error("Invalid log");
  const keys = Object.keys(quantities);
  db.exec(`CREATE TABLE IF NOT EXISTS ${table}(
 page TEXT NOT NULL, day TEXT NOT NULL, id TEXT NOT NULL, entry TEXT NOT NULL,
 revision INTEGER NOT NULL, PRIMARY KEY(page,day,id))`);

  const day = z.strictObject({ page: pageId, date: z.iso.date() });
  const entry = z.strictObject({
    label: z.string().trim().min(1).max(140),
    ...quantities,
  });
  const write = day.extend({
    version: z.number().int().nonnegative(),
    id: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9_-]{1,80}$/),
    entry: entry.nullable(),
  });

  function panel(actor, page) {
    if (actor.name !== "owner" && !canAccess(actor.name, page)) return null;
    const row = readShared(page, widget);
    if (actor.name !== "owner" && !row?.allowed) return null;
    return {
      version: row?.version ?? 0,
      goals: JSON.parse(row?.prefs ?? "{}")[goalKey] ?? {},
    };
  }
  function read(actor, { page, date }) {
    const state = panel(actor, page);
    if (!state) return { error: widget + " access denied." };
    const entries = db
      .prepare(
        `SELECT id,entry FROM shared_${table} WHERE day=? ORDER BY revision DESC`,
      )
      .all(date)
      .map((r) => ({ id: r.id, ...JSON.parse(r.entry) }));
    const totals = {};
    for (const e of entries)
      for (const k of keys)
        if (e[k] != null)
          totals[k] = Math.round(((totals[k] ?? 0) + e[k]) * 10000) / 10000;
    return { page, date, ...state, totals, entries, ...summary?.(page, date) };
  }
  function record(actor, input) {
    const { page, date, id, entry, version } = write.parse(input);
    if (entry && !keys.some((k) => entry[k] != null))
      return { error: "Include at least one logged quantity." };
    db.exec("BEGIN IMMEDIATE");
    try {
      const state = panel(actor, page);
      if (!state || state.version !== version) {
        db.exec("ROLLBACK");
        return {
          error: "Access denied or stale version. Read this day again.",
        };
      }
      if (!entry) {
        const deleted = db
          .prepare(`DELETE FROM shared_${table} WHERE day=? AND id=?`)
          .run(date, id);
        if (!deleted.changes) {
          db.exec("ROLLBACK");
          return { error: "Entry not found." };
        }
      } else {
        db.prepare(
          `INSERT OR REPLACE INTO shared_${table} VALUES(?,?,?,?)`,
        ).run(date, id, JSON.stringify(entry), version + 1);
      }
      db.prepare(
        "UPDATE widget_content SET version=version+1 WHERE widget=?",
      ).run(widget);
      audit(actor.name, "Published · " + page + " · " + widget, version + 1);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return read(actor, input);
  }
  function routes(app) {
    app.get("/api/" + table, (req, res) => {
      const parsed = day.safeParse(req.query);
      if (!parsed.success)
        return res.status(400).json({ error: "Invalid day." });
      res.json(read(req.actor, parsed.data));
    });
    app.post("/api/" + table, (req, res) => {
      const parsed = write.safeParse(req.body);
      if (!parsed.success)
        return res
          .status(400)
          .json({ error: "Check the label and quantities." });
      const result = record(req.actor, parsed.data);
      res.status(result.error ? 409 : 200).json(result);
    });
  }
  function tools(server, actor, result, contact) {
    if (actor.name !== "val") return;
    function readDay(input) {
      const state = read(actor, input);
      audit(
        actor.name,
        (state.error ? "Denied" : "Read") + " " + table + " · " + input.page,
      );
      if (!registerCard || state.error) return result(state);
      const prefs = JSON.parse(readShared(input.page, widget).prefs);
      return {
        ...result(state),
        structuredContent: { ...state, goals: prefs[goalKey] ?? null },
      };
    }
    registerCard?.(server, day, readDay);
    server.registerTool(
      "read_" + table,
      {
        description: readDescription,
        inputSchema: day,
        annotations: { readOnlyHint: true, openWorldHint: false },
        ...(registerCard && {
          _meta: {
            ui: { visibility: ["model", "app"] },
            "openai/widgetAccessible": true,
          },
        }),
      },
      readDay,
    );
    if (!actor.permissions.includes("content")) return;
    server.registerTool(
      "log_" + table,
      {
        description: writeDescription,
        ...(registerCard && { _meta: { ui: { visibility: ["model"] } } }),
        inputSchema: write,
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          openWorldHint: false,
        },
      },
      (input) => {
        const state = record(actor, input);
        if (!state.error) contact(actor, "presenting");
        else audit(actor.name, "Denied " + table + " · " + input.page);
        return result(state);
      },
    );
  }
  return { routes, tools, record };
}
