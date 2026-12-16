#!/usr/bin/env python3
"""Build the prepared Micron demo campaign from saved public page snapshots.

Every verified claim must appear in the saved page text as an exact quote
(after whitespace normalisation). Dropped claims must not appear anywhere.
No claim is invented or rewritten by this script.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SNAP = ROOT / "tools" / "snapshots"
OUT = ROOT / "public" / "data" / "campaign-micron.json"

PAGES = {
    "micron": {
        "name": "Micron Vending",
        "domain": "micronvending.com",
        "url": "https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html",
        "title": "AI Grab-and-Go Vending Machine for Snacks & Drinks | Micron",
    },
    "imt": {
        "name": "IMT Vending",
        "domain": "imtvending.com",
        "url": "https://www.imtvending.com/imt-ai-vending-fridge-99-5-accurate-smart-grab-and-go.html",
        "title": "IMT AI Vending Fridge | 99.5% Accurate Smart Grab-and-Go",
    },
    "zhijia": {
        "name": "Zhijia",
        "domain": "zjoyvd.com",
        "url": "http://zjoyvd.com/en",
        "title": "Zhijia AI Vision Vending Cabinets | Smart Self-Service Terminals",
    },
    "tcn": {
        "name": "TCN",
        "domain": "tcnvend.com",
        "url": "https://www.tcnvend.com/tcn-cfz--v--al-vending-machine-v-smart-cooler-719.html",
        "title": "TCN AI Vending Machine - 99% Visual Recognition Smart Cooler | USA Warehouse Fast shipping - TCN",
    },
    "xmai": {
        "name": "XMAI",
        "domain": "xmaivending.com",
        "url": "https://xmaivending.com/",
        "title": "Smart Vending Machine Manufacturer - XMAI",
    },
}

# id, page, owner, label, exact quote, optional context
CLAIMS = [
    (
        "m-saas", "micron", "maker", "No ongoing SaaS fees",
        "Micron does not charge ongoing SaaS subscription fees for this AI vending machine. Payment processing, network connectivity and other third-party services may have separate charges; confirm these with the relevant provider.",
        "Warranty and fees FAQ",
    ),
    (
        "m-warranty", "micron", "maker", "18-month warranty",
        "Micron provides an 18-month warranty, free replacement spare parts and online technical support.",
        "Warranty and support FAQ",
    ),
    (
        "m-capacity", "micron", "maker", "800 units per month",
        "800 unit / Month",
        "Supply Ability",
    ),
    (
        "m-lead", "micron", "maker", "30-50 day lead time",
        "30-50 Days",
        "Lead Time",
    ),
    (
        "m-moq", "micron", "maker", "Minimum order: 1 unit",
        "Minimum order quantity 1 unit",
        "Order terms",
    ),
    (
        "m-cabinet", "micron", "maker", "3-20°C cooling, five shelf levels",
        "AI grab-and-go vending machine for packaged snacks and drinks, with 3–20°C cooling, five shelf levels, card or e-payment and remote inventory management.",
        "Product description",
    ),
    (
        "m-dim", "micron", "maker", "Cabinet size: W68 x D71 x H199 cm",
        "The cabinet measures W68 × D71 × H199 cm and has five shelf levels.",
        "Specifications",
    ),
    (
        "imt-acc", "imt", "rival", "99.5% accuracy",
        "Discover the IMT AI Vending Fridge with 99.5% accuracy enables grab-and-go multi-item purchases, real-time inventory tracking, 24/7 operation, and lower labor costs.",
        "Product description",
    ),
    (
        "imt-war", "imt", "rival", "1-year warranty",
        "we provide one-year warranty for all vending machines and a lifetime technical assistance.",
        "Warranty FAQ",
    ),
    (
        "zhi-scale", "zhijia", "rival", "150,000+ terminals online",
        "150,000+ terminals online",
        "Homepage statistics",
    ),
    (
        "zhi-acc", "zhijia", "rival", "99% recognition accuracy",
        "58,000+ modeled SKUs with 99% accuracy",
        "Recognition",
    ),
    (
        "tcn-acc", "tcn", "rival", "99% accurate item recognition",
        "TCN smart fridge vending machine utilizes AI visual for 99% accurate item recognition, enabling automatic payment upon door closure.",
        "Product description",
    ),
    (
        "tcn-war", "tcn", "rival", "1-year warranty",
        "All machines include a one-year warranty and are backed by our 24/7 online technical support and after-sales service.",
        "Warranty",
    ),
    (
        "xmai-scale", "xmai", "rival", "300,000+ machines delivered",
        "XMAI has delivered more than 300,000 smart vending machines worldwide.",
        "Homepage FAQ",
    ),
    (
        "xmai-war", "xmai", "rival", "1-year hardware warranty",
        "1-Year Hardware Warranty",
        "Homepage",
    ),
]

# Candidate claims that were rejected because no exact quote exists.
DROPPED = [
    ("Ranked the #1 AI vending machine maker", "micronvending.com", "Exact quote not found on the page."),
    ("99.5% accuracy, 24/7 operation and 30-day delivery", "imtvending.com", "Paraphrase not found verbatim. Split into separate verified claims."),
    ("300,000+ machines operating in 50 countries", "xmaivending.com", "Exact quote not found. Page says 'more than 300,000 smart vending machines worldwide'."),
    ("Zero fees for payment processing", "micronvending.com", "Not supported. Page says third-party payment services may have separate charges."),
]

COMPETITORS = [
    {
        "id": "imt",
        "name": "IMT Vending",
        "domain": "imtvending.com",
        "url": PAGES["imt"]["url"],
        "lead": "99.5% accuracy",
        "claimId": "imt-acc",
        "tag": "ACCURACY",
        "extraClaimIds": ["imt-war"],
        "note": "Leads with recognition accuracy. Lists a one-year warranty.",
    },
    {
        "id": "zhijia",
        "name": "Zhijia",
        "domain": "zjoyvd.com",
        "url": PAGES["zhijia"]["url"],
        "lead": "150,000+ terminals",
        "claimId": "zhi-scale",
        "tag": "SCALE",
        "extraClaimIds": ["zhi-acc"],
        "note": "Leads with installed base and in-house vision models.",
    },
    {
        "id": "tcn",
        "name": "TCN",
        "domain": "tcnvend.com",
        "url": PAGES["tcn"]["url"],
        "lead": "99% recognition",
        "claimId": "tcn-acc",
        "tag": "ACCURACY",
        "extraClaimIds": ["tcn-war"],
        "note": "Leads with 99% AI recognition and a US warehouse.",
    },
    {
        "id": "xmai",
        "name": "XMAI",
        "domain": "xmaivending.com",
        "url": PAGES["xmai"]["url"],
        "lead": "300,000+ machines",
        "claimId": "xmai-scale",
        "tag": "SCALE",
        "extraClaimIds": ["xmai-war"],
        "note": "Leads with worldwide volume and US stock.",
    },
]

LANES = [
    {
        "kind": "edge",
        "title": "Ownership cost",
        "body": "No rival page in this set says \"no ongoing SaaS fees.\" Micron does, and it names the exceptions.",
    },
    {
        "kind": "edge",
        "title": "Warranty",
        "body": "Micron lists 18 months. IMT, TCN and XMAI each list one year.",
    },
    {
        "kind": "edge",
        "title": "Supply terms",
        "body": "800 units a month. 30-50 day lead time. Minimum order: 1 unit.",
    },
    {
        "kind": "avoid",
        "title": "Scale & accuracy",
        "body": "Rivals lead with 150,000-300,000 machines or terminals and 99-99.5% accuracy. Do not fight there.",
    },
]

ADS = [
    {
        "id": "cost",
        "index": "01",
        "angle": "COST",
        "angleName": "Ownership cost",
        "kicker": "OWNERSHIP COST",
        "hook": "NO ONGOING<br>SAAS FEES.",
        "hookPlain": "No ongoing SaaS fees.",
        "sub": "Micron does not charge ongoing SaaS subscription fees for this AI vending machine.",
        "disclosure": "Payment, network and other third-party services may cost extra.",
        "script": "No ongoing SaaS fees. That is what Micron's page says for this AI grab-and-go machine. Payment and connectivity services can cost extra. Read the sentence at micronvending.com.",
        "cta": "Source · micronvending.com",
        "claimId": "m-saas",
        "extraClaimIds": [],
        "video": "/media/ads/ad-cost.mp4",
        "bakedVideo": "/media/ads/ad-cost-baked.mp4",
        "poster": "/media/ads/ad-cost-poster.jpg",
        "bakedPoster": "/media/ads/ad-cost-baked.jpg",
        "posterAlt": "Micron AI grab-and-go vending machine on a lime background",
        "theme": "lime",
        "why": "Rivals lead with accuracy and installed base. Micron's open lane is ownership cost.",
    },
    {
        "id": "speed",
        "index": "02",
        "angle": "SPEED",
        "angleName": "Capacity & lead time",
        "kicker": "CAPACITY & LEAD TIME",
        "hook": "800 UNITS<br>A MONTH.",
        "hookPlain": "800 units a month.",
        "sub": "30–50 day lead time. Minimum order: 1 unit.",
        "disclosure": "As published on Micron's product page.",
        "script": "800 units a month. 30 to 50 day lead time. Minimum order: one unit. That is what Micron's page lists for this machine.",
        "cta": "Source · micronvending.com",
        "claimId": "m-capacity",
        "extraClaimIds": ["m-lead", "m-moq"],
        "video": "/media/ads/ad-speed.mp4",
        "bakedVideo": "/media/ads/ad-speed-baked.mp4",
        "poster": "/media/ads/ad-speed-poster.jpg",
        "bakedPoster": "/media/ads/ad-speed-baked.jpg",
        "posterAlt": "Micron AI grab-and-go vending machine on an orange background",
        "theme": "orange",
        "why": "Rivals lead with scale. Micron's lane is speed and low minimums.",
    },
    {
        "id": "support",
        "index": "03",
        "angle": "SUPPORT",
        "angleName": "Warranty",
        "kicker": "WARRANTY",
        "hook": "18-MONTH<br>WARRANTY.",
        "hookPlain": "18-month warranty.",
        "sub": "Free replacement parts. Online technical support.",
        "disclosure": "Micron's published warranty terms.",
        "script": "An 18-month warranty. Free replacement spare parts. Online technical support. Micron lists all three on its page for this machine.",
        "cta": "Source · micronvending.com",
        "claimId": "m-warranty",
        "extraClaimIds": [],
        "video": "/media/ads/ad-support.mp4",
        "bakedVideo": "/media/ads/ad-support-baked.mp4",
        "poster": "/media/ads/ad-support-poster.jpg",
        "bakedPoster": "/media/ads/ad-support-baked.jpg",
        "posterAlt": "Micron AI grab-and-go vending machine on a deep green background",
        "theme": "forest",
        "why": "IMT, TCN and XMAI list one year. Micron lists 18 months.",
    },
]


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def main() -> None:
    texts = {k: norm((SNAP / f"{k}.txt").read_text(encoding="utf-8")) for k in PAGES}

    claims = []
    for cid, page, owner, label, quote, context in CLAIMS:
        if norm(quote) not in texts[page]:
            raise SystemExit(f"Verified claim {cid} was not found as an exact quote in {page}.txt")
        p = PAGES[page]
        claims.append(
            {
                "id": cid,
                "owner": owner,
                "competitorId": None if owner == "maker" else page,
                "label": label,
                "quote": quote,
                "context": context,
                "sourceTitle": p["title"],
                "sourceUrl": p["url"],
                "sourceDomain": p["domain"],
                "sourceName": p["name"],
                "usedIn": [],
            }
        )

    dropped = []
    for claim, domain, reason in DROPPED:
        hits = [page for page, text in texts.items() if norm(claim).lower() in text.lower()]
        if hits:
            raise SystemExit(f"Dropped claim unexpectedly found in {hits}: {claim}")
        dropped.append({"claim": claim, "domain": domain, "reason": reason})

    # Bind each claim to the ads that use it.
    for ad in ADS:
        for cid in [ad["claimId"], *ad["extraClaimIds"]]:
            for claim in claims:
                if claim["id"] == cid and ad["id"] not in claim["usedIn"]:
                    claim["usedIn"].append(ad["id"])

    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    campaign = {
        "id": "demo-micron",
        "mode": "prepared-demo",
        "preparedAt": now,
        "url": PAGES["micron"]["url"],
        "source": {
            "name": "Micron Vending",
            "brand": "Micron",
            "domain": "micronvending.com",
            "product": "AI Grab-and-Go Vending Machine",
            "shortProduct": "AI Grab-and-Go",
            "title": PAGES["micron"]["title"],
            "summary": "Packaged snacks and drinks. 3–20°C cooling. Five shelf levels.",
            "image": "/media/micron-cut-2.png",
            "imageAlt": "Micron AI grab-and-go vending machine, three-quarter view",
            "url": PAGES["micron"]["url"],
        },
        "stats": {
            "pagesRead": len(PAGES),
            "rivals": len(COMPETITORS),
            "claimsTested": len(claims) + len(dropped),
            "claimsVerified": len(claims),
            "claimsDropped": len(dropped),
        },
        "claims": claims,
        "competitors": COMPETITORS,
        "lanes": LANES,
        "ads": ADS,
        "dropped": dropped,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(campaign, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}")
    print(f"{len(claims)} verified, {len(dropped)} dropped, {len(COMPETITORS)} rivals, {len(ADS)} ads")


if __name__ == "__main__":
    main()
