/*
  Sapiens. — scroll story scene (port of the original src/main.js)
  One WebGL scene (fixed behind the page) driven by a story progress value 0..1.
  Chapters: hero → unlock tray → parts emerge (robots + glass panels + code chips)
  → agents work → parts return → the four tray slabs land in the hand-off deck.

  Changes from the original:
  - progress comes from the page (the agent section now sits between retract and hand-off)
  - neutral, clearer glass (the old attenuation tinted it peach)
  - optional GLB robots (Higgsfield) replace the primitive robots when present
  - a backdrop layer that scrolls slower than the tray (parallax), cursor glow on the tray,
    and deck-card tilt/roll passed through to the glass slabs
*/
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { clamp, seg, lerp, T, type Pointer } from "./shared";

/* ───────── helpers ───────── */
const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eout = (t: number) => 1 - Math.pow(1 - t, 3);
const DEG = Math.PI / 180;

export type SceneDeps = {
  canvas: HTMLCanvasElement;
  cards: () => HTMLElement[];
  pointer: Pointer; // normalised device coords (-1..1)
  robotUrls: (string | null)[];
};

export type SceneApi = {
  /** Resolves once every shader is compiled and the environment map is built (both in the background). Draw only after
   *  it: a frame drawn earlier waits for the GPU driver to finish compiling, which froze the page for ~4 s. */
  ready: Promise<void>;
  render: (ps: number, time: number, reduce: boolean) => void;
  resize: () => void;
  /** Screen-space bounding box of the closed tray (CSS px), for aligning the hero media. */
  trayRect: () => { x: number; y: number; w: number; h: number };
  /** Redraw canvas text (call once web fonts have loaded). */
  refreshText: () => void;
  dispose: () => void;
};

type RobotData = {
  body: THREE.Group;
  head: THREE.Group;
  shoulders: THREE.Group[];
  elbows: THREE.Group[];
  attach: THREE.Group;
  glb: THREE.Object3D | null;
};

export function createScene({ canvas, cards, pointer, robotUrls }: SceneDeps): SceneApi {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const small = () => Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.transmissionResolutionScale = 0.5; // the glass blurs what's behind it anyway: a quarter of the pixels for its extra scene pass
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const disposables: { dispose: () => void }[] = [];
  const track = <D extends { dispose: () => void }>(d: D) => (disposables.push(d), d);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f7faf9");
  scene.environmentIntensity = 1.0; // scene.environment is built by warmUp() below

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 200);
  scene.add(camera);

  /* lights */
  const key = new THREE.DirectionalLight("#f7fbff", 1.6);
  key.position.set(-4, 10, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight("#f6fafa", 0.55);
  rim.position.set(6, 4, -6);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight("#ffffff", "#e6e6ee", 0.35));

  // cursor glow: an amber light that follows the pointer over the tray in the hero
  const cursorLight = new THREE.PointLight("#8bf3ea", 0, 3.2, 2);
  scene.add(cursorLight);
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 128;
  {
    const g = glowCanvas.getContext("2d")!;
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(121,206,242,.55)");
    gr.addColorStop(0.4, "rgba(140,128,255,.18)");
    gr.addColorStop(1, "rgba(160,150,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  const glowMat = track(new THREE.SpriteMaterial({ map: track(new THREE.CanvasTexture(glowCanvas)), transparent: true, depthWrite: false, depthTest: false, opacity: 0, toneMapped: false }));
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.scale.setScalar(1.6);
  glowSprite.renderOrder = 5;
  scene.add(glowSprite);

  /* ───────── backdrop (slow parallax layer, refracted by the glass) ───────── */
  const BD_DIST = 60;
  const bdCanvas = document.createElement("canvas");
  bdCanvas.width = bdCanvas.height = 1024;
  {
    const g = bdCanvas.getContext("2d")!;
    g.fillStyle = "#f7faf9";
    g.fillRect(0, 0, 1024, 1024);
    g.fillStyle = "rgba(36,94,86,.085)";
    for (let y = 16; y < 1024; y += 64) for (let x = 16; x < 1024; x += 64) {
      g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill();
    }
  }
  const bdTex = track(new THREE.CanvasTexture(bdCanvas));
  bdTex.colorSpace = THREE.SRGBColorSpace;
  bdTex.wrapS = bdTex.wrapT = THREE.RepeatWrapping;
  const bdMat = track(new THREE.MeshBasicMaterial({ map: bdTex, toneMapped: false, depthWrite: false }));
  const backdrop = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), bdMat);
  backdrop.position.z = -BD_DIST;
  backdrop.renderOrder = -10;
  camera.add(backdrop);
  // soft warm haze behind the tray (a second, slower layer)
  const hazeCanvas = document.createElement("canvas");
  hazeCanvas.width = hazeCanvas.height = 256;
  {
    const g = hazeCanvas.getContext("2d")!;
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(141,213,244,.16)");
    gr.addColorStop(0.5, "rgba(190,184,255,.05)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  }
  const hazeMat = track(new THREE.MeshBasicMaterial({ map: track(new THREE.CanvasTexture(hazeCanvas)), transparent: true, depthWrite: false, toneMapped: false }));
  const haze = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), hazeMat);
  haze.position.z = -BD_DIST + 1;
  haze.renderOrder = -9;
  camera.add(haze);

  // soft studio contact shadow (blurred rounded square), cheaper and calmer than shadow maps
  function blobTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d")!;
    g.filter = "blur(22px)";
    g.fillStyle = "rgba(28,43,40,1)";
    g.beginPath();
    g.roundRect(58, 58, 140, 140, 22);
    g.fill();
    return track(new THREE.CanvasTexture(c));
  }
  const shadowMat = track(new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.3, toneMapped: false }));
  const trayShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1, 1)), shadowMat);
  trayShadow.rotation.x = -Math.PI / 2;
  scene.add(trayShadow);

  /* materials — neutral optical glass (was tinted peach) */
  const glassBase: THREE.MeshPhysicalMaterialParameters = {
    transmission: 1,
    color: "#ffffff",
    roughness: 0.045,
    thickness: 1.2,
    ior: 1.5,
    dispersion: 0.18,
    attenuationColor: new THREE.Color("#e8eef0"),
    attenuationDistance: 8,
    clearcoat: 0.8,
    clearcoatRoughness: 0.03,
    specularIntensity: 1,
    envMapIntensity: 1.5,
  };
  const M = {
    glass: track(new THREE.MeshPhysicalMaterial(glassBase)),
    panelGlass: track(new THREE.MeshPhysicalMaterial({ ...glassBase, roughness: 0.3, thickness: 0.12, attenuationDistance: 10, dispersion: 0 })),
    ceramic: track(new THREE.MeshPhysicalMaterial({ color: "#f3f2ef", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.25, sheenColor: new THREE.Color("#ffffff") })),
    graphite: track(new THREE.MeshPhysicalMaterial({ color: "#2a2a2c", roughness: 0.38, metalness: 0.35, clearcoat: 0.5 })),
    visor: track(new THREE.MeshPhysicalMaterial({ color: "#0b0b0d", roughness: 0.05, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 })),
    glow: track(new THREE.MeshStandardMaterial({ color: "#95d0c7", emissive: new THREE.Color("#15534b"), emissiveIntensity: 2.4 })),
    core: track(new THREE.MeshStandardMaterial({ color: "#e6f1ee", emissive: new THREE.Color("#3cb7aa"), emissiveIntensity: 1.5 })),
    packet: track(new THREE.MeshPhysicalMaterial({ color: "#95d0c7", emissive: new THREE.Color("#15534b"), emissiveIntensity: 0.9, roughness: 0.15, transmission: 0.35, thickness: 0.2, clearcoat: 1 })),
  };

  /* ───────── tray ───────── */
  const S = 3.2, C = 0.82, HC = 0.46, HS = 0.38, E = 0.09;
  const A = S / 2 - C / 2; // corner offset
  const L = S - 2 * C; // slab length
  const W = C - 2 * E; // slab width
  const tray = new THREE.Group();
  scene.add(tray);

  const remnantMats: THREE.Material[] = []; // materials that fade during the hand-off
  const fadeable = <Mt extends THREE.Material>(m: Mt): Mt => {
    const c = m.clone() as Mt;
    c.transparent = false; // only while fading: transparent meshes are skipped by the glass refraction pass
    remnantMats.push(c);
    return track(c);
  };
  const rGlass = fadeable(M.glass);
  const rCore = fadeable(M.core);

  // floor with engraved grid
  const fc = document.createElement("canvas");
  fc.width = fc.height = 512;
  {
    const g = fc.getContext("2d")!;
    g.fillStyle = "#efeef0";
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = "rgba(36,94,86,.2)";
    g.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      const v = (i * 512) / 6;
      g.beginPath(); g.moveTo(v, 0); g.lineTo(v, 512); g.stroke();
      g.beginPath(); g.moveTo(0, v); g.lineTo(512, v); g.stroke();
    }
  }
  const floorTex = track(new THREE.CanvasTexture(fc));
  floorTex.colorSpace = THREE.SRGBColorSpace;
  const floorMat = fadeable(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.7 }));
  const floor = new THREE.Mesh(track(new RoundedBoxGeometry(S - 2 * C + 0.12, 0.05, S - 2 * C + 0.12, 2, 0.02)), floorMat);
  floor.position.y = 0.025;
  tray.add(floor);

  // corners
  type Corner = THREE.Group & { userData: { base: THREE.Vector3; light: THREE.PointLight } };
  const corners: Corner[] = [];
  const cornerGeo = track(new RoundedBoxGeometry(C, HC, C, 4, 0.06));
  const coreGeo = track(new RoundedBoxGeometry(0.4, 0.2, 0.4, 2, 0.04));
  ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).forEach(([sx, sz]) => {
    const g = new THREE.Group() as Corner;
    const shell = new THREE.Mesh(cornerGeo, rGlass);
    const core = new THREE.Mesh(coreGeo, rCore);
    core.position.y = 0.04;
    const light = new THREE.PointLight("#80c4bc", 0.4, 1.6, 2);
    light.position.y = 0.1;
    g.add(shell, core, light);
    g.userData = { base: new THREE.Vector3(sx * A, HC / 2, sz * A), light };
    tray.add(g);
    corners.push(g);
  });

  // slabs (also land in the hand-off deck). Unit box, scaled per pose.
  const slabGeo = track(new RoundedBoxGeometry(1, 1, 1, 4, 0.08));
  const slabDefs = [
    // order = deck card order (left → right on screen)
    { pos: [-A, 0, 0], yaw: Math.PI / 2, n: [-1, 0, 0] },
    { pos: [0, 0, A], yaw: 0, n: [0, 0, 1] },
    { pos: [0, 0, -A], yaw: 0, n: [0, 0, -1] },
    { pos: [A, 0, 0], yaw: Math.PI / 2, n: [1, 0, 0] },
  ] as const;
  type SlabData = { base: THREE.Vector3; normal: THREE.Vector3; q: THREE.Quaternion };
  const slabs = slabDefs.map((d) => {
    const m = new THREE.Mesh(slabGeo, track(M.glass.clone())); // own material: it turns into a frosted card
    scene.add(m);
    m.userData = {
      base: new THREE.Vector3(...d.pos),
      normal: new THREE.Vector3(...d.n),
      q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), d.yaw),
    } satisfies SlabData;
    return m as THREE.Mesh<RoundedBoxGeometry, THREE.MeshPhysicalMaterial> & { userData: SlabData };
  });

  // hub
  const hub = new THREE.Group();
  const hubPlate = new THREE.Mesh(track(new RoundedBoxGeometry(0.82, 0.12, 0.82, 3, 0.04)), rGlass);
  hubPlate.position.y = 0.06;
  const node = new THREE.Group();
  const nodeShell = new THREE.Mesh(track(new RoundedBoxGeometry(0.3, 0.28, 0.3, 3, 0.04)), rGlass);
  const nodeCore = new THREE.Mesh(track(new RoundedBoxGeometry(0.14, 0.14, 0.14, 2, 0.02)), rCore);
  const nodeLight = new THREE.PointLight("#80c4bc", 0.6, 1.8, 2);
  node.add(nodeShell, nodeCore, nodeLight);
  node.position.y = 0.26;
  hub.add(hubPlate, node);
  tray.add(hub);
  const trayMeshes: THREE.Object3D[] = [];
  tray.traverse((o) => { if ((o as THREE.Mesh).isMesh) trayMeshes.push(o); });

  /* ───────── canvas-texture panels ───────── */
  const PW = 1.56, PH = 1.04;
  const TEX_W = 1200, TEX_H = 800;
  type Tex = { c: HTMLCanvasElement; g: CanvasRenderingContext2D; t: THREE.CanvasTexture };

  function makeTex(w: number, h: number): Tex {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const t = track(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return { c, g: c.getContext("2d")!, t };
  }

  const INK = "#14151c", MUTED = "#5c736f", AMBER = "#15534b", AMBER_INK = "#1c2b28", OK = "#1f9d75";
  const SANS = '"Archivo", system-ui, sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, monospace';

  function panelFrame(g: CanvasRenderingContext2D, title: string, status: string, statusColor: string) {
    g.clearRect(0, 0, TEX_W, TEX_H);
    g.fillStyle = "rgba(255,255,255,.7)";
    g.beginPath(); g.roundRect(6, 6, TEX_W - 12, TEX_H - 12, 44); g.fill();
    g.fillStyle = INK;
    g.font = `680 50px ${SANS}`;
    g.textBaseline = "alphabetic";
    g.fillText(title, 56, 96);
    if (status) {
      g.font = `620 32px ${SANS}`;
      const w = g.measureText(status).width + 76;
      g.fillStyle = statusColor === OK ? "rgba(31,157,117,.13)" : "rgba(21,83,75,.16)";
      g.beginPath(); g.roundRect(TEX_W - 56 - w, 50, w, 60, 30); g.fill();
      g.fillStyle = statusColor;
      g.beginPath(); g.arc(TEX_W - 56 - w + 30, 80, 8, 0, Math.PI * 2); g.fill();
      g.fillText(status, TEX_W - 56 - w + 50, 91);
    }
    g.fillStyle = "rgba(28,43,40,.09)";
    g.fillRect(56, 136, TEX_W - 112, 2);
  }

  // P0 — code (Agentic Core)
  const CODE = [
    "export const reconcile = agent({",
    '  goal: "Match invoices to orders",',
    "  tools: [erp.invoices, erp.orders],",
    '  needsApproval: ["write-off"],',
    "});",
    "",
    'reconcile.on("mismatch", (inv) =>',
    '  notify("#finance", inv.id));',
  ];
  const KW = /\b(import|from|export|const)\b/g;
  function drawCode(g: CanvasRenderingContext2D, s: number, time: number) {
    panelFrame(g, "Agentic Core v2.4", s >= 1 ? "Deployed" : "Writing", s >= 1 ? OK : AMBER);
    const total = CODE.reduce((n, l) => n + l.length + 1, 0);
    let left = Math.floor(total * s);
    g.font = `500 38px ${MONO}`;
    const lh = 70, x0 = 112, y0 = 214;
    let caret: [number, number] | null = null;
    CODE.forEach((line, i) => {
      const y = y0 + i * lh;
      g.fillStyle = "rgba(28,43,40,.28)";
      g.fillText(String(i + 1), 56, y);
      if (left <= 0) return;
      const shown = line.slice(0, left);
      left -= line.length + 1;
      let x = x0;
      shown.split(/("[^"]*"?)/).forEach((part) => {
        if (!part) return;
        if (part.startsWith('"')) {
          g.fillStyle = OK; g.fillText(part, x, y); x += g.measureText(part).width;
          return;
        }
        part.split(KW).forEach((tok) => {
          if (!tok) return;
          g.fillStyle = /^(import|from|export|const)$/.test(tok) ? AMBER_INK : /^[{}()[\],;:.]+$/.test(tok) ? MUTED : INK;
          g.fillText(tok, x, y); x += g.measureText(tok).width;
        });
      });
      caret = [x + 2, y];
    });
    const cr = caret as [number, number] | null;
    if (cr && s < 1 && Math.floor(time * 2.2) % 2 === 0) {
      g.fillStyle = AMBER;
      g.fillRect(cr[0], cr[1] - 32, 5, 42);
    }
  }

  // P1 — run log (Autonomous Ops)
  const LOG: [string, "ok" | "warn", string][] = [
    ["09:41", "ok", "Fetched 214 invoices"],
    ["09:41", "ok", "Matched 209 to orders"],
    ["09:42", "warn", "5 need a person"],
    ["09:42", "ok", "Sent 5 to #finance"],
    ["09:47", "ok", "Finance approved 4 of 5"],
    ["09:47", "ok", "Run complete"],
  ];
  function drawLog(g: CanvasRenderingContext2D, s: number) {
    const n = Math.floor(s * (LOG.length + 0.999));
    panelFrame(g, "Autonomous Ops", n >= LOG.length ? "Complete" : "Running", n >= LOG.length ? OK : AMBER);
    LOG.slice(0, n).forEach(([t, kind, msg], i) => {
      const y = 220 + i * 100;
      g.font = `500 32px ${MONO}`;
      g.fillStyle = MUTED; g.fillText(t, 56, y);
      const cx = 220;
      g.fillStyle = kind === "ok" ? "rgba(31,157,117,.14)" : "rgba(21,83,75,.18)";
      g.beginPath(); g.arc(cx, y - 9, 18, 0, Math.PI * 2); g.fill();
      g.strokeStyle = kind === "ok" ? OK : AMBER; g.lineWidth = 4; g.lineCap = "round"; g.lineJoin = "round";
      g.beginPath();
      if (kind === "ok") { g.moveTo(cx - 8, y - 9); g.lineTo(cx - 2, y - 3); g.lineTo(cx + 9, y - 16); }
      else { g.moveTo(cx, y - 18); g.lineTo(cx, y - 7); g.moveTo(cx, y + 0.5); g.lineTo(cx, y + 1); }
      g.stroke();
      g.font = `560 40px ${SANS}`;
      g.fillStyle = INK; g.fillText(msg, 266, y);
    });
  }

  // P2 — agent graph (Multi-Agent Matrix)
  const NODES: [string, string, number, number][] = [
    ["Intake", "reads requests", 225, 330],
    ["Planner", "splits work", 600, 230],
    ["Builder", "writes code", 975, 330],
    ["Reviewer", "checks result", 600, 590],
  ];
  const EDGES = [[0, 1], [1, 2], [2, 3], [3, 1]] as const;
  function drawGraph(g: CanvasRenderingContext2D, s: number) {
    panelFrame(g, "Multi-Agent Matrix", s >= 1 ? "Shipped" : "Handing off", s >= 1 ? OK : AMBER);
    const step = Math.min(EDGES.length - 1, Math.floor(s * EDGES.length));
    const local = s >= 1 ? 1 : (s * EDGES.length) % 1;
    EDGES.forEach(([a, b], i) => {
      const [, , ax, ay] = NODES[a], [, , bx, by] = NODES[b];
      g.strokeStyle = i < step || s >= 1 ? "rgba(21,83,75,.75)" : i === step ? "rgba(21,83,75,.9)" : "rgba(28,43,40,.14)";
      g.lineWidth = i === step && s < 1 ? 5 : 3;
      g.setLineDash(i === 3 ? [10, 10] : []);
      g.beginPath();
      const mx = (ax + bx) / 2 + (i === 3 ? -120 : 0), my = (ay + by) / 2 + (i === 3 ? 0 : -40);
      g.moveTo(ax, ay); g.quadraticCurveTo(mx, my, bx, by); g.stroke();
      g.setLineDash([]);
      if (i === step && s < 1) {
        const t = local;
        const px = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
        const py = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
        g.fillStyle = AMBER; g.beginPath(); g.arc(px, py, 12, 0, Math.PI * 2); g.fill();
      }
    });
    NODES.forEach(([name, role, x, y], i) => {
      const active = s < 1 && (EDGES[step][0] === i || EDGES[step][1] === i);
      g.fillStyle = active ? "#e8f2f0" : "#ffffff";
      g.strokeStyle = active ? AMBER : "rgba(28,43,40,.16)";
      g.lineWidth = 3;
      g.beginPath(); g.roundRect(x - 140, y - 46, 280, 92, 46); g.fill(); g.stroke();
      g.fillStyle = INK; g.font = `660 40px ${SANS}`; g.textAlign = "center";
      g.fillText(name, x, y + 14);
      g.font = `500 28px ${MONO}`; g.fillStyle = MUTED;
      g.fillText(role, x, y + 88);
      g.textAlign = "left";
    });
  }

  // P3 — connections (Systems Integration)
  const SYS = ["CRM", "ERP", "Data warehouse", "Team chat"];
  function drawSys(g: CanvasRenderingContext2D, s: number) {
    const done = s >= 0.999;
    panelFrame(g, "Systems Integration", done ? "All connected" : "Connecting", done ? OK : AMBER);
    SYS.forEach((name, i) => {
      const y = 230 + i * 140;
      const k = clamp(s * 1.6 - i * 0.2);
      g.font = `640 42px ${SANS}`; g.fillStyle = INK; g.fillText(name, 56, y);
      g.font = `500 28px ${MONO}`; g.fillStyle = MUTED;
      g.fillText(k >= 1 ? "read + write, scoped" : k > 0 ? "checking access" : "waiting", 56, y + 46);
      const bx = 600, bw = 360;
      g.fillStyle = "rgba(28,43,40,.08)";
      g.beginPath(); g.roundRect(bx, y - 22, bw, 14, 7); g.fill();
      g.fillStyle = k >= 1 ? OK : AMBER;
      if (k > 0) { g.beginPath(); g.roundRect(bx, y - 22, Math.max(14, bw * k), 14, 7); g.fill(); }
      g.font = `620 30px ${SANS}`; g.fillStyle = k >= 1 ? OK : MUTED;
      g.fillText(k >= 1 ? "Live" : `${Math.round(k * 100)}%`, bx + bw + 24, y - 4);
    });
  }

  type Drawer = (g: CanvasRenderingContext2D, s: number, time: number) => void;
  const drawers: Drawer[] = [drawCode, drawLog, drawGraph, drawSys];
  const panelBackGeo = track(new RoundedBoxGeometry(PW, PH, 0.05, 3, 0.022));
  const panelFaceGeo = track(new THREE.PlaneGeometry(PW - 0.02, PH - 0.02));
  const panels = drawers.map((draw) => {
    const grp = new THREE.Group();
    const back = new THREE.Mesh(panelBackGeo, M.panelGlass);
    const tx = makeTex(TEX_W, TEX_H);
    const face = new THREE.Mesh(panelFaceGeo, track(new THREE.MeshBasicMaterial({ map: tx.t, transparent: true, toneMapped: false })));
    face.position.z = 0.03;
    grp.add(back, face);
    grp.visible = false;
    scene.add(grp);
    grp.userData = { draw, tx, key: "" };
    return grp as THREE.Group & { userData: { draw: Drawer; tx: Tex; key: string } };
  });

  /* ───────── code chips ───────── */
  const CHIPS = ["plan()", "{ ok: true }", "retry(3)", "200 OK", "eval: pass", "PR #482"];
  const chipBackGeo = track(new RoundedBoxGeometry(0.56, 0.21, 0.04, 2, 0.02));
  const chipFaceGeo = track(new THREE.PlaneGeometry(0.55, 0.2));
  const chips = CHIPS.map((label, j) => {
    const tx = makeTex(512, 192);
    const g = tx.g;
    const redraw = () => {
      g.clearRect(0, 0, 512, 192);
      g.fillStyle = "rgba(255,255,255,.74)";
      g.beginPath(); g.roundRect(4, 4, 504, 184, 40); g.fill();
      g.font = `600 60px ${MONO}`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = INK; g.fillText(label, 256, 100);
      g.fillStyle = AMBER; g.fillRect(60, 40, 6, 112);
      tx.t.needsUpdate = true;
    };
    const grp = new THREE.Group();
    const back = new THREE.Mesh(chipBackGeo, M.panelGlass);
    const face = new THREE.Mesh(chipFaceGeo, track(new THREE.MeshBasicMaterial({ map: tx.t, transparent: true, toneMapped: false })));
    face.position.z = 0.022;
    grp.add(back, face);
    grp.visible = false;
    scene.add(grp);
    grp.userData = { redraw, corner: j % 4, drawn: false };
    return grp as THREE.Group & { userData: { redraw: () => void; corner: number; drawn: boolean } };
  });

  /* ───────── robots ───────── */
  function makeRobot() {
    const g = new THREE.Group();
    const body = new THREE.Group();
    const attach = new THREE.Group(); // things that stay with either robot version (packet, beam)
    g.add(body, attach);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.2, 10, 28), M.ceramic);
    torso.scale.set(1.05, 1, 0.84);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.022, 12, 48), M.graphite);
    band.rotation.x = Math.PI / 2; band.scale.set(1.05, 0.84, 1); band.position.y = -0.1;
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), M.glow);
    chest.position.set(0, 0.07, 0.16);
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.07, 32), M.graphite);
    emitter.position.y = -0.33;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.012, 8, 40), M.glow);
    ring.rotation.x = Math.PI / 2; ring.position.y = -0.37;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.09, 20), M.graphite);
    neck.position.y = 0.27;
    const head = new THREE.Group();
    head.position.y = 0.43;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.165, 48, 32), M.ceramic);
    skull.scale.set(1.12, 0.92, 1);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.168, 48, 24, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.45, 0.78), M.visor);
    visor.scale.set(1.13, 0.93, 1.02);
    const eyeGeo = new THREE.CapsuleGeometry(0.014, 0.034, 4, 12);
    const eyes = [-1, 1].map((s) => {
      const e = new THREE.Mesh(eyeGeo, M.glow);
      e.rotation.z = Math.PI / 2;
      e.position.set(s * 0.058, 0.0, 0.168);
      return e;
    });
    const ear = [-1, 1].map((s) => {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 24), M.graphite);
      e.rotation.z = Math.PI / 2; e.position.set(s * 0.185, 0, 0);
      return e;
    });
    head.add(skull, visor, ...eyes, ...ear);
    body.add(torso, band, chest, emitter, ring, neck, head);

    const shoulders: THREE.Group[] = [], elbows: THREE.Group[] = [];
    [-1, 1].forEach((s) => {
      const sh = new THREE.Group();
      sh.position.set(s * 0.245, 0.12, 0);
      const j = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), M.graphite);
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.12, 6, 16), M.ceramic);
      up.position.y = -0.1;
      const el = new THREE.Group();
      el.position.y = -0.2;
      const ej = new THREE.Mesh(new THREE.SphereGeometry(0.043, 16, 12), M.graphite);
      const fo = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.11, 6, 16), M.ceramic);
      fo.position.y = -0.09;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 12), M.graphite);
      hand.position.y = -0.18;
      el.add(ej, fo, hand);
      sh.add(j, up, el);
      body.add(sh);
      shoulders.push(sh); elbows.push(el);
    });
    g.userData = { body, head, shoulders, elbows, attach, glb: null } satisfies RobotData;
    g.visible = false;
    scene.add(g);
    return g as THREE.Group & { userData: RobotData };
  }
  const robots = [makeRobot(), makeRobot(), makeRobot()];
  // R1 carries a packet
  const carried = new THREE.Mesh(track(new RoundedBoxGeometry(0.14, 0.14, 0.14, 2, 0.025)), M.packet);
  carried.position.set(0, -0.02, 0.3);
  robots[1].userData.attach.add(carried);
  // R2 scan beam
  const beamMat = track(new THREE.MeshBasicMaterial({ color: "#95d0c7", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }));
  const beam = new THREE.Mesh(track(new THREE.ConeGeometry(0.34, 1.5, 40, 1, true)), beamMat);
  beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.43, 0.9);
  robots[2].userData.attach.add(beam);

  // Higgsfield GLB robots (optional): same placement, the pose is baked into each model
  const loader = new GLTFLoader();
  let disposed = false;
  robotUrls.forEach((url, k) => {
    if (!url) return;
    loader.load(
      url,
      (gltf) => {
        if (disposed) return;
        const obj = gltf.scene;
        const box = new THREE.Box3().setFromObject(obj);
        const size = box.getSize(new THREE.Vector3());
        const scale = 1.0 / Math.max(size.y, 1e-3); // procedural robot is ~1.0 tall
        obj.scale.setScalar(scale);
        const c = box.getCenter(new THREE.Vector3());
        obj.position.set(-c.x * scale, -0.4 - box.min.y * scale, -c.z * scale);
        obj.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) {
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => { if ("envMapIntensity" in m) (m as THREE.MeshStandardMaterial).envMapIntensity = 1.1; });
          }
        });
        const holder = new THREE.Group();
        holder.add(obj);
        const r = robots[k];
        r.add(holder);
        r.userData.glb = holder;
        r.userData.body.visible = false;
        void renderer.compileAsync(holder, camera, scene).catch(() => {}); // the model's shaders, before it is drawn
      },
      undefined,
      (err) => console.warn("robot GLB failed, keeping the built-in robot", url, err)
    );
  });

  /* ───────── packets ───────── */
  const packetGeo = track(new RoundedBoxGeometry(0.085, 0.085, 0.085, 2, 0.016));
  const packets = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(packetGeo, M.packet);
    m.visible = false;
    scene.add(m);
    return m;
  });

  /* ───────── layout: stations in camera-aligned frame ───────── */
  let aspect = 1;
  const AZ0 = 45 * DEG;
  const Rv = new THREE.Vector3(), Fv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function frameVec(sx: number, sy: number, sf: number, out = new THREE.Vector3()) {
    Rv.set(Math.cos(AZ0), 0, -Math.sin(AZ0));
    Fv.set(Math.sin(AZ0), 0, Math.cos(AZ0));
    return out.set(0, 0, 0).addScaledVector(Rv, sx).addScaledVector(UP, sy).addScaledVector(Fv, sf);
  }
  type Layout = {
    wide: boolean; panelScale: number; focus: THREE.Vector3; focusScale: number;
    panels: THREE.Vector3[]; panelYaw: number[]; robots: THREE.Vector3[]; chips: THREE.Vector3[];
    workHalfW: number; workHalfH: number; workCenterY: number; heroFracW: number; heroFracH: number; heroShift: number;
  };
  let layout!: Layout;
  function computeLayout() {
    const wide = aspect >= 1.05;
    const mid = aspect < 1.45;
    const k = wide ? (mid ? 0.84 : 1) : 1;
    const P: [number, number, number][] = wide
      ? [[-2.75 * k, 1.62, 0.9], [-2.6 * k, -0.28, 1.45], [2.75 * k, 1.62, 0.9], [2.6 * k, -0.28, 1.45]]
      : [[-1.2, 3.35, -0.6], [-1.25, -1.45, 1.1], [1.2, 3.35, -0.6], [1.25, -1.45, 1.1]];
    const Rb: [number, number, number][] = wide
      ? [[-1.35 * k, 0.75, 1.5], [1.45 * k, 0.6, 1.4], [0, 1.85, -0.5]]
      : [[-1.15, 0.7, 1.3], [1.2, 0.45, 1.3], [0, 1.25, -1.2]];
    const CH: [number, number, number][] = wide
      ? [[-1.15, 2.25, 0.2], [1.25, 2.15, 0.0], [-1.45, -0.05, 2.5], [1.0, 0.3, 2.7], [-1.0, 0.55, -1.6], [1.1, 0.65, -1.6]]
      : [[-1.3, 2.2, 0.4], [1.35, 2.35, 0.4], [-1.45, -0.55, 1.6], [1.45, -0.7, 1.6], [-0.4, 4.25, -0.4], [0.5, -2.35, 1.8]];
    layout = {
      wide,
      panelScale: wide ? (mid ? 1.22 : 1.42) : 0.62,
      focus: frameVec(0, 2.05, 2.9),
      focusScale: 1.85,
      panels: P.map((v) => frameVec(...v)),
      panelYaw: wide ? [14, 10, -14, -10] : [5, 4, -5, -4],
      robots: Rb.map((v) => frameVec(...v)),
      chips: CH.map((v) => frameVec(...v)),
      workHalfW: wide ? 2.75 * k + 1.25 : 1.9,
      workHalfH: wide ? 2.05 : 3.0,
      workCenterY: wide ? 0.45 : 0.4,
      heroFracW: wide ? (mid ? 0.37 : 0.33) : 0.66,
      heroFracH: 0.27,
      heroShift: wide ? 0.065 : 0.03,
    };
  }

  function fitDistance(halfW: number, halfH: number, fw: number, fh: number) {
    const tv = Math.tan((camera.fov * DEG) / 2);
    const th = tv * aspect;
    return Math.max(halfW / (fw * th), halfH / (fh * tv));
  }

  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 2));
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    computeLayout();
    // backdrop fills the view with margin (view offset shifts it a little)
    const bh = 2 * BD_DIST * Math.tan((camera.fov * DEG) / 2) * 1.4;
    backdrop.scale.set(bh * aspect, bh, 1);
    bdTex.repeat.set((bh * aspect) / 6, bh / 6);
    haze.scale.set(bh * 0.9, bh * 0.9, 1);
  }
  resize();

  /* ───────── per-frame state ───────── */
  const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tiltQ = new THREE.Quaternion();
  const camTarget = new THREE.Vector3();
  const nodeWorld = new THREE.Vector3();
  const qFace = new THREE.Quaternion();
  const tmpColor = new THREE.Color();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ndc = new THREE.Vector2();
  let glowAmt = 0;

  function bez(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, t: number, out: THREE.Vector3) {
    const u = 1 - t;
    return out.set(0, 0, 0).addScaledVector(a, u * u).addScaledVector(b, 2 * u * t).addScaledVector(c, t * t);
  }

  function setArm(r: (typeof robots)[number], side: number, sx: number, sz: number, ex: number) {
    r.userData.shoulders[side].rotation.set(sx, 0, sz);
    r.userData.elbows[side].rotation.set(ex, 0, 0);
  }

  let firstFrame = true;
  let lastTrayRect = { x: 0, y: 0, w: 0, h: 0 };
  const corner8 = Array.from({ length: 8 }, () => new THREE.Vector3());

  function render(ps: number, time: number, reduce: boolean) {
    /* chapter weights */
    const unlock = eio(seg(ps, ...T.unlock)) * (1 - eio(seg(ps, 0.74, 0.8)));
    const emerge = seg(ps, ...T.emerge) * (1 - seg(ps, ...T.retract));
    const work = seg(ps, ...T.work);
    const workOn = ps > T.work[0] && ps < T.retract[0] + 0.02 ? 1 : 0;
    const hand = seg(ps, ...T.hand);
    const fadeR = eio(seg(ps, 0.79, 0.9));

    /* camera */
    const toWork = eio(seg(ps, 0.12, 0.36)) * (1 - eio(seg(ps, 0.7, 0.8)));
    const az = AZ0 + 10 * DEG * eio(seg(ps, 0.4, 0.68)) * (1 - eio(seg(ps, 0.68, 0.8)));
    const el = lerp(31 * DEG, 22 * DEG, toWork);
    const Rhero = fitDistance(2.3, 1.05, layout.heroFracW, layout.heroFracH);
    const Rwork = fitDistance(layout.workHalfW, layout.workHalfH, 0.93, 0.7);
    const dist = lerp(Rhero, Rwork, toWork);
    camTarget.set(0, lerp(0.22, layout.workCenterY, toWork), 0);
    camera.position.set(
      camTarget.x + dist * Math.cos(el) * Math.sin(az),
      camTarget.y + dist * Math.sin(el),
      camTarget.z + dist * Math.cos(el) * Math.cos(az)
    );
    camera.lookAt(camTarget);
    const shift = lerp(layout.heroShift, -0.075, toWork) * (1 - hand);
    const cw = canvas.width, ch = canvas.height;
    camera.setViewOffset(cw, ch, 0, -shift * ch, cw, ch);
    camera.updateMatrixWorld();

    /* backdrop parallax: the dot field drifts at a fraction of the scroll speed */
    bdTex.offset.set(0, ps * 2.2);
    haze.position.y = -ps * 14 + 2;
    hazeMat.opacity = 1 - fadeR * 0.6;

    /* tray: idle float + unlock; it steps back while agents work */
    const bob = reduce ? 0 : Math.sin(time * 0.9) * 0.035 * (1 - hand);
    const trayS = lerp(1, layout.wide ? 0.8 : 0.72, toWork);
    const trayY = bob - 0.45 * toWork - 1.3 * fadeR;
    tray.position.y = trayY;
    tray.scale.setScalar(trayS);
    trayShadow.position.set(0, -1.15 - 0.45 * toWork, 0);
    trayShadow.scale.setScalar(S * 1.9 * trayS * (1 + 0.12 * unlock));
    shadowMat.opacity = 0.26 * (1 - fadeR) * (1 - 0.25 * unlock);
    corners.forEach((c, i) => {
      const b = c.userData.base;
      c.position.set(b.x * (1 + 0.16 * unlock), b.y + 0.24 * unlock, b.z * (1 + 0.16 * unlock));
      c.userData.light.intensity = (0.4 + 0.7 * unlock + 0.12 * Math.sin(time * 2 + i)) * (1 - fadeR);
    });
    hub.position.y = 0.34 * unlock;
    node.position.y = 0.26 + 0.42 * unlock + 0.12 * Math.sin(time * 1.4) * unlock;
    node.rotation.y = unlock * Math.PI * 0.25 + time * 0.3 * unlock;
    nodeLight.intensity = (0.6 + 1.2 * unlock + 0.8 * emerge) * (1 - fadeR);
    M.core.emissiveIntensity = 1.7 + 0.9 * unlock;
    (rCore as THREE.MeshStandardMaterial).emissiveIntensity = M.core.emissiveIntensity;
    remnantMats.forEach((m) => { m.opacity = 1 - fadeR; m.transparent = fadeR > 0.001; });
    // hide the tray's meshes, not the tray: hidden lights change the light count, and every lit shader recompiles
    const trayOn = fadeR < 0.999;
    if (trayMeshes[0].visible !== trayOn) trayMeshes.forEach((o) => (o.visible = trayOn));
    node.getWorldPosition(nodeWorld);

    /* cursor glow over the tray (hero only) */
    const heroW = 1 - seg(ps, 0.0, 0.1);
    let target = 0;
    if (pointer.active && heroW > 0) {
      ndc.set(pointer.x, pointer.y);
      ray.setFromCamera(ndc, camera);
      plane.constant = -(trayY + HC + 0.25);
      const hit = ray.ray.intersectPlane(plane, tmpV);
      if (hit) {
        const r = Math.hypot(hit.x, hit.z);
        const lim = S * 0.62;
        if (r > lim) hit.multiplyScalar(lim / r);
        cursorLight.position.lerp(hit, reduce ? 1 : 0.18);
        target = clamp(1.4 - r / (S * 0.9)) * heroW;
      }
    }
    glowAmt = lerp(glowAmt, target, reduce ? 1 : 0.08);
    cursorLight.intensity = 3.2 * glowAmt;
    glowSprite.position.copy(cursorLight.position);
    glowMat.opacity = 0.7 * glowAmt;
    glowSprite.visible = glowAmt > 0.005;

    /* slabs: tray pose ↔ deck card pose */
    const cardEls = cards();
    const land: string[] = [];
    slabs.forEach((m, i) => {
      const d = m.userData;
      tmpV.copy(d.base).addScaledVector(d.normal, 0.34 * unlock).multiplyScalar(trayS);
      tmpV.y = (HS / 2 + 0.1 * unlock) * trayS + trayY + 1.3 * fadeR;
      const trayScale = tmpV2.set(L * trayS, HS * trayS, W * trayS);
      let pos = tmpV;
      let q: THREE.Quaternion = d.q;
      let sx = trayScale.x, sy = trayScale.y, sz = trayScale.z;
      const hi = eio(seg(hand, i * 0.06, 0.76 + i * 0.06));
      const card = cardEls[i];
      if (hi > 0 && card) {
        const r = card.getBoundingClientRect();
        // offset size: the deck cards are rotated, so their bounding box is bigger than the card
        const cw2 = card.offsetWidth || r.width, ch2 = card.offsetHeight || r.height;
        const D = dist * 0.92;
        const tv = Math.tan((camera.fov * DEG) / 2);
        const vh = canvas.clientHeight, vw = canvas.clientWidth;
        const wpp = (2 * D * tv) / vh;
        const nx = ((r.left + r.width / 2) / vw) * 2 - 1;
        const ny = -(((r.top + r.height / 2) / vh) * 2 - 1);
        const cpos = new THREE.Vector3(0, 0, -D).applyMatrix4(camera.matrixWorld);
        const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
        cpos.addScaledVector(right, nx * D * tv * aspect).addScaledVector(up, ny * D * tv);
        const lift = Math.sin(hi * Math.PI) * 1.2;
        pos = tmpV.clone().lerp(cpos, hi).addScaledVector(up, lift);
        tmpQ.copy(d.q).slerp(camera.quaternion, hi);
        // pointer tilt of the landed card (degrees in data attributes, set by the card)
        const tx = Number(card.dataset.tiltX || 0) * DEG * hi, ty = Number(card.dataset.tiltY || 0) * DEG * hi;
        if (tx || ty) {
          tiltQ.setFromAxisAngle(right, tx);
          tmpQ.premultiply(tiltQ);
          tiltQ.setFromAxisAngle(up, ty);
          tmpQ.premultiply(tiltQ);
        }
        // in-plane rotation of a fanned card (CSS degrees, clockwise)
        const roll = Number(card.dataset.roll || 0) * DEG * hi;
        if (roll) {
          const fwd = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
          tiltQ.setFromAxisAngle(fwd, -roll);
          tmpQ.premultiply(tiltQ);
        }
        q = tmpQ;
        sx = lerp(trayScale.x, cw2 * wpp, hi);
        sy = lerp(trayScale.y, ch2 * wpp, hi);
        sz = lerp(trayScale.z, 0.16, hi);
      }
      // as it lands, thick glass becomes a thin frosted pane that text can sit on
      const mat = m.material;
      mat.thickness = lerp(1.2, 0.18, hi);
      mat.roughness = lerp(0.045, 0.3, hi);
      mat.attenuationDistance = lerp(8, 40, hi);
      mat.dispersion = lerp(0.18, 0.001, hi); // never 0: crossing zero swaps the shader (a compile mid-scroll)
      mat.color.set("#ffffff").lerp(tmpColor.set("#f7fbff"), hi);
      land[i] = seg(hi, 0.72, 1).toFixed(3);
      m.position.copy(pos);
      m.quaternion.copy(q);
      m.scale.set(sx, sy, sz);
    });
    // written after all the card reads above, so the reads cost one style recalc per frame, not one per card
    land.forEach((v, i) => cardEls[i]?.style.setProperty("--land", v));

    /* panels: grow out of their slab, then fly to stations */
    panels.forEach((pn, i) => {
      const t = seg(emerge, 0.04 + i * 0.07, 0.62 + i * 0.07);
      pn.visible = t > 0.001;
      if (!pn.visible) return;
      const rise = eout(seg(t, 0, 0.42));
      const fly = eio(seg(t, 0.32, 1));
      const slab = slabs[i];
      tmpV.copy(slab.position);
      const top = slab.position.y + (HS * trayS) / 2;
      tmpV.y = top + (rise * PH) / 2 - 0.02;
      const station = layout.panels[i];
      const sc = layout.panelScale;
      pn.position.copy(tmpV).lerp(station, fly);
      pn.position.y += Math.sin(fly * Math.PI) * 0.35;
      if (!reduce) pn.position.y += Math.sin(time * 0.8 + i * 1.7) * 0.025 * fly;
      qFace.setFromAxisAngle(yAxis, AZ0 + layout.panelYaw[i] * DEG);
      pn.quaternion.copy(slab.userData.q).slerp(qFace, fly);
      let s1 = lerp(0.92, sc, fly);
      if (!layout.wide) {
        // narrow screens: panels take turns coming forward so each one is readable
        const w0 = i / 4, w1 = (i + 1) / 4;
        const f = eio(seg(work, w0 - 0.04, w0 + 0.05)) * (1 - eio(seg(work, w1 - 0.05, w1 + 0.04)));
        const fLast = eio(seg(work, w0 - 0.04, w0 + 0.05)) * (1 - seg(ps, T.work[1], T.work[1] + 0.03));
        const ff = i === 3 ? fLast : f;
        pn.position.lerp(layout.focus, ff);
        qFace.setFromAxisAngle(yAxis, AZ0);
        pn.quaternion.slerp(qFace, ff);
        s1 = lerp(s1, layout.focusScale, ff);
        pn.renderOrder = ff > 0.01 ? 2 : 0;
      }
      pn.scale.set(s1, Math.max(0.02, rise) * s1, 1);
      const s = [seg(work, 0.02, 0.7), seg(work, 0.1, 0.92), seg(work, 0.05, 0.95), seg(work, 0.15, 1)][i];
      const caretPhase = i === 0 ? Math.floor(time * 2.2) % 2 : 0;
      const keyStr = `${Math.round(s * 400)}|${caretPhase}`;
      if (pn.userData.key !== keyStr || firstFrame) {
        pn.userData.key = keyStr;
        pn.userData.draw(pn.userData.tx.g, s, time);
        pn.userData.tx.t.needsUpdate = true;
      }
    });

    /* robots: rise out of the hub node, go to stations, work */
    robots.forEach((r, k) => {
      const t = seg(emerge, 0.12 + k * 0.11, 0.6 + k * 0.11);
      r.visible = t > 0.001;
      if (!r.visible) return;
      const grow = eout(seg(t, 0, 0.45));
      const go = eio(seg(t, 0.25, 1));
      const st = layout.robots[k].clone();
      if (k === 1) {
        // carrier: shuttles between its station and the hub during work
        const tri = workOn ? Math.abs(((work * 2.0) % 2) - 1) : 0;
        const hubTop = nodeWorld.clone().add(new THREE.Vector3(0, 0.75, 0));
        st.lerp(hubTop, eio(1 - tri) * 0.85 * (work > 0 && work < 1 ? 1 : 0));
      }
      const ctrl = nodeWorld.clone().add(new THREE.Vector3(0, 1.4, 0));
      bez(nodeWorld, ctrl, st, go, r.position);
      if (!reduce) r.position.y += Math.sin(time * 1.7 + k * 2) * 0.03 * go;
      r.scale.setScalar(lerp(0.06, 1, grow));
      const look = k === 0 ? panels[0].position : k === 1 ? (workOn ? panels[2].position : camera.position) : nodeWorld;
      tmpV.copy(look);
      if (k !== 2) tmpV.y = r.position.y;
      const yaw = Math.atan2(tmpV.x - r.position.x, tmpV.z - r.position.z);
      const faceCam = Math.atan2(camera.position.x - r.position.x, camera.position.z - r.position.z);
      r.rotation.y = lerp(faceCam, yaw, go);
      const ud = r.userData;
      if (k === 0) {
        const typing = workOn && !reduce ? 1 : 0;
        setArm(r, 0, lerp(-0.15, -1.15, go), 0.12, lerp(-0.2, -0.55 + Math.sin(time * 13) * 0.14 * typing, go));
        setArm(r, 1, lerp(-0.15, -1.1, go), -0.12, lerp(-0.2, -0.55 + Math.sin(time * 13 + 1.7) * 0.14 * typing, go));
        ud.head.rotation.set(lerp(0, 0.12, go), Math.sin(time * 0.7) * 0.08 * go, 0);
        if (ud.glb) ud.glb.rotation.set(Math.sin(time * 6.5) * 0.012 * typing, Math.sin(time * 0.7) * 0.05 * go, 0);
      } else if (k === 1) {
        setArm(r, 0, lerp(-0.15, -0.95, go), 0.28, lerp(-0.2, -0.95, go));
        setArm(r, 1, lerp(-0.15, -0.95, go), -0.28, lerp(-0.2, -0.95, go));
        ud.head.rotation.set(0.08, 0, 0);
        carried.visible = go > 0.6;
      } else {
        setArm(r, 0, lerp(-0.15, -1.9, go), 0.18, lerp(-0.2, -0.3, go));
        setArm(r, 1, -0.15, -0.12, -0.25);
        const sweep = Math.sin(time * 0.9) * 0.45 * go * workOn;
        ud.head.rotation.set(lerp(0, 0.55, go), sweep, 0);
        if (ud.glb) ud.glb.rotation.set(0, sweep * 0.6, 0);
        ud.attach.rotation.set(0, sweep, 0);
        beam.rotation.x = -Math.PI / 2 + lerp(0, 0.55, go);
        beam.visible = go > 0.8 && workOn === 1;
      }
    });

    /* code chips: fly out of the corner cores */
    chips.forEach((cp, j) => {
      const t = seg(emerge, 0.3 + j * 0.05, 0.85 + j * 0.02);
      cp.visible = t > 0.001;
      if (!cp.visible) return;
      if (!cp.userData.drawn) { cp.userData.redraw(); cp.userData.drawn = true; }
      const c = corners[cp.userData.corner];
      c.getWorldPosition(tmpV);
      tmpV.y += 0.2;
      const st = layout.chips[j];
      const ctrl = tmpV.clone().lerp(st, 0.5).add(new THREE.Vector3(0, 1.0, 0));
      bez(tmpV, ctrl, st, eio(t), cp.position);
      if (!reduce) {
        cp.position.x += Math.sin(time * 0.6 + j * 1.3) * 0.08 * t;
        cp.position.y += Math.cos(time * 0.5 + j) * 0.06 * t;
      }
      cp.scale.setScalar(lerp(0.05, 1, eout(seg(t, 0, 0.5))));
      cp.quaternion.setFromAxisAngle(yAxis, AZ0 + (j % 2 ? -8 : 8) * DEG);
    });

    /* packets: data moving between hub and panels while agents work */
    const routes = [[-1, 0], [0, -1], [-1, 2], [2, 3], [3, -1], [1, -1]];
    packets.forEach((pk, j) => {
      const vis = workOn === 1 && emerge > 0.98;
      pk.visible = vis;
      if (!vis) return;
      const tt = ((reduce ? work * 3 : time * 0.32) + j / packets.length) % 1;
      const [a, b] = routes[j];
      const pa = a < 0 ? nodeWorld : panels[a].position;
      const pb = b < 0 ? nodeWorld : panels[b].position;
      const ctrl = tmpV.copy(pa).lerp(pb, 0.5);
      ctrl.y += 0.9;
      bez(pa, ctrl, pb, tt, pk.position);
      pk.rotation.set(time * 1.3 + j, time + j, 0);
      pk.scale.setScalar(Math.sin(tt * Math.PI) * 1.1 + 0.05);
    });

    renderer.render(scene, camera);

    // screen rect of the closed tray footprint (for aligning the hero photo / video)
    if (ps < 0.25) {
      const half = (S / 2) * trayS;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const vw = canvas.clientWidth, vh = canvas.clientHeight;
      corner8.forEach((v, i) => {
        v.set(i & 1 ? half : -half, trayY + (i & 2 ? HC * trayS : 0), i & 4 ? half : -half).project(camera);
        const x = ((v.x + 1) / 2) * vw, y = ((1 - v.y) / 2) * vh;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      });
      lastTrayRect = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    firstFrame = false;
  }

  // What the first frame would otherwise do synchronously (seconds on an integrated GPU), done first in the background:
  // the environment map (its filter shaders compiled ahead), every scene shader (KHR_parallel_shader_compile via
  // compileAsync, for the canvas and for a render target: the glass refraction pass draws every opaque object into one,
  // and compileAsync alone misses those variants), then the texture uploads and each program's first use, one per task.
  const rt = track(new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }));
  const compile = (obj: THREE.Object3D, cam: THREE.Camera, intoTarget: boolean) => {
    const prev = renderer.getRenderTarget();
    if (intoTarget) renderer.setRenderTarget(rt); // three picks shader variants by the current target
    const done = renderer.compileAsync(obj, cam);
    renderer.setRenderTarget(prev);
    return done;
  };
  async function warmUp() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    await compile(room, new THREE.PerspectiveCamera(90, 1, 0.1, 100), true);
    // the filter materials are created on first use, so a dry run (drawing nothing) collects them to compile ahead.
    // shortcut: relies on PMREMGenerator internals (three r187); if they change, they just compile synchronously below
    const gen = pmrem as unknown as { _renderCube?: unknown; _boxMesh?: THREE.Mesh; _cubeCamera?: THREE.Object3D };
    const cubeFace = gen._cubeCamera?.children[0] as THREE.Camera | undefined;
    if (typeof gen._renderCube === "function" && gen._boxMesh && cubeFace) {
      const mats = new Set<THREE.Material>();
      gen._renderCube = (_target: unknown, _lod: unknown, m: THREE.Material) => void mats.add(m);
      pmrem.fromScene(room, 0.035).dispose();
      delete gen._renderCube; // back to the prototype method
      for (const m of mats) {
        gen._boxMesh.material = m;
        await compile(gen._boxMesh, cubeFace, true);
        if (disposed) return;
      }
    }
    if (disposed) return;
    scene.environment = track(pmrem.fromScene(room, 0.035)).texture;
    pmrem.dispose();
    room.dispose();
    await compile(scene, camera, false);
    if (!disposed) await compile(scene, camera, true);
    // the tray's materials turn transparent while it fades out in the hand-off: a shader variant of their own
    remnantMats.forEach((m) => (m.transparent = true));
    if (!disposed) await compile(scene, camera, false);
    remnantMats.forEach((m) => (m.transparent = false));
    // upload the textures now, one per task, instead of all in the first frame drawn
    const nextTask = () => new Promise((r) => setTimeout(r, 16));
    for (const d of disposables) {
      if (disposed) return;
      if (!(d as THREE.Texture).isTexture) continue;
      renderer.initTexture(d as THREE.Texture);
      await nextTask();
    }
    // a program's first use reads back its uniforms and attributes: synchronous GPU calls that queue behind any other
    // work in the GPU process (the spiral compiling, video). Do it now, one per task, not in the first frame drawn.
    for (const prog of renderer.info.programs ?? []) {
      if (disposed) return;
      prog.getUniforms();
      prog.getAttributes();
      await nextTask();
    }
  }
  const ready = warmUp().catch((err) => {
    console.warn("3D warm-up failed; shaders will compile on first draw", err);
    if (!scene.environment && !disposed) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = track(pmrem.fromScene(new RoomEnvironment(), 0.035)).texture;
      pmrem.dispose();
    }
  });

  return {
    ready,
    render,
    resize,
    trayRect: () => lastTrayRect,
    refreshText() {
      panels.forEach((p) => (p.userData.key = ""));
      chips.forEach((c) => (c.userData.drawn = false));
    },
    dispose() {
      disposed = true;
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) mesh.geometry.dispose();
      });
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
