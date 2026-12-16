#!/usr/bin/env node
/**
 * Preflight check for the prepared demo.
 * Verifies that every locked quote is still in its saved source snapshot,
 * every dropped claim is absent, and every referenced public asset exists.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const norm = (s) => s.replace(/\s+/g, " ").trim();

const campaign = JSON.parse(read("public/data/campaign-micron.json"));
const snapshots = {};
for (const key of ["micron", "imt", "zhijia", "tcn", "xmai"]) {
  snapshots[key] = norm(read(`tools/snapshots/${key}.txt`));
}
const pageKeyByDomain = {
  "micronvending.com": "micron",
  "imtvending.com": "imt",
  "zjoyvd.com": "zhijia",
  "tcnvend.com": "tcn",
  "xmaivending.com": "xmai",
};

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.error("FAIL  " + msg);
};

for (const claim of campaign.claims) {
  const key = pageKeyByDomain[claim.sourceDomain];
  if (!key) fail(`No snapshot mapping for ${claim.sourceDomain}`);
  else if (!snapshots[key].includes(norm(claim.quote))) fail(`Quote for ${claim.id} is not in ${key}.txt`);
  if (!claim.sourceUrl.startsWith("http")) fail(`Claim ${claim.id} has no source URL`);
}
for (const dropped of campaign.dropped) {
  for (const [key, text] of Object.entries(snapshots)) {
    if (text.toLowerCase().includes(norm(dropped.claim).toLowerCase())) {
      fail(`Dropped claim unexpectedly found in ${key}: ${dropped.claim}`);
    }
  }
}

for (const ad of campaign.ads) {
  for (const field of ["video", "bakedVideo", "poster", "bakedPoster"]) {
    const p = ad[field];
    if (!p || !existsSync(join(root, "public", p))) fail(`Missing ad asset: ${ad.id}.${field} -> ${p}`);
  }
  for (const id of [ad.claimId, ...ad.extraClaimIds]) {
    if (!campaign.claims.some((c) => c.id === id)) fail(`Ad ${ad.id} references unknown claim ${id}`);
  }
}
for (const comp of campaign.competitors) {
  if (!campaign.claims.some((c) => c.id === comp.claimId)) fail(`Competitor ${comp.id} references unknown claim ${comp.claimId}`);
}
for (const file of [
  "public/index.html",
  "public/styles.css",
  "public/app.js",
  "public/favicon.svg",
  "public/media/micron-cut-2.png",
  "public/fonts/InterTight.ttf",
  "public/vendor/qrcode.js",
  "worker/index.js",
  "sites.manifest.json",
]) {
  if (!existsSync(join(root, file))) fail(`Missing file: ${file}`);
}

const stats = campaign.stats;
const recomputed = {
  claimsVerified: campaign.claims.length,
  claimsDropped: campaign.dropped.length,
  claimsTested: campaign.claims.length + campaign.dropped.length,
  rivals: campaign.competitors.length,
};
for (const [k, v] of Object.entries(recomputed)) {
  if (stats[k] !== v) fail(`stats.${k} is ${stats[k]}, expected ${v}`);
}

if (failures) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log(
  `OK  ${campaign.claims.length} locked quotes match their snapshots; ${campaign.dropped.length} dropped claims are absent; all referenced assets exist.`
);
