"use client";

import { useEffect, useRef } from "react";
import { seg, clamp, lerp, T, webglOK, setSceneReady, type Pointer } from "./shared";
import type { SceneApi } from "./scene";
import { fallbackSvg } from "./fallbackSvg";
import { media, framePath } from "@/lib/media";
import { Magnetic } from "@/components/ui/Magnetic";
import { pageBox, scrollTop } from "@/lib/scroll";

/** Fraction of the story progress the hero section itself covers; the rest (hand-off) happens at the products section. */
const STORY_END = 0.8;
/** Story progress over which the hero film's journey plays, first frame to last (lines up with the three captions). */
const JOURNEY = [0.03, 0.78] as const;

const capWin = [
  [0.1, 0.15, 0.32, 0.37],
  [0.4, 0.45, 0.62, 0.67],
  [0.69, 0.73, 0.8, 0.83],
] as const;

const TITLE = "Sapiens.";

const visCache = new WeakMap<HTMLElement, string>();
function setVis(el: HTMLElement, o: number, dy = 0) {
  // skip unchanged values: these run every frame, and a style write followed by a layout read forces a restyle
  const key = `${o.toFixed(3)}|${dy.toFixed(1)}`;
  if (visCache.get(el) === key) return;
  visCache.set(el, key);
  el.style.opacity = o.toFixed(3);
  el.style.transform = dy ? `translate3d(0,${dy.toFixed(1)}px,0)` : "";
  el.style.visibility = o <= 0.001 ? "hidden" : "visible";
}

/** Global story progress: 0..0.8 while scrolling the hero story, held during the agent section,
 *  then 0.8..1 as the hand-off section rises and pins (the slabs fly into the deck there). */
function readProgress() {
  const story = document.getElementById("story");
  const handoff = document.getElementById("handoff");
  if (!story) return 0;
  const vh = innerHeight;
  const srTop = pageBox(story).top - scrollTop();
  // the last screen of the section is the agent card sliding over the pinned hero (StackFx), so it holds at 0.8
  const span = Math.max(1, pageBox(story).height - 2 * vh);
  let p = STORY_END * clamp(-srTop / span);
  if (handoff) {
    const top = pageBox(handoff).top - scrollTop();
    const lead = 1.08 * vh; // the hand-off starts as the section is just over a screen away
    const len = 1.98 * vh; // and ends half a screen into its pin
    if (top < lead) p = Math.max(p, STORY_END + (1 - STORY_END) * clamp((lead - top) / len));
  }
  return p;
}

export function Story() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loopRef = useRef<HTMLVideoElement>(null);
  const idleRef = useRef<HTMLVideoElement>(null);
  const framesRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const html = document.documentElement;
    const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
    const $$ = <E extends Element = HTMLElement>(s: string) => [...document.querySelectorAll<E & HTMLElement>(s)];
    const heroEls = $$("[data-hero]");
    const captions = $$("[data-caption]");
    const rail = document.querySelector<HTMLElement>(".rail");
    const railSteps = $$(".rail li");
    const header = document.querySelector<HTMLElement>(".site-header");
    const fallbackArt = document.querySelector<HTMLElement>(".fallback");
    const story = document.getElementById("story")!;
    const pointer: Pointer = { x: 0, y: 0, active: false };
    const getCards = () => $$(".deck-card");

    function updateOverlay(p: number) {
      const sb = pageBox(story), storyBottom = sb.top + sb.height - scrollTop(); // cached: no layout read per frame
      const h = seg(p, ...T.heroOut);
      heroEls.forEach((el) => setVis(el, 1 - h, -h * 36));
      captions.forEach((el, i) => {
        const [a, b, c, d] = capWin[i];
        const o = seg(p, a, b) * (1 - seg(p, c, d));
        setVis(el, o, (1 - o) * 18);
      });
      if (rail) {
        setVis(rail, seg(p, 0.06, 0.1) * (1 - seg(p, 0.8, 0.84)));
        const step = p < T.emerge[0] ? 0 : p < T.work[0] ? 1 : p < T.retract[0] ? 2 : 3;
        railSteps.forEach((li, i) => {
          li.classList.toggle("is-active", i === step);
          li.classList.toggle("is-done", i < step);
          if (i === step) li.setAttribute("aria-current", "step");
          else li.removeAttribute("aria-current");
        });
      }
      if (fallbackArt && html.classList.contains("no-webgl")) setVis(fallbackArt, 1 - seg(p, 0.76, 0.84));
      header?.classList.toggle("is-scrolled", p > 0.02 || storyBottom < innerHeight);
    }

    /* hero film: the ambient loop until the first scroll, then the journey frames scrubbed by scroll */
    const film = media.heroFilm;
    const loop = loopRef.current;
    const idle = idleRef.current;
    const cv = framesRef.current;
    const ctx = cv?.getContext("2d") ?? null;
    const frames: HTMLImageElement[] = [];
    const loaded: boolean[] = [];
    let anyLoaded = false, dirty = true, lastKey = -1;
    if (film) html.classList.add("hero-film-on");
    if (film && film.frames.count > film.journey) html.classList.add("hero-robot");
    // frames load after the page itself: a coarse pass first (every 6th) so scrubbing works early, then the gaps
    const loadFrames = () => {
      if (!film) return;
      const n = film.frames.count;
      const order = [...Array(n).keys()].sort((a, b) => Number(a % 6 !== 0) - Number(b % 6 !== 0) || a - b);
      let next = 0;
      const pump = () => {
        const i = order[next++];
        if (i === undefined) return;
        const im = new Image();
        im.decoding = "async";
        im.onload = () => { loaded[i] = anyLoaded = dirty = true; pump(); };
        im.onerror = pump;
        im.src = framePath(film.frames.pattern, i + 1);
        frames[i] = im;
      };
      for (let k = 0; k < 4; k++) pump(); // 4 at a time: leaves bandwidth for everything else
    };
    if (film) {
      if (document.readyState === "complete") loadFrames();
      else addEventListener("load", loadFrames, { once: true });
    }
    const sizeCanvas = () => {
      if (!cv) return;
      const r = Math.min(devicePixelRatio || 1, 1.5);
      cv.width = Math.round(innerWidth * r);
      cv.height = Math.round(innerHeight * r);
      dirty = true;
    };
    sizeCanvas();
    // frames around the one on screen, decoded ahead by createImageBitmap (off the main thread). Drawing an undecoded
    // <img> decodes it on the main thread mid-scroll, which made the film stutter. Only a window is kept: all 121
    // decoded would be ~450 MB.
    const bitmaps = new Map<number, ImageBitmap | "pending">();
    const warm = (i: number) => {
      for (const [k, b] of bitmaps) if (Math.abs(k - i) > 14) { if (b !== "pending") b.close(); bitmaps.delete(k); }
      for (let k = i - 4; k <= i + 10; k++) if (loaded[k] && !bitmaps.has(k)) {
        bitmaps.set(k, "pending");
        // from the file's bytes (already in the HTTP cache): from an <img>, Chrome decodes on the main thread
        fetch(frames[k].src).then((r) => r.blob()).then((b) => createImageBitmap(b)).then(
          (b) => { if (bitmaps.get(k) === "pending") { bitmaps.set(k, b); dirty = true; } else b.close(); },
          () => bitmaps.delete(k)
        );
      }
    };
    const pic = (i: number) => { const b = bitmaps.get(i); return b && b !== "pending" ? b : frames[i]; };
    // draw like object-fit: cover
    const cover = (im: HTMLImageElement | ImageBitmap) => {
      const iw = im instanceof ImageBitmap ? im.width : im.naturalWidth, ih = im instanceof ImageBitmap ? im.height : im.naturalHeight;
      const s = Math.max(cv!.width / iw, cv!.height / ih);
      const w = iw * s, h = ih * s;
      ctx!.drawImage(im, (cv!.width - w) / 2, (cv!.height - h) / 2, w, h);
    };
    function drawFrame(f: number) {
      if (!ctx || !anyLoaded) return;
      const key = Math.round(f * 50);
      if (key === lastKey && !dirty) return;
      lastKey = key;
      dirty = false;
      const i = Math.floor(f);
      let base = i;
      for (let d = 1; !loaded[base] && d < film!.frames.count; d++) base = loaded[i - d] ? i - d : loaded[i + d] ? i + d : base;
      if (!loaded[base]) return;
      warm(i);
      ctx.globalAlpha = 1;
      cover(pic(base));
      // blend into the next frame so the journey's frames scrub as smoothly as many more (not the walk-in: a moving robot would ghost)
      const frac = f - i;
      if (base === i && frac > 0.02 && loaded[i + 1] && i + 1 < film!.journey) {
        ctx.globalAlpha = frac;
        cover(pic(i + 1));
        ctx.globalAlpha = 1;
      }
    }
    function updateFilm(p: number, on: boolean, cut: number, enter: number) {
      const box = loop?.parentElement;
      if (!film || !box || !loop) return;
      box.style.visibility = on ? "visible" : "hidden";
      // the film stays behind the agent section and leaves with it: below its bottom edge the 3D hand-off shows
      box.style.clipPath = cut > 0 ? `inset(0 0 ${cut.toFixed(0)}px 0)` : "";
      // the loop holds until the first scroll (or until frames exist), then hands over to the journey
      const lo = anyLoaded ? 1 - seg(p, 0.004, 0.035) : 1;
      loop.style.opacity = lo.toFixed(3);
      const play = on && lo > 0 && !reduceMQ.matches;
      if (play && loop.paused) loop.play().catch(() => {});
      else if (!play && !loop.paused) loop.pause();
      // the journey, then (as the agent section comes in) the walk-in, then the idle loop once it is in
      const last = film.journey - 1, walk = film.frames.count - film.journey;
      if (on && lo < 1) drawFrame(walk && enter > 0 ? last + enter * walk : seg(p, JOURNEY[0], JOURNEY[1]) * last);
      if (idle) {
        if (enter > 0 && idle.preload === "none") idle.preload = "auto"; // fetched once the walk-in starts
        const show = on && enter >= 1;
        idle.style.opacity = show ? "1" : "0";
        if (show && !reduceMQ.matches && idle.paused) idle.play().catch(() => {});
        else if (!show && !idle.paused) idle.pause();
      }
    }

    function onPointer(e: PointerEvent) {
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / innerHeight) * 2 - 1);
      pointer.active = e.pointerType === "mouse" || e.pointerType === "pen";
    }
    const onLeave = () => (pointer.active = false);
    addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    let raf = 0;
    let ps = readProgress();
    let time = 0;
    let last = performance.now();
    let scene: SceneApi | null = null;
    const canvas = canvasRef.current!;

    let parked = false;
    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const reduce = reduceMQ.matches;
      if (!reduce) time += dt;
      const p = readProgress();
      ps = reduce ? p : lerp(ps, p, 1 - Math.exp(-dt * 7));
      if (Math.abs(ps - p) < 0.0002) ps = p;
      // cached page boxes and Lenis's scroll value: this runs every frame, and these must not force a layout
      const st = scrollTop(), agentEl = document.getElementById("agent"), handoffEl = document.getElementById("handoff");
      const ab = agentEl ? pageBox(agentEl) : null;
      const agent = ab ? { top: ab.top - st, bottom: ab.top - st + ab.height } : undefined;
      const handoffTop = handoffEl ? pageBox(handoffEl).top - st : 0;
      // well past the hand-off and settled: the last pass already hid everything here, so skip until scrolled back
      const far = handoffTop < -3 * innerHeight && ps === p;
      if (far && parked) return;
      parked = far;
      updateOverlay(ps);
      // the film is the background of both the hero and the agent section (which plays over it)
      const filmOn = !!film && (agent ? agent.bottom > 0 : ps < STORY_END);
      updateFilm(ps, filmOn, agent ? innerHeight - agent.bottom : 0, agent ? clamp(1 - agent.top / innerHeight) : 0);
      // with the film, the 3D scene (only needed for the hand-off deck) starts once the agent section fills the screen
      if (!sceneTried && glOK && (!filmOn || (!!agent && agent.top <= 0))) initScene(); // fallback if idle never came
      if (!scene || !glReady) return;
      // skip drawing while the film or the agent section fills the screen, and once the dark iris has closed over the deck
      const covered = !!agent && agent.bottom >= innerHeight && (filmOn || agent.top <= 0);
      const active = !covered && -handoffTop < 1.45 * innerHeight;
      canvas.style.visibility = active ? "visible" : "hidden";
      if (!active) return;
      scene.render(ps, time, reduce);
    }

    const onResize = () => { scene?.resize(); sizeCanvas(); };
    addEventListener("resize", onResize);
    const glOK = webglOK();
    if (!glOK) { html.classList.add("no-webgl"); setSceneReady(); }
    let sceneTried = false, glReady = false;
    function initScene() {
      sceneTried = true;
      // three.js (~170 KB compressed) is fetched only now, after the page has loaded
      import("./scene").then(({ createScene }) => { if (alive) buildScene(createScene); }, (err) => { console.error(err); setSceneReady(); });
    }
    function buildScene(createScene: typeof import("./scene").createScene) {
      try {
        scene = createScene({ canvas, cards: getCards, pointer, robotUrls: media.robots });
        // nothing is drawn until its shaders are compiled (in the background); until then the canvas stays hidden and
        // the deck cards show without the glass slabs
        canvas.style.visibility = "hidden";
        scene.ready.then(() => {
          setSceneReady();
          if (!alive) return;
          glReady = true;
          html.classList.add("gl-ready");
        });
        document.fonts?.ready.then(() => scene?.refreshText());
        Promise.all([
          document.fonts?.load('600 40px "Archivo"'),
          document.fonts?.load('500 30px "JetBrains Mono"'),
        ]).then(() => scene?.refreshText(), () => {});
      } catch (err) {
        console.error(err);
        scene = null;
        html.classList.add("no-webgl");
        setSceneReady();
      }
    }
    if (glOK && !film) initScene(); // without the film the 3D tray is the hero, so it starts right away
    // with the film it is only needed for the hand-off deck: build it once the page is idle after loading, not at the
    // moment the visitor scrolls to it
    let alive = true, idleId = 0;
    const idleInit = () => { if (alive && !sceneTried) initScene(); };
    const scheduleInit = () => { idleId = "requestIdleCallback" in window ? requestIdleCallback(idleInit, { timeout: 4000 }) : setTimeout(idleInit, 1500) as unknown as number; };
    if (glOK && film) {
      if (document.readyState === "complete") scheduleInit();
      else addEventListener("load", scheduleInit, { once: true });
    }
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      removeEventListener("load", scheduleInit);
      if ("cancelIdleCallback" in window) cancelIdleCallback(idleId); else clearTimeout(idleId);
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onLeave);
      removeEventListener("resize", onResize);
      removeEventListener("load", loadFrames);
      frames.forEach((im) => { im.onload = im.onerror = null; });
      bitmaps.forEach((b) => { if (b !== "pending") b.close(); });
      bitmaps.clear(); // a pending decode that lands later closes itself (its slot is gone)
      loop?.pause();
      idle?.pause();
      scene?.dispose();
      html.classList.remove("gl-ready", "no-webgl", "hero-film-on", "hero-robot");
    };
  }, []);

  const film = media.heroFilm;
  return (
    <>
      <canvas id="gl" ref={canvasRef} aria-hidden="true" />
      {film && (
        <div className="hero-film" aria-hidden="true">
          <canvas ref={framesRef} />
          <video ref={loopRef} src={film.loop} poster={film.poster} muted loop playsInline preload="auto" />
          {film.idle && <video ref={idleRef} className="hero-idle" src={film.idle} muted loop playsInline preload="none" />}
        </div>
      )}

      <section className="story" id="story" aria-label="A business that runs itself, step by step" data-dark-zone={film ? "" : undefined}>
        <span className="anchor" id="top" style={{ top: 0 }} />
        <span className="anchor" id="unfold" />
        <span className="anchor" id="agents-story" />
        <div className="stage">
          {!film && <div className="fallback" aria-hidden="true" dangerouslySetInnerHTML={{ __html: fallbackSvg }} />}

          <div className="hero-copy">
            <h1 className="title" data-hero aria-label={TITLE}>
              <span className="title-mask" aria-hidden="true">
                {[...TITLE].map((ch, i) => (
                  <span key={i} className="title-ch" style={{ "--i": i } as React.CSSProperties}>{ch}</span>
                ))}
              </span>
            </h1>
            <div className="copy" data-hero>
              <p className="tagline">
                <span className="tag-line"><span>Autonomous agents &amp; software systems</span></span>{" "}
                <span className="tag-line"><span>built for the next scale.</span></span>
              </p>
              <Magnetic>
                <a className="cta" href="#unfold">
                  Step inside
                  <span className="cta-arrow" aria-hidden="true">
                    <svg viewBox="0 0 16 16"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                </a>
              </Magnetic>
            </div>
          </div>

          <div className="captions">
            <div className="caption" data-caption>
              <h2>2 a.m. Nobody on shift.</h2>
              <p>The doors are locked and the lights are low, but the orders keep coming in. Someone still has to answer them.</p>
            </div>
            <div className="caption" data-caption>
              <h2>Agents take the work.</h2>
              <p>One answers, one takes the order, one sends it to the kitchen. Each has one job, the tools it needs and clear limits.</p>
            </div>
            <div className="caption" data-caption>
              <h2>It all runs as one system.</h2>
              <p>The agents run inside the tools you already use, with logs you can read and approvals where you want them.</p>
            </div>
          </div>

          <ol className="rail" aria-label="Story progress">
            <li>After hours</li>
            <li>Doors open</li>
            <li>Agents at work</li>
            <li>One system</li>
          </ol>

          <div className="status" data-hero>
            <p><span className="dot" aria-hidden="true" /><span>System status: <span className="ok">Optimal</span></span></p>
            <p><span>Agent capacity: <span className="v">12,400+ ops/sec</span></span></p>
            <p><span>Awards: <span className="v">Best AI &amp; Software Studio 2025/2026</span></span></p>
            <p>
              <a href="#unfold">
                Scroll to step inside
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10L8 12Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
              </a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
