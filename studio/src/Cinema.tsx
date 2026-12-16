import {
  AbsoluteFill,
  Composition,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  interpolate,
} from "remotion";
import "@fontsource-variable/manrope";

type Props = { base: string };
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const smooth = (x: number) => x * x * (3 - 2 * x);
// Two pieces of footage share a physical edge on a rotating 1080px cube.
function Face({
  src,
  length,
  side,
}: {
  src: string;
  length: number;
  side: number;
}) {
  const f = useCurrentFrame();
  const enter =
    side === 0 ? 0 : 1 - smooth(interpolate(f, [0, 14], [0, 1], clamp));
  const exit =
    side === 3
      ? 0
      : smooth(interpolate(f, [length - 14, length], [0, 1], clamp));
  const p = enter + exit;
  const yaw =
    90 * (enter * (side === 2 ? -1 : 1) - exit * (side === 1 ? -1 : 1));
  const roll = side === 2 ? -1 : 1;
  return (
    <AbsoluteFill style={{ perspective: 1750, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translateZ(-540px) rotateY(${yaw}deg) translateZ(540px)`,
          backfaceVisibility: "hidden",
          overflow: "hidden",
        }}
      >
        <OffthreadVideo
          muted
          playbackRate={side === 3 ? 0.84 : 1}
          src={src}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            transform: `scale(${1.03 + p * 0.32}) rotate(${roll * p * 5}deg)`,
            filter: `brightness(${1 - 0.55 * p}) blur(${p * 7}px)`,
          }}
        />
        <AbsoluteFill
          style={{
            background: `linear-gradient(${yaw > 0 ? 90 : 270}deg,rgba(195,245,255,${p * 0.75}),transparent 12%)`,
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
function Portal({ reverse = false }: { reverse?: boolean }) {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        perspective: 1050,
        transformStyle: "preserve-3d",
        pointerEvents: "none",
      }}
    >
      {Array.from({ length: 9 }, (_, i) => {
        const t = (f - i * 0.85) / 16;
        if (t < 0 || t > 1) return null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              inset: "24% 18%",
              border: `${i === 4 ? 12 : 3}px solid ${i === 4 ? "#ecff8b" : "#b8f2ff"}`,
              borderRadius: 65,
              boxShadow: "0 0 27px #77cfff99, inset 0 0 21px #93deff88",
              opacity: Math.sin(Math.PI * t) * 0.68,
              transform: `translateZ(${-2400 + 3430 * t}px) rotateZ(${(reverse ? -1 : 1) * (1 - t) * 75}deg) rotateY(${(1 - t) * 55}deg)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
}
function Title({
  label,
  headline,
  sub,
  length,
}: {
  label: string;
  headline: string;
  sub: string;
  length: number;
}) {
  const f = useCurrentFrame();
  const p = smooth(interpolate(f, [0, 10], [0, 1], clamp));
  return (
    <AbsoluteFill
      style={{
        opacity: interpolate(
          f,
          [0, 5, length - 6, length],
          [0, 1, 1, 0],
          clamp,
        ),
        background: "linear-gradient(transparent 38%,rgba(2,8,13,.91) 93%)",
        justifyContent: "flex-end",
        padding: "0 78px 240px",
        perspective: 1100,
      }}
    >
      <div
        style={{
          fontWeight: 800,
          fontSize: 32,
          letterSpacing: 5,
          color: "#e4ff80",
          marginBottom: 25,
        }}
      >
        {label}
      </div>
      <div
        style={{
          transformOrigin: "left bottom",
          transform: `rotateX(${(1 - p) * -70}deg) translateZ(${(1 - p) * -250}px)`,
          fontSize: headline.includes("%") ? 196 : 102,
          letterSpacing: "-.062em",
          fontWeight: 800,
          lineHeight: 1.04,
          whiteSpace: "pre-line",
        }}
      >
        {headline}
      </div>
      <div
        style={{
          fontSize: 36,
          marginTop: 34,
          color: "#d7e3e7",
          fontWeight: 550,
        }}
      >
        {sub}
      </div>
    </AbsoluteFill>
  );
}
export function Cinema({ base }: Props) {
  return (
    <AbsoluteFill
      style={{
        background: "#03090e",
        color: "white",
        fontFamily: "Manrope Variable",
        overflow: "hidden",
      }}
    >
      <Sequence name="Glass / macro" durationInFrames={112}>
        <Face src={`${base}/shot0.mp4`} length={112} side={0} />
      </Sequence>
      <Sequence name="Low angle / crane" from={98} durationInFrames={104}>
        <Face src={`${base}/shot1.mp4`} length={104} side={1} />
      </Sequence>
      <Sequence name="Shelf / flight" from={188} durationInFrames={134}>
        <Face src={`${base}/shot2.mp4`} length={134} side={2} />
      </Sequence>
      <Sequence name="Orbit / resolve" from={308} durationInFrames={172}>
        <Face src={`${base}/shot3.mp4`} length={172} side={3} />
      </Sequence>
      <Sequence name="Optical tunnel" from={93} durationInFrames={25}>
        <Portal />
      </Sequence>
      <Sequence name="Return through glass" from={303} durationInFrames={25}>
        <Portal reverse />
      </Sequence>
      <Sequence name="Hook" from={12} durationInFrames={81}>
        <Title
          label="SMART VENDING"
          headline={"Beyond the\nnumbers."}
          sub="What does it cost to run?"
          length={81}
        />
      </Sequence>
      <Sequence name="IMT" from={113} durationInFrames={74}>
        <Title
          label="IMT   /   RECOGNITION"
          headline="99.5%"
          sub="Vendor claim   ·   imtvending.com"
          length={74}
        />
      </Sequence>
      <Sequence name="XMAI" from={203} durationInFrames={80}>
        <Title
          label="XMAI   /   AI ACCURACY"
          headline="99.7%"
          sub="xmaivending.com   ·   Not a shared test"
          length={80}
        />
      </Sequence>
      <Sequence name="Micron" from={333} durationInFrames={146}>
        <Title
          label="MICRON   /   GRAB & GO"
          headline={"No ongoing SaaS\nsubscription fees."}
          sub="Confirm terms at micronvending.com"
          length={146}
        />
      </Sequence>
      <div
        style={{
          position: "absolute",
          top: 92,
          left: 76,
          fontSize: 24,
          letterSpacing: 3,
          textShadow: "0 2px 12px #000",
          fontWeight: 700,
        }}
      >
        AI VISUALIZATION / GLASSER RESEARCH
      </div>
    </AbsoluteFill>
  );
}
export const CinemaComposition = () => (
  <Composition
    id="MicronCinema"
    component={Cinema}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={480}
    defaultProps={{ base: "http://127.0.0.1:4173/takes" }}
  />
);
