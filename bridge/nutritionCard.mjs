import { readFileSync } from "node:fs";
const uri = "ui://horizon/daily-nutrition-v1.html";
const mimeType = "text/html;profile=mcp-app";
let html;
try {
  html = readFileSync(new URL("./nutrition.html", import.meta.url), "utf8");
} catch (error) {
  // Source-only bridge runs can still use the original data tools.
  if (error.code !== "ENOENT") throw error;
}
export function registerNutritionCard(server, day, readDay) {
  if (!html) return;
  server.registerResource("Daily Nutrition", uri, { mimeType }, async () => ({
    contents: [
      {
        uri,
        mimeType,
        text: html,
        _meta: {
          ui: {
            prefersBorder: false,
            csp: { connectDomains: [], resourceDomains: [] },
          },
          "openai/widgetDescription":
            "Interactive Horizon daily totals, latest addition and expandable food and water log. Avoid repeating the numbers aloud.",
        },
      },
    ],
  }));
  server.registerTool(
    "show_nutrition",
    {
      description:
        "Show Horizon’s interactive Daily Nutrition card in ChatGPT for an authorized page and local date. Use on requests to see nutrition and immediately after a successful log_nutrition to display the saved update. Always fetch from Horizon. No food entry is created.",
      inputSchema: day,
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: {
        ui: { resourceUri: uri, visibility: ["model"] },
        "openai/outputTemplate": uri,
      },
    },
    readDay,
  );
}
