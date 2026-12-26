import { weatherScene } from "./widgetViews.mjs";
import { useFeed, Source } from "./Feed";
import React, { useState, useEffect } from "react";
import {
  MapPin,
  Sun,
  CloudSun,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudFog,
  Cloud,
  Moon,
  TrendingUp,
  ArrowUpRight,
} from "lucide-react";
import Landscape from "./Landscape";

export function Clock({ theme, options, content }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [hour, minute, period] = now
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: !options.military,
    })
    .split(/[:\s]/);
  return (
    <div className="clock">
      {(theme === "Vista" || theme === "Noir") && (
        <Landscape night={theme === "Noir"} />
      )}
      {options.date && (
        <div className="date">
          {now.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </div>
      )}
      <div className="time">
        <span>{hour}</span>
        <b>:</b>
        <span>{minute}</span>
        {period && <small>{period}</small>}
      </div>
      {content && <small style={{ color: "inherit" }}>{content.caption}</small>}
    </div>
  );
}

function WeatherIcon({ data }) {
  const Icon =
    {
      Clear: data.daytime ? Sun : Moon,
      "Partly cloudy": data.daytime ? CloudSun : Cloud,
      Overcast: Cloud,
      Thunderstorms: CloudLightning,
      Snow: CloudSnow,
      Fog: CloudFog,
    }[data.conditions] ?? CloudRain;
  return <Icon aria-label={data.conditions} />;
}
export function Weather({ options, content: manual }) {
  const { data: content, error } = useFeed("Weather", options, manual);
  if (!content)
    return (
      <section className="feedEmpty">
        <header>
          <CloudSun /> Weather
        </header>
        {error || "Loading forecast…"}
      </section>
    );
  const temp = (n) =>
    (options.celsius ? Math.round(((n - 32) * 5) / 9) : n) + "°";
  const scene = weatherScene(content);
  return (
    <section
      className="weather"
      style={{
        "--scene": (scene % 3) * 50 + "% " + Math.floor(scene / 3) * 50 + "%",
      }}
    >
      <header>
        <CloudSun /> Weather{" "}
        <small>
          <MapPin size={15} /> {content.city}
        </small>
      </header>
      <div className="conditions">
        <strong>{temp(content.fahrenheit)}</strong>
        <div>
          {content.conditions}
          <small>
            H {temp(content.high)}　 L {temp(content.low)}
          </small>
        </div>
      </div>
      {options.forecast && (
        <div className="hours">
          {content.hourly.map((hour, i) => (
            <div key={i}>
              <small>{hour.label}</small>
              <WeatherIcon data={hour.conditions ? hour : content} />
              <b>{temp(hour.fahrenheit)}</b>
            </div>
          ))}
        </div>
      )}
      <Source data={content} error={error} />
    </section>
  );
}
export function Stock({ options, content: manual }) {
  const { data: content, error } = useFeed("Stock", options, manual);
  if (!content)
    return (
      <section className="feedEmpty">
        <header>
          <TrendingUp /> Markets · {options.symbol}
        </header>
        {error || "Loading quote…"}
      </section>
    );
  const points = content.points;
  const low = points && Math.min(...points);
  const range = points && Math.max(...points) - low;
  const change = content.percent;

  const path =
    "M" +
    points
      .map((n, i) =>
        [
          (i * 188) / (points.length - 1),
          42 - (36 * (n - low)) / (range || 1),
        ].join(","),
      )
      .join(" L");
  return (
    <section className="market">
      <header>
        <TrendingUp /> Markets <small>{content.name}</small>
      </header>
      <div className="quote">
        <strong>{content.price.toLocaleString("en-US")}</strong>
        {options.change && (
          <span style={change < 0 ? { color: "#b23c47" } : {}}>
            <ArrowUpRight
              style={{ transform: change < 0 ? "rotate(90deg)" : "" }}
            />
            {change > 0 ? "+" : ""}
            {change}%
          </span>
        )}
      </div>
      {options.graph && (
        <>
          <svg
            className="plot"
            style={change < 0 ? { color: "#b23c47" } : undefined}
            viewBox="0 0 188 48"
            preserveAspectRatio="none"
            role="img"
            aria-label="Price chart"
          >
            <defs>
              <linearGradient id="fill" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".24" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={path + " V48 H0 Z"} fill="url(#fill)" />
            <path
              d={path}
              fill="none"
              stroke="currentColor"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
              strokeWidth="2.5"
            />
          </svg>
          {content.from && (
            <div className="axis">
              <small>{content.from}</small>
              <small>1 month</small>
              <small>{content.asOf}</small>
            </div>
          )}
        </>
      )}
      <Source data={content} error={error} />
    </section>
  );
}
