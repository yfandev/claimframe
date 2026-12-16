/**
 * Claimframe Worker
 *
 * Routes:
 *   GET  /api/health    - what this deployment can do (no secret values)
 *   POST /api/campaign  - { url } returns the prepared Micron demo for its URL;
 *                         other URLs get an honest 422 until live keys/pipeline exist
 *   POST /api/recheck   - { claimId } or { all: true } re-fetches the saved source
 *                         URLs and looks for the exact quote. Failures are reported.
 *
 * Everything else is served from the static assets in /public.
 * The campaign JSON is read from ASSETS, so the Worker has no bundled data copy.
 */

const CAMPAIGN_PATH = "/data/campaign-micron.json";
const DEMO_HOST = "micronvending.com";
const DEMO_PATH_PART = "ai-smart-vending-machine-for-snacks-and-drinks";
const MAX_WAIT_MS = 9000;

let campaignCache = null;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

async function loadCampaign(env, request) {
  if (campaignCache) return campaignCache;
  const origin = new URL(request.url).origin;
  const res = await env.ASSETS.fetch(new Request(`${origin}${CAMPAIGN_PATH}`, { method: "GET" }));
  if (!res.ok) throw new Error(`campaign asset returned HTTP ${res.status}`);
  const data = await res.json();
  campaignCache = data;
  return data;
}

function normalize(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

/**
 * A prepared demo URL: the Micron host and product page. Query strings,
 * trailing slashes, "www.", http/https and case do not matter.
 */
function isDemoUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.toLowerCase().replace(/\/+$/, "");
  return host === DEMO_HOST && path.includes(DEMO_PATH_PART);
}

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "\u2013",
  mdash: "\u2014",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201c",
  rdquo: "\u201d",
  times: "\u00d7",
  deg: "\u00b0",
  hellip: "\u2026",
};

function decodeEntities(value) {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (match, code) => {
    if (code[0] === "#") {
      const hex = code[1] === "x" || code[1] === "X";
      const n = parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      if (Number.isFinite(n) && n > 0 && n <= 0x10ffff) return String.fromCodePoint(n);
      return match;
    }
    const named = NAMED_ENTITIES[code.toLowerCase()];
    return named === undefined ? match : named;
  });
}

/** Visible-ish page text: drop scripts/styles, turn tags into boundaries, decode entities. */
function pageText(html) {
  let s = String(html)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, " ");
  s = s.replace(/<[^>]+>/g, "\n");
  return normalize(decodeEntities(s));
}

async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MAX_WAIT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; ClaimframeProofCheck/1.0; +https://claimframe-m077na.freebuff.site)",
        accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "accept-language": "en-US,en;q=0.9",
      },
    });
    const body = await res.text();
    if (!res.ok) {
      return { ok: false, status: res.status, error: `The site answered HTTP ${res.status}.` };
    }
    return { ok: true, status: res.status, text: pageText(body), error: null };
  } catch (err) {
    const aborted = err && (err.name === "AbortError" || err.name === "TimeoutError");
    return {
      ok: false,
      status: 0,
      error: aborted ? `The request took longer than ${MAX_WAIT_MS / 1000}s and was stopped.` : "The request did not complete.",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function handleRecheck(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_json" }, 400);

  const all = body.all === true;
  const claimId = typeof body.claimId === "string" ? body.claimId : "";
  if (!all && !claimId) return json({ ok: false, error: "missing_claim", message: "Give a claimId or all: true." }, 400);

  let campaign;
  try {
    campaign = await loadCampaign(env, request);
  } catch {
    return json({ ok: false, error: "campaign_unavailable", message: "The campaign data could not be loaded." }, 500);
  }

  const claims = Array.isArray(campaign.claims) ? campaign.claims : [];
  const targets = all ? claims : claims.filter((c) => c.id === claimId);
  if (!targets.length) return json({ ok: false, error: "unknown_claim", message: "That claim is not in the ledger." }, 404);

  const checkedAt = new Date().toISOString();
  const urls = [...new Set(targets.map((c) => c.sourceUrl))];
  const pages = new Map();
  await Promise.all(
    urls.map(async (url) => {
      pages.set(url, await fetchPage(url));
    })
  );

  const results = targets.map((claim) => {
    const page = pages.get(claim.sourceUrl) || { ok: false, status: 0, error: "Page was not fetched." };
    const base = {
      claimId: claim.id,
      domain: claim.sourceDomain,
      checkedUrl: claim.sourceUrl,
      httpStatus: page.status || 0,
    };
    if (!page.ok) {
      return { ...base, found: null, error: page.error || "The page could not be fetched." };
    }
    return {
      ...base,
      found: page.text.includes(normalize(claim.quote)),
      error: null,
    };
  });

  const summary = {
    total: results.length,
    found: results.filter((r) => r.found === true).length,
    missing: results.filter((r) => r.found === false).length,
    unreachable: results.filter((r) => r.found === null).length,
  };

  return json({
    ok: true,
    checkedAt,
    scope: all ? "all" : "one",
    pagesChecked: urls.length,
    summary,
    results,
  });
}

async function handleCampaign(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const body = await readJson(request);
  if (!body || typeof body !== "object") return json({ ok: false, error: "bad_json" }, 400);

  const raw = typeof body.url === "string" ? body.url.trim() : "";
  if (!raw) {
    return json({ ok: false, error: "missing_url", message: "Paste a product page URL first." }, 400);
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return json(
      { ok: false, error: "invalid_url", message: "That does not look like a full URL. Include https://." },
      400
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return json(
      { ok: false, error: "invalid_url", message: "Only public http(s) product page URLs work." },
      400
    );
  }

  if (isDemoUrl(raw)) {
    try {
      const campaign = await loadCampaign(env, request);
      return json({
        ok: true,
        matched: "demo",
        campaign,
        note: "Prepared demo built from saved public pages captured on December 16, 2026.",
      });
    } catch {
      return json(
        { ok: false, error: "campaign_unavailable", message: "The prepared demo data could not be loaded." },
        500
      );
    }
  }

  const capabilities = {
    glasser: Boolean(env.GLASSER_API_KEY),
    runware: Boolean(env.RUNWARE_API_KEY),
  };
  const keysReady = capabilities.glasser && capabilities.runware;
  return json(
    {
      ok: false,
      error: "live_run_unavailable",
      message: keysReady
        ? "This build only serves the prepared Micron demo. The live research and rendering pipeline is not connected yet."
        : "This build is a prepared demo for the Micron product page. Live research and ad rendering are not enabled, and GLASSER_API_KEY and RUNWARE_API_KEY are not set.",
      capabilities,
    },
    422
  );
}

async function handleApi(request, env, url) {
  if (url.pathname === "/api/health") {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ ok: false, error: "method_not_allowed" }, 405);
    }
    return json({
      ok: true,
      name: "claimframe",
      mode: "prepared-demo",
      demoCampaign: "demo-micron",
      capabilities: {
        glasser: Boolean(env.GLASSER_API_KEY),
        runware: Boolean(env.RUNWARE_API_KEY),
        liveRecheck: true,
      },
      time: new Date().toISOString(),
    });
  }
  if (url.pathname === "/api/campaign") return handleCampaign(request, env);
  if (url.pathname === "/api/recheck") return handleRecheck(request, env);
  return json({ ok: false, error: "not_found" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url);
      } catch {
        return json({ ok: false, error: "server_error", message: "Unexpected server error." }, 500);
      }
    }

    if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
      return new Response("Static asset binding is not available.", { status: 500 });
    }

    const response = await env.ASSETS.fetch(request);

    // SPA fallback for direct visits to /studio or /proof/demo-micron when the
    // asset layer does not already handle them.
    const isNavigation =
      (request.method === "GET" || request.method === "HEAD") &&
      !/\.[a-zA-Z0-9]+$/.test(url.pathname) &&
      (request.headers.get("accept") || "").includes("text/html");
    if (response.status === 404 && isNavigation) {
      const indexUrl = new URL(request.url);
      indexUrl.pathname = "/index.html";
      indexUrl.search = "";
      const indexResponse = await env.ASSETS.fetch(new Request(indexUrl.toString(), { method: "GET" }));
      if (indexResponse.ok) {
        const headers = new Headers(indexResponse.headers);
        headers.set("cache-control", "no-cache");
        return new Response(indexResponse.body, { status: 200, headers });
      }
    }
    return response;
  },
};
