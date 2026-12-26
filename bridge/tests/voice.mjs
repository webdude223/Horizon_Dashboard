// Run only in a disposable container with an empty /data tmpfs.
// docker run --rm -i --network none --tmpfs /data:mode=1777 --tmpfs /vault:mode=1777 IMAGE node --input-type=module < tests/voice.mjs
import { existsSync } from "node:fs";
if (existsSync("/data/briefing.sqlite"))
  throw Error("Requires empty test volume");
const { issue } = await import("./store.mjs");
await import("./server.mjs");
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import assert from "node:assert/strict";

const root = "http://127.0.0.1:8787";
const rootKey = issue("owner", []);
async function login() {
  const res = await fetch(root + "/api/login", {
    method: "POST",
    headers: {
      authorization: "Bearer " + rootKey,
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(res.status, 200);
  return (await res.json()).token;
}
const owner = await login();
async function api(path, body) {
  const res = await fetch(root + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: "Bearer " + owner,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 200);
  return res.json();
}
const { credential } = await api("agent", { action: "issue" });
const client = new Client({ name: "test", version: "1" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(root + "/mcp"), {
    requestInit: { headers: { authorization: "Bearer " + credential } },
  }),
);
async function call(name, input = {}) {
  const reply = await client.callTool({ name, arguments: input });
  return JSON.parse(reply.content[0].text);
}
assert.match(client.getInstructions(), /work silently/);
assert.match(
  (await call("list_widgets", { page: "home" })).error,
  /instructions/,
);
const guide = await call("read_instructions");
assert.equal(guide.version, 1);
const revised = await api("manual", { ...guide, rules: "Test silent updates" });
assert.equal(revised.version, 2);
assert.match(
  (await call("read_briefing", { page: "home" })).error,
  /instructions/,
);
assert.deepEqual((await call("list_pages")).manual, revised);
const { db } = await import("./store.mjs");
const { socialCredentials } = await import("./configuration.mjs");
for (const route of ["manual", "widget-manuals", "social"]) {
  const response = await fetch(root + "/api/" + route, {
    headers: { authorization: "Bearer " + credential },
  });
  assert.equal(response.status, 401);
}
for (const provider of ["facebook", "instagram", "x", "tiktok"]) {
  const sample = {
    account: "sample",
    token: "private-example-token",
    secret: "private-test",
    events: ["messages"],
  };
  const result = await api("social", { action: "save", provider, ...sample });
  assert.deepEqual(result[0].events, sample.events);
  assert(!JSON.stringify(result).includes("private"));
  assert.deepEqual(socialCredentials(provider), sample);
  assert(
    !db
      .prepare("SELECT sealed FROM social WHERE provider=?")
      .get(provider)
      .sealed.includes(sample.token),
  );
  assert.deepEqual(await api("social", { action: "remove", provider }), []);
}
console.log(
  "Manual, credential isolation and encrypted social settings passed",
);
const brief = {
  title: "Example",
  items: ["Test"],
  view: "list",
  priority: "normal",
  position: "top",
};
assert.equal((await call("list_pages")).pages.length, 0);
assert.equal(
  (await call("read_briefing", { page: "home" })).error,
  "Page access denied",
);
await api("access", { page: "notes", label: "Main / Notes", allowed: true });
assert.equal((await call("list_pages")).pages[0].page, "notes");
assert.equal((await call("read_briefing", { page: "notes" })).state.version, 0);
assert.equal(
  (await call("publish_briefing", { page: "home", version: 0, brief })).status,
  403,
);
assert.equal(
  (await call("publish_briefing", { page: "notes", version: 0, brief })).status,
  200,
);
assert.equal((await api("briefing?page=notes")).state.title, "Example");
assert.equal((await api("briefing?page=home")).state.version, 0);

const settings = {
  page: "notes",
  widget: "Ride",
  allowed: true,
  prefs: { depart: "08:00", home: "17:00" },
};
const leg = { fahrenheit: 54, conditions: "Sample", wear: "Sample" };
const payload = {
  date: "2026-12-25",
  outbound: leg,
  return: leg,
  outdoors: "Sample",
};
const write = (version) =>
  call("publish_ride", { page: "notes", version, payload });
const defaults = (await call("list_widgets", { page: "notes" })).widgets;
assert.equal(defaults.length, 13);
assert(defaults.every((w) => w.version === 0));
const day = { page: "notes", date: "2026-12-25" };
const tools = (await client.listTools()).tools;
const card = tools.find((t) => t.name === "show_nutrition");
const uri = card._meta.ui.resourceUri;
assert.equal(card.annotations.readOnlyHint, true);
assert.equal(card._meta["openai/outputTemplate"], uri);
assert.deepEqual(
  tools.find((t) => t.name === "log_nutrition")._meta.ui.visibility,
  ["model"],
);
const [resource] = (await client.readResource({ uri })).contents;
assert.equal(resource.mimeType, "text/html;profile=mcp-app");
assert.match(resource.text, /openai:set_globals/);
assert.doesNotMatch(resource.text, /<script[^>]+src=|\/api\/login/);
const show = (args) =>
  client.callTool({ name: "show_nutrition", arguments: args });
assert((await show({ ...day, page: "home" })).isError);
const breakfast = {
  ...day,
  version: 0,
  id: "breakfast",
  entry: { label: "Eggs", calories: 200, protein: 17 },
};
assert((await call("log_nutrition", { ...breakfast, page: "home" })).error);
assert.equal((await call("log_nutrition", breakfast)).totals.protein, 17);
assert((await call("log_nutrition", breakfast)).error);
assert.equal(
  (
    await call("log_nutrition", {
      ...breakfast,
      version: 1,
      id: "drink",
      entry: { label: "Water", water: 8 },
    })
  ).totals.water,
  8,
);
const corrected = await call("log_nutrition", {
  ...breakfast,
  version: 2,
  entry: { label: "Eggs", calories: 180, protein: 14 },
});
assert.deepEqual(corrected.totals, { calories: 180, protein: 14, water: 8 });
assert.equal(corrected.entries.length, 2);
assert.deepEqual(
  (await call("read_nutrition", { ...day, date: "2026-12-26" })).totals,
  {},
);
await api("widgets", {
  page: day.page,
  widget: "Nutrition",
  allowed: false,
  prefs: {},
});
assert((await call("read_nutrition", day)).error);
assert((await show(day)).isError);
assert((await call("log_nutrition", { ...breakfast, version: 4 })).error);
assert.equal(
  (await api("nutrition?page=notes&date=" + day.date)).totals.water,
  8,
);
await api("widgets", {
  page: day.page,
  widget: "Nutrition",
  allowed: true,
  prefs: {},
});
const sampleDay = { ...day, date: "2026-12-24" };
const before = (await show(sampleDay)).structuredContent;
assert.deepEqual(before.entries, []);
const sample = await call("log_nutrition", {
  ...sampleDay,
  id: "sample",
  version: before.version,
  entry: { label: "Chuck roast", calories: 321 },
});
const after = (await show(sampleDay)).structuredContent;
assert.equal(after.entries[0].label, "Chuck roast");
assert.equal(after.totals.calories, 321);
assert.equal(after.version, sample.version);
assert.deepEqual(
  (await client.callTool({ name: "read_nutrition", arguments: sampleDay }))
    .structuredContent,
  after,
);
assert.deepEqual(
  (await api("nutrition?page=notes&date=" + sampleDay.date)).entries,
  after.entries,
);
console.log(
  "Nutrition card discovery, write, refresh and dashboard parity passed",
);
console.log("Nutrition corrections, day isolation and opt-out passed");
const walk = {
  ...day,
  id: "walk",
  version: 0,
  entry: { label: "Walk", minutes: 18, miles: 1.2, steps: 2500 },
};
assert((await call("log_fitness", { ...walk, page: "home" })).error);
assert.equal((await call("log_fitness", walk)).totals.steps, 2500);
assert((await call("log_fitness", walk)).error);
assert.equal(
  (
    await call("log_fitness", {
      ...walk,
      version: 1,
      id: "bike",
      entry: { label: "Bike", minutes: 20 },
    })
  ).totals.minutes,
  38,
);
const correction = await call("log_fitness", {
  ...walk,
  version: 2,
  entry: { ...walk.entry, minutes: 15 },
});
assert.equal(correction.totals.minutes, 35);
assert.equal(correction.entries.length, 2);
const tomorrow = await call("read_fitness", { ...day, date: "2026-12-26" });
assert.deepEqual(tomorrow.totals, {});
assert.equal(tomorrow.week.at(-2).minutes, 35);
assert.equal(
  (await api("fitness?page=notes&date=" + day.date)).totals.miles,
  1.2,
);
await api("widgets", {
  page: day.page,
  widget: "Fitness",
  allowed: false,
  prefs: {},
});
assert((await call("read_fitness", day)).error);
assert((await call("log_fitness", { ...walk, version: 4 })).error);
await api("widgets", {
  page: day.page,
  widget: "Fitness",
  allowed: true,
  prefs: {},
});
assert.equal(
  (await call("log_fitness", { ...walk, version: 5, entry: null })).totals
    .minutes,
  20,
);
console.log(
  "Fitness logging, corrections, week, deletion and permission checks passed",
);
const { productPage, extractPrice } = await import("./productPrices.mjs");
const link = "https://www.blueland.com/products/dishwasher-refill-packs";
assert.equal(productPage(link + "?tracking=1"), link);
for (const url of [
  "http://localhost",
  "https://www.target.com/other",
  "https://example.com/products/test",
  "https://www.blueland.com@other.org/products/demo",
])
  assert.equal(productPage(url), null);
const offer = { "@type": "Offer", priceCurrency: "USD", price: 12 };
const productHtml = (offers) =>
  '<script type="application/ld+json">' +
  JSON.stringify({ "@type": "Product", offers }) +
  "</script>";
assert.deepEqual(
  extractPrice(productHtml([offer, { ...offer, price: 10 }]), link),
  { price: 10, from: true },
);
assert.equal(
  extractPrice(productHtml({ ...offer, priceCurrency: "EUR" }), link),
  null,
);
const goods = {
  page: "notes",
  version: 0,
  id: "soap",
  item: {
    name: "Dish soap",
    purchased: "2026-12-04",
    runsOut: "2026-12-25",
    url: link,
  },
};
assert((await call("update_home_goods", { ...goods, page: "home" })).error);
const addedGoods = await call("update_home_goods", {
  ...goods,
  item: { ...goods.item, runsOut: undefined, supplyDays: 21 },
});
assert.equal(addedGoods.version, 1);
assert.equal(addedGoods.items[0].runsOut, goods.item.runsOut);
assert((await call("update_home_goods", goods)).error);
assert.equal(
  (
    await call("update_home_goods", {
      ...goods,
      version: 1,
      item: { ...goods.item, listed: true },
    })
  ).items[0].listed,
  true,
);
assert.equal(
  (await call("read_home_goods", { page: "notes" })).items.length,
  1,
);
await api("widgets", {
  page: "notes",
  widget: "HomeGoods",
  allowed: false,
  prefs: {},
});
assert((await call("read_home_goods", { page: "notes" })).error);
assert((await call("update_home_goods", { ...goods, version: 3 })).error);
assert.equal(
  (await api("home-goods", { ...goods, version: 3, item: null })).items.length,
  0,
);
await api("widgets", {
  page: "notes",
  widget: "HomeGoods",
  allowed: true,
  prefs: {},
});
console.log("Home Goods CRUD, price parsing and access controls passed");
assert.doesNotMatch(guide.rules, /claim_purchase|LIVE CHECKOUT|start_reply/);
assert.equal(guide.widgetInstructions, undefined);
const manuals = await api("widget-manuals");
assert.equal(Object.keys(manuals).length, defaults.length);
assert.match(manuals.HomeGoods.rules, /LIVE CHECKOUT/);
assert.match(manuals.HomeGoods.rules, /claim_purchase/);
assert.match(manuals.Mail.rules, /start_reply/);
assert.deepEqual(
  defaults.find((w) => w.widget === "HomeGoods").instructions,
  manuals.HomeGoods,
);
const guideEdit = {
  widget: "Clock",
  version: 1,
  rules: "My clock instructions",
};
const savedGuide = await api("widget-manuals", guideEdit);
assert.equal(savedGuide.version, 2);
assert.equal(
  (
    await fetch(root + "/api/widget-manuals", {
      method: "POST",
      headers: {
        authorization: "Bearer " + owner,
        "content-type": "application/json",
      },
      body: JSON.stringify(guideEdit),
    })
  ).status,
  409,
);
assert.match(
  (await call("list_widgets", { page: "notes" })).error,
  /instructions/,
);
assert.deepEqual(
  (await call("read_instructions")).widgetInstructions.Clock,
  savedGuide,
);
assert.deepEqual(await api("manual"), revised);
console.log(
  "Widget rules, MCP delivery, revision checks and owner isolation passed",
);
const checkoutTools = [
  "review_purchase",
  "purchase_status",
  "claim_purchase",
  "purchase_result",
];
const checkTools = async () => {
  const names = (await client.listTools()).tools.map((t) => t.name);
  for (const tool of checkoutTools) assert(names.includes(tool), tool);
};
await checkTools();
db.prepare("UPDATE principals SET scopes=? WHERE name='val'").run(
  JSON.stringify(["read", "content", "widget-display"]),
);
await checkTools();
const wishlist = {
  page: "notes",
  id: "sponge",
  version: 5,
  item: { name: "Sponges", wish: true, price: 3.99 },
};
assert((await call("update_home_goods", wishlist)).items[0].wish);
const showGoods = (fields) =>
  call("show_widget", { page: "notes", widget: "HomeGoods", ...fields });
assert.match(manuals.HomeGoods.rules, /preview_checkout/);
assert(
  (await client.listTools()).tools.find((t) => t.name === "show_widget")
    .inputSchema.properties.view,
);
for (const [fields, view] of [
  [{ view: "wish_list" }, "wish_list"],
  [{ item: "wishlist" }, "wish_list"],
  [{ view: "Shopping list" }, "shopping_list"],
  [{ view: "due" }, "due"],
  [{ view: "Orders" }, "orders"],
  [{ view: "all" }, "all"],
  [{ item: "sponge" }, "wish_list"],
  [{ view: "preview_checkout" }, "preview_checkout"],
  [{ item: "Preview checkout" }, "preview_checkout"],
]) {
  const answer = await showGoods(fields);
  assert(answer.queued);
  assert.equal(answer.view, view);
  const shown = (await api("presence")).show;
  assert.equal(shown.view, view);
  assert.equal(shown.item, fields.item === "sponge" ? "sponge" : undefined);
}
assert.equal(await api("purchase?page=notes"), null);
assert.equal((await api("purchase/history?page=notes")).length, 0);
assert((await showGoods({ view: "confirm_purchase" })).error);
assert((await showGoods({ view: "all", item: "sponge" })).error);
assert(
  (await call("show_widget", { page: "notes", widget: "Clock", view: "all" }))
    .error,
);
assert(
  (
    await call("show_widget", {
      page: "home",
      widget: "HomeGoods",
      view: "orders",
    })
  ).error,
);
console.log(
  "Home Goods navigation, legacy names, item focus and isolated preview passed",
);
const cart = {
  store: "Amazon",
  items: [
    {
      name: "Sponges",
      seller: "Example",
      quantity: 2,
      unitCents: 499,
      saleCents: 399,
      photoUrl: "https://m.media-amazon.com/images/I/example.jpg",
      productUrl: "https://www.amazon.com/dp/EXAMPLE",
    },
  ],
  paymentLabel: "Visa •• 1234",
  shippingAddress: "123 Example St, Test City",
  delivery: "Tomorrow",
  taxCents: 20,
  feesCents: 0,
  shippingCents: 0,
  totalCents: 818,
};
assert((await call("review_purchase", { page: "home", cart })).error);
assert(
  (
    await call("review_purchase", {
      page: "notes",
      cart: { ...cart, totalCents: 1 },
    })
  ).error,
);
async function sampleReview() {
  const created = await call("review_purchase", { page: "notes", cart });
  assert.equal(created.state, "review");
  return { page: "notes", reviewId: created.reviewId };
}
const decision = (ref, action) => api("purchase", { ...ref, action });
const cancelled = await sampleReview();
assert.equal((await api("purchase?page=notes")).cart.totalCents, 818);
assert((await call("claim_purchase", { ...cancelled, cart })).error);
assert.equal((await decision(cancelled, "cancel")).state, "cancelled");
assert((await call("claim_purchase", { ...cancelled, cart })).error);
const changed = await sampleReview();
await decision(changed, "confirm");
assert(
  (
    await call("claim_purchase", {
      ...changed,
      cart: { ...cart, shippingAddress: "A different address" },
    })
  ).error,
);
assert.equal((await call("purchase_status", changed)).state, "failed");
for (const outcome of ["declined", "success"]) {
  const ref = await sampleReview();
  await decision(ref, "confirm");
  const claim = await call("claim_purchase", { ...ref, cart });
  assert(claim.submitOnce);
  assert((await call("claim_purchase", { ...ref, cart })).error);
  const result = { ...ref, claimId: claim.claimId, outcome };
  if (outcome === "success") {
    assert((await call("purchase_result", result)).error);
    result.orderId = "TEST-123";
  }
  assert.equal(
    (await call("purchase_result", result)).state,
    outcome === "success" ? "success" : "failed",
  );
  assert((await call("purchase_result", result)).error);
}
const liveRef = await sampleReview();
const waitingForClick = call("purchase_status", liveRef);
await new Promise((resolve) => setTimeout(resolve, 250));
await decision(liveRef, "confirm");
assert.equal((await waitingForClick).state, "approved");
const liveClaim = await call("claim_purchase", { ...liveRef, cart });
assert(liveClaim.submitOnce);
const { forgetPurchases } = await import("./purchases.mjs");
forgetPurchases();
assert.equal((await api("purchase?page=notes")).state, "unknown");
assert((await call("review_purchase", { page: "notes", cart })).error);
assert((await call("claim_purchase", { ...liveRef, cart })).error);
const receipt = {
  ...liveRef,
  claimId: liveClaim.claimId,
  outcome: "success",
  orderId: "TEST-456",
};
assert.equal((await call("purchase_result", receipt)).state, "success");
await decision(liveRef, "dismiss");
const orders = await api("purchase/history?page=notes");
assert.equal(orders[0].orderId, "TEST-456");
assert.equal(orders.length, 3);
assert.deepEqual(await api("purchase/history?page=home"), orders);
assert.equal(await api("purchase?page=home"), null);
assert(!JSON.stringify(orders).includes(liveClaim.claimId));
const stored = JSON.stringify(db.prepare("SELECT * FROM purchase_log").all());
for (const sensitive of [
  cart.shippingAddress,
  cart.paymentLabel,
  liveClaim.claimId,
  cart.items[0].photoUrl,
])
  assert(!stored.includes(sensitive));
console.log(
  "Live decision wait, interrupted checkout recovery, receipt privacy and page isolation passed",
);
const unapproved = await sampleReview();
await api("widgets", {
  page: "notes",
  widget: "HomeGoods",
  allowed: false,
  prefs: {},
});
assert((await call("purchase_status", unapproved)).error);
assert((await showGoods({ view: "preview_checkout" })).error);
await api("widgets", {
  page: "notes",
  widget: "HomeGoods",
  allowed: true,
  prefs: {},
});
assert.equal(await api("purchase?page=notes"), null);
console.log(
  "Wish list, cart approval, changes, duplicate claims, receipt, failure and revocation passed",
);
db.prepare("UPDATE principals SET scopes=? WHERE name='val'").run(
  JSON.stringify(["read", "content"]),
);
assert(
  !(await client.listTools()).tools.some((t) => checkoutTools.includes(t.name)),
);
db.prepare("UPDATE principals SET scopes=? WHERE name='val'").run(
  JSON.stringify((await import("./store.mjs")).scopes),
);
const configure = {
  page: "notes",
  widget: "Stock",
  symbol: "^IXIC",
  version: 0,
};
assert.equal((await call("configure_feed", configure)).prefs.symbol, "^IXIC");
assert((await call("configure_feed", configure)).error);
assert(
  (
    await call("configure_feed", {
      ...configure,
      version: 1,
      location: "Austin",
    })
  ).error,
);
assert((await call("configure_feed", { ...configure, page: "home" })).error);
assert((await write(1)).error);
await api("widgets", settings);
const widgets = (await call("list_widgets", { page: "notes" })).widgets;
assert.equal(widgets.find((w) => w.widget === "Ride").prefs.depart, "08:00");
assert.equal((await write(1)).version, 2);
assert((await write(1)).error);
assert.equal(
  (await api("widgets?page=notes")).widgets.Ride.payload.date,
  payload.date,
);

await api("widgets", {
  ...settings,
  prefs: { depart: "07:00", home: "17:00" },
});
assert.equal((await api("widgets?page=notes")).widgets.Ride.payload, null);
assert((await call("show_widget", { page: "notes", widget: "Ride" })).queued);
assert.equal((await api("presence")).show.widget, "Ride");
assert((await call("show_widget", { page: "notes", widget: "Mail" })).queued);
await api("widgets", { ...settings, allowed: false });
assert((await write(3)).error);
const page = "notes";
const message = {
  subject: "Test",
  sender: "Someone",
  body: "Original",
  reason: "feedback",
  gmailId: "acab",
};
const publish = { page, version: 1, payload: { items: [message] } };
assert((await call("publish_mail", publish)).error);
await api("widgets", { page, widget: "Mail", allowed: true, prefs: {} });
assert.equal((await call("publish_mail", publish)).version, 2);
const panels = async () => (await api("widgets?page=" + page)).widgets;
const initialState = await panels();
assert(initialState.Mail.publishedAt > Date.now() - 60000);
assert.equal(initialState.Tasks.publishedAt, null);
for (const [name, item] of [
  [
    "Tasks",
    { id: "test", title: "Test", dueDate: "2027-01-03", critical: true },
  ],
  [
    "Books",
    {
      title: "Test",
      author: "Example",
      price: 5,
      discount: 50,
      asin: "B002V1CB2Q",
    },
  ],
]) {
  const payload = { items: [item] };
  if (name === "Tasks") payload.date = "2027-01-01";
  const version = initialState[name].version;
  assert.equal(
    (await call("publish_" + name.toLowerCase(), { page, version, payload }))
      .version,
    version + 1,
  );
  const panel = (await panels())[name];
  assert.deepEqual(panel.payload, payload);
  assert(panel.publishedAt);
}
assert.equal((await call("read_mail", { page })).items[0].body, "Original");
assert(
  (await call("show_widget", { page, widget: "Mail", item: "acab" })).queued,
);
assert(
  (await call("show_widget", { page, widget: "Mail", item: "wrong" })).error,
);
const watch = await fetch(root + "/api/changes", {
  headers: { authorization: "Bearer " + owner },
  signal: AbortSignal.timeout(5000),
});
const stream = watch.body.pipeThrough(new TextDecoderStream()).getReader();
assert.match((await stream.read()).value, /connected/);
const start = performance.now();
const opened = await call("open_email", { page, item: "some", compose: true });
assert.equal(opened.item, "acab");
assert.equal(opened.version, 2);
assert.match((await stream.read()).value, /refresh/);
const live = await api("presence");
assert(live.show.compose && live.show.item === "acab");
console.log(
  "Test MCP call + live notification + presence read in ms",
  Math.round(performance.now() - start),
);
await stream.cancel();
assert((await call("open_email", { page, item: "missing" })).error);
const blank = await call("start_reply", { page, item: "Someone" });
assert.equal(blank.version, 2);
assert((await api("presence")).show.blank);
const update = { page, item: "acab", draft: "Reply", version: 2 };
assert.equal((await call("draft_reply", update)).sent, false);
assert((await call("draft_reply", update)).error);
assert.equal((await call("read_mail", { page })).items[0].draft, "Reply");
const review = { page, version: 3, item: "acab" };
assert((await call("review_reply", { ...review, version: 2 })).error);
const handoff = await call("review_reply", review);
assert(handoff.requiresOwnerApproval && !handoff.sent);
assert.equal(handoff.body, update.draft);
assert.equal(handoff.reply_message_id, update.item);
assert((await api("presence")).show.review);
const report = (status, sentMessageId) =>
  call("reply_delivery", { reviewId: handoff.reviewId, status, sentMessageId });
assert((await report("sent", "abc")).error);
assert.equal((await report("sending")).display, "sending");
assert((await report("sending")).error);
assert((await report("sent")).error);
assert((await report("sent", "acab")).error);
assert.equal((await report("sent", "abce")).display, "sent");
assert.equal((await api("presence")).show.delivery, "sent");
assert((await report("sent", "abce")).error);
const retry = await call("review_reply", review);
for (const status of ["sending", "failed"])
  assert.equal(
    (await call("reply_delivery", { reviewId: retry.reviewId, status }))
      .display,
    status,
  );
assert.equal((await api("presence")).show.delivery, "failed");
console.log(
  "Blank composer, correlated send, missing receipt, duplicate and failure checks passed",
);
await api("widgets", { page, widget: "Mail", allowed: false, prefs: {} });
assert((await call("review_reply", { ...review, version: 4 })).error);
assert((await call("open_email", { page, item: "Someone" })).error);
assert((await call("read_mail", { page })).error);
assert((await call("draft_reply", { ...update, version: 4 })).error);
console.log("Mail versioning, show, draft and disable passed");
await api("widgets", settings);
await api("access", { page: "notes", label: "Main / Notes", allowed: false });
assert.equal(
  (await call("read_briefing", { page: "notes" })).error,
  "Page access denied",
);
assert.equal(
  (await call("publish_briefing", { page: "notes", version: 1, brief })).status,
  403,
);
assert((await write(4)).error);
await api("access", { page: "notes", label: "Main / Notes", allowed: true });
assert((await call("read_mail", { page })).error);
assert.equal((await call("list_widgets", { page })).widgets.length, 12);
assert.equal(
  (await call("read_instructions")).widgetInstructions.Mail,
  undefined,
);
console.log(
  "Passed page gating, widget defaults, explicit opt-out and re-grant",
);
const other = await login();
const view = crypto.randomUUID();
const secondScreen = async (path = "widgets?page=" + view, body) => {
  const response = await fetch(root + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      authorization: "Bearer " + other,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert.equal(response.status, 200);
  return response.json();
};
const screen = await secondScreen();
assert.equal(screen.granted, false);
assert.equal(screen.widgets.Mail.payload.items.length, 1);
assert.equal(screen.widgets.Mail.payload.items[0].subject, "Test");
assert.deepEqual(
  (await api("widgets?page=home")).widgets.Mail.payload,
  screen.widgets.Mail.payload,
);
assert((await call("read_mail", { page: view })).error);
for (const [id, widget] of Object.entries(await panels())) {
  assert.deepEqual(screen.widgets[id].payload, widget.payload);
  assert.equal(screen.widgets[id].publishedAt, widget.publishedAt);
  assert.equal(screen.widgets[id].version, widget.version);
  assert.equal(screen.widgets[id].allowed, false);
}
assert.equal(screen.widgets.Stock.prefs.symbol, "^IXIC");
assert.equal(
  (await secondScreen("nutrition?page=" + view + "&date=" + day.date)).totals
    .water,
  8,
);
assert.equal(
  (await secondScreen("fitness?page=" + view + "&date=" + day.date)).totals
    .minutes,
  20,
);
assert((await call("read_home_goods", { page: view })).error);
const sharedGoods = screen.widgets.HomeGoods;
await secondScreen("home-goods", {
  page: view,
  version: sharedGoods.version,
  id: "shared",
  item: { name: "Shared test", wish: true },
});
assert(
  (await call("read_home_goods", { page })).items.some(
    (i) => i.id === "shared",
  ),
);
assert(
  (
    await call("update_home_goods", {
      ...wishlist,
      version: sharedGoods.version,
    })
  ).error,
);
const taskCheck = {
  task: "test",
  day: "2027-01-03",
  done: true,
  version: screen.widgets.Tasks.version,
};
await secondScreen("task-check", taskCheck);
assert.equal((await api("widgets?page=notes")).checks[0].done, 1);
await api("task-check", { ...taskCheck, done: false });
await secondScreen("task-check", { ...taskCheck, initial: true });
assert.equal((await secondScreen()).checks[0].done, 0);
await secondScreen("widget-location", { location: "Dallas, TX" });
await api("widget-location", { location: "Other", initial: true });
assert.equal((await api("widgets?page=notes")).location, "Dallas, TX");
await secondScreen("widgets", {
  page: view,
  widget: "Stock",
  prefs: { symbol: "NEW", graph: false },
  version: screen.widgets.Stock.version,
});
assert.equal((await panels()).Stock.prefs.symbol, "NEW");
assert.equal((await panels()).Stock.prefs.graph, undefined);
assert.equal((await secondScreen()).widgets.Stock.prefs.graph, false);
assert((await call("list_widgets", { page: view })).error);
await api("access", { page: view, label: "Second screen", allowed: true });
assert.equal(
  (await call("read_mail", { page: view })).items[0].subject,
  "Test",
);
assert((await call("read_mail", { page })).error);
const sharedClock = {
  page: view,
  version: screen.widgets.Clock.version,
  payload: { caption: "Shared caption" },
};
assert((await call("publish_clock", sharedClock)).version);
assert.equal((await panels()).Clock.payload.caption, "Shared caption");
const nextMail = await call("read_mail", { page: view });
const republished = {
  page: view,
  version: nextMail.version,
  payload: {
    items: [
      ...nextMail.items,
      { sender: "New", subject: "Follow up", reason: "feedback" },
    ],
  },
};
assert.equal(
  (await call("publish_mail", republished)).version,
  nextMail.version + 1,
);
assert.equal((await panels()).Mail.payload.items.length, 2);
assert(
  (await call("publish_mail", { ...republished, payload: { items: [] } }))
    .error,
);
assert.equal((await secondScreen()).widgets.Mail.payload.items.length, 2);
assert((await call("publish_clock", { ...sharedClock, page })).error);
console.log(
  "Two sessions and views share data, freshness, goals, feeds, task checks and version conflicts with independent access and filters",
);
const status = async (key) =>
  (
    await fetch(root + "/api/sessions", {
      headers: { authorization: "Bearer " + key },
    })
  ).status;
assert.equal(await status(credential), 401);
assert.equal(await status(rootKey), 401);
const list = await api("sessions", {
  action: "register",
  device: crypto.randomUUID(),
  display: "main",
  title: "Main display",
  label: "Family TV",
  kind: "tv",
});
assert.equal(list.length, 2);
assert.equal(list.find((s) => s.current).label, "Family TV");
assert(!list.find((s) => !s.current).label);
await api("sessions", {
  action: "logout",
  id: list.find((s) => !s.current).id,
});
assert.equal(await status(other), 401);
const another = await login();
await api("sessions", { action: "logoutAll" });
for (const token of [owner, another]) assert.equal(await status(token), 401);
assert.equal(await status(await login()), 200);
assert((await call("list_pages")).pages.length);
console.log("Session isolation, device assignment and revocation passed");
await client.close();
process.exit(0);
