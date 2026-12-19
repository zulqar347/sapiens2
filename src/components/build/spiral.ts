import * as THREE from "three";
import { STEPS, PHASES } from "@/lib/how";
import { drawCardArt, ART_W, ART_H } from "./cardArt";

/**
 * The "What we build" spiral: 12 bent photo cards on a helix around a dotted globe, travelled by scroll. The canvas is
 * transparent: the ice background and the giant "What we build" lettering are DOM layers behind it.
 * Cards are never faded out at the front: they keep travelling along the helix past the camera and leave the screen,
 * and only wrap round to the far end (deep in the haze) once they are out of view.
 * Depth comes from layers that move at different speeds: a dot grid and pastel haze (slowest), drifting dust,
 * the globe and its orbit rings, then the cards (fastest). Scroll, pointer and the section's slide-in all feed them.
 * Pure Three.js; the React component feeds it scroll progress, pointer, the slide-in and the open card, and reads hover back.
 */

export type SpiralInput = {
  progress: number; // 0..N-1 target position from the page scroll
  pointer: { x: number; y: number; on: boolean };
  openIdx: number; // card in the detail view, -1 for none
  slot: DOMRect | null; // where the open card should sit (CSS px)
  pin: DOMRect; // the pinned stage
  reduce: boolean;
  dragging: boolean;
  enter: number; // 0 while the section is still sliding up over the previous one, 1 once it is pinned
};

export type SpiralApi = {
  frame: (inp: SpiralInput, now: number) => { front: number; hovered: number; disp: number };
  resize: () => void;
  /** Redraws the card art: every card, or only the cards showing photo `src`. */
  redrawArt: (src?: string) => void;
  pick: (nx: number, ny: number) => number;
  open: (idx: number, prev: number) => void;
  close: (idx: number) => void;
  dispose: () => void;
};

const CARD_W = 2.5, CARD_H = 1.5625, SEG = 40;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eio = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eout4 = (t: number) => 1 - Math.pow(1 - t, 4);
/** How far past the front (in cards) a card travels before it wraps to the far end; by then it is off screen. */
const EXIT = 3.2;

const bgVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`;
const bgFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes, uCore, uLook;
uniform float uDisp, uIntro, uEnter, uTime, uOpen;
float blob(vec2 q, vec2 c, float k){ vec2 d = q-c; return exp(-dot(d,d)*k); }
vec4 over(vec4 acc, vec3 col, float a){ return vec4(col*a + acc.rgb*(1.-a), a + acc.a*(1.-a)); }
void main(){
  float asp = uRes.x/max(uRes.y,1.);
  vec2 q = (vUv-.5)*vec2(asp,1.);
  // slowest layer: ice-blue haze drifting with scroll, pointer and the slide-in (a whisper of neon at the bottom)
  vec2 hz = q + vec2(uLook.x*.025, uDisp*.022 - (1.-uEnter)*.12 + uLook.y*.02);
  float t = uTime*.05;
  float ice = blob(hz, vec2(-.42*asp + .06*sin(t), .22), 3.2) + blob(hz, vec2(.5*asp, -.38 + .05*cos(t*1.3)), 2.6)*.7;
  float neon = blob(hz, vec2(.18*asp + .05*cos(t*.8), -.58), 6.);
  vec2 cq = (vUv*uRes - uCore)/max(uRes.y,1.);
  float halo = exp(-dot(cq,cq)*6.);
  vec4 acc = vec4(0.);
  acc = over(acc, vec3(.78,.86,.97), clamp(ice*.45,0.,1.)*uIntro);
  acc = over(acc, vec3(.93,1.,.55), clamp(neon*.22,0.,1.)*uIntro);
  acc = over(acc, vec3(1.), halo*.7*uIntro);
  // next layer: a fine navy dot grid, scrolled a little faster than the haze
  float sp = uRes.y/30.;
  vec2 g = vUv*uRes + vec2(uLook.x*sp*.6, (uDisp*.32 - (1.-uEnter)*1.4 + uLook.y*.3)*sp);
  vec2 cell = fract(g/sp)-.5;
  float dotm = 1.-smoothstep(.045,.075,length(cell));
  float fade = smoothstep(1.05,.25,length(q*vec2(.8,1.)));
  acc = over(acc, vec3(.04,.12,.27), dotm*.09*fade*uIntro);
  // the veil behind an open card
  acc = over(acc, vec3(.92,.95,.99), uOpen*.3);
  gl_FragColor = acc;
}`;

const cardVert = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`;
const cardFrag = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vN; varying vec3 vW;
uniform sampler2D uMap; uniform vec3 uColor, uStage, uCorePos; uniform float uAlpha, uFog, uHover, uGlint;
float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
void main(){
  vec2 cp = (vUv-.5)*vec2(2.5,1.5625);
  float d = sdRR(cp, vec2(1.25,.78125), .085);
  float fw = max(fwidth(d),.001)*1.2;
  float cov = 1.-smoothstep(-fw,fw,d);
  if (cov < .002) discard;
  vec3 col = gl_FrontFacing ? texture2D(uMap,vUv).rgb : uColor*.58;
  vec3 N = normalize(vN)*(gl_FrontFacing?1.:-1.);
  vec3 V = normalize(cameraPosition-vW), L = normalize(uCorePos-vW);
  float facing = clamp(dot(N,V),0.,1.), lam = clamp(dot(N,L),0.,1.);
  col *= .84+.16*facing;
  vec3 lit = vec3(.96,.96,1.);
  float edge = smoothstep(-.05,0.,d), fres = pow(1.-facing,3.);
  col += lit*(edge*.3+fres*.22)*(.35+lam);
  if (uGlint > -.4 && uGlint < 1.6) { float g = vUv.x*.85+vUv.y*.4-uGlint; col += lit*.2*exp(-60.*g*g); }
  col += uHover*.035;
  col = mix(col, uStage, clamp(uFog,0.,1.));
  gl_FragColor = vec4(col, cov*uAlpha);
}`;

const shadowFrag = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform float uAlpha;
float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
void main(){
  vec2 cp = (vUv-.5)*vec2(3.3,2.35);
  float d = sdRR(cp, vec2(1.18,.72), .2);
  float a = 1.-smoothstep(-.12,.42,d);
  gl_FragColor = vec4(.06,.07,.16, a*a*uAlpha);
}`;
const plainVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

// the dotted globe and its orbit rings: dots facing the camera are larger and darker, the far side fades out
const dotVert = /* glsl */ `
attribute float aSize;
uniform float uPx, uScale;
varying float vFront;
void main(){
  vec4 mv = modelViewMatrix*vec4(position,1.);
  vec4 c = modelViewMatrix*vec4(0.,0.,0.,1.);
  vFront = clamp((mv.z - c.z)/uScale*.5+.5, 0., 1.);
  gl_PointSize = aSize*uPx*(.55+.75*vFront)/max(.1,-mv.z);
  gl_Position = projectionMatrix*mv;
}`;
const dotFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor, uInk; uniform float uAlpha;
varying float vFront;
void main(){
  vec2 c = gl_PointCoord-.5; float r = length(c);
  float a = 1.-smoothstep(.36,.5,r);
  if (a < .01) discard;
  vec3 col = mix(uColor, uInk, vFront*.55);
  gl_FragColor = vec4(col, a*uAlpha*(.18+.82*vFront));
}`;
// drifting dust in front of and behind the spiral; it wraps vertically so scroll can move it forever
const dustVert = /* glsl */ `
attribute float aSize;
uniform float uPx, uShift, uSway;
varying float vA;
void main(){
  vec3 p = position;
  float depth = clamp((-p.z-4.)/26., 0., 1.);
  p.y = mod(p.y + uShift*(1.3-depth) + 7., 14.) - 7.;
  p.x += uSway*(1.-depth)*1.4;
  vec4 mv = modelViewMatrix*vec4(p,1.);
  vA = (1.-depth*.7)*smoothstep(7.,5.,abs(p.y));
  gl_PointSize = aSize*uPx/max(.1,-mv.z);
  gl_Position = projectionMatrix*mv;
}`;
const dustFrag = /* glsl */ `
precision highp float;
uniform vec3 uColor; uniform float uAlpha;
varying float vA;
void main(){
  float r = length(gl_PointCoord-.5);
  float a = 1.-smoothstep(.2,.5,r);
  if (a < .01) discard;
  gl_FragColor = vec4(uColor, a*vA*uAlpha);
}`;

export function createSpiral(canvas: HTMLCanvasElement, stage: HTMLElement): SpiralApi {
  const N = STEPS.length;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const STAGE = new THREE.Color("#f7faf9"); // the ice background behind the canvas (cards fog towards it)
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);

  const bgGeo = new THREE.BufferGeometry();
  bgGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const U = {
    uRes: { value: new THREE.Vector2(1, 1) }, uCore: { value: new THREE.Vector2() }, uDisp: { value: 0 }, uLook: { value: new THREE.Vector2() },
    uIntro: { value: 0 }, uEnter: { value: 1 }, uTime: { value: 0 }, uOpen: { value: 0 },
  };
  // drawn first over the cleared (transparent) canvas, already premultiplied, so no blending
  const bg = new THREE.Mesh(bgGeo, new THREE.ShaderMaterial({ uniforms: U, vertexShader: bgVert, fragmentShader: bgFrag, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  bg.frustumCulled = false;
  bg.renderOrder = -100;
  scene.add(bg);

  const INK = new THREE.Color("#1c2b28"), NAVY = new THREE.Color("#15534b"), NEON = new THREE.Color("#3ab394");
  // world size → pixels at unit depth, so gl_PointSize = size * uPx / depth matches the perspective
  const pxScale = () => (renderer.getPixelRatio() * vh) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

  /* globe: dots on a Fibonacci sphere, plus three dotted orbit rings at different tilts and speeds */
  const globe = new THREE.Group();
  scene.add(globe);
  const GLOBE_R = 1.3;
  function dotsMat() {
    return new THREE.ShaderMaterial({
      uniforms: { uPx: { value: 1 }, uScale: { value: GLOBE_R }, uColor: { value: NAVY.clone() }, uInk: { value: INK.clone() }, uAlpha: { value: 0 } },
      vertexShader: dotVert, fragmentShader: dotFrag, transparent: true, depthWrite: false,
    });
  }
  function pointsGeo(pts: number[], size: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(new Array(pts.length / 3).fill(size), 1));
    return g;
  }
  const sphere: number[] = [];
  const NS = 720, GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < NS; i++) {
    const y = 1 - (i / (NS - 1)) * 2, rr = Math.sqrt(1 - y * y), th = GA * i;
    sphere.push(Math.cos(th) * rr * GLOBE_R, y * GLOBE_R, Math.sin(th) * rr * GLOBE_R);
  }
  const sphereMat = dotsMat();
  const sphereDots = new THREE.Points(pointsGeo(sphere, 0.044), sphereMat);
  globe.add(sphereDots);
  const rings = [
    { r: 1.95, n: 150, tilt: [1.15, 0.25], speed: 0.16, size: 0.045 },
    { r: 2.4, n: 120, tilt: [1.4, -0.5], speed: -0.1, size: 0.038 },
    { r: 1.65, n: 90, tilt: [0.35, 0.9], speed: 0.24, size: 0.04 },
  ].map((o) => {
    const pts: number[] = [];
    for (let i = 0; i < o.n; i++) { const a = (i / o.n) * Math.PI * 2; pts.push(Math.cos(a) * o.r, 0, Math.sin(a) * o.r); }
    const holder = new THREE.Group();
    holder.rotation.set(o.tilt[0], 0, o.tilt[1]);
    const mat = dotsMat();
    mat.uniforms.uScale.value = o.r;
    const ptsObj = new THREE.Points(pointsGeo(pts, o.size), mat);
    holder.add(ptsObj);
    globe.add(holder);
    return { ...o, ptsObj, mat };
  });
  // a few "satellites" riding the first ring
  // the satellites are the one neon touch in the scene
  const satMat = dotsMat();
  satMat.uniforms.uScale.value = 1.95;
  satMat.uniforms.uColor.value.copy(NEON);
  satMat.uniforms.uInk.value.copy(NEON);
  const sats = new THREE.Points(pointsGeo([1.95, 0, 0, -1.95, 0, 0, 0, 0, 1.95], 0.16), satMat);
  rings[0].ptsObj.add(sats);

  /* dust */
  const dustPts: number[] = [], dustSize: number[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 340; i++) {
    dustPts.push((rnd() * 2 - 1) * 11, (rnd() * 2 - 1) * 7, -4 - rnd() * 26);
    dustSize.push(0.025 + rnd() * rnd() * 0.07);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.Float32BufferAttribute(dustPts, 3));
  dustGeo.setAttribute("aSize", new THREE.Float32BufferAttribute(dustSize, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 1 }, uShift: { value: 0 }, uSway: { value: 0 }, uColor: { value: new THREE.Color("#348179") }, uAlpha: { value: 0 } },
    vertexShader: dustVert, fragmentShader: dustFrag, transparent: true, depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = -50;
  scene.add(dust);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const shadowGeo = new THREE.PlaneGeometry(CARD_W * 1.32, CARD_H * 1.5);
  const cards = STEPS.map((b, idx) => {
    const art = document.createElement("canvas");
    art.width = ART_W;
    art.height = ART_H; // drawn below, one card per task
    const tex = new THREE.CanvasTexture(art);
    tex.colorSpace = THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex }, uColor: { value: new THREE.Color(PHASES[b.kind].colour) }, uStage: { value: STAGE.clone() },
        uCorePos: { value: new THREE.Vector3() }, uAlpha: { value: 1 }, uFog: { value: 0 }, uHover: { value: 0 }, uGlint: { value: -1 },
      },
      vertexShader: cardVert, fragmentShader: cardFrag, side: THREE.DoubleSide, transparent: true,
    });
    const geo = new THREE.PlaneGeometry(CARD_W, CARD_H, SEG, 1);
    const baseX = Float32Array.from({ length: geo.attributes.position.count }, (_, i) => geo.attributes.position.getX(i));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.index = idx;
    scene.add(mesh);
    const shMat = new THREE.ShaderMaterial({ uniforms: { uAlpha: { value: 0 } }, vertexShader: plainVert, fragmentShader: shadowFrag, transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(shadowGeo, shMat);
    shadow.position.set(0.06, -0.16, -0.22);
    shadow.raycast = () => {};
    mesh.add(shadow);
    return { b, art, tex, mat, geo, baseX, lastK: 0, mesh, shadow, shMat, hover: 0, glint: -1, wasHover: false, press: 0, op: 0, fStart: 0, fDur: 0, fFrom: 0, fTo: 0, roll: 1 };
  });

  function bend(c: (typeof cards)[number], k: number) {
    if (Math.abs(k - c.lastK) < 1e-4) return;
    c.lastK = k;
    const pos = c.geo.attributes.position, nor = c.geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      const x = c.baseX[i];
      if (Math.abs(k) < 1e-4) { pos.setX(i, x); pos.setZ(i, 0); nor.setXYZ(i, 0, 0, 1); continue; }
      const a = x * k;
      pos.setX(i, Math.sin(a) / k);
      pos.setZ(i, (1 - Math.cos(a)) / k);
      nor.setXYZ(i, -Math.sin(a), 0, Math.cos(a));
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }

  let vw = 1, vh = 1;
  function resize() {
    vw = Math.max(1, stage.clientWidth);
    vh = Math.max(1, stage.clientHeight);
    renderer.setSize(vw, vh, false);
    U.uRes.value.set(vw * renderer.getPixelRatio(), vh * renderer.getPixelRatio());
  }
  resize();

  // state
  let disp = -5.5, warp = 0, spin = 0, openAmt = 0, last = performance.now(), intro = 0, enter = 1, gSpin = 0;
  const look = new THREE.Vector2();
  const up = new THREE.Vector3(0, 1, 0), tN = new THREE.Vector3(), tU = new THREE.Vector3(), tR = new THREE.Vector3();
  const m4 = new THREE.Matrix4(), qS = new THREE.Quaternion(), qT = new THREE.Quaternion(), qTilt = new THREE.Quaternion(), qRoll = new THREE.Quaternion();
  const eul = new THREE.Euler(), zAxis = new THREE.Vector3(0, 0, 1), tV = new THREE.Vector3();
  const slotW = new THREE.Vector3(), spiralP = new THREE.Vector3(), coreW = new THREE.Vector3(), coreP = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  let started = false;

  function rig() {
    const aspect = vw / vh;
    return aspect < 0.85
      ? { ax: 0.65, ay: -0.75, r: 2.45, step: 0.82, dz: 1.4, z0: -6.4, tilt: 0.95, th0: 1.95, dir: -1, fov: 64 }
      : { ax: 1.6, ay: -0.45, r: 2.8, step: 0.8, dz: 1.35, z0: -5.4, tilt: 0.86, th0: 2.75, dir: -1, fov: 50 };
  }

  let hoverIdx = -1;

  function frame(inp: SpiralInput, now: number) {
    const dt = Math.min(0.05, Math.max(1e-4, (now - last) / 1000));
    last = now;
    const t = now / 1000;
    if (!started) { started = true; if (inp.reduce) disp = inp.progress; }
    const R = rig();
    const aspect = vw / vh;
    if (camera.fov !== R.fov || Math.abs(camera.aspect - aspect) > 1e-4) {
      camera.fov = R.fov; camera.aspect = aspect; camera.updateProjectionMatrix();
    }

    const prev = disp;
    disp += (inp.progress - disp) * (1 - Math.exp(-(inp.reduce ? 40 : 6) * dt));
    const vel = (disp - prev) / dt;
    warp += (Math.min(1.3, Math.abs(vel) * 0.32) - warp) * (1 - Math.exp(-5 * dt));
    intro += (1 - intro) * (1 - Math.exp(-(inp.reduce ? 40 : 1.6) * dt));
    openAmt += ((inp.openIdx >= 0 ? 1 : 0) - openAmt) * (1 - Math.exp(-5 * dt));
    if (!inp.reduce) spin += dt * 0.03 * (1 - openAmt * 0.7);
    if (!inp.reduce) gSpin += dt * 0.09 * (1 - openAmt * 0.6);
    enter += (inp.enter - enter) * (1 - Math.exp(-(inp.reduce ? 60 : 10) * dt));

    const px = inp.pointer.on ? inp.pointer.x : 0, py = inp.pointer.on ? inp.pointer.y : 0;
    look.x += (px - look.x) * (1 - Math.exp(-3 * dt));
    look.y += (py - look.y) * (1 - Math.exp(-3 * dt));
    camera.rotation.set(inp.reduce ? 0 : look.y * 0.035, inp.reduce ? 0 : -look.x * 0.05, 0, "YXZ");
    camera.updateMatrixWorld();

    const front = Math.round(clamp(disp, 0, N - 1));

    /* layers, slowest to fastest: haze + dot grid (shader), dust, globe, cards. Each takes its own share of the
       scroll (disp), the pointer (look) and the slide-in (1 - enter). */
    const lag = 1 - enter;
    coreW.set(R.ax + look.x * 0.35, R.ay - lag * 2.6 + look.y * 0.22 + disp * 0.025, R.z0 - 4.2);
    globe.position.copy(coreW);
    globe.rotation.set(0.32 + look.y * 0.12, gSpin + disp * 0.42 + look.x * 0.25, 0.14);
    const gs = (0.82 + 0.18 * intro) * (1 - openAmt * 0.12);
    globe.scale.setScalar(gs);
    rings.forEach((rg, i) => { rg.ptsObj.rotation.y = (inp.reduce ? 0 : t) * rg.speed + disp * (0.12 + i * 0.07); });
    const px1 = pxScale();
    const gA = intro * (1 - openAmt * 0.7);
    sphereMat.uniforms.uPx.value = px1; sphereMat.uniforms.uAlpha.value = gA;
    rings.forEach((rg) => { rg.mat.uniforms.uPx.value = px1; rg.mat.uniforms.uAlpha.value = gA * 0.7; });
    satMat.uniforms.uPx.value = px1; satMat.uniforms.uAlpha.value = gA;
    dustMat.uniforms.uPx.value = px1;
    dustMat.uniforms.uShift.value = disp * 0.55 + lag * 3.2 + (inp.reduce ? 0 : t * 0.05);
    dustMat.uniforms.uSway.value = look.x * 0.6;
    dustMat.uniforms.uAlpha.value = intro * 0.5 * (1 - openAmt * 0.5);
    coreP.copy(coreW).project(camera);
    const dpr = renderer.getPixelRatio();
    U.uCore.value.set((coreP.x * 0.5 + 0.5) * vw * dpr, (coreP.y * 0.5 + 0.5) * vh * dpr);
    U.uDisp.value = disp; U.uIntro.value = intro; U.uOpen.value = openAmt;
    U.uEnter.value = enter; U.uTime.value = inp.reduce ? 0 : t; U.uLook.value.copy(look);

    // target for the open card: the detail slot, at the depth where the card fills it
    const fovR = THREE.MathUtils.degToRad(R.fov);
    if (inp.slot) {
      const sw = Math.max(40, inp.slot.width), sh = Math.max(40, inp.slot.height);
      const F = Math.max(40, Math.min(sw, sh * 1.6));
      const D = (CARD_W * vh) / (2 * F * Math.tan(fovR / 2));
      const cx = inp.slot.left + inp.slot.width / 2 - inp.pin.left, cy = inp.slot.top + inp.slot.height / 2 - inp.pin.top;
      const hH = D * Math.tan(fovR / 2), hW = hH * aspect;
      slotW.set(((cx / vw) * 2 - 1) * hW, -((cy / vh) * 2 - 1) * hH, -D).applyMatrix4(camera.matrixWorld);
    }

    let hovered = -1;
    for (let j = 0; j < N; j++) {
      const c = cards[j];
      if (c.fDur > 0) {
        const ft = Math.min(1, (now - c.fStart) / c.fDur);
        const e = c.fTo > c.fFrom ? eio(ft) : eout4(ft);
        c.op = c.fFrom + (c.fTo - c.fFrom) * e;
        if (ft >= 1) { c.op = c.fTo; c.fDur = 0; }
      }
      const isH = j === hoverIdx && inp.openIdx < 0 && !inp.dragging;
      if (isH && !c.wasHover && !inp.reduce) c.glint = -0.4;
      c.wasHover = isH;
      if (c.glint >= -0.4 && c.glint < 1.6) c.glint += dt * 2.2;
      c.hover += ((isH ? 1 : 0) - c.hover) * (1 - Math.exp(-9 * dt));
      c.press *= Math.exp(-7 * dt);

      // position along the helix; cards past the front keep going and leave the screen, then wrap far behind
      let X = j - disp;
      if (X < -EXIT) X += N * Math.ceil((-EXIT - X) / N);
      const Uu = R.th0 + R.dir * X * R.step * (1 - warp * 0.06) + spin;
      const z = R.z0 - X * R.dz * (1 + warp * 0.2);
      const cu = Math.cos(Uu), su = Math.sin(Uu);
      const slide = c.hover * 0.36;
      spiralP.set(R.ax + R.r * cu - cu * slide, R.ay + R.r * su - su * slide - lag * (1.2 + X * 0.35), z + c.hover * 0.42);
      tN.set(-cu, -su, R.tilt * (1 + c.hover * 0.35)).normalize();
      tU.copy(up).addScaledVector(tN, -tN.y).normalize();
      tR.crossVectors(tU, tN).normalize();
      m4.makeBasis(tR, tU, tN);
      qS.setFromRotationMatrix(m4);
      // hovered card leans towards the pointer
      if (c.hover > 0.001 && !inp.reduce) {
        eul.set(-py * 0.16 * c.hover, px * 0.2 * c.hover, 0, "YXZ");
        qTilt.setFromEuler(eul);
        qS.multiply(qTilt);
      }

      const op = c.op;
      if (op > 0.001 && inp.slot) {
        c.mesh.position.lerpVectors(spiralP, slotW, op);
        tV.set(0, 0, 1).applyQuaternion(camera.quaternion);
        c.mesh.position.addScaledVector(tV, Math.sin(Math.PI * op) * 0.7);
        eul.set(py * 0.1, -px * 0.14, 0, "YXZ");
        qTilt.setFromEuler(eul);
        qT.copy(camera.quaternion).multiply(qTilt);
        c.mesh.quaternion.slerpQuaternions(qS, qT, op);
        qRoll.setFromAxisAngle(zAxis, Math.sin(Math.PI * op) * 0.22 * c.roll);
        c.mesh.quaternion.multiply(qRoll);
      } else {
        c.mesh.position.copy(spiralP);
        c.mesh.quaternion.copy(qS);
      }
      c.mesh.scale.setScalar((1 + c.hover * 0.06) * (1 - c.press * 0.07));
      bend(c, 0.42 * (1 + warp * 0.9) * (1 - c.hover * 0.35) * (1 - sstep(0.12, 0.85, op)));

      // only the far end fades (into the haze, where cards wrap); near the camera they are already off screen
      const farFade = 1 - sstep(N - EXIT - 2.4, N - EXIT - 0.3, X);
      const nearFade = 1 - sstep(-1.6, -0.6, z);
      const back = sstep(1.5, N - EXIT, X);
      const dim = 1 - openAmt * (1 - op) * 0.65;
      const alpha = Math.max(farFade * nearFade, op) * dim * clamp(intro * 1.4 - j * 0.02);
      const fog = Math.min(1, back * 0.55 * (1 - op) + openAmt * (1 - op) * 0.7);
      c.mesh.visible = alpha >= 0.002;
      if (op > 0.02) { c.mesh.renderOrder = 100; c.mat.depthTest = false; c.mat.depthWrite = false; }
      else { c.mesh.renderOrder = Math.round(z * 100); c.mat.depthTest = true; c.mat.depthWrite = alpha > 0.98; }
      c.shadow.renderOrder = c.mesh.renderOrder - 1;
      c.shMat.depthTest = c.mat.depthTest;
      c.shMat.uniforms.uAlpha.value = alpha * 0.34 * (1 - fog) * (1 + c.hover * 0.7 + op * 0.4);
      c.shadow.position.y = -0.16 - c.hover * 0.14;
      const u = c.mat.uniforms;
      u.uCorePos.value.copy(coreW); u.uAlpha.value = alpha; u.uFog.value = fog; u.uHover.value = c.hover + c.press * 0.6; u.uGlint.value = c.glint;
    }

    // hover pick (mouse only)
    if (inp.pointer.on && inp.openIdx < 0 && !inp.dragging) hovered = pick(px, py);
    hoverIdx = hovered;
    renderer.render(scene, camera);
    return { front, hovered, disp };
  }

  function pick(nx: number, ny: number) {
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const hits = ray.intersectObjects(cards.map((c) => c.mesh), false);
    const h = hits.find((x) => x.object.visible && cards[x.object.userData.index].mat.uniforms.uAlpha.value > 0.35);
    return h ? (h.object.userData.index as number) : -1;
  }

  function open(idx: number, prev: number) {
    const now = performance.now();
    if (prev >= 0 && prev !== idx) {
      const p = cards[prev];
      Object.assign(p, { fStart: now, fDur: 850, fFrom: p.op, fTo: 0 });
    }
    const c = cards[idx];
    // a quick press, then the card flies (with a little roll) into the detail slot
    Object.assign(c, { press: 1, glint: -0.4, fStart: now + 90, fDur: 950, fFrom: c.op, fTo: 1, roll: Math.random() < 0.5 ? -1 : 1 });
  }
  function close(idx: number) {
    if (idx < 0) return;
    const c = cards[idx];
    Object.assign(c, { fStart: performance.now(), fDur: 850, fFrom: c.op, fTo: 0 });
  }

  // uploaded right away (this runs in idle time, as photos arrive), not in the first frame drawn
  function redrawCard(c: (typeof cards)[number]) {
    drawCardArt(c.art, c.b);
    c.tex.needsUpdate = true;
    renderer.initTexture(c.tex);
  }
  function redrawArt(src?: string) {
    cards.forEach((c) => { if (!src || c.b.photo === src) redrawCard(c); });
  }

  let gone = false;
  function dispose() {
    gone = true;
    cards.forEach((c) => { c.geo.dispose(); c.mat.dispose(); c.tex.dispose(); c.shMat.dispose(); });
    shadowGeo.dispose();
    [sphereDots, sats, ...rings.map((r) => r.ptsObj)].forEach((p) => { p.geometry.dispose(); (p.material as THREE.Material).dispose(); });
    dustGeo.dispose(); dustMat.dispose();
    bgGeo.dispose();
    (bg.material as THREE.Material).dispose();
    renderer.dispose();
  }

  // compile the shaders now (idle, at setup), not on the first frame drawn mid-scroll; draw and upload the card art
  // one card per task (all eight at once was a 100 ms task)
  // (then each program's first use, which reads back its uniforms with synchronous GPU calls, also not in a frame drawn)
  void renderer.compileAsync(scene, camera).then(() => {
    (renderer.info.programs ?? []).forEach((prog, i) => setTimeout(() => { if (!gone) { prog.getUniforms(); prog.getAttributes(); } }, 16 * i));
  }, () => {});
  cards.forEach((c, i) => setTimeout(() => { if (!gone) redrawCard(c); }, 16 * i));
  return { frame, resize, redrawArt, pick, open, close, dispose };
}
