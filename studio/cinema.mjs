import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec = promisify(execFile);
export const movie = "micron-cinema.mp4";
export async function ready() {
  return (
    await Promise.all(
      [
        "shot0.mp4",
        "shot1.mp4",
        "shot2.mp4",
        "shot3.mp4",
        "voice.mp3",
        "score.mp3",
      ].map((f) => exists(`${folder}/${f}`)),
    )
  ).every(Boolean);
}
export async function mix() {
  const filters = [
    "[1:a]atrim=duration=16,asetpts=PTS-STARTPTS,loudnorm=I=-18:TP=-2:LRA=7,aresample=48000,afade=t=in:d=0.08,afade=t=out:st=14.8:d=1.2[music]",
    "[2:a]loudnorm=I=-15:TP=-2:LRA=7,aresample=48000,adelay=160:all=1,apad=whole_dur=16,atrim=duration=16,asplit[voice][key]",
    "[music][key]sidechaincompress=threshold=0.04:ratio=3:attack=20:release=320[bed]",
    "[bed][voice]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.94,apad=whole_dur=16[mix]",
  ];
  await exec("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-i",
    folder + "/picture.mp4",
    "-i",
    folder + "/score.mp3",
    "-i",
    folder + "/voice.mp3",
    "-filter_complex",
    filters.join(";"),
    "-map",
    "0:v",
    "-map",
    "[mix]",
    "-t",
    "16",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "256k",
    "-ar",
    "48000",
    "-movflags",
    "+faststart",
    folder + "/print.mp4",
  ]);
  await fs.rename(folder + "/print.mp4", ".runs/media/" + movie);
}
const folder = ".runs/cinema-v1";
export const shots = [
  "Cold open in extreme macro: condensation beads on the glass door, pin sharp specular highlights. Rack focus through them to the chilled cans. Sudden high speed lateral dolly along the shelf then a whip left past the black door mullion, filling the lens.",
  "Ground scraping 16mm lens looking sharply up the front corner. Rocket vertically along the cabinet outrunning a traveling strip reflection. Bank clockwise around its top corner with strong foreground parallax. A dramatic architectural reveal.",
  "POV from within the machine. Hyperkinetic FPV flight down the narrow aisle between two rows of chilled aluminum drink cans. Bright highlights strobe past lens. Burst out into a suspended cloud of cold mist and glistening droplets in extreme slow motion. No people.",
  "Start with a bold tilted three-quarter close view on the edge of the glass door. Pull back fast and arc around to a perfectly symmetrical full frontal hero view, leveling the horizon. Settle softly, the entire cooler centered on a glossy floor. A narrow softbox sweeps across the cabinet.",
];
const look =
  "Photoreal luxury beverage commercial, single continuous shot. Use the exact stocked vending cooler in Image 1. Black glass, deep petrol blue studio, hard ice-white edge light, silver highlights, amber cans, deep shadows, physical lens motion blur. No captions, added logos, humans or voice.";
export function validate(r) {
  if (r.id !== "micron") throw Error("Open the Micron campaign for this film.");
  for (const [host, phrase] of [
    ["imtvending.com", "99.5% accurate recognition rate"],
    ["xmaivending.com", "99.7% accurate AI"],
    ["micronvending.com", "No ongoing SaaS subscription fees."],
  ]) {
    const p = [r.maker, ...r.pages].find(
      (p) => new URL(p.url).hostname.replace(/^www\./, "") === host,
    );
    const claim = p?.claims.find((c) => c.quote.includes(phrase));
    if (!claim || (r.check && r.check.results[claim.id] !== "Matched"))
      throw Error(`Review ${host} evidence before rendering.`);
  }
}
async function api(job) {
  const response = await fetch("https://api.runware.ai/v1", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RUNWARE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([job]),
    signal: AbortSignal.timeout(240000),
  });
  const { data, errors } = await response.json();
  if (errors?.length || !data?.length)
    throw Error(errors?.[0]?.message || `Runware ${response.status}`);
  return data[0];
}
const exists = (path) =>
  fs.access(path).then(
    () => true,
    () => false,
  );
async function asset(name, job) {
  const path = `${folder}/${name}`;
  if (await exists(path)) return;
  const record = path + ".json";
  let state;
  if (await exists(record)) state = JSON.parse(await fs.readFile(record));
  else {
    state = { taskUUID: randomUUID(), ...job, includeCost: true };
    await fs.writeFile(record, JSON.stringify(state), { flag: "wx" });
    state = { ...state, ...(await api(state)) };
  }
  for (let i = 0; i < 120; i++) {
    const url = state.videoURL || state.audioURL || state.imageURL;
    if (url) {
      await fs.writeFile(record, JSON.stringify(state));
      const res = await fetch(url);
      if (!res.ok) throw Error(`${name} download: ${res.status}`);
      await fs.writeFile(path + ".part", Buffer.from(await res.arrayBuffer()));
      await fs.rename(path + ".part", path);
      console.log(name, state.cost);
      return;
    }
    await pause(5000);
    state = {
      ...state,
      ...(await api({ taskType: "getResponse", taskUUID: state.taskUUID })),
    };
  }
  throw Error(`${name} pending. Resume to check again.`);
}
export async function generate(r) {
  validate(r);
  await fs.mkdir(folder, { recursive: true });
  if (!(await exists(`${folder}/reference.jpg`))) {
    const photo = await fetch(
      "https://claimframe-m077na.freebuff.site/media/micron-cut-2.png",
    );
    if (!photo.ok) throw Error("Missing Micron reference");
    await asset("reference.jpg", {
      taskType: "imageInference",
      model: "google:gemini-nano-banana@3",
      width: 756,
      height: 1344,
      positivePrompt:
        "Premium vertical studio photograph of this exact vending cooler. Center the entire cabinet, occupying 68 percent of frame height. Preserve cabinet geometry, contents and controls. Deep blue-black cyclorama, soft teal edge lighting, faint floor reflection. No titles or people.",
      inputs: {
        referenceImages: [
          "data:image/png;base64," +
            Buffer.from(await photo.arrayBuffer()).toString("base64"),
        ],
      },
    });
  }
  const ref = await fs.readFile(`${folder}/reference.jpg`);
  const image = `data:image/${ref[0] === 137 ? "png" : "jpeg"};base64,${ref.toString("base64")}`;
  const jobs = shots.map((shot, i) =>
    asset(`shot${i}.mp4`, {
      taskType: "videoInference",
      model: "sandai:magi@2",
      duration: 5,
      width: 1080,
      height: 1920,
      positivePrompt: `${shot} ${look}`,
      inputs: { referenceImages: [image] },
    }),
  );
  jobs.push(
    asset("score.mp3", {
      taskType: "audioInference",
      model: "minimax:music@2.6",
      positivePrompt:
        "Instrumental kinetic luxury industrial techno, 120 BPM, D minor. Immediate downbeat, no intro. Tight punchy kick and syncopated analog sub bass, crisp metallic clicks, glass mallet motif, reversed cymbal launches every two bars, cinematic braams on bar one. Expensive sparse production, leave space for voice. Big first sixteen seconds.",
      settings: { instrumental: true },
    }),
  );
  jobs.push(
    asset("voice.mp3", {
      taskType: "audioInference",
      model: "google:gemini@3.8-flash-tts",
      speech: {
        voice: "Sulafat",
        text: "Buying a smart cooler? Look past the headline numbers. I M T and X M A I both advertise high accuracy, but those aren’t head-to-head tests. Ask what you’ll pay each month. Micron says there are no ongoing software subscription fees.",
      },
      settings: {
        style:
          "Clear brisk conversational advice from a trusted buyer, fifteen seconds.",
      },
    }),
  );
  const results = await Promise.allSettled(jobs);
  for (const result of results)
    if (result.status === "rejected") throw result.reason;
}
