import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { audit, canAccess, agentEnabled, db, pageId } from "./store.mjs";

// Addresses, images and payment labels stay in memory. A restart invalidates approval.
const pending = new Map();
// After a one-shot claim, retain only what is needed for receipts and recovery.
// A restart never resurrects permission to submit a cart.
db.exec(`CREATE TABLE IF NOT EXISTS purchase_log(
 reviewId TEXT PRIMARY KEY, page TEXT, store TEXT, totalCents INTEGER,
 summary TEXT, state TEXT, updated INTEGER, orderId TEXT, error TEXT, proof TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS open_purchase ON purchase_log(page)
 WHERE state IN ('processing','unknown');`);
const digest = (value) => createHash("sha256").update(value).digest("hex");
function record(r) {
  db.prepare(
    `INSERT INTO purchase_log VALUES(?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(reviewId) DO UPDATE SET state=excluded.state, updated=excluded.updated,
 orderId=excluded.orderId,error=excluded.error,proof=excluded.proof`,
  ).run(
    r.reviewId,
    r.page,
    r.cart.store,
    r.cart.totalCents,
    r.summary,
    r.state,
    r.updated,
    r.orderId ?? null,
    r.error ?? null,
    ["processing", "unknown"].includes(r.state) ? r.proof : null,
  );
}
function unresolved(page) {
  const row = db
    .prepare(
      "SELECT * FROM purchase_log WHERE page=? AND state IN ('processing','unknown')",
    )
    .get(page);
  if (!row) return null;
  const r = {
    ...row,
    cart: { store: row.store, totalCents: row.totalCents },
    error: errors.unknown,
  };
  setState(r, "unknown");
  pending.set(page, r);
  return r;
}
async function waitForDecision({ page, reviewId }, r) {
  const deadline = Date.now() + 12000;
  while (
    r?.reviewId === reviewId &&
    r.state === "review" &&
    Date.now() < deadline
  ) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    r = current(page);
  }
  if (r?.reviewId !== reviewId)
    return { error: "Review closed or access changed. Do not submit." };
  return {
    ...publicState(r),
    ...(r.state === "review"
      ? { next: "Call purchase_status again while waiting. Do not submit." }
      : {}),
  };
}
const text = z.string().trim().min(1).max(200);
const cents = z.number().int().min(0).max(100000000);
const id = z.uuid();
const line = z.strictObject({
  name: text,
  seller: text,
  quantity: z.number().int().min(1).max(99),
  productUrl: z.string().max(1200),
  photoUrl: z.string().max(1500),
  unitCents: cents,
  saleCents: cents.optional(),
});
const cart = z.strictObject({
  store: z.enum(["Amazon", "Walmart"]),
  items: z.array(line).min(1).max(20),
  shippingAddress: z.string().trim().min(8).max(400),
  paymentLabel: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .refine((v) => v.replace(/\D/g, "").length <= 4),
  delivery: text,
  shippingCents: cents,
  taxCents: cents,
  feesCents: cents,
  totalCents: cents,
  notes: z.string().trim().max(500).optional(),
});
const ref = z.strictObject({ page: pageId, reviewId: id });
const authorized = (page) =>
  agentEnabled() &&
  canAccess("val", page) &&
  !!db
    .prepare("SELECT allowed FROM panels WHERE page=? AND widget='HomeGoods'")
    .get(page)?.allowed;
const errors = {
  declined: "The retailer declined the payment. Check your payment method.",
  funds: "The retailer reported insufficient funds.",
  shipping: "The retailer could not deliver to the selected address.",
  unavailable: "This item is no longer available.",
  changed: "The checkout details changed. Review a new cart before purchasing.",
  access: "Checkout access is unavailable. Check the retailer connection.",
  unknown:
    "Order status is uncertain. Check the retailer’s orders before trying again.",
  expired: "Approval expired. Request a fresh checkout review.",
};
function validUrl(value, hosts) {
  try {
    const u = new URL(value);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      hosts.includes(u.hostname) &&
      u.pathname !== "/"
    );
  } catch {
    return false;
  }
}
function validate(c) {
  const amazon = c.store === "Amazon";
  let total = c.shippingCents + c.taxCents + c.feesCents;
  for (const i of c.items) {
    if (
      !validUrl(
        i.productUrl,
        amazon
          ? ["amazon.com", "www.amazon.com"]
          : ["walmart.com", "www.walmart.com"],
      ) ||
      !validUrl(
        i.photoUrl,
        amazon
          ? ["m.media-amazon.com", "images-na.ssl-images-amazon.com"]
          : [
              "i5.walmartimages.com",
              "i5.walmartimages.ca",
              "i.walmartimages.com",
            ],
      )
    )
      return "Use direct product and photo URLs from the selected retailer.";
    if (i.saleCents > i.unitCents) return "Sale price exceeds regular price.";
    total += i.quantity * (i.saleCents ?? i.unitCents);
  }
  if (total !== c.totalCents)
    return "Checkout total does not match the item prices, tax, fees and shipping.";
}
function setState(r, state) {
  const next = { ...r, state, updated: Date.now() };
  if (r.proof) record(next);
  Object.assign(r, next);
  audit(
    state === "approved" || state === "cancelled" || state === "checked"
      ? "owner"
      : "val",
    "Purchase " + state + " · " + r.page + " · " + r.reviewId.slice(0, 8),
  );
}
export function forgetPurchases(page) {
  if (page) pending.delete(page);
  else pending.clear();
}
function current(page) {
  let r = pending.get(page);
  if (!authorized(page)) {
    pending.delete(page);
    return null;
  }
  r ??= unresolved(page);
  if (!r) return null;
  if (Date.now() > r.expires && ["review", "approved"].includes(r.state)) {
    r.error = errors.expired;
    setState(r, "failed");
  }
  if (Date.now() - r.updated > 120000 && r.state === "processing") {
    r.error = errors.unknown;
    setState(r, "unknown");
  }
  if (r.state !== "unknown" && Date.now() - r.updated > 900000) {
    pending.delete(page);
    return null;
  }
  return r;
}
setInterval(() => {
  for (const page of pending.keys()) current(page);
}, 30000).unref();
const publicState = (r) =>
  r
    ? {
        reviewId: r.reviewId,
        page: r.page,
        state: r.state,
        expires: r.expires,
        error: r.error,
        orderId: r.orderId,
      }
    : null;
function view(r) {
  return r
    ? {
        ...publicState(r),
        cart: r.state === "review" ? r.cart : undefined,
        store: r.cart.store,
        totalCents: r.cart.totalCents,
      }
    : null;
}
export function purchaseRoutes(app) {
  app.get("/api/purchase/history", (req, res) => {
    const page = pageId.safeParse(req.query.page);
    if (!page.success) return res.status(400).json({ error: "Invalid page." });
    res.json(
      db
        .prepare(
          "SELECT reviewId,store,totalCents,summary,state,updated,orderId,error FROM purchase_log WHERE page=? OR state IN ('success','failed','checked') ORDER BY updated DESC LIMIT 30",
        )
        .all(page.data),
    );
  });
  app.get("/api/purchase", (req, res) => {
    const page = pageId.safeParse(req.query.page);
    if (!page.success) return res.status(400).json({ error: "Invalid page." });
    res.json(view(current(page.data)));
  });
  app.post("/api/purchase", (req, res) => {
    const input = ref
      .extend({ action: z.enum(["confirm", "cancel", "dismiss", "resolve"]) })
      .safeParse(req.body);
    if (!input.success)
      return res.status(400).json({ error: "Invalid decision." });
    const { page, reviewId, action } = input.data;
    const r = current(page);
    if (!r || r.reviewId !== reviewId)
      return res.status(409).json({ error: "Review no longer active." });
    if (
      action === "dismiss" &&
      ["failed", "success", "cancelled"].includes(r.state)
    ) {
      pending.delete(page);
      return res.json(null);
    }
    if (action === "resolve" && r.state === "unknown") {
      r.error = "Owner checked the retailer’s order history.";
      setState(r, "checked");
      pending.delete(page);
      return res.json(null);
    }
    if (action === "cancel" && ["review", "approved"].includes(r.state))
      setState(r, "cancelled");
    else if (action === "confirm" && r.state === "review") {
      r.expires = Math.min(r.expires, Date.now() + 120000);
      setState(r, "approved");
    } else
      return res
        .status(409)
        .json({ error: "Review already changed. Check the current status." });
    res.json(view(r));
  });
}
export function purchaseTools(server, actor, result, contact) {
  if (
    actor.name !== "val" ||
    !actor.permissions.includes("content") ||
    !actor.permissions.some((scope) =>
      ["presentation", "widget-display"].includes(scope),
    )
  )
    return;
  function tool(name, description, schema, fn, read = false) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema,
        annotations: {
          readOnlyHint: read,
          destructiveHint: !read,
          openWorldHint: false,
        },
      },
      async (input) => {
        if (!authorized(input.page))
          return result({ error: "Home Goods access denied." });
        const r = current(input.page);
        if (input.reviewId && r?.reviewId !== input.reviewId)
          return result({ error: "No matching live review. Do not purchase." });
        return result(await fn(input, r));
      },
    );
  }
  tool(
    "review_purchase",
    "Present an actual prepared US Amazon or Walmart cart to the owner. One-time purchase only. Requires complete checkout totals in integer USD cents, regular unit price and optional sale unit price, actual retailer CDN photo and product link per item, seller, delivery, shipping address and masked payment label (last four only). Do not include credentials. This tool cannot buy or approve.",
    z.strictObject({ page: pageId, cart }),
    ({ page, cart }, existing) => {
      if (
        existing &&
        !["cancelled", "failed", "success"].includes(existing.state)
      )
        return {
          ...publicState(existing),
          error: "Another review is outstanding. Resolve it first.",
        };
      const error = validate(cart);
      if (error) return { error };
      const r = {
        page,
        cart,
        reviewId: randomUUID(),
        expires: Date.now() + 600000,
      };
      pending.set(page, r);
      setState(r, "review");
      contact(actor, "presenting");
      return publicState(r);
    },
  );
  tool(
    "purchase_status",
    "Check an exact review. Only approved allows a claim. Never submit an order based on status alone.",
    ref,
    waitForDecision,
    true,
  );
  tool(
    "claim_purchase",
    "Immediately before submitting, re-read the actual checkout and pass the complete unchanged cart. A single successful claim grants one submission only. Stop if changed, denied, expired or uncertain. This tool does not contact the store.",
    ref.extend({ cart }),
    ({ cart }, r) => {
      if (r.state !== "approved")
        return { error: "No unclaimed approval. Do not submit." };
      if (!isDeepStrictEqual(cart, r.cart)) {
        setState(r, "failed");
        r.error = errors.changed;
        return { error: r.error };
      }
      const claimId = randomUUID();
      r.proof = digest(claimId);
      r.summary = cart.items.map((i) => i.quantity + " × " + i.name).join(", ");
      setState(r, "processing");
      r.cart = { store: cart.store, totalCents: cart.totalCents };
      return { ...publicState(r), claimId, submitOnce: true };
    },
  );
  tool(
    "purchase_result",
    "Report the retailer result for one claimed submission. Success requires a real retailer order number. Use unknown if uncertain and never retry automatically. Never supply private payment details.",
    ref.extend({
      claimId: id,
      outcome: z.enum([
        "success",
        "declined",
        "funds",
        "shipping",
        "unavailable",
        "changed",
        "access",
        "unknown",
      ]),
      orderId: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9-]{5,50}$/)
        .optional(),
    }),
    ({ claimId, outcome, orderId }, r) => {
      if (
        !["processing", "unknown"].includes(r.state) ||
        digest(claimId) !== r.proof
      )
        return { error: "Invalid or completed claim." };
      if (outcome === "success" && !orderId)
        return { error: "Retailer order number required." };
      if (outcome !== "success" && orderId)
        return { error: "Resolve the order status before reporting." };
      r.error = errors[outcome];
      r.orderId = orderId;
      setState(
        r,
        outcome === "success"
          ? "success"
          : outcome === "unknown"
            ? "unknown"
            : "failed",
      );
      return publicState(r);
    },
  );
}
