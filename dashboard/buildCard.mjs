import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";

const [{ output }] = await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    write: false,
    lib: {
      entry: "NutritionCard.jsx",
      name: "DailyNutrition",
      formats: ["iife"],
    },
  },
});
if (output.length !== 1 || output[0].type !== "chunk")
  throw Error("Expected one self-contained card");
await mkdir("dist", { recursive: true });
await writeFile(
  "dist/nutrition.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Daily Nutrition</title><body><div id="root"></div><script>${output[0].code.replace(/<\/script/gi, "<\\/script")}</script></body></html>`,
);
