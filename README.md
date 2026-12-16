# Claimframe

**One page in. Three ads out. Every number sourced.**

Claimframe turns one vending-machine product page into three short video ads that a buyer can check. It reads the maker's page and four rival pages, keeps only claims that match an exact quoted sentence, cuts three 9:16 ads from the maker's real product photos, and publishes a proof page where every number opens its source sentence.

- **Live site:** https://claimframe-m077na.freebuff.site
- **Public proof page:** https://claimframe-m077na.freebuff.site/proof/demo-micron
- **Hosting:** Cloudflare Workers with static assets (Freebuff Sites). Production runs in the cloud and does not depend on a local machine.

## Current build (December 16, 2026)

This is a working **prepared demo** for the Micron AI Grab-and-Go vending machine. It is not a live research or rendering pipeline yet.

**What works in production**

- One prefilled URL field opens the Micron campaign in the studio: machine card, three 9:16 ad players, clickable claim locks, rival evidence board, claim ledger, and a QR code for the proof page.
- Angles: COST ("No ongoing SaaS fees"), SPEED ("800 units a month", 30-50 day lead time, MOQ 1), and SUPPORT ("18-month warranty").
- Every claim opens a source drawer with the exact sentence, page title, URL, context, and a live re-check button. The ledger lists 15 locked claims from 5 pages and 4 dropped claims with reasons.
- The proof page lists the ads, claim cards, all locked claims, rival context, open lanes, dropped claims, and what the page does and does not prove.
- Downloads: baked MP4s (720x1280, 6 seconds) with captions and the source line, plus copy-script buttons. The proof page has a QR code and a copy-link button.
- `POST /api/campaign` returns the demo for the Micron URL only. Other URLs get HTTP 422 with a clear message.
- `POST /api/recheck` fetches the source pages again and looks for each exact sentence. From the Cloudflare Worker, the four rival pages answered 200 (8 of 8 quotes found) and Micron's page answered HTTP 502, so those 7 claims show "Could not check" with the saved lock kept visible. From the build environment, all 15 quotes were found on the live pages. Failures are reported, never faked.

**What is prepared, not live**

- Research uses saved page snapshots from December 16, 2026, not Glasser calls. `GLASSER_API_KEY` is not set.
- Ad clips are silent 6-second loops animated with ffmpeg from Micron's public photos, not Runware renders. `RUNWARE_API_KEY` is not set.
- Adding keys under Sites -> Secrets is the first step for a live pipeline, but the pipeline itself is not connected yet. The Worker only reports whether the keys exist at `/api/health`.
- Only the Micron demo URL returns a campaign.

**Score card (self-assessment, not an independent audit):** 50/60. Novelty 7, Feasibility 8, Scalability 8, Impact 8, Demo-ability 9, Domain Fit 10. The earlier planning README (problem, buyer, startup plan, full score card, evidence plan) is preserved in the first commit of this repository and in git history.

## Run and rebuild from source

The repository holds the application code, scripts, and project config. Binary and generated files are not committed: fonts, the QR library, product photos, cut-outs, ad clips and posters, page snapshots, the campaign JSON, and the npm lockfile. Rebuild them from their public sources with:

```bash
npm install                        # installs Wrangler for local dev and creates the lockfile
python3 tools/fetch_sources.py     # fonts, QR library, Micron photos (SHA-256 checked); builds snapshots if missing
python3 tools/build_campaign.py    # verifies every quote against snapshots; writes public/data/campaign-micron.json
python3 tools/build_assets.py      # needs Pillow and ffmpeg; builds cut-outs, clips, and posters
npm run check                      # verifies quotes, dropped claims, and asset references
npm run dev                        # Wrangler dev with the same ASSETS binding as production
```

- `tools/build_assets.py` needs Pillow (`pip install pillow` or a venv) and an ffmpeg binary. If ffmpeg is not on your PATH, set `FFMPEG=/path/to/ffmpeg`.
- `tools/fetch_sources.py` skips any file that already exists with the expected SHA-256. It downloads the five fonts from the Google Fonts repository, the QR generator from unpkg, and the three product photos from Micron's CDN. It fetches the five source pages only when `tools/snapshots/*.txt` is missing.
- Deploy with `sites.manifest.json` (an ES module Worker plus the `public/` assets folder). The production site at the URL above was deployed from these files.

## How it works

1. **Read.** Pull the maker page and rival pages. The full design uses Glasser web research; this demo uses saved snapshots.
2. **Lock.** Extract candidate claims and require an exact quote match. Verified claims get IDs. Claims that cannot be matched are dropped and shown with the reason.
3. **Angle.** Compare maker and rival claims to find open lanes. Ads use only the maker's own claims; rival claims stay in the evidence board.
4. **Shoot.** Make clean footage from the maker's real photos. The full design uses Runware; this demo animates Micron's public photos with ffmpeg.
5. **Assemble.** Draw captions in HTML over the looping player and bake them into a downloadable MP4. Every ad claim opens its source.
6. **Prove.** Publish the proof page and QR code. Re-check fetches the live source pages and reports found, not found, or unreachable.

## Limitations

- Not legal advice. A page publishing a claim is not proof that the claim is true. Check price, terms, and performance with the supplier before buying.
- The live Glasser + Runware pipeline is not wired in this build; adding keys alone does not enable it.
- From Cloudflare, Micron's own page returned HTTP 502 to the re-check fetch; the UI reports those claims as "Could not check".
- Runware renders take roughly 33 to 80 seconds per clip, so a fully live URL-to-video run cannot finish inside a 60-second stage demo.

## Cost notes (checked December 16, 2026)

| Item | Price |
|---|---:|
| Glasser web search | about $0.0005 per call |
| Glasser page scrape | about $0.0007 to $0.0011 per call |
| Full research run (one source, two searches, five rival scrapes) | under $0.02 |
| Runware FLUX 3.1 Video, 720p fast | $0.05 per second (50% off until December 23, 2026) |
| Runware Seedance 2.5 Flash, 480p | $0.0678 per second |

## Sources

- Event: Ship an Agent Hackathon on Luma, https://luma.com/SalesCopilotAI
- Glasser docs: https://glasser.ai/docs/api-reference/overview and https://glasser.ai/docs/api-reference/solutions/gtm/web_research
- Runware docs: https://runware.ai/docs/models/bfl-flux-3-1-video and https://runware.ai/docs/models/bytedance-seedance-2-5-flash
- Demo pages: the Micron, IMT, Zhijia, TCN, and XMAI URLs are listed in `tools/build_campaign.py` and in the generated campaign JSON.
