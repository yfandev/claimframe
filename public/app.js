/**
 * Claimframe front end
 * Vanilla ES module. No framework, no build step, no third-party runtime calls.
 *
 * Views: landing (/), studio (/studio), public proof page (/proof/demo-micron).
 * Data: prepared demo from /api/campaign (fallback: /data/campaign-micron.json).
 * Live quote re-checks: POST /api/recheck.
 */

const DEMO_URL =
  "https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html";
const PROOF_PATH = "/proof/demo-micron";
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const THEMES = {
  lime: {
    top: "#D8FF5C",
    topInk: "#0B0D0C",
    panel: "#0B0D0C",
    ink: "#F4F1E8",
    muted: "#A9B49F",
    kicker: "#D8FF5C",
    chipBg: "#D8FF5C",
    chipInk: "#0B0D0C",
    ui: "#D8FF5C",
    paperAccent: "#B7E22E",
  },
  orange: {
    top: "#FF6A3D",
    topInk: "#0B0D0C",
    panel: "#F3EEE4",
    ink: "#0B0D0C",
    muted: "#605D55",
    kicker: "#605D55",
    chipBg: "#0B0D0C",
    chipInk: "#F3EEE4",
    ui: "#FF8057",
    paperAccent: "#FF6A3D",
  },
  forest: {
    top: "#0E3A2D",
    topInk: "#F4F1E8",
    panel: "#EDE6D6",
    ink: "#0B0D0C",
    muted: "#5D5A51",
    kicker: "#5D5A51",
    chipBg: "#0B0D0C",
    chipInk: "#EDE6D6",
    ui: "#7BE0BD",
    paperAccent: "#0E6B52",
  },
};

const AD_SHORT = {
  cost: "No SaaS fees",
  speed: "800 units a month",
  support: "18-month warranty",
};

const state = {
  campaign: null,
  adsById: new Map(),
  claimsById: new Map(),
  adIndex: 0,
  view: "landing",
  activeClaim: null,
  lastFocus: null,
  rechecks: new Map(),
  recheckAllBusy: false,
  ledgerReturnFocus: null,
  toastTimer: null,
  qrTries: 0,
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(value) {
  return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}

function truncate(text, max) {
  const s = String(text || "");
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function theme(ad) {
  return THEMES[ad.theme] || THEMES.lime;
}

function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Dec 16, 2026";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function fmtTime(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(11, 16) + " UTC";
}

function normalizePath(pathname) {
  let p = String(pathname || "/").toLowerCase();
  if (p.length > 1) p = p.replace(/\/+$/, "");
  if (p === "/index.html" || p === "") p = "/";
  return p;
}

function isValidUrl(raw) {
  try {
    const u = new URL(raw);
    return (u.protocol === "http:" || u.protocol === "https:") && Boolean(u.hostname);
  } catch {
    return false;
  }
}

/* -------------------------------------------------------------------------- */
/* Toasts + small helpers                                                     */
/* -------------------------------------------------------------------------- */

function showToast(message, type = "ok") {
  const toast = $("#toast");
  toast.textContent = message;
  toast.className = "toast show" + (type === "error" ? " is-error" : "");
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    toast.classList.remove("show");
  }, 3800);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea method */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

async function postJson(url, body, timeoutMs = 28000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err && err.name === "AbortError" ? "The request timed out." : "Network error. Check your connection and try again.",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

/* -------------------------------------------------------------------------- */
/* Data loading                                                               */
/* -------------------------------------------------------------------------- */

async function fetchCampaign() {
  const res = await postJson("/api/campaign", { url: DEMO_URL }, 15000);
  if (res.ok && res.data && res.data.ok && res.data.campaign) return res.data.campaign;
  const fallback = await fetch("/data/campaign-micron.json", { cache: "no-store" });
  if (!fallback.ok) throw new Error("Campaign data is unavailable.");
  return fallback.json();
}

function setCampaign(campaign) {
  state.campaign = campaign;
  state.adsById = new Map(campaign.ads.map((ad) => [ad.id, ad]));
  state.claimsById = new Map(campaign.claims.map((c) => [c.id, c]));
  state.rechecks = new Map();
  state.adIndex = 0;
  state.qrTries = 0;

  const stats = campaign.stats;
  const statMap = {
    pages: stats.pagesRead,
    verified: stats.claimsVerified,
    dropped: stats.claimsDropped,
    rivals: stats.rivals,
  };
  $$("[data-stat]").forEach((el) => {
    const key = el.getAttribute("data-stat");
    if (key in statMap) el.textContent = String(statMap[key]);
  });

  const makerCount = campaign.claims.filter((c) => c.owner === "maker").length;
  const makerCountEl = $("#maker-count");
  if (makerCountEl) makerCountEl.textContent = `${makerCount} locked`;
  const makerAllEl = $("#maker-all");
  if (makerAllEl) makerAllEl.textContent = `View all ${makerCount} locked claims →`;

  const heroUrl = $("#hero-url");
  if (heroUrl) heroUrl.value = campaign.url;
  const studioUrl = $("#studio-url-input");
  if (studioUrl) studioUrl.value = campaign.url;

  const studioSource = $("#studio-source-link");
  if (studioSource) {
    studioSource.href = campaign.url;
    studioSource.textContent = `${campaign.source.domain} ↗`;
  }
  const proofSource = $("#proof-source-link");
  if (proofSource) proofSource.href = campaign.url;

  const ledgerTitle = $("#ledger-title");
  if (ledgerTitle) ledgerTitle.textContent = `${stats.claimsVerified} locked. ${stats.claimsDropped} dropped.`;
  const lockedCount = $("#ledger-locked-count");
  if (lockedCount) lockedCount.textContent = String(stats.claimsVerified);
  const dropCount = $("#ledger-drop-count");
  if (dropCount) dropCount.textContent = String(stats.claimsDropped);

  const allBtn = $("#proof-recheck-all");
  if (allBtn) {
    allBtn.dataset.idle = `Re-check all ${stats.claimsVerified} quotes live`;
    allBtn.textContent = allBtn.dataset.idle;
  }
}

/* -------------------------------------------------------------------------- */
/* QR codes                                                                   */
/* -------------------------------------------------------------------------- */

function renderQR() {
  if (!state.campaign) return;
  if (typeof window.qrcode !== "function") {
    state.qrTries += 1;
    if (state.qrTries < 30) window.setTimeout(renderQR, 120);
    return;
  }
  const proofUrl = `${window.location.origin}${PROOF_PATH}`;
  const hostEl = $("#proof-host");
  if (hostEl) hostEl.textContent = `${window.location.host}${PROOF_PATH}`;

  let svg = "";
  try {
    const qr = window.qrcode(0, "M");
    qr.addData(proofUrl);
    qr.make();
    svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  } catch {
    svg = "";
  }
  if (!svg) return;
  ["#studio-qr", "#proof-qr"].forEach((sel) => {
    const tile = $(sel);
    if (tile) tile.innerHTML = svg;
  });
}

/* -------------------------------------------------------------------------- */
/* Studio                                                                     */
/* -------------------------------------------------------------------------- */

function overlayHTML(ad) {
  const primary = state.claimsById.get(ad.claimId);
  const domain = primary ? primary.sourceDomain : "source";
  const brand = (state.campaign.source.brand || "Micron").toUpperCase();
  const total = String(state.campaign.ads.length).padStart(2, "0");
  return `
    <div class="ad-top">
      <span class="ad-brand">${esc(brand)}</span>
      <span class="ad-index">${esc(ad.index)} / ${total}</span>
    </div>
    <div class="ad-panel">
      <span class="ad-kicker">${esc(ad.kicker)}</span>
      <div class="ad-hook">${ad.hook}</div>
      <p class="ad-sub">${esc(ad.sub)}</p>
      <p class="ad-foot">${esc(ad.disclosure)}</p>
      <div class="ad-panel-bottom">
        <button class="ad-source" type="button" data-claim="${esc(ad.claimId)}" aria-label="Open the source sentence for ${esc(ad.hookPlain)}">
          <span class="src-arrow" aria-hidden="true">↗</span>
          <span>${esc(ad.cta || `Source · ${domain}`)}</span>
        </button>
        <span class="ad-mark" aria-hidden="true">CLAIMFRAME</span>
      </div>
    </div>`;
}

function buildStudio() {
  const campaign = state.campaign;
  if (!campaign) return;

  // Angle tabs.
  const tabs = $("#ad-tabs");
  tabs.innerHTML = campaign.ads
    .map((ad, i) => {
      const t = theme(ad);
      const name = AD_SHORT[ad.id] || ad.angleName;
      return `<button class="ad-tab" type="button" role="tab" id="ad-tab-${esc(ad.id)}" aria-controls="ad-player" aria-selected="false" tabindex="-1" data-ad-index="${i}" style="--tab-color:${t.ui}">
        <span class="ad-tab-top"><span class="ad-tab-num">${esc(ad.index)}</span><span class="ad-tab-angle">${esc(ad.angle)}</span></span>
        <span class="ad-tab-name">${esc(name)}</span>
      </button>`;
    })
    .join("");

  // Left panel: four key maker claim locks (the full set lives in the ledger).
  const maker = campaign.claims.filter((c) => c.owner === "maker");
  const priority = ["m-saas", "m-warranty", "m-capacity", "m-cabinet"];
  const picked = [];
  priority.forEach((id) => {
    const c = maker.find((x) => x.id === id);
    if (c) picked.push(c);
  });
  maker.forEach((c) => {
    if (picked.length < 4 && !picked.includes(c)) picked.push(c);
  });
  $("#maker-claims").innerHTML = picked
    .map(
      (c) => `<li><button class="claim-row" type="button" data-claim="${esc(c.id)}" title="Read the source sentence">
        <span class="tick" aria-hidden="true">✓</span><span class="claim-text">${esc(c.label)}</span><span class="claim-arrow" aria-hidden="true">↗</span>
      </button></li>`
    )
    .join("");
  const makerAll = $("#maker-all");
  if (makerAll) makerAll.textContent = `View all ${maker.length} locked claims →`;

  // Evidence board: rivals.
  $("#rivals").innerHTML = campaign.competitors
    .map((comp) => {
      const lead = state.claimsById.get(comp.claimId);
      const tagClass = comp.tag === "ACCURACY" ? "rival-tag--accuracy" : "rival-tag--scale";
      const snippet = lead ? `“${truncate(lead.quote, 74)}”` : "";
      return `<button class="rival-card" type="button" data-claim="${esc(comp.claimId)}" title="${esc(lead ? lead.quote : "")}">
        <span class="rival-top"><span class="rival-name">${esc(comp.name)}</span><span class="rival-tag ${tagClass}">${esc(comp.tag)}</span></span>
        <span class="rival-lead">${esc(comp.lead)}</span>
        <span class="rival-foot"><span class="rival-quote">${esc(snippet)}</span><span class="rival-arrow" aria-hidden="true">↗</span></span>
      </button>`;
    })
    .join("");

  // Lanes.
  $("#lanes").innerHTML = campaign.lanes
    .map((lane) => {
      const avoid = lane.kind === "avoid";
      return `<div class="lane ${avoid ? "lane--avoid" : "lane--edge"}">
        <span class="lane-flag">${avoid ? "AVOID" : "EDGE"}</span>
        <div><b>${esc(lane.title)}</b><p>${esc(lane.body)}</p></div>
      </div>`;
    })
    .join("");

  // Claim ledger.
  const groups = [
    { label: "Micron · maker", items: campaign.claims.filter((c) => c.owner === "maker") },
    { label: "Rival pages", items: campaign.claims.filter((c) => c.owner === "rival") },
  ];
  $("#ledger-locked").innerHTML = groups
    .map((group) => {
      const rows = group.items
        .map((c) => {
          const adNums = c.usedIn
            .map((aid) => state.adsById.get(aid))
            .filter(Boolean)
            .map((ad) => ad.index)
            .join(" · ");
          const meta = adNums ? `AD ${adNums}` : c.sourceName;
          return `<button class="ledger-row" type="button" data-claim="${esc(c.id)}">
            <span class="tick" aria-hidden="true">✓</span>
            <span class="lr-main"><b>${esc(c.label)}</b><span>${esc(truncate(c.quote, 92))}</span></span>
            <span class="lr-meta">${esc(meta)}</span>
          </button>`;
        })
        .join("");
      return `<div class="ledger-group">${esc(group.label)}</div>${rows}`;
    })
    .join("");
  $("#ledger-dropped-list").innerHTML = campaign.dropped
    .map(
      (d) => `<div class="ledger-drop">
        <span class="cross" aria-hidden="true">✕</span>
        <div><b>${esc(d.claim)}</b><span class="lr-domain">${esc(d.domain)}</span><span class="lr-reason">${esc(d.reason)}</span></div>
      </div>`
    )
    .join("");

  selectAd(Math.min(state.adIndex, campaign.ads.length - 1));
}

function selectAd(index, { focusTab = false } = {}) {
  const campaign = state.campaign;
  if (!campaign) return;
  const ad = campaign.ads[index];
  if (!ad) return;
  state.adIndex = index;
  const t = theme(ad);

  $$(".ad-tab", $("#ad-tabs")).forEach((tab, i) => {
    const selected = i === index;
    tab.setAttribute("aria-selected", selected ? "true" : "false");
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focusTab) tab.focus({ preventScroll: true });
  });

  const panel = $(".panel-ads");
  if (panel) panel.style.setProperty("--ad-ui", t.ui);

  const player = $("#ad-player");
  player.setAttribute("aria-labelledby", `ad-tab-${ad.id}`);
  player.style.setProperty("--top", t.top);
  player.style.setProperty("--top-ink", t.topInk);
  player.style.setProperty("--panel", t.panel);
  player.style.setProperty("--ink", t.ink);
  player.style.setProperty("--muted", t.muted);
  player.style.setProperty("--kicker", t.kicker);
  player.style.setProperty("--chip-bg", t.chipBg);
  player.style.setProperty("--chip-ink", t.chipInk);

  const video = $("#ad-video");
  if (video.dataset.ad !== ad.id) {
    video.dataset.ad = ad.id;
    video.poster = ad.poster;
    video.src = ad.video;
    video.load();
  }
  if (!REDUCED) {
    const p = video.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }

  $("#ad-overlay").innerHTML = overlayHTML(ad);

  const totals = String(campaign.ads.length).padStart(2, "0");
  $("#brief-angle").textContent = `Angle ${ad.index} · ${ad.angle}`;
  $("#brief-index").textContent = `${ad.index} / ${totals}`;
  $("#brief-name").textContent = ad.angleName;
  $("#brief-why").textContent = ad.why;
  $("#brief-script").textContent = ad.script;

  const lockIds = [ad.claimId, ...(ad.extraClaimIds || [])];
  const locksHTML = lockIds
    .map((id) => {
      const c = state.claimsById.get(id);
      if (!c) return "";
      return `<button class="lock-row" type="button" data-claim="${esc(id)}" title="Read the source sentence">
        <span class="tick" aria-hidden="true">✓</span><span class="lock-label">${esc(c.label)}</span><span class="lock-arrow" aria-hidden="true">↗</span>
      </button>`;
    })
    .join("");
  $("#brief-locks").innerHTML = locksHTML
    ? `<span class="locks-title">Claim locks · tap to read the sentence</span>${locksHTML}`
    : "";

  const download = $("#ad-download");
  download.href = ad.bakedVideo;
  download.setAttribute("download", `claimframe-micron-${ad.id}.mp4`);
  download.title = "Download the 6 second MP4 with captions and the source baked in";
  $("#ad-proof-link").href = `${PROOF_PATH}#ad-${ad.id}`;
}

function currentAd() {
  return state.campaign ? state.campaign.ads[state.adIndex] : null;
}

function playStudioVideo() {
  if (REDUCED) return;
  const video = $("#ad-video");
  if (video && state.view === "studio") {
    const p = video.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  }
}

async function copyCurrentScript() {
  const ad = currentAd();
  if (!ad || !state.campaign) return;
  const claim = state.claimsById.get(ad.claimId);
  const text = [
    ad.script,
    "",
    `On-screen claim: ${ad.hookPlain}`,
    `Source: ${claim ? claim.sourceUrl : ""}`,
    claim ? `Exact quote: "${claim.quote}"` : "",
    `Quote checked ${fmtDate(state.campaign.preparedAt)}. Prepared demo clip made from Micron's public photos.`,
  ]
    .filter((line) => line !== undefined && line !== null)
    .join("\n");
  const ok = await copyText(text);
  showToast(ok ? "Script and source link copied." : "Could not copy. Select the script text instead.", ok ? "ok" : "error");
}

/* -------------------------------------------------------------------------- */
/* Proof page                                                                 */
/* -------------------------------------------------------------------------- */

function accentFor(ad) {
  return theme(ad).paperAccent;
}

function buildProof() {
  const campaign = state.campaign;
  if (!campaign) return;

  // Three ad cards.
  $("#proof-ads").innerHTML = campaign.ads
    .map((ad) => {
      const t = theme(ad);
      const claim = state.claimsById.get(ad.claimId);
      return `<article class="proof-ad" id="ad-${esc(ad.id)}" style="--pa-bg:${t.top};--pa-ink:${t.topInk}">
        <div class="proof-ad-top"><span>AD ${esc(ad.index)} · ${esc(ad.angle)}</span><span>6 SEC · 9:16</span></div>
        <div class="proof-ad-media">
          <video src="${esc(ad.bakedVideo)}" poster="${esc(ad.bakedPoster)}" muted loop playsinline autoplay preload="metadata" aria-label="${esc(ad.posterAlt || ad.hookPlain)}"></video>
        </div>
        <div class="proof-ad-body">
          <span class="proof-angle">${esc(ad.kicker)}</span>
          <b>${esc(ad.hookPlain)}</b>
          <p>${esc(ad.why)}</p>
          <div class="proof-ad-links">
            <button type="button" data-goto-claim="${esc(ad.claimId)}">Read the quote <span aria-hidden="true">↓</span></button>
            <a href="${esc(ad.bakedVideo)}" download="claimframe-micron-${esc(ad.id)}.mp4">Download MP4 <span aria-hidden="true">↓</span></a>
          </div>
        </div>
      </article>`;
    })
    .join("");

  // Claim cards for the three ad claims.
  const prepared = fmtDate(campaign.preparedAt);
  $("#proof-claim-cards").innerHTML = campaign.ads
    .map((ad) => {
      const c = state.claimsById.get(ad.claimId);
      if (!c) return "";
      return `<article class="proof-claim" id="claim-${esc(c.id)}" data-proof-claim="${esc(c.id)}" style="--pc-accent:${accentFor(ad)}">
        <div class="pc-top"><span>Ad ${esc(ad.index)} · ${esc(ad.angle)} · ${esc(ad.angleName)}</span><span class="pc-domain">${esc(c.sourceDomain)}</span></div>
        <h3>${esc(c.label)}</h3>
        <blockquote>“${esc(c.quote)}”</blockquote>
        <div class="pc-meta">
          <span><b>Context on page:</b> ${esc(c.context || "Page text")}</span>
          <span><b>Locked:</b> ${prepared} · exact text match</span>
        </div>
        <div class="pc-actions">
          <button type="button" class="btn btn-paper" data-recheck-one="${esc(c.id)}">Re-check live</button>
          <a class="btn btn-paper-ghost" href="${esc(c.sourceUrl)}" target="_blank" rel="noopener">Open source page <span aria-hidden="true">↗</span></a>
          <span class="proof-status" data-status-for="${esc(c.id)}">Locked · exact quote</span>
        </div>
      </article>`;
    })
    .join("");

  // Other maker claims.
  const primaryIds = new Set(campaign.ads.map((a) => a.claimId));
  const otherMaker = campaign.claims.filter((c) => c.owner === "maker" && !primaryIds.has(c.id));
  $("#proof-maker-extra").innerHTML = otherMaker.map((c) => miniClaimHTML(c, false)).join("");

  // Rival claims.
  const rivalClaims = campaign.claims.filter((c) => c.owner === "rival");
  $("#proof-rivals-list").innerHTML = rivalClaims.map((c) => miniClaimHTML(c, true)).join("");

  // Lanes.
  $("#proof-lanes").innerHTML = campaign.lanes
    .map((lane) => {
      const avoid = lane.kind === "avoid";
      return `<div class="proof-lane ${avoid ? "proof-lane--avoid" : "proof-lane--edge"}">
        <span class="lane-flag">${avoid ? "AVOID" : "EDGE"}</span>
        <b>${esc(lane.title)}</b>
        <p>${esc(lane.body)}</p>
      </div>`;
    })
    .join("");

  // Dropped claims.
  $("#proof-dropped").innerHTML = campaign.dropped
    .map(
      (d) => `<div class="drop-item">
        <span class="cross" aria-hidden="true">✕</span>
        <div><span class="drop-domain">${esc(d.domain)}</span><b>${esc(d.claim)}</b><span>${esc(d.reason)}</span></div>
      </div>`
    )
    .join("");

  $$("#view-proof [data-status-for]").forEach((el) => {
    el.className = "proof-status";
    const id = el.getAttribute("data-status-for");
    el.textContent = el.closest(".proof-claim") ? "Locked · exact quote" : "Locked";
    el.removeAttribute("title");
    const cached = state.rechecks.get(id);
    if (cached) applyStatusElement(el, cached);
  });
}

function miniClaimHTML(c, isRival) {
  const owner = isRival ? `<span class="mini-owner">${esc(c.sourceName)}</span>` : "";
  const metaLeft = `${c.context ? esc(c.context) + " · " : ""}${esc(c.sourceDomain)}`;
  return `<button type="button" class="mini-claim" data-open-claim="${esc(c.id)}" data-proof-claim="${esc(c.id)}">
    <span class="tick" aria-hidden="true">✓</span>
    <span class="mini-main">
      <b>${esc(c.label)}${owner}</b>
      <span class="mini-quote">“${esc(truncate(c.quote, 138))}”</span>
      <span class="mini-foot"><span>${metaLeft}</span><span class="proof-status" data-status-for="${esc(c.id)}">Locked</span></span>
    </span>
  </button>`;
}

function playProofVideos() {
  if (REDUCED || state.view !== "proof") return;
  $$("#proof-ads video").forEach((v) => {
    const p = v.play();
    if (p && typeof p.catch === "function") p.catch(() => {});
  });
}

/* -------------------------------------------------------------------------- */
/* Source drawer                                                              */
/* -------------------------------------------------------------------------- */

function syncBodyLock() {
  const drawerOpen = !$("#source-drawer").hidden;
  const ledgerOpen = !$("#ledger-modal").hidden;
  document.body.classList.toggle("overlay-open", drawerOpen || ledgerOpen);
}

function openClaim(claimId, { keepFocus = false } = {}) {
  const campaign = state.campaign;
  if (!campaign) return;
  const c = state.claimsById.get(claimId);
  if (!c) return;

  if (!keepFocus) {
    const ae = document.activeElement;
    state.lastFocus = ae instanceof HTMLElement && !ae.closest("#ledger-modal") ? ae : state.lastFocus;
  }
  state.activeClaim = claimId;
  const maker = c.owner === "maker";

  let kicker;
  if (!maker) {
    kicker = `Rival claim · ${c.sourceName}`;
  } else if (c.usedIn.length) {
    const nums = c.usedIn
      .map((aid) => state.adsById.get(aid))
      .filter(Boolean)
      .map((ad) => ad.index)
      .join(" + ");
    kicker = `Maker claim · used in ad ${nums}`;
  } else {
    kicker = `Maker claim${c.context ? ` · ${c.context}` : ""}`;
  }
  $("#drawer-kicker").textContent = kicker;
  $("#drawer-claim").textContent = c.label;
  $("#drawer-quote").textContent = c.quote;

  const ctxEl = $("#drawer-context");
  if (c.context) {
    ctxEl.textContent = `Page context: ${c.context}`;
    ctxEl.hidden = false;
  } else {
    ctxEl.hidden = true;
    ctxEl.textContent = "";
  }

  $("#drawer-title").textContent = c.sourceTitle;
  const urlEl = $("#drawer-url");
  urlEl.href = c.sourceUrl;
  urlEl.textContent = `${c.sourceDomain} · open page ↗`;
  $("#drawer-locked").textContent = `${fmtDate(campaign.preparedAt)} · exact text match`;

  const open = $("#drawer-open");
  open.href = c.sourceUrl;
  open.title = c.sourceUrl;

  // Other claims locked from the same page.
  const siblings = campaign.claims.filter((x) =>
    x.id !== c.id && (maker ? x.owner === "maker" : x.competitorId === c.competitorId)
  );
  const otherWrap = $("#drawer-other");
  const otherList = $("#drawer-other-list");
  if (siblings.length) {
    otherList.innerHTML = siblings
      .map(
        (x) => `<button type="button" class="other-row" data-claim="${esc(x.id)}">
          <span class="tick" aria-hidden="true">✓</span><span>${esc(x.label)}</span>
        </button>`
      )
      .join("");
    otherWrap.hidden = false;
  } else {
    otherList.innerHTML = "";
    otherWrap.hidden = true;
  }

  const btn = $("#recheck-btn");
  btn.disabled = false;
  btn.textContent = "Re-check this quote";
  const resultEl = $("#recheck-result");
  resultEl.className = "recheck-result";
  resultEl.innerHTML = "";
  const cached = state.rechecks.get(claimId);
  if (cached) {
    resultEl.className = `recheck-result ${recheckClass(cached)}`;
    resultEl.innerHTML = recheckResultHTML(cached);
  }

  $("#source-drawer").hidden = false;
  $("#scrim").hidden = false;
  syncBodyLock();
  const body = $("#drawer-body");
  if (body) body.scrollTop = 0;
  requestAnimationFrame(() => {
    const closeBtn = $("#drawer-close");
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  });
}

function closeDrawer({ silent = false } = {}) {
  const drawer = $("#source-drawer");
  if (drawer.hidden) return;
  drawer.hidden = true;
  $("#scrim").hidden = true;
  state.activeClaim = null;
  syncBodyLock();
  if (!silent && state.lastFocus instanceof HTMLElement && document.contains(state.lastFocus)) {
    const ae = document.activeElement;
    if (ae && ae.closest && ae.closest("#ledger-modal")) return;
    state.lastFocus.focus({ preventScroll: true });
  }
}

function openLedger() {
  if (!state.campaign) return;
  const ae = document.activeElement;
  state.lastFocus = ae instanceof HTMLElement ? ae : state.lastFocus;
  $("#ledger-modal").hidden = false;
  syncBodyLock();
  requestAnimationFrame(() => {
    const btn = $("#ledger-close");
    if (btn) btn.focus({ preventScroll: true });
  });
}

function closeLedger({ silent = false, keepFocus = false } = {}) {
  const modal = $("#ledger-modal");
  if (modal.hidden) return;
  modal.hidden = true;
  syncBodyLock();
  if (!silent && !keepFocus && state.lastFocus instanceof HTMLElement && document.contains(state.lastFocus)) {
    state.lastFocus.focus({ preventScroll: true });
  }
}

/* -------------------------------------------------------------------------- */
/* Live re-check                                                              */
/* -------------------------------------------------------------------------- */

function recheckClass(result) {
  if (result.found === true) return "is-ok";
  if (result.found === false) return "is-bad";
  return "is-warn";
}

function recheckResultHTML(result) {
  const time = `<span class="rr-time">Checked ${fmtDate(result.checkedAt)} at ${fmtTime(result.checkedAt)}</span>`;
  if (result.found === true) {
    return `<span class="rr-line"><b>Still there.</b> The live page contains this exact sentence.</span>${time}`;
  }
  if (result.found === false) {
    return `<span class="rr-line"><b>Not found on the live page.</b> The page may have changed, or a script may hide the sentence from this check. Open the source and look for it yourself.</span>${time}`;
  }
  const reason = result.error ? ` ${esc(result.error)}` : "";
  return `<span class="rr-line"><b>Could not check the live page.</b>${reason} Last locked ${fmtDate(state.campaign ? state.campaign.preparedAt : "")}. Open the source page to check yourself.</span>${time}`;
}

function applyStatusElement(el, result) {
  const t = fmtTime(result.checkedAt);
  if (result.found === true) {
    el.className = "proof-status is-ok";
    el.textContent = `Live: found · ${t}`;
    el.title = "The live page contains this exact sentence.";
  } else if (result.found === false) {
    el.className = "proof-status is-bad";
    el.textContent = `Not found live · ${t}`;
    el.title = "The live page did not contain this exact sentence when checked.";
  } else {
    el.className = "proof-status is-warn";
    el.textContent = `Could not check · ${t}`;
    el.title = result.error || "The live page could not be fetched.";
  }
}

function setProofStatusElements(claimId, { cls = "", text = "", title = "" } = {}) {
  $$("[data-status-for]").forEach((el) => {
    if (el.getAttribute("data-status-for") !== claimId) return;
    el.className = "proof-status" + (cls ? ` ${cls}` : "");
    el.textContent = text;
    if (title) el.setAttribute("title", title);
    else el.removeAttribute("title");
  });
}

function resetProofStatus(claimId) {
  $$("[data-status-for]").forEach((el) => {
    if (el.getAttribute("data-status-for") !== claimId) return;
    el.className = "proof-status";
    el.textContent = el.closest(".proof-claim") ? "Locked · exact quote" : "Locked";
    el.removeAttribute("title");
  });
}

function restoreStatus(claimId) {
  const cached = state.rechecks.get(claimId);
  if (cached) {
    $$("[data-status-for]").forEach((el) => {
      if (el.getAttribute("data-status-for") === claimId) applyStatusElement(el, cached);
    });
  } else {
    resetProofStatus(claimId);
  }
}

async function runRecheckRequest(target, timeoutMs = 28000) {
  const body = target === "all" ? { all: true } : { claimId: target };
  const res = await postJson("/api/recheck", body, timeoutMs);
  if (!res.ok || !res.data || !res.data.ok) {
    const message =
      (res.data && (res.data.message || res.data.error)) ||
      res.error ||
      "The live check could not run.";
    return { ok: false, error: message };
  }
  const checkedAt = res.data.checkedAt || new Date().toISOString();
  const results = Array.isArray(res.data.results) ? res.data.results : [];
  results.forEach((r) => {
    state.rechecks.set(r.claimId, { ...r, checkedAt });
  });
  return { ok: true, data: res.data, results, checkedAt };
}

async function recheckOne(claimId, { button = null, fromDrawer = false } = {}) {
  if (!state.campaign) return;
  const idleHTML = button ? button.innerHTML : "";
  if (button) {
    button.disabled = true;
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span> Checking live page…`;
  }
  setProofStatusElements(claimId, { cls: "is-busy", text: "Checking live…" });

  const res = await runRecheckRequest(claimId, 26000);
  if (button) {
    button.disabled = false;
    button.innerHTML = idleHTML;
  }

  if (!res.ok) {
    restoreStatus(claimId);
    const resultEl = $("#recheck-result");
    if (fromDrawer && state.activeClaim === claimId && resultEl) {
      resultEl.className = "recheck-result is-warn";
      resultEl.innerHTML = `<span class="rr-line"><b>The live check did not run.</b> ${esc(res.error)}</span>`;
    }
    showToast(`Live check failed: ${res.error}`, "error");
    return;
  }

  const result = res.results.find((r) => r.claimId === claimId);
  if (!result) {
    restoreStatus(claimId);
    showToast("The live check returned no result for this claim.", "error");
    return;
  }
  setProofStatusElements(claimId, {});
  $$("[data-status-for]").forEach((el) => {
    if (el.getAttribute("data-status-for") === claimId) applyStatusElement(el, result);
  });

  if (fromDrawer && state.activeClaim === claimId) {
    const resultEl = $("#recheck-result");
    resultEl.className = `recheck-result ${recheckClass(result)}`;
    resultEl.innerHTML = recheckResultHTML(result);
  }
  if (result.found === true) {
    showToast("Live page still contains the exact quote.");
  } else if (result.found === false) {
    showToast("The exact quote was not found on the live page.", "error");
  } else {
    showToast("The live page could not be fetched. The saved lock is unchanged.", "error");
  }
}

async function recheckAll() {
  if (state.recheckAllBusy || !state.campaign) return;
  state.recheckAllBusy = true;
  const campaign = state.campaign;
  const btn = $("#proof-recheck-all");
  const idle = btn.dataset.idle || "Re-check all quotes live";
  const summary = $("#proof-recheck-summary");
  const note = $("#proof-recheck-note");

  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span> Checking ${campaign.stats.pagesRead} live pages…`;
  summary.textContent = "Checking live pages…";
  note.textContent = "Fetching each source page now and looking for every exact quote. This can take a few seconds.";
  $$("#view-proof [data-status-for]").forEach((el) => {
    el.className = "proof-status is-busy";
    el.textContent = "Checking live…";
    el.removeAttribute("title");
  });

  const res = await runRecheckRequest("all", 36000);
  state.recheckAllBusy = false;
  btn.disabled = false;
  btn.textContent = idle;

  if (!res.ok) {
    summary.textContent = "Live check failed";
    note.textContent = `The live check could not run: ${res.error} The saved quotes from ${fmtDate(campaign.preparedAt)} are unchanged.`;
    campaign.claims.forEach((c) => restoreStatus(c.id));
    showToast(`Live check failed: ${res.error}`, "error");
    return;
  }

  res.results.forEach((raw) => {
    const r = { ...raw, checkedAt: res.checkedAt };
    $$("[data-status-for]").forEach((el) => {
      if (el.getAttribute("data-status-for") === r.claimId) applyStatusElement(el, r);
    });
  });

  const s = res.data.summary || {
    total: res.results.length,
    found: res.results.filter((r) => r.found === true).length,
    missing: res.results.filter((r) => r.found === false).length,
    unreachable: res.results.filter((r) => r.found === null).length,
  };
  const time = fmtTime(res.checkedAt);
  summary.textContent = `${s.found} of ${s.total} found live`;
  let detail = `Checked live at ${time}. ${s.found} of ${s.total} exact quotes were found.`;
  if (s.missing) {
    detail += ` ${s.missing} quote${s.missing === 1 ? "" : "s"} could not be found on the live page${s.missing === 1 ? "" : "s"}.`;
  }
  if (s.unreachable) {
    detail += ` ${s.unreachable} claim${s.unreachable === 1 ? "" : "s"} could not be checked because ${s.unreachable === 1 ? "the page" : "the pages"} did not respond.`;
  }
  detail += " A missing quote can mean the page changed, or that a script hid the text from this check. Open any source to look for yourself.";
  note.textContent = detail;

  const allGood = s.missing === 0 && s.unreachable === 0;
  showToast(
    allGood
      ? `Live check: all ${s.total} exact quotes are still on their source pages.`
      : `Live check: ${s.found} of ${s.total} found · ${s.missing} not found · ${s.unreachable} unreachable.`,
    allGood ? "ok" : "error"
  );
}

/* -------------------------------------------------------------------------- */
/* Landing form + navigation                                                  */
/* -------------------------------------------------------------------------- */

function setBusy(button, busy, busyLabel) {
  if (!button) return;
  if (busy) {
    if (!button.dataset.idle) button.dataset.idle = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner" aria-hidden="true"></span> ${esc(busyLabel || "Loading…")}`;
  } else {
    button.disabled = false;
    if (button.dataset.idle) {
      button.innerHTML = button.dataset.idle;
      delete button.dataset.idle;
    }
  }
}

function showHeroError(message) {
  const el = $("#hero-msg");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
}

function hideHeroError() {
  const el = $("#hero-msg");
  if (el) el.hidden = true;
}

async function submitUrl(rawUrl, formKind) {
  const input = formKind === "hero" ? $("#hero-url") : $("#studio-url-input");
  const button = formKind === "hero" ? $("#hero-submit") : $("#studio-run-btn");
  if (formKind === "hero") hideHeroError();
  input.removeAttribute("aria-invalid");

  const url = String(rawUrl || "").trim();
  if (!url) {
    if (formKind === "hero") showHeroError("Paste a product page URL first.");
    else showToast("Paste a product page URL first.", "error");
    input.focus();
    return;
  }
  if (!isValidUrl(url)) {
    const msg = "That does not look like a full URL. Include https:// at the start.";
    if (formKind === "hero") showHeroError(msg);
    else showToast(msg, "error");
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }

  setBusy(button, true, formKind === "hero" ? "Loading saved pages…" : "Loading…");
  const started = performance.now();
  const res = await postJson("/api/campaign", { url }, 20000);
  const elapsed = performance.now() - started;
  if (elapsed < 650) await wait(650 - elapsed);
  setBusy(button, false);

  if (!res.ok || !res.data || !res.data.ok) {
    const message =
      (res.data && res.data.message) ||
      res.error ||
      "The campaign could not be loaded. Try again.";
    if (formKind === "hero") showHeroError(message);
    else showToast(message, "error");
    input.focus();
    return;
  }

  setCampaign(res.data.campaign);
  buildStudio();
  buildProof();
  renderQR();
  if (state.view === "studio") {
    selectAd(0);
    showToast("Prepared demo reloaded.");
  } else {
    navigate("/studio");
  }
}

function route() {
  const path = normalizePath(window.location.pathname);
  let view = "landing";
  if (path === "/studio") view = "studio";
  else if (path === PROOF_PATH) view = "proof";

  if (view === "landing" && path !== "/") {
    history.replaceState({}, "", "/" + window.location.hash);
  }

  state.view = view;
  document.body.dataset.view = view;
  $("#view-landing").hidden = view !== "landing";
  $("#view-studio").hidden = view !== "studio";
  $("#view-proof").hidden = view !== "proof";

  if (view === "landing") document.title = "Claimframe — One page in. Three ads out. Every number sourced.";
  else if (view === "studio") document.title = "Campaign studio · Claimframe";
  else document.title = "Proof page · Micron AI Grab-and-Go · Claimframe";

  closeDrawer({ silent: true });
  closeLedger({ silent: true });

  const hash = window.location.hash || "";
  if (hash) {
    requestAnimationFrame(() => {
      let id = hash.slice(1);
      try {
        id = decodeURIComponent(id);
      } catch {
        /* keep raw id */
      }
      const target = document.getElementById(id);
      if (target) target.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
      else window.scrollTo(0, 0);
    });
  } else {
    window.scrollTo(0, 0);
  }

  if (view === "studio") playStudioVideo();
  if (view === "proof") playProofVideos();
  if (view === "landing") {
    const heroVideo = $("#hero-video");
    if (heroVideo && !REDUCED) {
      const p = heroVideo.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    }
  }
}

function navigate(to) {
  const u = new URL(to, window.location.origin);
  if (u.origin !== window.location.origin) {
    window.location.href = to;
    return;
  }
  history.pushState({}, "", u.pathname + u.search + u.hash);
  route();
}

/* -------------------------------------------------------------------------- */
/* Event wiring                                                               */
/* -------------------------------------------------------------------------- */

function bindEvents() {
  // Internal link handling (SPA routes).
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a = event.target instanceof Element ? event.target.closest("a") : null;
    if (!a) return;
    if (a.target === "_blank" || a.hasAttribute("download")) return;
    const rawHref = a.getAttribute("href") || "";
    const u = new URL(a.href, window.location.href);
    if (u.origin !== window.location.origin) return;
    const isInternal =
      a.hasAttribute("data-link") ||
      rawHref.startsWith("/#") ||
      rawHref === "/" ||
      rawHref === "/studio" ||
      rawHref.startsWith("/proof/");
    if (!isInternal) return;
    event.preventDefault();
    navigate(u.pathname + u.search + u.hash);
  });

  window.addEventListener("popstate", () => route());

  // Landing form.
  $("#hero-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitUrl($("#hero-url").value, "hero");
  });
  $("#use-demo").addEventListener("click", () => {
    const url = state.campaign ? state.campaign.url : DEMO_URL;
    $("#hero-url").value = url;
    submitUrl(url, "hero");
  });
  $("#hero-url").addEventListener("input", hideHeroError);

  // Studio header form.
  $("#studio-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitUrl($("#studio-url-input").value, "studio");
  });

  // Tabs: click + arrow keys.
  $("#ad-tabs").addEventListener("click", (event) => {
    const tab = event.target instanceof Element ? event.target.closest(".ad-tab") : null;
    if (!tab) return;
    selectAd(Number(tab.dataset.adIndex));
  });
  $("#ad-tabs").addEventListener("keydown", (event) => {
    const tabs = $$(".ad-tab", $("#ad-tabs"));
    const current = tabs.findIndex((t) => t.getAttribute("aria-selected") === "true");
    if (current < 0) return;
    let next = null;
    if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    selectAd(next, { focusTab: true });
  });

  // Source chips everywhere.
  $("#ad-overlay").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest(".ad-source") : null;
    if (!btn) return;
    openClaim(btn.getAttribute("data-claim"));
  });
  $("#maker-claims").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-claim]") : null;
    if (btn) openClaim(btn.getAttribute("data-claim"));
  });
  $("#rivals").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-claim]") : null;
    if (btn) openClaim(btn.getAttribute("data-claim"));
  });
  $("#brief-locks").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-claim]") : null;
    if (btn) openClaim(btn.getAttribute("data-claim"));
  });
  $("#copy-script").addEventListener("click", copyCurrentScript);

  // Ledger.
  $("#open-ledger").addEventListener("click", openLedger);
  $("#maker-all").addEventListener("click", openLedger);
  $("#ledger-close").addEventListener("click", () => closeLedger());
  $("#ledger-modal").addEventListener("click", (event) => {
    if (event.target === $("#ledger-modal")) closeLedger();
  });
  $("#ledger-locked").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-claim]") : null;
    if (!btn) return;
    const id = btn.getAttribute("data-claim");
    closeLedger({ silent: true, keepFocus: true });
    openClaim(id, { keepFocus: true });
  });

  // Drawer.
  $("#drawer-close").addEventListener("click", () => closeDrawer());
  $("#scrim").addEventListener("click", () => closeDrawer());
  $("#drawer-other-list").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-claim]") : null;
    if (!btn) return;
    openClaim(btn.getAttribute("data-claim"));
  });
  $("#recheck-btn").addEventListener("click", () => {
    if (!state.activeClaim) return;
    recheckOne(state.activeClaim, { button: $("#recheck-btn"), fromDrawer: true });
  });

  // Proof page interactions.
  $("#proof-ads").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-goto-claim]") : null;
    if (!btn) return;
    const card = document.getElementById(`claim-${btn.getAttribute("data-goto-claim")}`);
    if (!card) return;
    card.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
    card.classList.remove("is-flash");
    void card.offsetWidth;
    card.classList.add("is-flash");
  });
  $("#proof-claim-cards").addEventListener("click", (event) => {
    const btn = event.target instanceof Element ? event.target.closest("[data-recheck-one]") : null;
    if (!btn) return;
    recheckOne(btn.getAttribute("data-recheck-one"), { button: btn });
  });
  ["#proof-maker-extra", "#proof-rivals-list"].forEach((sel) => {
    $(sel).addEventListener("click", (event) => {
      const btn = event.target instanceof Element ? event.target.closest("[data-open-claim]") : null;
      if (!btn) return;
      openClaim(btn.getAttribute("data-open-claim"));
    });
  });
  $("#proof-recheck-all").addEventListener("click", recheckAll);
  $("#copy-proof-link").addEventListener("click", async () => {
    const link = `${window.location.origin}${PROOF_PATH}`;
    const ok = await copyText(link);
    showToast(ok ? "Proof link copied." : "Could not copy. Copy the page URL from the address bar.", ok ? "ok" : "error");
  });

  // Keyboard: Escape + simple focus trap while an overlay is open.
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!$("#source-drawer").hidden) {
        closeDrawer();
        return;
      }
      if (!$("#ledger-modal").hidden) {
        closeLedger();
        return;
      }
    }
    if (event.key !== "Tab") return;
    let trap = null;
    if (!$("#source-drawer").hidden) trap = $("#source-drawer");
    else if (!$("#ledger-modal").hidden) trap = $(".modal", $("#ledger-modal"));
    if (!trap) return;
    const focusables = $$('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])', trap).filter(
      (el) => el.offsetParent !== null
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !trap.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !trap.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

async function init() {
  bindEvents();
  try {
    const campaign = await fetchCampaign();
    setCampaign(campaign);
    buildStudio();
    buildProof();
    renderQR();
  } catch (err) {
    console.error("Claimframe failed to load the demo campaign:", err);
    showHeroError("The demo campaign did not load. Refresh the page to try again.");
  }
  route();
}

init();
