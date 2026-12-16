# Claimframe

**One page in. Three ads out. Every number sourced.**

Claimframe turns one vending machine product page into three short video ads that a buyer can check. Paste the web address (URL) of a product page. Claimframe uses Glasser to read that page and four or five rival pages, and keeps only claims it can match to an exact quoted sentence. It uses Runware to animate the maker's real machine photos. Every number and caption in each ad is drawn by the website from the verified claim list. Each ad links to a public proof page where a buyer can click a number and read the source sentence, the page link, and when it was last checked.

**Status:** Working prepared demo, live in the cloud. Built for the Ship an Agent Hackathon on the Runware + Glasser combined track. The product description and plan below ("The problem" onward) are the first version, kept as written. See "Live build" first for what is deployed now and where it differs from the plan.

- **Live site:** https://claimframe.freebuff.site
- **Public proof page:** https://claimframe.freebuff.site/proof/demo-micron
- **Hosting:** Cloudflare Workers with static assets (Freebuff Sites). Production runs in the cloud and does not depend on a local machine.

## Live build (December 16, 2026)

This build is a working **prepared demo** for the Micron AI Grab-and-Go vending machine. It is not a live research or rendering pipeline yet.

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

**Files:** `public/` (site, fonts, media, data), `worker/index.js` (API and asset routing), `tools/` (source fetcher, snapshot-to-campaign builder, video builder), `sites.manifest.json` (deploy manifest).

**What is not stored in git:** the font files, the QR library, the three original Micron product photos, the generated cut-outs, ad clips and posters, the page snapshots, the generated campaign JSON, and the npm lockfile are not committed. All application code, scripts, and config are committed. To recreate the missing files from their public sources and rebuild the media, run these commands from the repository root:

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
- Deploy with `sites.manifest.json` (an ES module Worker plus the `public/` assets folder).

The sections from "The problem" onward are the first-version product description and plan, kept as written.

## The problem

Grab-and-go AI vending machine makers sell machines that cost $5,000 to $30,000. Buyers find them through crowded product pages, trade shows, email, and WhatsApp. Many of these pages make the same kinds of claims: "99.5% accuracy", "150,000+ terminals online", "minimum order one unit", "no ongoing software fees". A buyer who compares five suppliers sees five near-identical pages and cannot tell which claims are real.

Today a maker has three choices:

- Pay an agency thousands of dollars and wait weeks for video. Examples: ContentBuck, Worqd, Hudace, FlickSpeed, High Arc Media. One agency lists EUR 4,990 for a launch phase plus EUR 1,190 a month.
- Use a URL-to-video tool such as Creatify, HeyOz, Prizmad, Superbloo, or GenKite. These make a polished ad, but nothing in the ad is verified.
- Use an ad-research tool such as Seercraft, VideoVenture, Elixon, Synthesys, or Kite. These study rival ads, not the claims on rival product pages.

Ad-claim checkers exist too (Aubric, ClaimBob, kbie, Veridat). They flag risky wording in copy that already exists. They do not make the ad or publish the evidence.

No product found does both jobs as one thing: make the ad and make every number in it checkable.

## What Claimframe does

**Input:** one web address - the maker's own product page. Example: [Micron AI Smart Vending Machine](https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html).

**Output:**

1. **Claim Lock table.** Product claims from the maker's page and four or five rival pages. Each row has the claim, the exact quoted sentence, the source link, and the check time. A claim enters the table only if the exact sentence appears in the scraped page. The site shows how many claims passed and how many were dropped.
2. **Three vertical (9:16) video ads.** Each ad has one angle, such as cost, speed, or accuracy. Runware animates the maker's real machine photos. The website draws every caption and number on top of the footage and binds each one to a claim ID. A claim that fails the check cannot enter a script.
3. **A public proof page** with a shareable link and a square machine-readable code (QR code). A buyer can watch each ad and click any number to read the exact source sentence, open the source page, and see when the quote was last checked. When the proof page opens, it checks the sources again and marks any changed quote as expired.
4. **An angle brief.** It shows where rivals lead (for example, accuracy or installed base) and where this maker has a claim it can prove. Ads use only the maker's own verified claims. Rival claims appear in the evidence panel and never as unsupported attacks in the ad.

**The user experience:** one URL field on a dark stage and one button. On submit, the page becomes a studio. The maker's machine is on the left, three ad players are in the center, and the evidence board is on the right. Click any number in an ad and the exact source sentence opens. There is no chat box, no second form, and no dashboard clutter.

## Who it is for

Sales and marketing leads at vending machine makers and importers that sell to distributors, operators, and facility buyers. Good first targets: XMAI Vending, TCN, IMT Vending, Micron Vending, Zhijia, and HAHA Vending. These companies already publish numbers on their pages, so they have claims worth proving.

## Why the output can be trusted

- **Exact quote check.** After scraping, Claimframe ignores differences in spacing, capital letters, and punctuation, then requires the quoted sentence to appear in the page text. If it cannot find the sentence, the claim is hidden and cannot enter an ad.
- **Maker claims and rival claims are separate.** Each claim is marked "published by you" or "published by a competitor". The ad uses the maker's own verified claims. Rival claims choose the angle and appear in the evidence board.
- **The video model writes no words.** Runware makes images and motion. The website draws every word, number, logo, and source tag. This prevents garbled text and invented claims inside the video.
- **Real product photos are the anchor.** Each Runware shot uses the maker's own machine image as its first frame or reference image, so the ad shows the real product.
- **Live re-check.** The proof page re-fetches each source when it opens and confirms the quote. If the quote changed or disappeared, the claim is marked expired.

Claimframe is not legal advice. The maker should review any comparative ad before it runs. The design avoids unsupported comparisons by showing what a rival published and by keeping rival claims out of the ad copy.

**Important limit:** Claimframe shows that a page published a claim. It does not prove the claim is true. The ad should say "published by [company]" and link the source.

## Track fit

- **Glasser:** live calls on real pages. It uses several sources: the maker's page, rival product pages, and optionally a news or places result. The output is usable the same day: ads, scripts, and a proof page.
- **Runware:** makes the video footage from the maker's own product images, with sound and image-to-video support.
- **Demo:** one URL, a visible live research step, three finished ads, and a 30-second verifiable check: click a number and read the source sentence.

## Demo: the 5-minute judge path

1. Read "The problem" and "What Claimframe does" above. (1 minute)
2. Open the competitor links below and confirm the gap. (1 minute)
3. Watch the 60-second stage demo described below. (1 minute)
4. Open the proof page, click one number in an ad, and read the exact source sentence. (1 minute)
5. Read the score card, startup plan, and evidence plan. (1 minute)

**Planned demo URL:** [Micron AI Smart Vending Machine](https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html). Its public page lists MOQ 1 unit, 800 units per month, a 30-50 day stock time, and "Without Ongoing SaaS Costs". Rival pages to check: [IMT](https://www.imtvending.com/imt-ai-vending-fridge-99-5-accurate-smart-grab-and-go.html), [Zhijia](http://zjoyvd.com/en), [TCN](https://www.tcnvend.com/tcn-cfz--v--al-vending-machine-v-smart-cooler-719.html), and [XMAI](https://xmaivending.com/).

**60-second stage run:**

- **0:00-0:05** Paste the Micron URL. "One page in. Three ads out. Every number sourced."
- **0:05-0:12** Glasser finds and reads rival pages. Live counters show pages read, claims verified, claims dropped, and data cost.
- **0:12-0:20** Click a rival's "99.5%" claim. The exact sentence and source link open. "If we cannot find the sentence, the claim never enters an ad."
- **0:20-0:28** Runware footage of the real Micron machine plays. Three ads appear.
- **0:28-0:46** Play two ads. Click a number in an ad. The source drawer opens with the exact quote, link, and "verified seconds ago".
- **0:46-0:54** Open the public proof page and QR code. "Send this to a distributor. They can click every number."
- **0:54-1:00** Show the download and copy-script buttons. Stop on the studio screen.

**What is live and what is prepared:** Glasser research, claim matching, and the proof page run live. Runware needs about 33 to 80 seconds per clip, so the three 5-second clips are made from the maker's images during the build hour, not during the 60-second presentation. On stage, the website puts the live verified claims on top of those clips. If a live render finishes in time, show it. If not, say plainly that the footage was rendered earlier.

## How it works

1. **Read the source page.** Glasser Web research `scrape` returns the page as Markdown and HTML. Cost: about $0.0007 to $0.0011 per call through AnyAPI or Firecrawl.
2. **Find rivals.** Glasser Web research `search` finds rival pages for the product type. Cost: about $0.0005 per call. Scrape the top four or five rivals in parallel. Optionally add one `news` or `places` call for a second source type.
3. **Extract claims.** A language model lists candidate claims from the maker page and rival pages. Each candidate has claim text, a type (number, spec, price, or feature), and a quote.
4. **Verify.** A plain text check confirms the exact quote appears in the scraped page. Only verified claims get an ID. The site shows both counts: verified and dropped.
5. **Pick three angles.** Compare the maker's verified claims with rival claims to pick three honest hooks. Each ad has one main claim.
6. **Make footage.** Call Runware `videoInference` with the maker's images as `frameImages` (first frame) or `referenceImages`. Prompts ask for clean product shots with no words and no logos. Use FLUX 3.1 Video or Seedance 2.5 Flash. Start three renders in parallel.
7. **Assemble.** The site plays each clip and draws the verified caption and source tag on top. Each script line stores its claim ID.
8. **Publish the proof page.** A route returns a shareable page and QR code. Opening the page re-fetches each source and labels expired quotes.
9. **Export.** Download the ad with burnt-in captions, or copy the script, and share the proof link.

**Smallest working product (MVP):** one web page, one small server, the Glasser REST API, the Runware REST API, and a small data store for campaigns. The Glasser key stays on the server. The proof page uses the same app at `/proof/:id`. Do not put API keys in the browser.

**Safety and cost limits:** send an `Idempotency-Key` on Glasser runs. Set `max_charge_usd` on scrape calls. Use a fixed clip count and clip length per campaign. Do not loop retries. A full research run costs under $0.02.

## Costs checked on December 16, 2026

| Item | Price | Source |
|---|---:|---|
| Glasser web search | about $0.0005 per call | Glasser public catalog (AnyAPI, Firecrawl) |
| Glasser page scrape | about $0.0007 to $0.0011 per call | Glasser public catalog (AnyAPI, Firecrawl) |
| Full research run (one source page, two searches, five rival scrapes) | under $0.02 | Calculated from prices above |
| Runware FLUX 3.1 Video, 720p fast | $0.05 per second (50% off until December 23, 2026); about $0.25 to $0.28 for 5 seconds | Runware FLUX 3.1 Video docs |
| Runware Seedance 2.5 Flash, 480p | $0.0678 per second; about $0.34 for 5 seconds; about 1 minute 20 seconds per request | Runware docs |
| One 15-second ad (three 5-second clips) | about $0.75 to $1.05 | Calculated from prices above |

The $2 Runware credit covers one 15-second ad and a few test clips. Plan every shot before rendering.

## Score card (my self-assessment on the six-dimension rubric)

| Dimension | Score | Reason |
|---|---:|---|
| Novelty | 7/10 | No product found makes claim-locked video ads with a public source page for B2B machines. The parts exist (URL-to-video, rival-ad research, claim checkers), so 7 is the cap. |
| Feasibility | 8/10 | One page, one server route, live Glasser research, and three Runware clips from real product photos. Paid APIs exist and cost little. Clips render in parallel during the build hour. |
| Scalability | 8/10 | No human step. About $1 to $2 per campaign. Each new maker is a new URL. An async queue handles parallel jobs. |
| Impact | 8/10 | A named buyer with a real trust problem and a same-day, sendable result. Willingness to pay is not yet proven. |
| Demo-ability | 9/10 | Live research, three real ads, and a 30-second check: click a number and read the exact source sentence. |
| Domain Fit | 10/10 | Glasser is the evidence engine. Runware makes the footage. Both are essential on the combined track. |
| **Total** | **50/60** | **Verdict: Build.** |

**Biggest risk:** Novelty and willingness to pay. Ad tools and agencies are close, and a rival could add a claim check. The advantage must be the claim-locked ad plus the public proof page, not the video model.

**How to improve the score:** Add scheduled source re-checks, more ad formats, and two paid pilot customers. Measure verified-claim coverage, time to campaign, and reply rate.

**What changed from the first version (40/60):** The first version made generic sourced ads. This version makes the source check part of the ad itself with a claim lock and a public proof page. It narrows the buyer to vending machine makers with numbers on their pages. It moves video rendering out of the 60-second demo. It keeps one URL and one result screen. Score changes: Novelty +3, Feasibility +3, Impact +2, Demo-ability +1, Domain Fit +1. Total +10.

**Caveat:** This is my self-assessment, not an independent audit. The biggest uncertain scores are Feasibility (Runware queue time) and Impact (whether makers will pay).

## Startup plan

1. **Named buyer who pays today.** A sales or marketing lead at an AI vending machine maker or importer: XMAI Vending, TCN, IMT, Micron, Zhijia, or HAHA Vending. These firms already invest in product pages, spec sheets, and trade shows. Direct proof that these specific firms buy video ads today was not found. That is the main assumption to test. Price: $99 per campaign (three ads, proof page, scripts). Free for the first five makers in return for a testimonial and data.

2. **What they do now (checked by search).** They publish detailed pages and sell through contact forms and WhatsApp. They can buy video from agencies (ContentBuck, Worqd, Hudace, FlickSpeed, High Arc Media, 977.consulting; one lists EUR 4,990 plus EUR 1,190 a month) or use URL-to-video tools (Creatify, HeyOz, GenKite, Prizmad). No source-backed proof page was found.

3. **No direct competitor found.** No product found takes one product page, makes claim-locked video ads, and publishes a click-to-verify proof page for B2B machines. Adjacent tools exist and are listed in this file. This is a search result on December 16, 2026, not a legal or trademark search.

4. **First paying customer with no contacts and no budget.** Pick 20 maker pages. Make a free Claimframe for three of them. Send the proof link through the contact email or WhatsApp form on each maker's own page. Message: "I turned your product page into three 15-second ads. Every number links to the sentence on your page. Want the files?" Ask for a 15-minute call. Then offer one paid campaign for $99.

5. **One-week kill test.** Send 20 messages to 20 makers. Pass if at least 2 reply and ask to use or buy a campaign for their own page. Kill if fewer than 2 reply or ask to go further. Record every reply.

## Evidence plan

- **Claim accuracy (held-out).** Seal 20 maker URLs before the run. Run the pipeline once. An independent reviewer counts every factual claim in every ad and checks the proof page for an exact source quote. Target: at least 95% of claims have an exact match and 100% of shown claims pass. Also report dropped claims and ads with too few claims.
- **Baseline.** Make a generic URL-to-video ad and a manual 15-second draft for the same pages. Compare time, cost, and number of sourced claims.
- **Buyer preference (control and treatment).** Split a held-out list of 40 makers into two groups of 20. Group A gets a generic ad. Group B gets the claim-locked ad and the proof link. Use the same subject line and message length. Measure replies that ask to use the ad or book a call. Run once and report all outcomes.
- **Anti-gaming.** An ad with no factual claim fails a completeness check: each ad must include at least one verified product claim and the real machine image. The reviewer counts claims without seeing the tool's list. A plain rewrite cannot hide errors by deleting every claim.
- **Before-and-after visual.** A static maker page on the left; the three-ad studio with clickable sources on the right.

## Limitations and open items

- The site is not built yet. Timings, prices, and scores come from vendor documents and my checks on December 16, 2026. No live demo has been run.
- Runware renders take about 33 to 80 seconds per 5-second clip. A fully live URL-to-video run cannot finish inside a 60-second demo. The plan makes the three clips during the build hour and runs research and claim checks live.
- Quote matching checks what a page says. It does not check whether the claim is true. Ads must say "published by [company]" and link the source.
- The price, buyer demand, and retention are hypotheses. The one-week kill test decides.

## Sources

- Event: [Ship an Agent Hackathon on Luma](https://luma.com/SalesCopilotAI).
- Glasser: [API overview](https://glasser.ai/docs/api-reference/overview), [Web research](https://glasser.ai/docs/api-reference/solutions/gtm/web_research), [SKILL.md](https://glasser.ai/SKILL.md), [public catalog](https://api.glasser.ai/public/catalog).
- Runware: [FLUX 3.1 Video](https://runware.ai/docs/models/bfl-flux-3-1-video), [Seedance 2.5 Flash](https://runware.ai/docs/models/bytedance-seedance-2-5-flash), [Video API](https://runware.ai/video-generation-api).
- URL-to-video tools: [Creatify](https://creatify.ai/features/url-to-video), [HeyOz](https://heyoz.com/features/url-to-ad), [Prizmad](https://prizmad.com/), [Superbloo](https://superbloo.ai/url-to-product-ads), [GenKite](https://genkite.ai/ai-ad-generator).
- Rival-ad research tools: [Seercraft](https://seercraft.io/), [VideoVenture](https://www.videoventure.ai/), [Elixon](http://elixon.ai/ai-commercial-generator), [Synthesys](https://synthesys.io/), [Kite](https://kite.ai/use-cases/paid-ad-creative), [HeyOz competitor research](https://heyoz.com/features/competitor-research-agent).
- Industrial video services: [ContentBuck](https://contentbuck.com/industries/video-ads-for-manufacturing), [Worqd](https://worqd.com/services/ai-creative-lab-for-industrial-equipment-manufacturers), [FlickSpeed](https://www.flickspeed.ai/solutions/b2b/machinery-video), [Hudace](https://www.hudace.com/ai-video-for-manufacturers), [High Arc Media](https://higharcmedia.com/industries/manufacturing), [977.consulting](https://www.977.consulting/en/services/video-ads).
- Claim checkers: [Aubric](https://aubric.ai/docs/features/claims), [ClaimBob](https://claimbob.co.uk/), [Veridat](https://www.getveridat.com/claim-risk-checker), [kbie Lens](https://kbie.ai/lens).
- Demo pages: [Micron](https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html), [IMT](https://www.imtvending.com/imt-ai-vending-fridge-99-5-accurate-smart-grab-and-go.html), [TCN](https://www.tcnvend.com/tcn-cfz--v--al-vending-machine-v-smart-cooler-719.html), [Zhijia](http://zjoyvd.com/en), [XMAI](https://xmaivending.com/), [HAHA Vending](https://hahavending.com/).
