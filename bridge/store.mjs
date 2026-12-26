import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const db = new DatabaseSync("/data/briefing.sqlite");
db.exec(`
 PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS principals(name TEXT PRIMARY KEY, digest TEXT UNIQUE, scopes TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS widget(id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS briefings(page TEXT PRIMARY KEY, state TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS grants(agent TEXT, page TEXT, label TEXT, PRIMARY KEY(agent,page));
 CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, time TEXT DEFAULT CURRENT_TIMESTAMP, actor TEXT, action TEXT, version INTEGER);
`);
const initial = {
  version: 0,
  locked: false,
  title: "Waiting for a briefing",
  items: [],
  view: "summary",
  priority: "normal",
  position: "bottom",
};
db.exec(
  "INSERT OR IGNORE INTO briefings SELECT 'home',state FROM widget WHERE id=1",
);

export const pageId = z.union([
  z.literal("home"),
  z.literal("notes"),
  z.uuid(),
]);
export const target = z.strictObject({ page: pageId.default("home") });
const grant = z.strictObject({
  page: pageId,
  label: z.string().trim().min(1).max(160),
  allowed: z.boolean(),
});
export function allowedPages(agent) {
  return db
    .prepare("SELECT page,label FROM grants WHERE agent=? ORDER BY label")
    .all(agent);
}
export function canAccess(agent, page) {
  return !!db
    .prepare("SELECT 1 FROM grants WHERE agent=? AND page=?")
    .get(agent, page);
}
export function setGrant(input) {
  const result = grant.safeParse(input);
  if (!result.success) return false;
  const { page, label, allowed } = result.data;
  if (allowed)
    db.prepare("INSERT OR REPLACE INTO grants VALUES('val',?,?)").run(
      page,
      label,
    );
  else db.prepare("DELETE FROM grants WHERE agent='val' AND page=?").run(page);
  audit(
    "owner",
    (allowed ? "Allowed" : "Removed") +
      " Val access · " +
      label +
      " (" +
      page +
      ")",
  );
  return true;
}
export function agentEnabled() {
  return !!db.prepare("SELECT 1 FROM principals WHERE name='val'").get();
}

export const scopes = ["read", "content", "presentation", "placement"];
const hash = (key) => createHash("sha256").update(key).digest("hex");
export function audit(actor, action, version = null) {
  db.prepare("INSERT INTO activity(actor,action,version) VALUES(?,?,?)").run(
    actor,
    action,
    version,
  );
}
export function history() {
  return db.prepare("SELECT * FROM activity ORDER BY id DESC LIMIT 15").all();
}
export function issue(name, permissions) {
  const key = randomBytes(32).toString("base64url");
  db.prepare("INSERT OR REPLACE INTO principals VALUES(?,?,?)").run(
    name,
    hash(key),
    JSON.stringify(permissions),
  );
  audit("owner", "Issued access for " + name);
  return key;
}
export function revoke(name) {
  db.prepare("DELETE FROM principals WHERE name=?").run(name);
  audit("owner", "Revoked access for " + name);
}
export function authenticate(token) {
  const row = db
    .prepare("SELECT name,scopes FROM principals WHERE digest=?")
    .get(hash(token));
  if (row) return { name: row.name, permissions: JSON.parse(row.scopes) };
}

const line = z.string().trim().min(1).max(240);
export const brief = z.strictObject({
  title: line.max(80),
  items: z.array(line).min(1).max(6),
  view: z.enum(["summary", "list"]),
  priority: z.enum(["normal", "important"]),
  position: z.enum(["top", "bottom"]),
});
const version = z.number().int().nonnegative();
export const change = target.extend({ version, brief });
export const override = target.extend({
  version,
  locked: z.boolean(),
  brief: brief.optional(),
});
export function read(page) {
  const row = db.prepare("SELECT state FROM briefings WHERE page=?").get(page);
  return row ? JSON.parse(row.state) : initial;
}
export function apply(actor, request) {
  const owner = actor.name === "owner";
  const parsed = (owner ? override : change).safeParse(request);
  if (!parsed.success) return { status: 400, error: "Invalid briefing format" };
  const { version, brief: content, locked, page } = parsed.data;
  if (!owner && !canAccess(actor.name, page)) {
    audit(actor.name, "Page access denied · " + page);
    return { status: 403, error: "Page access denied" };
  }
  const before = read(page);
  const reject = (status, error) => {
    audit(actor.name, error + " · " + page, before.version);
    return { status, error };
  };
  if (version !== before.version)
    return reject(409, "Version changed. Refresh before editing.");
  if (!owner) {
    if (before.locked) return reject(423, "Owner lock is active");
    const groups = {
      content: ["title", "items"],
      presentation: ["view", "priority"],
      placement: ["position"],
    };
    for (const [permission, fields] of Object.entries(groups)) {
      if (
        !actor.permissions.includes(permission) &&
        fields.some(
          (field) =>
            JSON.stringify(content[field]) !== JSON.stringify(before[field]),
        )
      )
        return reject(403, "Missing permission: " + permission);
    }
  }
  const next = {
    ...before,
    ...content,
    locked: locked ?? before.locked,
    version: version + 1,
    actor: actor.name,
    updated: new Date().toISOString(),
  };
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT OR REPLACE INTO briefings VALUES(?,?)").run(
      page,
      JSON.stringify(next),
    );
    audit(
      actor.name,
      (content
        ? "Updated briefing"
        : locked
          ? "Paused updates"
          : "Resumed updates") +
        " · " +
        page,
      next.version,
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { status: 200, state: next };
}
