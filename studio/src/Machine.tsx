import { useLayoutEffect, useRef } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type Design = {
  shelves: number;
  body: string;
  accent: string;
  width: number;
};
export const standard: Design = {
  shelves: 5,
  body: "#182334",
  accent: "#65f8cf",
  width: 1,
};

function build(canvas: HTMLCanvasElement, d: Design) {
  const gl = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  gl.toneMapping = T.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.15;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(29, 1, 0.05, 60);
  const pm = new T.PMREMGenerator(gl),
    room = new RoomEnvironment(),
    env = pm.fromScene(room, 0.035);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.64;
  room.dispose();
  pm.dispose();
  const group = new T.Group();
  scene.add(group);
  group.scale.x = d.width;
  const steel = (color: string, m = 0.65, r = 0.27) =>
    new T.MeshStandardMaterial({ color, metalness: m, roughness: r });
  const lit = (color: string) =>
    new T.MeshBasicMaterial({ color, toneMapped: false });
  const shell = steel(d.body),
    rubber = steel("#090f19", 0.28),
    silver = steel("#b3c3da", 0.83, 0.21),
    al = steel("#536177"),
    ice = lit("#cefbff"),
    mint = lit(d.accent);
  const cube = new T.BoxGeometry(),
    can = new T.CylinderGeometry(0.106, 0.106, 0.306, 32),
    rim = new T.CylinderGeometry(0.098, 0.098, 0.012, 32);
  function add(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const a = new T.Mesh(g, m);
    a.position.set(x, y, z);
    group.add(a);
    return a;
  }
  function box(
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    m: T.Material,
    r = 0,
  ) {
    const a = add(r ? new RoundedBoxGeometry(w, h, l, 3, r) : cube, m, x, y, z);
    if (!r) a.scale.set(w, h, l);
    return a;
  }
  box(2.06, 3.97, 1.48, 0, 0, 0, shell, 0.085);
  box(2.01, 3.91, 0.13, 0, 0, 0.755, rubber, 0.055);
  box(1.59, 3.28, 0.05, -0.133, 0.19, 0.833, al, 0.024);
  box(1.55, 3.24, 0.056, -0.133, 0.19, 0.842, rubber, 0.016);
  for (const x of [-0.874, 0.605]) box(0.019, 3.12, 0.024, x, 0.19, 0.889, ice);
  const palette = [
    "#1db4ac",
    "#e95c26",
    "#e2e5db",
    "#295bc8",
    "#d74967",
    "#f6b527",
    "#203044",
    "#88ba40",
  ];
  const labels = palette.map((color, i) => {
    const c = document.createElement("canvas");
    c.width = 384;
    c.height = 192;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 384, 192);
    ctx.fillStyle = i === 2 ? "#123557" : "#fff";
    ctx.font = "italic 900 42px Arial";
    ctx.textAlign = "center";
    ctx.fillText(
      ["Pure", "POP", "OAT", "WAVE", "FIZZ", "Sun", "Brew", "LIME"][i],
      190,
      98,
    );
    ctx.font = "bold 9px Arial";
    ctx.fillText("S P A R K L I N G", 190, 124);
    ctx.beginPath();
    ctx.arc(190, 41, 13, 0, 7);
    ctx.fill();
    ctx.fillRect(0, 152, 384, 4);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshStandardMaterial({
      map,
      metalness: 0.28,
      roughness: 0.31,
    });
  });
  for (let j = 0; j < d.shelves; j++) {
    const y = 1.75 - ((j + 1) * 3.1) / d.shelves;
    box(1.46, 0.07, 0.33, -0.135, y, 0.994, al);
    box(1.46, 0.045, 0.026, -0.135, y, 1.16, rubber);
    box(1.46, 0.008, 0.028, -0.135, y + 0.033, 1.16, ice);
    for (let i = 0; i < 6; i++) {
      const x = -0.733 + i * 0.239,
        h = (3.1 / d.shelves - 0.18) * (0.84 + 0.12 * ((i + j) % 2)),
        cy = y + 0.046 + h / 2;
      const a = add(can, labels[(j * 3 + Math.floor(i / 2)) % 8], x, cy, 1.006);
      a.scale.y = h / 0.306;
      a.rotation.y = Math.PI + 0.08 * i;
      for (const s of [-1, 1]) add(rim, silver, x, cy + (s * h) / 2, 1.006);
      box(0.071, 0.018, 0.005, x, y, 1.176, i % 3 ? ice : mint);
    }
  }
  for (const x of [-0.943, 0.676])
    box(0.103, 3.37, 0.36, x, 0.19, 1.022, shell, 0.021);
  for (const y of [-1.46, 1.84])
    box(1.69, 0.103, 0.36, -0.132, y, 1.02, shell, 0.018);
  box(
    1.49,
    3.16,
    0.014,
    -0.13,
    0.19,
    1.192,
    new T.MeshPhysicalMaterial({
      color: "#93ddff",
      transparent: true,
      opacity: 0.115,
      metalness: 0.8,
      roughness: 0.13,
      clearcoat: 1,
    }),
  );
  box(0.32, 3.43, 0.34, 0.863, 0.17, 0.99, shell, 0.032);
  box(0.265, 0.65, 0.08, 0.862, 0.65, 1.187, rubber, 0.023);
  box(0.215, 0.36, 0.02, 0.862, 0.744, 1.23, lit("#206ec3"));
  for (let i = 0; i < 4; i++)
    box(
      i === 0 ? 0.147 : 0.09,
      0.013,
      0.01,
      0.86,
      0.84 - i * 0.052,
      1.248,
      i ? ice : mint,
    );
  box(0.14, 0.023, 0.02, 0.86, 0.442, 1.237, mint);
  box(0.045, 0.84, 0.09, 0.677, -0.09, 1.249, silver, 0.018);
  box(2.008, 0.45, 0.41, 0, -1.735, 0.985, shell, 0.044);
  for (let i = 0; i < 9; i++)
    box(1.62, 0.018, 0.01, -0.08, -1.874 + i * 0.032, 1.196, rubber);
  for (const x of [-0.84, 0.84]) box(0.17, 0.11, 1.2, x, -2, 0.21, rubber);
  box(2, 0.155, 0.44, 0, 1.914, 0.98, shell, 0.034);
  box(1.49, 0.014, 0.02, -0.13, 1.845, 1.207, mint);
  for (let i = 0; i < 3; i++)
    box(0.028, 0.077, 0.008, 0.818 + i * 0.047, 1.91, 1.205, mint).rotation.z =
      -0.36;
  for (let i = 0; i < 12; i++)
    box(0.012, 0.015, 0.74, 1.033, -1.76 + i * 0.024, -0.06, rubber);
  const light = (color: string, x: number, y: number, z: number, p: number) => {
    const a = new T.DirectionalLight(color, p);
    a.position.set(x, y, z);
    scene.add(a);
    return a;
  };
  light("#e8f6ff", -3, 5, 6, 2.5);
  light("#498dff", 4, 2, -3, 5);
  const strip = light(d.accent, -3, 1, -2, 3);
  return {
    draw(t: number, shot: number, vertical: boolean) {
      const w = vertical ? 1080 : 1440,
        h = vertical ? 1500 : 1080;
      if (canvas.width !== w) gl.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const a = [0.54 - 0.31 * t, -0.32 + 0.58 * t, 0.14 + 0.35 * t][shot],
        r = [10.5 - 0.7 * t, 6.2 + 0.6 * t, 9.5 + 1.1 * t][shot];
      camera.position.set(
        Math.sin(a) * r,
        [-0.86 + 0.9 * t, 1.7 - 2.6 * t, 0.5 - 0.84 * t][shot],
        Math.cos(a) * r,
      );
      camera.lookAt(0, shot === 1 ? 0.82 - t : 0, 0.18);
      strip.position.x = -4 + t * 3;
      gl.render(scene, camera);
    },
    dispose() {
      group.children.forEach((o) => {
        const a = o as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
        a.geometry.dispose();
        a.material.map?.dispose();
        a.material.dispose();
      });
      env.dispose();
      gl.dispose();
    },
  };
}
export function Machine({
  design,
  t,
  shot,
  vertical,
}: {
  design: Design;
  t: number;
  shot: number;
  vertical: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    engine = useRef<ReturnType<typeof build> | null>(null);
  useLayoutEffect(() => {
    const e = build(ref.current!, design);
    engine.current = e;
    return () => e.dispose();
  }, [design]);
  useLayoutEffect(
    () => engine.current?.draw(t, shot, vertical),
    [design, t, shot, vertical],
  );
  return (
    <canvas
      ref={ref}
      style={{
        position: "absolute",
        width: vertical ? "100%" : "75%",
        height: vertical ? "78.125%" : "100%",
        right: vertical ? 0 : "-9%",
        bottom: vertical ? "-1%" : 0,
        filter: "drop-shadow(0 24px 19px #0009)",
      }}
    />
  );
}
