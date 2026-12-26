import { z } from "zod";

const cache = new Map();
async function cached(key, minutes, load) {
  const prior = cache.get(key);
  if (prior?.until > Date.now()) return prior.value;
  if (cache.size >= 128) cache.delete(cache.keys().next().value);
  const entry = { until: Date.now() + minutes * 60000, value: load() };
  cache.set(key, entry);
  try {
    return await entry.value;
  } catch (err) {
    if (cache.get(key) === entry) cache.delete(key);
    throw err;
  }
}
async function get(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(3800),
    redirect: "error",
    headers: { "User-Agent": "Mozilla/5.0 Horizon Dashboard" },
  });
  if (!response.ok) throw Error("Provider unavailable");
  return response.json();
}
export const locationSchema = z.string().trim().min(1).max(100);
export const symbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9^][A-Z0-9.=-]{0,21}$/);
const names = { SP500: "^GSPC", SPX: "^GSPC", DOW: "^DJI", NASDAQ: "^IXIC" };
async function quote(input) {
  const symbol = Object.hasOwn(names, input) ? names[input] : input;
  return cached("quote:" + symbol, 5, async () => {
    const { chart } = await get(
      "https://query1.finance.yahoo.com/v8/finance/chart/" +
        encodeURIComponent(symbol) +
        "?interval=1d&range=1mo",
    );
    const { meta, indicators, timestamp } = chart.result[0];
    const days = indicators.quote[0].close
      .map((value, i) => ({ value, at: timestamp[i] }))
      .filter((day) => Number.isFinite(day.value));
    const price = meta.regularMarketPrice;
    const date = (at) =>
      new Date(at * 1000).toLocaleDateString("en-US", {
        timeZone: meta.exchangeTimezoneName,
        month: "short",
        day: "numeric",
      });
    if (!Number.isFinite(price) || days.length < 2)
      throw Error("Missing history");
    const last = date(meta.regularMarketTime);
    const current = days.at(-1);
    if (date(current.at) === last) current.value = price;
    else days.push({ value: price, at: meta.regularMarketTime });
    const previous = days.at(-2).value;
    if (!previous) throw Error("Invalid close");
    return {
      name:
        {
          "^GSPC": "S&P 500",
          "^IXIC": "Nasdaq Composite",
          "^DJI": "Dow Jones",
        }[symbol] ?? meta.symbol,
      currency: meta.currency,
      price,
      percent: +((price / previous - 1) * 100).toFixed(2),
      points: days.map((d) => d.value),
      from: date(days[0].at),
      asOf: last,
      source: "Yahoo Finance",
    };
  });
}
export function condition(code) {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Fog";
  if (code >= 95) return "Thunderstorms";
  if (code >= 85 || (code >= 71 && code <= 77)) return "Snow";
  if ([56, 57, 66, 67].includes(code)) return "Freezing rain";
  return code <= 55 ? "Drizzle" : "Rain";
}
async function forecast(location) {
  return cached("forecast:" + location, 15, async () => {
    const city = await cached("city:" + location, 1440, async () => {
      const { results } = await get(
        "https://geocoding-api.open-meteo.com/v1/search?name=" +
          encodeURIComponent(location) +
          "&count=5",
      );
      const place = results?.[0];
      if (!place) throw Error("Unknown location");
      return place;
    });
    const query = new URLSearchParams({
      latitude: city.latitude,
      longitude: city.longitude,
      current: "temperature_2m,weather_code,is_day",
      hourly:
        "temperature_2m,apparent_temperature,weather_code,precipitation_probability,is_day,wind_speed_10m",
      daily: "temperature_2m_max,temperature_2m_min",
      temperature_unit: "fahrenheit",
      wind_speed_unit: "mph",
      timezone: "auto",
      forecast_days: "2",
    });
    const data = await get("https://api.open-meteo.com/v1/forecast?" + query);
    if (
      !Number.isFinite(data.current?.temperature_2m) ||
      !data.hourly?.time?.length
    )
      throw Error("Missing weather");
    return {
      ...data,
      city: [city.name, city.admin1].filter(Boolean).join(", "),
    };
  });
}
export function weatherReport({ current, hourly: h, daily, city }, ride) {
  const day = current.time.slice(0, 10);
  const at = (hour) => h.time.indexOf(day + "T" + hour.slice(0, 2) + ":00");
  const start = at(current.time.slice(11));
  if (start < 0) throw Error("No forecast for today");
  const temp = (i) => Math.round(h.temperature_2m[i]);
  const common = { city, source: "Open-Meteo", asOf: current.time.slice(11) };
  if (!ride)
    return {
      ...common,
      fahrenheit: Math.round(current.temperature_2m),
      conditions: condition(current.weather_code),
      daytime: !!current.is_day,
      high: Math.round(daily.temperature_2m_max[0]),
      low: Math.round(daily.temperature_2m_min[0]),
      hourly: Array.from({ length: 6 }, (_, offset) => {
        const i = start + offset,
          hour = Number(h.time[i].slice(11, 13));
        return {
          label: offset
            ? (hour % 12 || 12) + (hour < 12 ? " AM" : " PM")
            : "Now",
          fahrenheit: temp(i),
          conditions: condition(h.weather_code[i]),
          daytime: !!h.is_day[i],
        };
      }),
    };
  const rain = (i) => h.precipitation_probability[i] ?? 0;
  const wet = (i) => rain(i) >= 35 || h.weather_code[i] >= 51;
  function leg(i) {
    const feels = h.apparent_temperature[i] ?? temp(i);
    const layers =
      feels < 45
        ? "Thermal base + insulated liner"
        : feels < 60
          ? "Base layer + windproof liner"
          : feels < 72
            ? "Light removable liner"
            : "Vented riding jacket";
    return {
      fahrenheit: temp(i),
      conditions: condition(h.weather_code[i]) + " · " + rain(i) + "% precip",
      wear: layers + (wet(i) ? " + rain shell" : ""),
      wind: Math.round(h.wind_speed_10m[i]),
    };
  }
  const a = at(ride.depart),
    b = at(ride.home);
  if (a < 0 || b < 0) throw Error("Missing commute hour");
  const hours = h.time
    .map((_, i) => i)
    .filter((i) => i >= a && i <= (b < a ? b + 24 : b));
  const feels = hours.map((i) => h.apparent_temperature[i] ?? temp(i));
  const low = Math.round(Math.min(...feels)),
    high = Math.round(Math.max(...feels));
  return {
    ...common,
    date: day,
    outbound: leg(a),
    return: leg(b),
    low,
    high,
    outdoors:
      (low < 45
        ? "Thermal base and insulated jacket."
        : low < 62
          ? "Long sleeves and a removable fleece."
          : "Light, breathable work shirt.") +
      (high - low >= 12 ? " Shed a layer as it warms." : "") +
      (hours.some(wet) ? " Pack a waterproof shell." : ""),
  };
}
const time = z.iso.time({ precision: -1 });
const query = z.discriminatedUnion("widget", [
  z.strictObject({ widget: z.literal("Weather"), location: locationSchema }),
  z.strictObject({
    widget: z.literal("Ride"),
    location: locationSchema,
    depart: time,
    home: time,
  }),
  z.strictObject({ widget: z.literal("Stock"), symbol: symbolSchema }),
]);
const bookQuery = z.strictObject({
  title: z.string().trim().min(1).max(180),
  author: z.string().trim().min(1).max(180),
  asin: z
    .string()
    .regex(/^[A-Z0-9]{10}$/)
    .optional(),
});
const normalize = (s) => s?.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export async function audiobookCover({ title, author, asin }) {
  return cached(
    "cover:" + JSON.stringify([title, author, asin]),
    1440,
    async () => {
      const params = new URLSearchParams({
        response_groups: "contributors,media,product_desc",
        image_sizes: 500,
      });
      if (!asin) {
        params.set("keywords", title + " " + author);
        params.set("num_results", "10");
      }
      const data = await get(
        "https://api.audible.com/1.0/catalog/products" +
          (asin ? "/" + asin : "") +
          "?" +
          params,
      );
      const match = asin
        ? data.product
        : data.products?.find(
            (p) =>
              normalize(p.title) === normalize(title) &&
              p.authors?.some((a) => normalize(a.name) === normalize(author)),
          );
      const url = match?.product_images?.["500"];
      return /^https:\/\/m\.media-amazon\.com\/images\/I\/[a-zA-Z0-9.+_-]+\.jpg$/.test(
        url,
      )
        ? url
        : null;
    },
  );
}
export function feedRoutes(app) {
  app.get("/api/audiobook-cover", async (req, res) => {
    const q = bookQuery.safeParse(req.query);
    if (!q.success) return res.status(400).json({ error: "Invalid book." });
    try {
      res.json({ url: await audiobookCover(q.data) });
    } catch {
      res.status(503).json({ error: "Cover unavailable." });
    }
  });
  app.get("/api/feed", async (req, res) => {
    const parsed = query.safeParse(req.query);
    if (!parsed.success)
      return res.status(400).json({ error: "Check your widget settings." });
    const q = parsed.data;
    try {
      const data =
        q.widget === "Stock"
          ? await quote(q.symbol)
          : weatherReport(
              await forecast(q.location),
              q.widget === "Ride" ? q : null,
            );
      res.json(data);
    } catch (err) {
      res.status(503).json({
        error:
          q.widget === "Stock"
            ? "Quote unavailable. Check the ticker or try again later."
            : "Forecast unavailable. Check the city or try again later.",
      });
    }
  });
}
