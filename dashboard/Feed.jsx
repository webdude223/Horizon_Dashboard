import React, { useState, useEffect } from "react";
import { storage, request } from "./Briefing";

export function useFeed(widget, options, manual) {
  const token = sessionStorage.getItem(storage);
  const params =
    widget === "Stock"
      ? { symbol: options.symbol }
      : widget === "Ride"
        ? {
            location: options.location || options.defaultLocation,
            depart: options.depart,
            home: options.home,
          }
        : { location: options.location || options.defaultLocation };
  const url = "/feed?" + new URLSearchParams({ widget, ...params });
  const [state, set] = useState(null);
  const auto = options.automatic !== false;
  useEffect(() => {
    if (!auto || !token) return;
    let active = true,
      pending = false;
    async function load() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const data = await request(token, url);
        if (active) set({ url, data });
      } catch (error) {
        if (active)
          set((old) => ({
            url,
            data: old?.url === url ? old.data : null,
            error: error.message,
          }));
      } finally {
        pending = false;
      }
    }
    load();
    const timer = setInterval(load, widget === "Stock" ? 300000 : 600000);
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [url, widget, token, auto]);
  if (!auto) return { data: manual, error: "Waiting for Val’s report." };
  if (!token)
    return { error: "Unlock this display in Configuration to load data." };
  return state?.url === url ? state : {};
}
export function Source({ data, error }) {
  if (!data?.source) return null;
  return (
    <small className="dataSource">
      {error ? "Last available · " : ""}
      <a
        href={
          data.source === "Open-Meteo"
            ? "https://open-meteo.com/"
            : "https://finance.yahoo.com/"
        }
        target="_blank"
        rel="noreferrer"
      >
        {data.source}
      </a>{" "}
      · {data.asOf}
      {data.currency ? " · " + data.currency : ""}
    </small>
  );
}
