#!/usr/bin/env python3
"""Fetch binary source assets that are not stored in git, and rebuild page snapshots if missing.

Usage, from the repository root:
    python3 tools/fetch_sources.py
    python3 tools/build_campaign.py
    python3 tools/build_assets.py      # needs Pillow and ffmpeg

Downloads the five brand fonts, the QR library and the three Micron product
photos from their public sources, checks each SHA-256 hash, and only replaces
a file when the hash matches. Creates tools/snapshots/*.txt when those files
are missing.
"""
from __future__ import annotations

import hashlib
import html
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (compatible; ClaimframeBuild/1.0)"

# path, public source URL, expected SHA-256
ASSETS = [
    (
        "public/fonts/InterTight.ttf",
        "https://raw.githubusercontent.com/google/fonts/main/ofl/intertight/InterTight%5Bwght%5D.ttf",
        "b81b73dcb64df3c230cabade7df6c5773bf863233f24c9ee51087519f1f88b6f",
    ),
    (
        "public/fonts/InstrumentSerif-Regular.ttf",
        "https://raw.githubusercontent.com/google/fonts/main/ofl/instrumentserif/InstrumentSerif-Regular.ttf",
        "498efd461f6ddfcb7a111bf9a565709d2085d48201d501ead960d93e84ffbb88",
    ),
    (
        "public/fonts/InstrumentSerif-Italic.ttf",
        "https://raw.githubusercontent.com/google/fonts/main/ofl/instrumentserif/InstrumentSerif-Italic.ttf",
        "08939b8bdf534afec24ae0ef5e03f948940cd9a8fe08e7fecbad040e62327385",
    ),
    (
        "public/fonts/IBMPlexMono-Regular.ttf",
        "https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Regular.ttf",
        "6a3412f058c7d8dfd9170c41e85ade48e5156ecb89356110ca57a0a27734af46",
    ),
    (
        "public/fonts/IBMPlexMono-Medium.ttf",
        "https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Medium.ttf",
        "a9b4c49bb299e05b5f6c481e7fb5e78943d2793249a0c8874ab574a2d1ea6755",
    ),
    (
        "public/vendor/qrcode.js",
        "https://unpkg.com/qrcode-generator@1.4.4/qrcode.js",
        "18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780",
    ),
    (
        "public/media/micron-1.png",
        "https://5009640932269608-1780897797758-3750474.cdn.site.joinf.com/5009640932269608/Jhb8zBsSDR.png",
        "af3dd2e8a24ead58414347f67274cbf58c9be89b06d7fb6577add9096a40d892",
    ),
    (
        "public/media/micron-2.png",
        "https://5009640932269608-1780897797758-3750475.cdn.site.joinf.com/5009640932269608/FWfcEnkyAd.png",
        "b41f5c7e1e6e0450f962a103addf452327c4764f3780b98fbec0cd9d003a3d08",
    ),
    (
        "public/media/micron-3.png",
        "https://5009640932269608-1780897797758-3750473.cdn.site.joinf.com/5009640932269608/MA6WNCFc2D.png",
        "d945ceacee872d22748479bdfd58f48e2e62a8ff7cdf3df41e6ecb0e073e74be",
    ),
]

PAGES = {
    "micron": "https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html",
    "imt": "https://www.imtvending.com/imt-ai-vending-fridge-99-5-accurate-smart-grab-and-go.html",
    "zhijia": "http://zjoyvd.com/en",
    "tcn": "https://www.tcnvend.com/tcn-cfz--v--al-vending-machine-v-smart-cooler-719.html",
    "xmai": "https://xmaivending.com/",
}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "*/*"})
    with urllib.request.urlopen(req, timeout=45) as res:
        return res.read()


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def extract(html_text: str) -> str:
    """Visible-ish page text, one collapsed line per text block."""
    s = re.sub(
        r"<script\b.*?</script>|<style\b.*?</style>|<noscript\b.*?</noscript>",
        " ",
        html_text,
        flags=re.S | re.I,
    )
    t = html.unescape(re.sub(r"<[^>]+>", "\n", s))
    lines = [re.sub(r"\s+", " ", x).strip() for x in t.split("\n") if x.strip()]
    return "\n".join(lines)


def main() -> None:
    for rel, url, expected in ASSETS:
        target = ROOT / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists() and sha256(target.read_bytes()) == expected:
            print(f"present   {rel}")
            continue
        try:
            data = fetch(url)
        except Exception as exc:  # noqa: BLE001 - report the exact URL and stop
            raise SystemExit(f"Could not download {url}: {exc}")
        got = sha256(data)
        if got != expected:
            raise SystemExit(
                f"Hash mismatch for {rel}.\n  expected {expected}\n  got      {got}\n"
                "The upstream file may have changed. Do not build with unchecked assets."
            )
        target.write_bytes(data)
        print(f"fetched   {rel}")

    for key, url in PAGES.items():
        snap = ROOT / "tools" / "snapshots" / f"{key}.txt"
        if snap.exists():
            print(f"snapshot  tools/snapshots/{key}.txt (present)")
            continue
        try:
            raw = fetch(url).decode("utf-8", "ignore")
        except Exception as exc:  # noqa: BLE001
            raise SystemExit(f"Could not download {url} for snapshot {key}: {exc}")
        text = extract(raw)
        snap.parent.mkdir(parents=True, exist_ok=True)
        snap.write_text(text + "\n", encoding="utf-8")
        print(f"snapshot  tools/snapshots/{key}.txt (built, {len(text)} chars)")

    print("Done. Next: python3 tools/build_campaign.py, then python3 tools/build_assets.py (needs Pillow + ffmpeg).")


if __name__ == "__main__":
    main()
