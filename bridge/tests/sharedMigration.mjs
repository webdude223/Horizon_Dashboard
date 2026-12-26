// Run only in an isolated container with /data and /vault on empty tmpfs.
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
if (existsSync("/data/briefing.sqlite"))
  throw Error("Requires empty test volume");
const { db } = await import("./store.mjs");
db.exec(`CREATE TABLE panels(page TEXT,widget TEXT,allowed INTEGER DEFAULT 0,prefs TEXT DEFAULT '{}',version INTEGER DEFAULT 0,payload TEXT,PRIMARY KEY(page,widget));
INSERT INTO panels VALUES ('home','Mail',1,'{}',9,'{"items":[1,2,3,4,5]}'),('notes','Mail',0,'{"limit":6}',11,NULL),
('home','HomeGoods',1,'{}',52,'{"items":[{"name":"Test"}]}'),('home','Nutrition',1,'{"goals":{"water":128}}',1,NULL);
CREATE TABLE nutrition(page TEXT, day TEXT, id TEXT, entry TEXT, revision INTEGER, PRIMARY KEY(page,day,id));
INSERT INTO nutrition VALUES ('home','2026-12-25','breakfast','{"protein":37}',1);`);
const { widgetNames } = await import("./widgets.mjs");
const { viewWidgets, initializeShared, savePayload } =
  await import("./sharedWidgets.mjs");
const view = viewWidgets("notes");
assert.equal(view.Mail.payload.items.length, 5);
assert.equal(view.Mail.allowed, false);
assert.equal(view.Mail.prefs.limit, 6);
assert.equal(view.HomeGoods.payload.items.length, 1);
assert.equal(view.Nutrition.prefs.goals.water, 128);
assert.equal(
  db
    .prepare(
      "SELECT json_extract(entry,'$.protein') protein FROM shared_nutrition",
    )
    .get().protein,
  37,
);
savePayload("Mail", { items: [1] }, view.Mail.version);
db.exec("DELETE FROM shared_nutrition");
initializeShared(widgetNames);
assert.equal(viewWidgets("home").Mail.payload.items.length, 1);
assert.equal(db.prepare("SELECT count(*) n FROM shared_nutrition").get().n, 0);
console.log(
  "Existing mail, inventory, nutrition, opt-outs and restart safety passed",
);
