// Only fetch known public catalog paths. Never forward credentials or follow redirects.
const catalog = {
  "www.blueland.com": /^\/products\/[a-z0-9-]+\/?$/i,
  "www.target.com": /^\/p\/[\w-]+\/-\/A-\d+\/?$/,
  "www.chewy.com": /^\/[\w-]+\/dp\/\d+\/?$/,
  "www.walmart.com": /^\/ip\/(?:[\w-]+\/)?\d+\/?$/,
  "www.homedepot.com": /^\/p\/[\w-]+\/\d+\/?$/,
};
export function productPage(link) {
  try {
    const url = new URL(link);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !Object.hasOwn(catalog, url.hostname) ||
      !catalog[url.hostname].test(url.pathname)
    )
      return null;
    return url.origin + url.pathname;
  } catch {
    return null;
  }
}
export function extractPrice(html, link) {
  const products = [];
  for (const match of html.matchAll(
    /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const blocks = [JSON.parse(match[1])].flat();
      for (const node of blocks.flatMap((b) => b?.["@graph"] ?? b))
        if ([node?.["@type"]].flat().includes("Product")) products.push(node);
    } catch {
      continue;
    }
  }
  if (products.length !== 1) return null;
  const offers = [products[0].offers].flat();
  const exact = offers.filter((o) => o?.url === link);
  const prices = (exact.length ? exact : offers)
    .filter(
      (o) =>
        o?.priceCurrency === "USD" &&
        o["@type"] === "Offer" &&
        (!o.availability || /\bInStock$/.test(o.availability)) &&
        /^\d{1,6}(\.\d{1,2})?$/.test(String(o.price)),
    )
    .map((o) => Number(o.price));
  return prices.length
    ? { price: Math.min(...prices), from: new Set(prices).size > 1 }
    : null;
}
const cache = new Map();
async function lookup(page) {
  const response = await fetch(page, {
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "text/html" },
  });
  if (
    !response.ok ||
    !response.headers.get("content-type")?.includes("text/html")
  )
    throw Error("Unavailable");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 2500000) throw Error("Large page");
    chunks.push(chunk);
  }
  return { html: Buffer.concat(chunks).toString(), checked: Date.now() };
}
export async function priceFor(link) {
  const page = productPage(link);
  if (!page) return null;
  let record = cache.get(link);
  if (!record || record.until <= Date.now()) {
    if (cache.size >= 256) cache.delete(cache.keys().next().value);
    record = {
      until: Date.now() + 6 * 3600000,
      value: lookup(page)
        .then(({ html, checked }) => {
          const price = extractPrice(html, link);
          return price ? { ...price, checked } : null;
        })
        .catch(() => null),
    };
    cache.set(link, record);
  }
  return record.value;
}
