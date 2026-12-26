import React, { useEffect, useRef } from "react";

function nightSky(ctx, w, h, x, random) {
  const y = h * 0.505,
    r = Math.min(h * 0.103, w * 0.066);
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.8);
  for (const [stop, color] of [
    [0, "#060e26"],
    [0.38, "#1b2e61"],
    [0.64, "#465895"],
    [0.83, "#987eb1"],
    [1, "#e1afbb"],
  ])
    sky.addColorStop(stop, color);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 5.5);
  for (const [stop, color] of [
    [0, "#ffffff"],
    [0.18, "#d6ebff99"],
    [0.3, "#9adfff61"],
    [0.6, "#6abffc30"],
    [1, "#87bfff00"],
  ])
    halo.addColorStop(stop, color);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < Math.min(1800, (w * h) / 2000); i++) {
    const sx = random() * w,
      sy = random() * h * 0.64;
    const size = 0.45 + random() ** 7 * 1.7;
    ctx.fillStyle =
      "rgba(230,245,255," + (0.24 + random() * 0.7) * (1 - sy / h) + ")";
    ctx.beginPath();
    ctx.arc(sx, sy, size, 0, 2 * Math.PI);
    ctx.fill();
    if (size > 1.98) {
      ctx.fillRect(sx - 0.5, sy - 5, 1, 10);
      ctx.fillRect(sx - 4, sy - 0.5, 8, 1);
    }
  }
  // Cool lunar surface with soft, overlapping patches of darker basalt.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  const light = ctx.createRadialGradient(
    x + r * 0.28,
    y - r * 0.37,
    0,
    x,
    y,
    r,
  );
  light.addColorStop(0, "#fffef1");
  light.addColorStop(0.93, "#d2eaff");
  light.addColorStop(1, "#f6fbff");
  ctx.fillStyle = light;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  for (const [u, v, spread] of [
    [-0.5, -0.21, 0.36],
    [-0.2, 0.12, 0.23],
    [0.24, -0.44, 0.22],
    [0.62, -0.18, 0.14],
    [-0.56, 0.43, 0.16],
    [0.21, 0.52, 0.12],
  ]) {
    for (let i = 0; i < 65; i++) {
      ctx.beginPath();
      ctx.arc(
        x + r * (u + (random() - 0.5) * spread * 2),
        y + r * (v + (random() - 0.5) * spread * 2),
        r * spread * (0.08 + random() * 0.52),
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = "#6586bd09";
      ctx.fill();
    }
  }
  ctx.restore();
}

function lake(ctx, w, h, x, random) {
  const shore = Math.floor(h * 0.78);
  // Keep the mirrored pixels below the shoreline so the sky stays untouched.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, shore, w, h - shore);
  ctx.clip();
  ctx.translate(0, shore * 2);
  ctx.scale(1, -1);
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.restore();
  const water = ctx.createLinearGradient(0, shore, 0, h);
  water.addColorStop(0, "#667bb280");
  water.addColorStop(0.4, "#344780bd");
  water.addColorStop(1, "#0c193af2");
  ctx.fillStyle = water;
  ctx.fillRect(0, shore, w, h - shore);
  const beam = ctx.createRadialGradient(x, shore, 0, x, shore, h * 0.34);
  beam.addColorStop(0, "#b5dfff9c");
  beam.addColorStop(1, "#719cff00");
  ctx.fillStyle = beam;
  ctx.fillRect(0, shore, w, h - shore);
  for (let i = 0; i < w * 0.9; i++) {
    ctx.fillStyle = i % 2 ? "#a0c9ff25" : "#101e482b";
    ctx.fillRect(
      random() * w,
      shore + random() * (h - shore),
      random() * w * 0.039,
      0.5 + random() * 1.8,
    );
  }
  for (let i = 0; i < 190; i++) {
    const t = random() ** 1.4;
    const dx = (random() + random() - 1) * h * (0.11 + 0.21 * t);
    const width = h * (0.005 + random() * 0.093) * (0.4 + t);
    ctx.fillStyle = "rgba(220,243,255," + 0.8 * (1 - t * 0.89) * random() + ")";
    ctx.fillRect(
      x + dx - width / 2,
      shore + t * (h - shore),
      width,
      1 + random() * 2,
    );
  }
}

// Paint at the widget's aspect ratio so the sun and moon stay round.
function paint(canvas, night) {
  const w = (canvas.width = canvas.clientWidth * 2);
  const h = (canvas.height = canvas.clientHeight * 2);
  if (!w || !h) return;
  const ctx = canvas.getContext("2d");
  let seed = 321;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const moonX = w * (w / h < 2.7 ? 0.84 : 0.765);
  if (night) nightSky(ctx, w, h, moonX, random);
  else {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    ["#384f9a", "#7977bc", "#d993b0", "#ffa87e", "#ffdf9a"].forEach(
      (color, i) => sky.addColorStop(i * 0.2, color),
    );
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const x = w * 0.765,
      y = h * (w / h < 2.3 ? 0.675 : 0.61);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, h * 0.75);
    glow.addColorStop(0, "#ffdf99");
    glow.addColorStop(1, "#ff9d7100");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff5ce";
    ctx.beginPath();
    ctx.arc(x, y, Math.min(h * 0.109, w * 0.06), 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 85; i++) {
      ctx.fillStyle = "rgba(255,222,218," + random() * 0.14 + ")";
      ctx.beginPath();
      ctx.ellipse(
        random() * w,
        random() * h * 0.7,
        w * random() * 0.09,
        h * random() * 0.006,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    for (const [u, v, s] of [
      [0.212, 0.35, 12],
      [0.185, 0.39, 8],
      [0.248, 0.31, 7],
      [0.27, 0.34, 5],
      [0.164, 0.33, 5],
    ]) {
      ctx.save();
      ctx.translate(w * u, h * v);
      ctx.rotate(-0.22);
      ctx.strokeStyle = "#283460";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.4);
      ctx.quadraticCurveTo(-s * 0.5, -s * 0.45, 0, 0);
      ctx.quadraticCurveTo(s * 0.4, -s * 0.6, s, -s * 0.55);
      ctx.stroke();
      ctx.restore();
    }
  }
  const layers = [
    [
      "#af7091",
      [0.49, 0.54, 0.63, 0.56, 0.65, 0.69, 0.64, 0.7, 0.65, 0.6, 0.49],
    ],
    [
      "#795b90",
      [0.31, 0.48, 0.55, 0.68, 0.73, 0.76, 0.72, 0.77, 0.68, 0.53, 0.42],
    ],
    [
      "#514b82",
      [0.46, 0.56, 0.71, 0.74, 0.78, 0.83, 0.8, 0.74, 0.73, 0.61, 0.51],
    ],
    [
      "#343c70",
      [0.58, 0.65, 0.78, 0.8, 0.88, 0.9, 0.85, 0.81, 0.77, 0.72, 0.62],
    ],
    [
      "#172754",
      [0.68, 0.78, 0.84, 0.92, 0.95, 1.02, 0.94, 0.9, 0.86, 0.79, 0.7],
    ],
    [
      "#0e1b40",
      [0.78, 0.87, 0.93, 1.02, 1.1, 1.2, 1.02, 0.99, 0.93, 0.86, 0.81],
    ],
  ];
  const nightLayers = [
    [
      "#505584",
      [0.42, 0.47, 0.61, 0.54, 0.63, 0.65, 0.56, 0.64, 0.66, 0.51, 0.44],
    ],
    [
      "#343e70",
      [0.49, 0.34, 0.51, 0.61, 0.67, 0.72, 0.65, 0.71, 0.69, 0.56, 0.38],
    ],
    [
      "#202e59",
      [0.41, 0.53, 0.58, 0.69, 0.73, 0.76, 0.7, 0.74, 0.73, 0.68, 0.52],
    ],
    [
      "#111f43",
      [0.57, 0.64, 0.71, 0.74, 0.77, 0.78, 0.75, 0.77, 0.76, 0.71, 0.62],
    ],
    [
      "#0b1736",
      [0.65, 0.75, 0.81, 0.85, 0.91, 0.96, 1.04, 1.08, 1.02, 0.87, 0.72],
    ],
    [
      "#060e25",
      [0.75, 0.84, 0.94, 0.99, 1.05, 1.1, 1.12, 1.14, 1.11, 0.98, 0.85],
    ],
  ];
  (night ? nightLayers : layers).forEach(([color, points], layer) => {
    if (night && layer === 4) lake(ctx, w, h, moonX, random);
    let ridge = points;
    while (ridge.length < w) {
      ridge = ridge.flatMap((p, i) =>
        i === 0
          ? [p]
          : [
              (p + ridge[i - 1]) / 2 +
                ((random() - 0.5) * 0.42) / ridge.length ** 0.72,
              p,
            ],
      );
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < w; i++) {
      const top = h * ridge[Math.floor((i * ridge.length) / w)];
      ctx.lineTo(i, top);
      if (layer >= 3 && random() < 0.3) {
        const height =
          random() ** 2 *
          h *
          (layer - 2) ** 2 *
          0.026 *
          Math.abs(i / w - 0.5) *
          2;
        for (let j = 0; j < 6; j++) {
          const width = height * 0.022 * (6 - j);
          const base = top - height * j * 0.15;
          ctx.lineTo(i - width, base);
          ctx.lineTo(i, base - height * 0.27);
          ctx.lineTo(i + width, base);
        }
        ctx.lineTo(i, top);
      }
    }
    ctx.lineTo(w, h);
    ctx.fill();
  });
  const pixels = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = random() * 9 - 4.5;
    for (let c = 0; c < 3; c++) pixels.data[i + c] += noise;
  }
  ctx.putImageData(pixels, 0, 0);
}

export default function Landscape({ night = false }) {
  const ref = useRef();
  useEffect(() => {
    let timer;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => paint(ref.current, night), 80);
    });
    observer.observe(ref.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [night]);
  return <canvas ref={ref} aria-hidden="true" />;
}
