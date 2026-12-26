import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  ShoppingCart,
  ThumbsUp,
  Sparkles,
  TriangleAlert,
  MapPin,
  CreditCard,
  Package,
} from "lucide-react";
import { request, storage, watchDashboard } from "./Briefing";
import "./purchase.css";

const usd = (c) => "$" + (c / 100).toFixed(2);
export function PurchaseReview({ page }) {
  const token = sessionStorage.getItem(storage);
  const [r, set] = useState(null),
    [error, warn] = useState(""),
    [busy, lock] = useState(false);
  const serial = useRef(0),
    pending = useRef(false);
  useEffect(() => {
    if (!token) return;
    return watchDashboard(async () => {
      if (pending.current) return;
      const id = ++serial.current;
      try {
        const data = await request(
          token,
          "/purchase?page=" + encodeURIComponent(page),
        );
        if (serial.current === id) {
          set(data);
          warn("");
        }
      } catch {
        if (serial.current === id)
          warn(
            "Connection lost. Check order status before doing anything else.",
          );
      }
    });
  }, [page, token]);
  async function decide(action) {
    if (pending.current) return;
    pending.current = true;
    serial.current++;
    lock(true);
    try {
      set(
        await request(token, "/purchase", {
          page,
          action,
          reviewId: r.reviewId,
        }),
      );
      warn("");
    } catch (e) {
      warn(e.message + " Check the current status.");
    } finally {
      pending.current = false;
      lock(false);
      window.dispatchEvent(new Event("horizon-change"));
    }
  }
  return r && r.state !== "cancelled" ? (
    <Review key={r.reviewId} {...{ r, error, busy, decide }} />
  ) : null;
}
function Photo({ item }) {
  const [broken, fail] = useState(false);
  return (
    <div className="checkoutImage">
      {!item.photoUrl ? (
        <span className="sponge" />
      ) : broken ? (
        <span>Photo unavailable</span>
      ) : (
        <img
          src={item.photoUrl}
          referrerPolicy="no-referrer"
          alt={item.name}
          onError={() => fail(true)}
        />
      )}
    </div>
  );
}
function Review({ r, decide, busy, error, demo = false }) {
  const ref = useRef(null);
  const { cart, state, store, totalCents } = r;
  const waiting = ["approved", "processing"].includes(state),
    ok = state === "success";
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!ok) return;
    const timer = setTimeout(() => decide("dismiss"), 3800);
    return () => clearTimeout(timer);
  }, [ok, r.reviewId]);
  return createPortal(
    <dialog
      className={"checkout " + (ok && !error ? "celebrate" : "")}
      ref={ref}
      data-preview={demo ? "true" : undefined}
      aria-label="Purchase review"
      onCancel={(e) => {
        e.preventDefault();
        if (demo) decide("cancel");
      }}
    >
      <header>
        <strong>{demo ? "Preview · No order" : "Home Goods"}</strong>
        <b className={store}>{store}</b>
      </header>
      {cart ? (
        <>
          <h2>Review purchase</h2>
          {cart.items.map((i, n) => (
            <article key={n}>
              <Photo item={i} />
              <div>
                {i.productUrl ? (
                  <a
                    href={i.productUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {i.name} ↗
                  </a>
                ) : (
                  <strong>{i.name}</strong>
                )}
                <small>Sold by {i.seller}</small>
                <small>
                  Qty {i.quantity} ·{" "}
                  {i.saleCents != null && <del>{usd(i.unitCents)}</del>}{" "}
                  {usd(i.saleCents ?? i.unitCents)} each
                </small>
              </div>
              <strong>{usd(i.quantity * (i.saleCents ?? i.unitCents))}</strong>
            </article>
          ))}
          <section>
            <MapPin />
            <div>
              <strong>Ship to</strong>
              <p>{cart.shippingAddress}</p>
            </div>
            <Package />
            <div>{cart.delivery}</div>
            <CreditCard />
            <div>{cart.paymentLabel}</div>
          </section>
          {cart.notes && <p>{cart.notes}</p>}
          <small>
            Shipping {usd(cart.shippingCents)} · Tax {usd(cart.taxCents)} · Fees{" "}
            {usd(cart.feesCents)}
          </small>
          <footer>
            <strong>Total · USD</strong>
            <b>{usd(totalCents)}</b>
          </footer>
          {!demo && (
            <small>
              Confirm to authorize Val to place this order once. Review expires
              at {new Date(r.expires).toLocaleTimeString()}.
            </small>
          )}
          <nav>
            <button disabled={busy} onClick={() => decide("cancel")}>
              Cancel
            </button>
            <button
              className="buy"
              disabled={busy || !!error}
              onClick={() => decide("confirm")}
            >
              {demo ? "Simulate confirmation" : "Confirm purchase"} ·{" "}
              {usd(totalCents)}
            </button>
          </nav>
        </>
      ) : (
        <div className="checkoutStatus" role="status">
          <div className={waiting ? "rolling" : ok ? "thumb" : "issue"}>
            {waiting ? (
              <ShoppingCart />
            ) : ok ? (
              <>
                <ThumbsUp />
                <Sparkles />
              </>
            ) : (
              <TriangleAlert />
            )}
          </div>
          <h2>
            {ok
              ? demo
                ? "Preview complete"
                : "Order placed"
              : waiting
                ? state === "approved"
                  ? "Waiting for Val…"
                  : "Checking out…"
                : state === "unknown"
                  ? "Check order status"
                  : "Order stopped"}
          </h2>
          <p>
            {demo
              ? "Simulation only. Nothing was purchased."
              : ok
                ? "Reported by Val · Order #" + r.orderId
                : waiting
                  ? store + " · " + usd(totalCents)
                  : r.error}
          </p>
          {state === "approved" && (
            <button disabled={busy} onClick={() => decide("cancel")}>
              Cancel purchase
            </button>
          )}
          {state === "unknown" && (
            <button
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    "Have you verified this order in your retailer account? This clears the checkout hold. It will not submit or cancel an order.",
                  )
                )
                  decide("resolve");
              }}
            >
              I checked my orders
            </button>
          )}
          {((!waiting && state !== "unknown") || demo) && (
            <button disabled={busy} onClick={() => decide("dismiss")}>
              Close
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </dialog>,
    document.body,
  );
}
export function PurchasePreview({ close }) {
  const [state, set] = useState("review");
  useEffect(() => {
    if (state !== "processing") return;
    const timer = setTimeout(() => set("success"), 1900);
    return () => clearTimeout(timer);
  }, [state]);
  const cart = {
    items: [
      {
        name: "Dish sponges · 6 pack",
        quantity: 1,
        seller: "Example Supply Co.",
        unitCents: 799,
        saleCents: 599,
      },
    ],
    delivery: "Estimated delivery tomorrow",
    paymentLabel: "Example card •••• 0000",
    shippingAddress: "123 Example Lane, Sample City, TX 00000",
    shippingCents: 0,
    taxCents: 49,
    feesCents: 0,
    notes: "Non-scratch finish · One-time purchase",
  };
  return (
    <Review
      demo
      r={{
        state,
        store: "Amazon",
        totalCents: 648,
        cart: state === "review" ? cart : null,
      }}
      decide={(a) => (a === "confirm" ? set("processing") : close())}
    />
  );
}

export function PurchaseHistory({ page }) {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(false);
  useEffect(
    () =>
      watchDashboard(async () => {
        try {
          setOrders(
            await request(
              sessionStorage.getItem(storage),
              "/purchase/history?page=" + encodeURIComponent(page),
            ),
          );
          setError(false);
        } catch {
          setError(true);
        }
      }),
    [page],
  );
  const labels = {
    success: "Ordered",
    processing: "Checking out",
    unknown: "Check retailer",
    checked: "Checked by you",
    failed: "Failed",
  };
  return (
    <div className="supplyList">
      <small>
        Val reports checkout results here. Verify delivery before refilling
        supplies.
      </small>
      {error ? (
        <p role="alert">Order history unavailable.</p>
      ) : !orders ? (
        <p>Loading orders…</p>
      ) : !orders.length ? (
        <p>No checkout attempts yet. Ask Val to prepare a cart for review.</p>
      ) : (
        orders.map((o) => (
          <div className="stockEntry" key={o.reviewId}>
            <div className="stockDetails">
              <strong>
                {o.store} · {usd(o.totalCents)} · {labels[o.state]}
              </strong>
              <p>{o.summary}</p>
              <small>
                {new Date(o.updated).toLocaleString()}{" "}
                {o.orderId && " · #" + o.orderId}
              </small>
              {o.error && <p>{o.error}</p>}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
