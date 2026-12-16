import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Player } from "@remotion/player";
import { QRCodeSVG } from "qrcode.react";
import {
  Clapperboard,
  ShieldCheck,
  ScanLine,
  ArrowUp,
  Download,
  Link2,
  ArrowUpRight,
  Plus,
  Sparkles,
  PanelRight,
  Film,
  Check,
  ChevronDown,
  Play,
  Pause,
  Maximize,
  Smartphone,
  Monitor,
  Copy,
  History,
  RefreshCw,
  Volume2,
  VolumeX,
  LoaderCircle,
  ChartNoAxesCombined,
} from "lucide-react";
import { Movie, example } from "../src/Composition";
import "./style.css";
const demo =
  "https://www.micronvending.com/ai-smart-vending-machine-for-snacks-and-drinks-with-grab-and-go-technology.html";
const domain = (url) => new URL(url).hostname.replace(/^www\./, "");
const proof = location.pathname.startsWith("/proof/");
const initial =
  location.pathname.split("/")[2] || localStorage.lastCampaign || "micron";
const sample = {
  id: "",
  maker: { url: demo, claims: [], photos: [] },
  pages: [],
  videos: [],
  log: [],
  design: example.design,
  ads: [{ quote: example.quote, angle: "Cost", variant: 0 }],
  director: "Local rules",
  note: "Paste a product URL to research competing claims and create your own campaign.",
};
async function api(route, body) {
  const res = await fetch(
    "/api/" + route,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
function Preview({ r, ad, inspect }) {
  const ref = useRef(null);
  const [tall, setTall] = useState(proof),
    [playing, setPlay] = useState(false),
    [frame, setFrame] = useState(0),
    [mute, setMute] = useState(false);
  useEffect(() => {
    const p = ref.current;
    const update = (e) => setFrame(e.detail.frame);
    const start = () => setPlay(true),
      stop = () => setPlay(false);
    p.addEventListener("frameupdate", update);
    p.addEventListener("play", start);
    p.addEventListener("pause", stop);
    return () => {
      p.removeEventListener("frameupdate", update);
      p.removeEventListener("play", start);
      p.removeEventListener("pause", stop);
    };
  }, []);
  return (
    <div className="stage">
      <div className="screen">
        <Player
          ref={ref}
          component={Movie}
          inputProps={{
            ...ad,
            design: r.design,
            publisher: domain(r.maker.url),
            clip: r.clip,
            onProof: inspect,
          }}
          compositionWidth={tall ? 1080 : 1920}
          compositionHeight={tall ? 1920 : 1080}
          durationInFrames={375}
          fps={25}
          loop
          style={{ width: "100%", height: "100%" }}
          controls={false}
          clickToPlay={false}
        />
        <span className="badge">
          <span className="dot" />
          {r.clip ? "AI + 3D" : "3D CONCEPT"}
        </span>
        <button className="aspect" onClick={() => setTall(!tall)}>
          {tall ? <Smartphone /> : <Monitor />}
          {tall ? "9:16" : "16:9"}
          <ChevronDown />
        </button>
      </div>
      <div className="controls">
        <button aria-label="Play or pause" onClick={() => ref.current.toggle()}>
          {playing ? (
            <Pause fill="currentColor" />
          ) : (
            <Play fill="currentColor" />
          )}
        </button>
        <code>
          00:{String(Math.floor(frame / 25)).padStart(2, "0")} <em>/ 00:15</em>
        </code>
        <input
          aria-label="Seek"
          type="range"
          min="0"
          max="374"
          value={frame}
          onChange={(e) => ref.current.seekTo(+e.target.value)}
          style={{ "--progress": `${(frame / 374) * 100}%` }}
        />
        <button
          title="Audio"
          onClick={() => {
            mute ? ref.current.unmute() : ref.current.mute();
            setMute(!mute);
          }}
        >
          {mute ? <VolumeX /> : <Volume2 />}
        </button>
        <button
          title="Full screen"
          onClick={() => ref.current.requestFullscreen()}
        >
          <Maximize />
        </button>
      </div>
    </div>
  );
}
function Metrics({ id }) {
  const key = "metrics-" + id;
  const [vals, set] = useState(
    JSON.parse(localStorage.getItem(key) || '["","","",""]'),
  );
  const rates = [0, 2].map((i) =>
    +vals[i] > 0 && vals[i + 1] !== "" && +vals[i + 1] <= +vals[i]
      ? (100 * vals[i + 1]) / vals[i]
      : null,
  );
  return (
    <>
      <h2>Reply rate test</h2>
      <p>
        Enter observed results from comparable audiences. No competitor
        performance is inferred from video metadata.
      </p>
      {["Control", "Claimframe"].map((name, i) => (
        <div key={name} className="stats">
          {name}
          {["Sent", "Replies"].map((s, j) => (
            <input
              key={s}
              type="number"
              min="0"
              placeholder={s}
              value={vals[i * 2 + j]}
              onChange={(e) => {
                const next = [...vals];
                next[i * 2 + j] = e.target.value.replace(/\D/g, "");
                set(next);
                localStorage.setItem(key, JSON.stringify(next));
              }}
            />
          ))}
          {rates[i] === null ? "—" : rates[i].toFixed(1) + "%"}
        </div>
      ))}
      {rates.every((x) => x !== null) && (
        <p>
          Observed difference: {(rates[1] - rates[0]).toFixed(2)} percentage
          points. Not a significance test.
        </p>
      )}
    </>
  );
}
function App() {
  const [r, set] = useState(sample),
    [index, select] = useState(0),
    [tab, open] = useState(proof ? "Proof" : "Director"),
    [status, config] = useState({}),
    [url, change] = useState(""),
    [msg, type] = useState(""),
    [busy, wait] = useState(""),
    [error, fail] = useState(""),
    [photo, pick] = useState(0),
    [copied, copy] = useState("");
  const [film, setFilm] = useState(null);
  const [cinematic, showFilm] = useState(true);
  const feature = r.id === "micron" && !proof && cinematic && film?.url;
  useEffect(() => {
    if (!proof)
      api("cinema")
        .then(setFilm)
        .catch(() => setFilm(null));
  }, []);
  const active = r.ads[index] || r.ads[0];
  const blocked = r.check && r.check.results[active.id] !== "Matched";
  const ad = blocked ? { ...active, quote: "Source needs review." } : active,
    link = location.origin + "/proof/" + r.id;
  function load(data) {
    set(data);
    select(0);
    pick(0);
    if (!proof) {
      localStorage.lastCampaign = data.id;
      history.replaceState({}, "", `/studio/${data.id}`);
      const ids = JSON.parse(localStorage.campaigns || "{}");
      ids[data.id] = domain(data.maker.url);
      localStorage.campaigns = JSON.stringify(ids);
    }
  }
  useEffect(() => {
    api("status").then(config);
    api("run/" + initial)
      .then(load)
      .catch((e) => {
        if (proof || initial !== "micron") fail(e.message);
      });
  }, []);
  async function run(action, opts = {}) {
    if (busy) return;
    wait(
      {
        research: "Reading pages and locking quotes…",
        direct: "Rebuilding the shot list…",
        enhance: "Rendering motion → Nano Banana 3 → MAGI-2…",
        cinema: opts.generate
          ? "Generating missing takes and score, then rendering…"
          : "Compositing four takes and mixing the score…",
        export: "Rendering vertical MP4…",
        check: "Checking live sources…",
      }[action],
    );
    fail("");
    try {
      const data = await api(action, { id: r.id, index, photo, ...opts });
      if (action === "cinema") {
        setFilm(data);
        showFilm(true);
        return;
      }
      if (data.file) {
        const a = document.createElement("a");
        a.href = data.file;
        a.download = "Claimframe-" + ad.angle + ".mp4";
        a.click();
      } else if (action === "check" || action === "enhance") set(data);
      else {
        load(data);
        type("");
        change("");
        open("Director");
      }
    } catch (e) {
      fail(e.message);
    } finally {
      wait("");
    }
  }
  function clipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
      copy("Copied");
      setTimeout(() => copy(""), 1500);
    });
  }
  const name = domain(r.maker.url)
    .split(".")[0]
    .replace(/vending$/i, "");
  const pages = [r.maker, ...r.pages];
  const tabs = proof
    ? ["Proof", "Research"]
    : ["Director", "Research", "Proof"];
  const statusOf = (c) => r.check?.results[c.id] || "Snapshot";
  return (
    <>
      <header>
        <div className="logo">
          <span>
            <ScanLine size={24} />
          </span>
          Claimframe
        </div>
        <i>/</i>
        <button onClick={() => open("History")}>
          <History />
          {proof ? "Proof page" : "Studio"}
          <ChevronDown />
        </button>
        <div className="grow" />
        {!proof && (
          <>
            <button
              className="border"
              onClick={() => {
                open("Director");
                document.getElementById("url")?.focus();
              }}
            >
              <Plus />
              New campaign
            </button>
            <button
              className="primary"
              disabled={!!busy || !r.id || blocked}
              onClick={() => {
                if (!feature) return run("export");
                const a = document.createElement("a");
                a.href = feature;
                a.download = "Micron-Cinema.mp4";
                a.click();
              }}
            >
              <Download />
              Export MP4
            </button>
          </>
        )}
      </header>
      <main>
        <section className="workspace">
          <div className="heading">
            <div>
              <span className="eyebrow">
                <Clapperboard />{" "}
                {r.id === "micron"
                  ? "SAMPLE CAMPAIGN"
                  : proof
                    ? "CAMPAIGN PROOF"
                    : "CAMPAIGN STUDIO"}
              </span>
              <h1>
                {name || domain(r.maker.url)} <span>/</span> AI Vending
              </h1>
            </div>
            <button className="border" onClick={() => open("Proof")}>
              <ShieldCheck />
              {r.maker.claims.length} locked claims
            </button>
          </div>
          {!proof && (
            <form
              className="url"
              onSubmit={(e) => {
                e.preventDefault();
                run("research", {
                  url: url.includes("://") ? url : "https://" + url,
                });
              }}
            >
              <Link2 />
              <input
                id="url"
                required
                value={url}
                placeholder="Paste a vending machine product URL…"
                onChange={(e) => change(e.target.value)}
              />
              <button
                disabled={!!busy}
                title="5 scrapes and 2 searches, plus Astra if enabled"
              >
                Create ads <ArrowUpRight />
              </button>
            </form>
          )}
          {r.id === "micron" && !proof && film && (
            <div
              className="row"
              style={{ flexWrap: "wrap", gap: 10, marginBottom: 14 }}
            >
              <button
                className="border"
                disabled={!film.url}
                onClick={() => showFilm(!cinematic)}
              >
                {feature ? "Show concepts" : "Watch cinema · 16s"}
              </button>
              <small>4 MAGI-2 takes · MiniMax Music 2.6 · Gemini 3.8</small>
              <button
                className="primary"
                disabled={!!busy}
                onClick={() => {
                  if (
                    film.ready ||
                    window.confirm(
                      "Generate missing footage, narration and score via Runware? Estimated up to $1.85 for a fresh set.",
                    )
                  )
                    run("cinema", { generate: !film.ready });
                }}
              >
                {film.ready ? "Re-render cached takes" : "Generate cinema"}
              </button>
            </div>
          )}
          {feature ? (
            <video
              key={feature}
              src={feature}
              controls
              playsInline
              preload="metadata"
              style={{
                width: "100%",
                height: "min(58vh,680px)",
                background: "#030609",
                borderRadius: 16,
              }}
            />
          ) : (
            <Preview
              key={r.id + index}
              r={r}
              ad={ad}
              inspect={() => open("Proof")}
            />
          )}
          <div className="row">
            <h3>
              Ad variants <small>{r.ads.length}</small>
            </h3>
            <span>15s each · 9:16 export</span>
          </div>
          <div className="variants">
            {r.ads.map((a, i) => (
              <button
                className={i === index ? "chosen" : ""}
                key={i}
                onClick={() => {
                  showFilm(false);
                  select(i);
                }}
              >
                <b>0{i + 1}</b>
                <div>
                  <strong>{a.angle}</strong>
                  <span>{a.quote}</span>
                </div>
                {i === index && <Check />}
              </button>
            ))}
          </div>
          <div className="row foot">
            <span>
              {r.clip
                ? "Generated insert · Review product fidelity"
                : "Illustrative 3D model · Not a product scan"}
            </span>
            <button
              onClick={() =>
                clipboard(
                  ad.quote +
                    " — Published by " +
                    domain(r.maker.url) +
                    "\n" +
                    link,
                )
              }
            >
              <Copy />
              Copy script
            </button>
          </div>
        </section>
        <aside>
          <nav>
            {tabs.map((t, i) => (
              <button
                key={t}
                className={tab === t ? "active" : ""}
                onClick={() => open(t)}
              >
                {[<Sparkles />, <ChartNoAxesCombined />, <ShieldCheck />][i]}
                {t}
              </button>
            ))}
          </nav>
          <article key={tab + index}>
            {tab === "Director" && (
              <>
                <div className="agent">
                  <span>
                    <Sparkles />
                  </span>
                  Creative director<small>{r.director}</small>
                </div>
                {r.brief && <p className="bubble">{r.brief}</p>}
                <p className="note">{r.note}</p>
                <div className="steps">
                  {[
                    [
                      "Source research",
                      `${pages.filter((p) => p.checked).length} pages · ${r.videos.length} video results`,
                      "Research",
                    ],
                    [
                      "Claim lock",
                      `${r.maker.claims.length} kept · ${r.maker.dropped || 0} dropped`,
                      "Proof",
                    ],
                    [
                      "3D storyboard",
                      `${r.ads.length} variants · Three.js + Remotion`,
                      "Workflow",
                    ],
                    [
                      "AI footage",
                      r.clip
                        ? "Generated · review"
                        : r.media
                          ? "Request recorded"
                          : "Optional · Nano Banana 3 + MAGI-2",
                      "Footage",
                    ],
                  ].map(([s, v, t], i) => (
                    <button key={s} onClick={() => open(t)}>
                      <b
                        className={
                          (i < 3 && r.id) || (i === 3 && r.clip) ? "done" : ""
                        }
                      >
                        {(i < 3 && r.id) || (i === 3 && r.clip) ? (
                          <Check />
                        ) : (
                          <Film />
                        )}
                      </b>
                      <div>
                        {s}
                        <span>{v}</span>
                      </div>
                      <ArrowUpRight />
                    </button>
                  ))}
                </div>
                <div className="row">
                  <h3>Shot list</h3>
                  <button onClick={() => open("Workflow")}>
                    Workflow <ArrowUpRight />
                  </button>
                </div>
                {[0, 1, 2].map((i) => (
                  <div key={i} className="shot">
                    <code>00:{["00", "05", "10"][i]}</code>
                    {i === 1 && r.clip
                      ? "AI product insert"
                      : ["Hero push-in", "Shelf tracking", "Closing orbit"][
                          (index + i) % 3
                        ]}
                  </div>
                ))}
              </>
            )}
            {tab === "Research" && (
              <>
                <h2>Competitor research</h2>
                <p>
                  {ad.pressure ?? 0} rival pages have matched{" "}
                  {ad.angle.toLowerCase()} claims. This measures topic overlap,
                  not superiority.
                </p>
                {r.pages.map((p) => (
                  <details key={p.url}>
                    <summary>
                      {domain(p.url)} · {p.claims.length} claims
                    </summary>
                    <a href={p.url} target="_blank">
                      Open page ↗
                    </a>
                    {p.error ||
                      p.claims.map((c) => (
                        <p key={c.id}>
                          {c.angle} · {c.quote}
                        </p>
                      ))}
                  </details>
                ))}
                <h2>Video references</h2>
                <p>
                  Search metadata only. Ownership, ad spend and view performance
                  are unverified.
                </p>
                {r.videos.map((v) => (
                  <a className="video" key={v.url} href={v.url} target="_blank">
                    {v.title} ↗
                    <span>
                      {v.channel} · {v.duration_text}
                    </span>
                  </a>
                ))}
                <Metrics id={r.id + index} />
              </>
            )}
            {tab === "Proof" && (
              <>
                <h2>Claim proof</h2>
                <p>
                  Page match only, not independent verification. Checked{" "}
                  {new Date(r.check?.at || r.maker.checked).toLocaleString()}.
                </p>
                {[active, ...r.maker.claims.filter((c) => c.id !== ad.id)].map(
                  (c) => (
                    <div className="quote" key={c.id || 0}>
                      <small>
                        {c.angle} · {statusOf(c)}
                      </small>
                      <p>{c.quote}</p>
                      <a href={r.maker.url} target="_blank">
                        {domain(r.maker.url)} ↗
                      </a>
                    </div>
                  ),
                )}
                {r.id && (
                  <>
                    <button
                      className="border"
                      disabled={!!busy}
                      onClick={() => run("check")}
                    >
                      <RefreshCw />
                      Recheck sources · up to $0.01
                    </button>
                    <div className="qr">
                      <QRCodeSVG value={link} size={90} marginSize={3} />
                      <button onClick={() => clipboard(link)}>
                        <Link2 />
                        Copy local proof URL
                      </button>
                    </div>
                  </>
                )}
              </>
            )}
            {tab === "Footage" && (
              <>
                <h2>Product insert</h2>
                <p>
                  Select a product photo you have rights to use. Nano Banana 3
                  relights it, then MAGI-2 uses the 3D camera guide for a
                  five-second clip shared by all variants. Review generated
                  content before publishing.
                </p>
                <div className="photos">
                  {r.maker.photos.map((p, i) => (
                    <button
                      className={photo === i ? "chosen" : ""}
                      onClick={() => pick(i)}
                      key={p}
                    >
                      <img referrerPolicy="no-referrer" src={p} />
                    </button>
                  ))}
                </div>
                <button
                  className="primary"
                  disabled={
                    !!busy ||
                    !status.runware ||
                    !r.maker.photos.length ||
                    !!r.media
                  }
                  onClick={() => run("enhance")}
                >
                  Generate insert · ~ $0.44
                </button>
                <p>
                  One paid Runware request per model. Provider prices may vary.
                </p>
              </>
            )}
            {tab === "Workflow" && (
              <>
                <h2>Workflow recipe</h2>
                <p>
                  Saved inputs, quotes, claim IDs, model settings and task IDs.
                  Reopen this version to replay the local edit. A new generation
                  may differ.
                </p>
                <button
                  className="border"
                  onClick={() => clipboard(JSON.stringify(r, null, 2))}
                >
                  <Copy />
                  Copy recipe JSON
                </button>
                <pre>
                  {JSON.stringify(
                    {
                      director: r.director,
                      design: r.design,
                      ads: r.ads,
                      log: r.log,
                      media: r.media,
                    },
                    null,
                    2,
                  )}
                </pre>
              </>
            )}
            {tab === "History" && (
              <>
                <h2>Saved campaigns</h2>
                {Object.entries(JSON.parse(localStorage.campaigns || "{}"))
                  .reverse()
                  .map(([id, title]) => (
                    <a className="video" key={id} href={"/studio/" + id}>
                      {title} · {id.slice(0, 8)}
                    </a>
                  ))}
                <button onClick={() => change(demo)}>Use Micron URL</button>
              </>
            )}
          </article>
          {tab === "Director" && !proof && (
            <form
              className="chat"
              onSubmit={(e) => {
                e.preventDefault();
                if (msg.trim()) run("direct", { brief: msg });
              }}
            >
              <textarea
                value={msg}
                maxLength={750}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form.requestSubmit();
                  }
                }}
                placeholder={
                  status.astra
                    ? "Describe a new direction…"
                    : "Try “white body, warm light, lead with cooling”"
                }
              />
              <div className="row">
                <span>
                  <span className="dot" />
                  {status.astra
                    ? "GPT-6.3 Astra · Runware"
                    : "Local · color, shelves, angle"}
                </span>
                <button
                  className="primary"
                  disabled={!r.id || !!busy || !msg.trim()}
                  aria-label="Send"
                >
                  <ArrowUp />
                </button>
              </div>
            </form>
          )}
        </aside>
      </main>
      {(busy || error || copied) && (
        <div className="toast">
          {busy && <LoaderCircle />}
          {busy || error || copied}
          {error && <button onClick={() => fail("")}>Dismiss</button>}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
