import {
  AbsoluteFill,
  Composition,
  OffthreadVideo,
  Sequence,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
} from "remotion";
import "@fontsource-variable/manrope";
import { Machine, standard, type Design } from "./Machine";
export type MovieProps = {
  design: Design;
  quote: string;
  publisher: string;
  variant: number;
  clip?: string;
  clean?: boolean;
  onProof?: () => void;
};
export const example: MovieProps = {
  design: standard,
  quote: "No ongoing SaaS subscription fees.",
  publisher: "micronvending.com",
  variant: 0,
};
export const MyComposition = () => (
  <Composition
    id="Claimframe"
    component={Movie}
    width={1080}
    height={1920}
    fps={25}
    durationInFrames={375}
    defaultProps={example}
  />
);
function Take({
  design,
  variant,
  clip,
}: {
  design: Design;
  variant: number;
  clip?: string;
}) {
  const f = useCurrentFrame(),
    { width, height, fps } = useVideoConfig();
  const tall = height > width;
  const t = f / (5 * fps);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse at ${tall ? 50 : 72}% 72%,${design.accent}55,transparent 43%),radial-gradient(ellipse at 80% 25%,#225483,transparent 56%),linear-gradient(125deg,#03070e,#101c2a 70%,#030712)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          bottom: 0,
          height: "17%",
          width: "100%",
          background: "linear-gradient(#649cb426,#071322 88%)",
          borderTop: "1px solid #9ce7ff33",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: "3%",
          left: tall ? "14%" : "47%",
          width: tall ? "72%" : "49%",
          height: "10%",
          borderRadius: "100%",
          background: "radial-gradient(ellipse,#010412 14%,transparent 70%)",
        }}
      />
      {clip ? (
        <OffthreadVideo
          src={clip}
          style={{
            position: "absolute",
            right: 0,
            width: tall ? "100%" : "60%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <Machine design={design} t={t} shot={variant % 3} vertical={tall} />
      )}
    </AbsoluteFill>
  );
}
function Copy({ quote, publisher, design, onProof, clip }: MovieProps) {
  const frame = useCurrentFrame(),
    { width, height, fps } = useVideoConfig();
  const tall = height > width;
  const end = frame >= fps * 10;
  const copy = end ? "See the specs." : quote;
  const t = frame % (fps * 5);
  return (
    <AbsoluteFill
      style={{
        color: "white",
        fontFamily: "Manrope Variable,Arial",
        background: clip
          ? tall
            ? "linear-gradient(#000e,transparent 55%)"
            : "linear-gradient(90deg,#030711 39%,transparent 81%)"
          : undefined,
        justifyContent: tall ? "flex-start" : "center",
        padding: tall ? "11% 8%" : "0 6%",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          fontSize: tall ? 30 : 24,
          fontWeight: 700,
          letterSpacing: 5,
          color: design.accent,
          textTransform: "uppercase",
        }}
      >
        {publisher.split(".")[0]} / AI vending
      </div>
      <div
        onClick={onProof}
        style={{
          pointerEvents: "auto",
          cursor: onProof ? "pointer" : "default",
          width: tall ? "100%" : "50%",
          fontSize: Math.min(
            tall ? 98 : 92,
            (tall ? 570 : 520) / Math.sqrt(copy.length),
          ),
          lineHeight: 1.06,
          fontWeight: 800,
          letterSpacing: "-.055em",
          margin: "3% 0",
          overflowWrap: "anywhere",
          transform: `translateY(${interpolate(t, [0, 15], [14, 0], { extrapolateRight: "clamp" })}px)`,
        }}
      >
        {copy}
      </div>
      <div style={{ fontSize: tall ? 32 : 24, color: "#c2d1dc" }}>
        Published by {publisher}
      </div>
    </AbsoluteFill>
  );
}
export function Movie(props: MovieProps) {
  const { fps } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Sequence name="Reveal" durationInFrames={5 * fps}>
        <Take design={props.design} variant={props.variant} />
      </Sequence>
      <Sequence name="Product detail" from={5 * fps} durationInFrames={5 * fps}>
        <Take
          design={props.design}
          variant={props.variant + 1}
          clip={props.clip}
        />
      </Sequence>
      <Sequence name="Closing orbit" from={10 * fps} durationInFrames={5 * fps}>
        <Take design={props.design} variant={props.variant + 2} />
      </Sequence>
      {!props.clean && <Copy {...props} />}
    </AbsoluteFill>
  );
}
