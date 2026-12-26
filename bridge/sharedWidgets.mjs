import { db } from "./store.mjs";

// This bridge serves a single owner. Page IDs scope access and presentation only.
const sources = {
  Weather: ["automatic", "location"],
  Ride: ["automatic", "location", "depart", "home"],
  Stock: ["automatic", "symbol"],
  Nutrition: ["goals"],
  Fitness: ["fitnessGoals"],
  HomeGoods: ["reorderAt"],
  Sleep: ["bedtime", "reminder"],
};
function splitPrefs(widget, prefs) {
  const shared = {},
    local = {};
  for (const [key, value] of Object.entries(prefs))
    (sources[widget]?.includes(key) ? shared : local)[key] = value;
  return { shared, local };
}
export function initializeShared(names) {
  db.exec(`CREATE TABLE IF NOT EXISTS widget_content(
 widget TEXT PRIMARY KEY,version INTEGER NOT NULL DEFAULT 0,payload TEXT,prefs TEXT NOT NULL DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS task_checks(day TEXT,task TEXT,done INTEGER NOT NULL,PRIMARY KEY(day,task));
 CREATE TABLE IF NOT EXISTS account_location(id INTEGER PRIMARY KEY CHECK(id=1),location TEXT);
 BEGIN IMMEDIATE`);
  try {
    for (const name of names) {
      if (db.prepare("SELECT 1 FROM widget_content WHERE widget=?").get(name))
        continue;
      // Retain original page rows as the pre-migration snapshot. Prefer real data over empty copies.
      const rows = db
        .prepare(
          `SELECT * FROM panels WHERE widget=? ORDER BY payload IS NOT NULL DESC,
   (SELECT max(id) FROM activity WHERE action='Published · '||panels.page||' · '||panels.widget) DESC,
   version DESC,page='home' DESC`,
        )
        .all(name);
      const shared = Object.assign(
        {},
        ...rows
          .slice()
          .reverse()
          .map((r) => splitPrefs(name, JSON.parse(r.prefs)).shared),
      );
      db.prepare(
        "INSERT INTO widget_content(widget,version,payload,prefs) VALUES(?,?,?,?)",
      ).run(
        name,
        Math.max(0, ...rows.map((r) => r.version)),
        rows[0]?.payload ?? null,
        JSON.stringify(shared),
      );
      if (name === "Nutrition" || name === "Fitness") {
        const table = name.toLowerCase();
        db.exec(`CREATE TABLE shared_${table}(day TEXT,id TEXT,entry TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(day,id));
      INSERT OR IGNORE INTO shared_${table} SELECT day,id,entry,revision FROM ${table} ORDER BY revision DESC,page='home' DESC`);
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function readShared(page, widget) {
  return db
    .prepare(
      `SELECT c.*,p.allowed FROM widget_content c LEFT JOIN panels p ON p.widget=c.widget AND p.page=? WHERE c.widget=?`,
    )
    .get(page, widget);
}
export function viewWidgets(page) {
  const rows = db
    .prepare(
      `SELECT c.*,p.allowed,p.prefs AS viewPrefs,
 (SELECT unixepoch(time)*1000 FROM activity WHERE actor='val' AND action GLOB 'Published · * · '||c.widget ORDER BY id DESC LIMIT 1) publishedAt
 FROM widget_content c LEFT JOIN panels p ON p.widget=c.widget AND p.page=?`,
    )
    .all(page);
  return Object.fromEntries(
    rows.map((r) => [
      r.widget,
      {
        allowed: !!r.allowed,
        version: r.version,
        publishedAt: r.publishedAt,
        payload: JSON.parse(r.payload),
        prefs: {
          ...splitPrefs(r.widget, JSON.parse(r.viewPrefs ?? "{}")).local,
          ...JSON.parse(r.prefs),
        },
      },
    ]),
  );
}
export function setPreferences({ page, widget, prefs, allowed, version }) {
  const { shared, local } = splitPrefs(widget, prefs);
  db.exec("BEGIN IMMEDIATE");
  try {
    const current = readShared(page, widget);
    if (version != null && version !== current.version) {
      db.exec("ROLLBACK");
      return false;
    }
    const old = JSON.parse(current.prefs);
    const reset =
      widget === "Ride" &&
      ["depart", "home", "location"].some((k) => old[k] !== shared[k]);
    db.prepare(
      `UPDATE widget_content SET prefs=?,version=version+1,payload=CASE WHEN ? THEN NULL ELSE payload END WHERE widget=?`,
    ).run(JSON.stringify(shared), Number(reset), widget);
    db.prepare(
      `INSERT INTO panels(page,widget,allowed,prefs) VALUES(?,?,?,?)
 ON CONFLICT(page,widget) DO UPDATE SET allowed=excluded.allowed,prefs=excluded.prefs`,
    ).run(page, widget, Number(allowed), JSON.stringify(local));
    db.exec("COMMIT");
    return true;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function savePayload(widget, payload, version) {
  return db
    .prepare(
      "UPDATE widget_content SET payload=?,version=version+1 WHERE widget=? AND version=?",
    )
    .run(JSON.stringify(payload), widget, version);
}
