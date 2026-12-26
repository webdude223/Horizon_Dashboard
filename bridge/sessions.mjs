import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { db, audit, pageId } from "./store.mjs";

db.exec(`CREATE TABLE IF NOT EXISTS logins (
 id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, owner TEXT NOT NULL,
 source TEXT NOT NULL, device TEXT, started INTEGER NOT NULL, seen INTEGER NOT NULL, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS devices (
 id TEXT PRIMARY KEY, label TEXT NOT NULL, display TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL);`);
const digest = (token) => createHash("sha256").update(token).digest("hex");
const lifetime = 30 * 86400000;
const login = z.strictObject({ device: z.uuid().optional() });
const action = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("register"),
    device: z.uuid(),
    label: z.string().trim().min(1).max(48),
    display: pageId.or(z.literal("main")),
    title: z.string().trim().min(1).max(48),
    kind: z.enum(["tv", "computer", "phone"]),
  }),
  z.strictObject({ action: z.literal("logout"), id: z.uuid() }),
  z.strictObject({ action: z.literal("logoutAll") }),
]);
function source(ua) {
  const browser = /Edg/.test(ua)
    ? "Edge"
    : /Firefox/.test(ua)
      ? "Firefox"
      : /Chrome/.test(ua)
        ? "Chrome"
        : /Safari/.test(ua)
          ? "Safari"
          : "Browser";
  const os = ua.match(/iPhone|iPad|Android|Windows|Macintosh|Linux/)?.[0];
  return os ? browser + " · " + os : browser;
}
export function sessionActor(token) {
  const row = db
    .prepare(
      "SELECT id,seen FROM logins WHERE digest=? AND expires>? AND owner=(SELECT digest FROM principals WHERE name='owner')",
    )
    .get(digest(token), Date.now());
  if (!row) return null;
  if (Date.now() - row.seen > 15000)
    db.prepare("UPDATE logins SET seen=? WHERE id=?").run(Date.now(), row.id);
  return { name: "owner", permissions: [], session: row.id };
}
function list(current) {
  return db
    .prepare(
      `SELECT l.id,source,started,seen,expires,d.label,d.kind,d.display,d.title
 FROM logins l LEFT JOIN devices d ON l.device=d.id
 WHERE expires>? AND owner=(SELECT digest FROM principals WHERE name='owner') ORDER BY l.id=? DESC, seen DESC`,
    )
    .all(Date.now(), current)
    .map((row) => ({ ...row, current: row.id === current }));
}
export function sessionRoutes(app, disconnect) {
  app.post("/api/login", (req, res) => {
    const input = login.safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    const device = input.data.device;
    const id = randomUUID(),
      token = randomBytes(32).toString("base64url"),
      now = Date.now();
    db.prepare(
      "DELETE FROM logins WHERE expires<=? OR owner<>(SELECT digest FROM principals WHERE name='owner')",
    ).run(now);
    db.prepare(
      "INSERT INTO logins VALUES(?,?,(SELECT digest FROM principals WHERE name='owner'),?,?,?,?,?)",
    ).run(
      id,
      digest(token),
      source(req.get("user-agent") || ""),
      device ?? null,
      now,
      now,
      now + lifetime,
    );
    audit("owner", "Signed in · " + id.slice(0, 8));
    res.json({ token });
  });
  app.get("/api/sessions", (req, res) => res.json(list(req.actor.session)));
  app.post("/api/sessions", (req, res) => {
    const result = action.safeParse(req.body);
    if (!result.success)
      return res
        .status(400)
        .json({ error: "Check the display and device name." });
    const item = result.data;
    if (item.action === "register") {
      db.prepare("INSERT OR REPLACE INTO devices VALUES(?,?,?,?,?)").run(
        item.device,
        item.label,
        item.display,
        item.title,
        item.kind,
      );
      db.prepare("UPDATE logins SET device=? WHERE id=?").run(
        item.device,
        req.actor.session,
      );
      audit("owner", "Registered display · " + item.label);
    } else {
      const all = item.action === "logoutAll";
      if (all) db.prepare("DELETE FROM logins").run();
      else db.prepare("DELETE FROM logins WHERE id=?").run(item.id);
      disconnect(all ? null : item.id);
      audit(
        "owner",
        all
          ? "Signed out all locations"
          : "Signed out · " + item.id.slice(0, 8),
      );
    }
    res.json(list(req.actor.session));
  });
}
