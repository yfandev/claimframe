import { generate, validate, ready, movie, mix } from "./cinema.mjs";
import express from "express";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { selectComposition, renderMedia } from "@remotion/renderer";
import { createClient } from "@runware/sdk";
import {
  research,
  page,
  publicUrl,
  host,
  extract,
  lines,
} from "./research.mjs";
import { orchestrate, direct } from "./director.mjs";
const app = express(),
  port = 4173,
  origin = `http://localhost:${port}`;
await fs.mkdir(".runs/media", { recursive: true });
const valid = (id) => /^(micron|[a-f0-9-]{36})$/.test(id);
const save = async (r) => {
  const file = `.runs/${r.id}.json`;
  await fs.writeFile(file + ".tmp", JSON.stringify(r));
  await fs.rename(file + ".tmp", file);
};
async function read(id) {
  if (!valid(id)) throw Error("Unknown campaign");
  let r;
  try {
    r = JSON.parse(await fs.readFile(`.runs/${id}.json`, "utf8"));
  } catch {
    throw Error("No saved campaign. Start with a product URL.");
  }
  if (!r.id && id === "micron") {
    for (const p of [r.maker, ...r.pages])
      if (p.text) Object.assign(p, extract(p.text));
    Object.assign(r, { id, brief: "", director: "Local rules", ...direct(r) });
    await save(r);
  }
  return r;
}
function view(r) {
  const clean = ({ text, ...p }) => p;
  return { ...r, maker: clean(r.maker), pages: r.pages.map(clean) };
}
app.use(express.json({ limit: "12kb" }));
app.use((req, res, next) => {
  if (
    !["localhost:4173", "127.0.0.1:4173"].includes(req.headers.host) ||
    (req.method === "POST" &&
      (req.headers.origin !== `http://${req.headers.host}` ||
        !req.is("application/json")))
  )
    return res.sendStatus(403);
  next();
});
app.use("/media", express.static(".runs/media"));
app.get("/api/status", (_, res) =>
  res.json({
    astra: !!process.env.RUNWARE_API_KEY,
    glasser: !!process.env.GLASSER_API_KEY,
    runware: !!process.env.RUNWARE_API_KEY,
  }),
);
app.get("/api/run/:id", async (req, res) =>
  res.json(view(await read(req.params.id))),
);
app.get("/takes/:file", (req, res) => {
  if (!/^shot[0-3]\.mp4$/.test(req.params.file)) return res.sendStatus(404);
  res.sendFile(req.params.file, { root: path.resolve(".runs/cinema-v1") });
});
async function cinemaStatus() {
  const stat = await fs.stat(".runs/media/" + movie).catch(() => null);
  return {
    ready: await ready(),
    url: stat ? `/media/${movie}?v=${stat.mtimeMs}` : null,
  };
}
app.get("/api/cinema", async (_, res) => res.json(await cinemaStatus()));
let busy = false;
app.post("/api/:action", async (req, res) => {
  if (busy)
    return res.status(409).json({ error: "Another operation is running." });
  busy = true;
  const log = [];
  try {
    const { id, url, brief = "", index = 0, photo = 0 } = req.body,
      action = req.params.action;
    if (typeof brief !== "string" || brief.length > 750)
      throw Error("Use a shorter brief");
    if (action === "research") {
      const link = publicUrl(url);
      if (!link) throw Error("Enter a public product URL.");
      const r = await research(link, log);
      Object.assign(
        r,
        { id: randomUUID(), brief },
        await orchestrate(r, brief),
      );
      await save(r);
      return res.json(view(r));
    }
    const r = await read(id);
    if (action === "cinema") {
      validate(r);
      if (!(await ready())) {
        if (req.body.generate !== true || !process.env.RUNWARE_API_KEY)
          throw Error("Missing takes. Confirm Runware generation first.");
        await generate(r);
      }
      const serveUrl = await bundle({
        entryPoint: path.resolve("src/index.ts"),
      });
      const inputProps = { base: `http://127.0.0.1:${port}/takes` };
      const composition = await selectComposition({
        serveUrl,
        id: "MicronCinema",
        inputProps,
      });
      await renderMedia({
        serveUrl,
        composition,
        inputProps,
        outputLocation: ".runs/cinema-v1/picture.mp4",
        codec: "h264",
        crf: 16,
        concurrency: 3,
      });
      await mix();
      return res.json(await cinemaStatus());
    }
    if (action === "direct") {
      Object.assign(r, await orchestrate(r, brief), {
        id: randomUUID(),
        parent: id,
        brief,
        clip: undefined,
        media: undefined,
      });
      await save(r);
      return res.json(view(r));
    }
    if (action === "check") {
      const updated = await Promise.all(
        [r.maker, ...r.pages].map(async (p) => {
          try {
            const fresh = await page(p.url, log);
            const snapshot = new Set(lines(fresh.text));
            return p.claims.map((c) => [
              c.id,
              host(fresh.url) === host(p.url) && snapshot.has(c.quote)
                ? "Matched"
                : "Expired",
            ]);
          } catch {
            return p.claims.map((c) => [c.id, "Unavailable"]);
          }
        }),
      );
      r.check = {
        at: new Date().toISOString(),
        results: Object.fromEntries(updated.flat()),
        log,
      };
      await save(r);
      return res.json(view(r));
    }
    if (!Number.isInteger(index) || !r.ads[index]) throw Error("Unknown angle");
    const ad = r.ads[index];
    if (r.check && r.check.results[ad.id] !== "Matched")
      throw Error("Recheck the source before rendering.");
    const props = {
      design: r.design,
      quote: ad.quote,
      publisher: host(r.maker.url),
      variant: ad.variant,
    };
    if (action === "export") {
      const name = `${id}-${index}-${r.clip ? "ai" : "draft"}.mp4`;
      await render(
        { ...props, clip: r.clip ? origin + r.clip : undefined },
        `.runs/media/${name}`,
      );
      return res.json({ file: `/media/${name}` });
    }
    if (action === "enhance") {
      if (r.media)
        throw Error(
          "Media already requested. Create a new direction for another take.",
        );
      if (!Number.isInteger(photo) || !r.maker.photos[photo])
        throw Error("Select a maker photo first.");
      const file = `.runs/${r.id}-motion.mp4`;
      await render({ ...props, clean: true }, file, true);
      const client = await createClient({
        apiKey: process.env.RUNWARE_API_KEY,
        transport: "rest",
        maxRetries: 0,
      });
      try {
        const [upload] = await client.mediaStorage({
          operation: "upload",
          media:
            "data:video/mp4;base64," +
            (await fs.readFile(file)).toString("base64"),
        });
        const image = {
          taskType: "imageInference",
          taskUUID: randomUUID(),
          model: "google:gemini-nano-banana@3",
          width: 756,
          height: 1344,
          positivePrompt: `Photograph this exact machine against charcoal seamless paper, ${r.design.accent} rim lighting. Preserve geometry, colors and controls. No overlay text or invented branding.`,
          inputs: { referenceImages: [r.maker.photos[photo]] },
        };
        r.media = { image, upload: upload.mediaUUID };
        await save(r);
        const [still] = await client.run(image);
        const video = {
          taskType: "videoInference",
          taskUUID: randomUUID(),
          model: "sandai:magi@2",
          duration: 5,
          width: 1080,
          height: 1920,
          positivePrompt:
            "Recreate the camera path of Video 1 with the real vending machine in Image 1. Preserve the exact cabinet and controls of Image 1. Professional product commercial, subtle moving softbox reflections, delicate electronic pulse and compressor ambience. No voice, added lettering, price, graphic or caption.",
          inputs: {
            referenceImages: [still.imageUUID || still.imageURL],
            referenceVideos: [upload.mediaUUID],
          },
        };
        r.media.video = video;
        await save(r);
        const [motion] = await client.run(video);
        const result = await fetch(motion.videoURL);
        if (!result.ok) throw Error("Media download failed");
        await fs.writeFile(
          `.runs/media/${id}.mp4`,
          Buffer.from(await result.arrayBuffer()),
        );
        r.clip = `/media/${id}.mp4`;
        await save(r);
        return res.json(view(r));
      } finally {
        await client.disconnect();
      }
    }
    throw Error("Unknown operation");
  } catch (e) {
    res.status(400).json({
      error: e.code
        ? `Operation failed: ${e.code} ${e.parameter || ""}`
        : e.message.slice(0, 230),
      log,
    });
  } finally {
    busy = false;
  }
});
async function render(inputProps, outputLocation, guide = false) {
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts") });
  const chromiumOptions = { gl: "angle" };
  const composition = await selectComposition({
    serveUrl,
    id: "Claimframe",
    inputProps,
    chromiumOptions,
  });
  await renderMedia({
    composition,
    serveUrl,
    inputProps,
    outputLocation,
    codec: "h264",
    chromiumOptions,
    concurrency: 2,
    scale: guide ? 2 / 3 : 1,
    frameRange: guide ? [0, 124] : undefined,
  });
}
app.use(express.static("dist"));
app.get(["/proof/:id", "/studio/:id"], (_, res) =>
  res.sendFile(path.resolve("dist/index.html")),
);
app.use((err, req, res, next) =>
  res.status(400).json({ error: err.message.slice(0, 170) }),
);
app.listen(port, "127.0.0.1", () => console.log(origin));
