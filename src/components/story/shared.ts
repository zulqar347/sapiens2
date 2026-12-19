/* What the page shares with the 3D scene. No three.js here: importing this keeps three out of the first bundle
   (the scene and the How-we-work spiral load it later, once the page is idle). */

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* Timeline (story progress 0..1) — unchanged from the original */
export const T = {
  heroOut: [0.012, 0.075],
  unlock: [0.03, 0.17],
  emerge: [0.17, 0.38],
  work: [0.38, 0.68],
  retract: [0.68, 0.79],
  hand: [0.815, 0.965],
} as const;

export type Pointer = { x: number; y: number; active: boolean };

let ok: boolean | undefined;
/** Whether WebGL works here. Probed once; the probe's context is released right away (contexts are costly). */
export function webglOK() {
  if (ok === undefined) {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2") || c.getContext("webgl");
      ok = !!gl;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      ok = false;
    }
  }
  return ok;
}

/** Resolves once the story's 3D scene has compiled its shaders, or there is none. Other WebGL setup (the How-we-work
 *  spiral) waits for it: two contexts compiling at once queue behind each other in the GPU process, and both stall. */
let markReady = () => {};
export const sceneReady = new Promise<void>((r) => (markReady = r));
export const setSceneReady = () => markReady();
