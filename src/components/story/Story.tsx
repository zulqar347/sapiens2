"use client";

import { useEffect, useRef } from "react";
import { createScene, seg, clamp, lerp, T, webglOK, type Pointer, type SceneApi } from "./scene";
import { fallbackSvg } from "./fallbackSvg";
import { media, framePath } from "@/lib/media";
import { Magnetic } from "@/components/ui/Magnetic";

/** Fraction of the story progress the hero section itself covers; the rest (hand-off) happens at the products section. */
const STORY_END = 0.8;

const capWin = [
  [0.1, 0.15, 0.32, 0.37],
  [0.4, 0.45, 0.62, 0.67],
  [0.69, 0.73, 0.8, 0.83],
] as const;

const TITLE = "Sapiens.";

function setVis(el: HTMLElement, o: number, dy = 0) {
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
  const sr = story.getBoundingClientRect();
  // the last screen of the section is the agent card sliding over the pinned hero (StackFx), so it holds at 0.8
  const span = Math.max(1, story.offsetHeight - 2 * vh);
  let p = STORY_END * clamp(-sr.top / span);
  if (handoff) {
    const top = handoff.getBoundingClientRect().top;
    const lead = 1.08 * vh; // the hand-off starts as the section is just over a screen away
    const len = 1.98 * vh; // and ends half a screen into its pin
    if (top < lead) p = Math.max(p, STORY_END + (1 - STORY_END) * clamp((lead - top) / len));
  }
  return p;
}

export function Story() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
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

    requestAnimationFrame(() => html.classList.add("is-loaded"));

    function updateOverlay(p: number) {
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
      header?.classList.toggle("is-scrolled", p > 0.02 || story.getBoundingClientRect().bottom < innerHeight);
    }

    /* hero media (Higgsfield still + scroll-scrubbed frames), aligned to the 3D tray */
    const frameImgs: HTMLImageElement[] = [];
    if (media.trayFrames) {
      const { pattern, count } = media.trayFrames;
      for (let i = 0; i < count; i++) {
        const im = new Image();
        im.decoding = "async";
        im.src = framePath(pattern, i + 1);
        frameImgs.push(im);
      }
    }
    let lastFrame = -1;
    function updateMedia(p: number, scene: SceneApi | null) {
      const box = mediaRef.current;
      if (!box) return;
      const hasFrames = frameImgs.length > 0;
      const hasPoster = !!media.heroPoster;
      if (!hasFrames && !hasPoster) return;
      const rectFr = (hasFrames ? media.trayFrames!.trayRect : media.heroPoster!.trayRect);
      const r = scene?.trayRect();
      if (r && r.w > 0) {
        const imgW = r.w / rectFr[2];
        const ref = hasFrames ? frameImgs[0] : posterRef.current;
        const ratio = ref && ref.naturalWidth ? ref.naturalHeight / ref.naturalWidth : 9 / 16;
        const imgH = imgW * ratio;
        box.style.width = `${imgW}px`;
        box.style.height = `${imgH}px`;
        box.style.transform = `translate3d(${r.x - rectFr[0] * imgW}px, ${r.y - rectFr[1] * imgH}px, 0)`;
      }
      // with frames: hold through the unlock, crossfade into the live 3D as the parts emerge
      const o = hasFrames ? 1 - seg(p, 0.14, 0.19) : 1 - seg(p, 0.004, 0.03);
      box.style.opacity = o.toFixed(3);
      box.style.visibility = o <= 0.001 ? "hidden" : "visible";
      if (hasFrames && o > 0) {
        const idx = Math.round(seg(p, 0, T.unlock[1]) * (frameImgs.length - 1));
        const im = frameImgs[idx];
        const cv = framesRef.current;
        if (cv && im.complete && im.naturalWidth && idx !== lastFrame) {
          if (cv.width !== im.naturalWidth) { cv.width = im.naturalWidth; cv.height = im.naturalHeight; }
          cv.getContext("2d")!.drawImage(im, 0, 0);
          lastFrame = idx;
        }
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

    function tick(now: number) {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const reduce = reduceMQ.matches;
      if (!reduce) time += dt;
      const p = readProgress();
      ps = reduce ? p : lerp(ps, p, 1 - Math.exp(-dt * 7));
      if (Math.abs(ps - p) < 0.0002) ps = p;
      updateOverlay(ps);
      if (!scene) return;
      // skip drawing while the agent section covers the screen, and once the dark iris has closed over the deck
      const agent = document.getElementById("agent")?.getBoundingClientRect();
      const covered = !!agent && agent.top <= 0 && agent.bottom >= innerHeight;
      const handoffTop = document.getElementById("handoff")?.getBoundingClientRect().top ?? 0;
      const active = !covered && -handoffTop < 1.45 * innerHeight;
      canvas.style.visibility = active ? "visible" : "hidden";
      if (!active) return;
      scene.render(ps, time, reduce);
      updateMedia(ps, scene);
    }

    const onResize = () => scene?.resize();
    if (webglOK()) {
      try {
        scene = createScene({ canvas, cards: getCards, pointer, robotUrls: media.robots });
        addEventListener("resize", onResize);
        scene.render(ps, 0, reduceMQ.matches);
        html.classList.add("gl-ready");
        document.fonts?.ready.then(() => scene?.refreshText());
        Promise.all([
          document.fonts?.load('600 40px "Archivo"'),
          document.fonts?.load('500 30px "JetBrains Mono"'),
        ]).then(() => scene?.refreshText(), () => {});
      } catch (err) {
        console.error(err);
        scene = null;
        html.classList.add("no-webgl");
      }
    } else {
      html.classList.add("no-webgl");
    }
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", onPointer);
      document.removeEventListener("pointerleave", onLeave);
      removeEventListener("resize", onResize);
      scene?.dispose();
      html.classList.remove("gl-ready", "no-webgl");
    };
  }, []);

  return (
    <>
      <canvas id="gl" ref={canvasRef} aria-hidden="true" />
      {(media.heroPoster || media.trayFrames) && (
        <div className="hero-media" ref={mediaRef} aria-hidden="true">
          {media.trayFrames ? (
            <canvas ref={framesRef} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img ref={posterRef} src={media.heroPoster!.src} alt="" fetchPriority="high" />
          )}
        </div>
      )}

      <section className="story" id="story" aria-label="How an agent system comes together">
        <span className="anchor" id="top" style={{ top: 0 }} />
        <span className="anchor" id="unfold" />
        <span className="anchor" id="agents-story" />
        <div className="stage">
          <div className="fallback" aria-hidden="true" dangerouslySetInnerHTML={{ __html: fallbackSvg }} />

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
                  Experience the architecture
                  <span className="cta-arrow" aria-hidden="true">
                    <svg viewBox="0 0 16 16"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                </a>
              </Magnetic>
            </div>
          </div>

          <div className="captions">
            <div className="caption" data-caption>
              <h2>First, we open up the work.</h2>
              <p>Every process is a set of parts: an inbox, a spreadsheet, an approval, a handoff. We take it apart to find the pieces an agent can own.</p>
            </div>
            <div className="caption" data-caption>
              <h2>Then agents take the parts.</h2>
              <p>Each agent gets one job, the tools it needs and clear limits. One writes the code, one moves the data, one checks the result.</p>
            </div>
            <div className="caption" data-caption>
              <h2>It goes back together as one system.</h2>
              <p>The agents run inside the tools you already use, with logs you can read and approvals where you want them.</p>
            </div>
          </div>

          <ol className="rail" aria-label="Story progress">
            <li>Open the tray</li>
            <li>Agents step out</li>
            <li>Agents at work</li>
            <li>Ship to your stack</li>
          </ol>

          <div className="status" data-hero>
            <p><span className="dot" aria-hidden="true" /><span>System status: <span className="ok">Optimal</span></span></p>
            <p><span>Agent capacity: <span className="v">12,400+ ops/sec</span></span></p>
            <p><span>Awards: <span className="v">Best AI &amp; Software Studio 2025/2026</span></span></p>
            <p>
              <a href="#unfold">
                Scroll to unfold matrix
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10L8 12Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
              </a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
