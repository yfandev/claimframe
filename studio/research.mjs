import { randomUUID } from "node:crypto";
export const demo =
  "https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html";
const rivals = [
  "https://www.imtvending.com/imt-ai-vending-fridge-99-5-accurate-smart-grab-and-go.html",
  "https://www.tcnvend.com/tcn-cfz--v--al-vending-machine-v-smart-cooler-719.html",
  "https://xmaivending.com/",
  "https://hahavending.com/",
  demo,
];
export function publicUrl(s) {
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) &&
      !u.username &&
      !u.password &&
      !u.port &&
      /^[\w.-]+\.[a-z]{2,}$/i.test(u.hostname) &&
      !/(localhost|\.local|\.internal)$/.test(u.hostname)
      ? u.href
      : null;
  } catch {
    return null;
  }
}
export const host = (url) => new URL(url).hostname.replace(/^www\./, "");
export async function glass(params, log) {
  const key = randomUUID();
  const res = await fetch(
    "https://api.glasser.ai/v1/solutions/gtm/web_research",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.GLASSER_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify(
        params.action === "scrape"
          ? { ...params, max_charge_usd: "0.002" }
          : params,
      ),
      signal: AbortSignal.timeout(46000),
    },
  );
  const r = await res.json();
  log.push({
    key,
    params,
    status: r.status ?? res.status,
    result: r.result_status ?? r.error?.code,
    charge: r.charge_usd,
    runs: r.runs?.map((x) => x.run_id ?? x.id),
  });
  if (
    !res.ok ||
    r.status !== "COMPLETED" ||
    !["success", "partial"].includes(r.result_status) ||
    !r.output
  )
    throw Error(
      `Glasser ${params.action}: ${r.error?.code || r.result_status || res.status}`,
    );
  return r.output;
}
export function lines(text) {
  return text
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_#]/g, "")
    .split(/\n+|(?<=[.!?])\s+/)
    .map((l) =>
      l
        .trim()
        .replace(/^[-| ]+|[ |]+$/g, "")
        .replace(/\s+/g, " "),
    )
    .filter(Boolean);
}
const topics = [
  ["Cooling", /cooling|refrigeration/i],
  ["Cost", /\b(fees?|saas|subscription|costs?|price|moq|minimum order)\b/i],
  ["Accuracy", /accuracy|accurate|recognition/i],
  ["Capacity", /capacity|units?\s*(per|\/)|shelves|bottles|cans|slots|skus?/i],
  ["Speed", /seconds?|days?|minutes?|delivery time/i],
  ["Access", /grab.and.go|cashless|contactless|24\/7|payment/i],
  [
    "Technology",
    /computer vision|deep learning|automatic checkout|ai.powered|smart lock/i,
  ],
];
export function extract(text) {
  const source = lines(text);
  const candidates = [...new Set(source)].filter((s) =>
    topics.some(([, re]) => re.test(s)),
  );
  const claims = [];
  for (const quote of candidates) {
    if (
      /coolingCard|paymentNo|^Confirm support|Unused authorization/.test(
        quote,
      ) ||
      quote.length < 7 ||
      quote.length > 128 ||
      /https?:|@|copyright|related products|click here|\?|^home|^image|^\d+\.\s*$|^\|/.test(
        quote,
      ) ||
      !source.includes(quote)
    )
      continue;
    const angle = topics.find(([, re]) => re.test(quote))[0];
    if (
      !/\d|without|\bno\b|supports?|includes?|uses?|allows?|offers?|equipped|accepts?|enables?/i.test(
        quote,
      )
    )
      continue;
    claims.push({ quote, angle, id: randomUUID() });
  }
  claims.sort((a, b) => score(b.quote) - score(a.quote));
  return {
    claims: claims.slice(0, 32),
    dropped: candidates.length - Math.min(32, claims.length),
  };
}
function score(q) {
  return (
    18 * Number(/^No ongoing|^Adjust cooling|^Shelf levels/i.test(q)) +
    5 * Number(/\d/.test(q)) +
    7 *
      Number(
        /without ongoing|minimum order|\bmoq\b|\d+\s*units|\d+%/i.test(q),
      ) -
    q.length / 25
  );
}
export async function page(url, log) {
  const o = await glass(
    {
      action: "scrape",
      url,
      provider: "firecrawl",
      formats: ["markdown"],
      cache_max_age_seconds: 0,
    },
    log,
  );
  const text = o.markdown || o.text;
  if (!text) throw Error("No readable page");
  const photos = [
    ...new Set(
      [...text.matchAll(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)/g)]
        .map((m) => publicUrl(m[1]))
        .filter((x) => x && !/logo|icon|avatar|flag|\.svg/i.test(x)),
    ),
  ].slice(0, 18);
  return {
    url: publicUrl(o.final_url) || url,
    title: o.title,
    checked: new Date().toISOString(),
    photos,
    ...extract(text),
    text,
  };
}
export async function research(url, log) {
  const maker = await page(url, log);
  const [search, videos] = await Promise.all(
    ["search", "videos"].map((action) =>
      glass(
        {
          action,
          provider: "serper",
          query:
            action === "search"
              ? "AI vending machine grab and go smart cooler manufacturer specifications recognition accuracy"
              : "AI smart cooler vending machine launch product demo HAHA TCN IMT XMAI",
          limit: 8,
        },
        log,
      ).catch(() => ({})),
    ),
  );
  const seen = new Set([host(url), host(maker.url)]);
  const targets = [
    ...rivals,
    ...(search.results || []).map((x) => publicUrl(x.url)),
  ]
    .filter((x) => {
      if (!x || seen.has(host(x))) return false;
      seen.add(host(x));
      return true;
    })
    .slice(0, 4);
  const pages = await Promise.all(
    targets.map((x) =>
      page(x, log).catch((e) => ({ url: x, error: e.message, claims: [] })),
    ),
  );
  return {
    maker,
    pages,
    videos: (videos.items || []).filter((x) => publicUrl(x.url)),
    discovery: (search.results || []).filter((x) => publicUrl(x.url)),
    log,
  };
}
