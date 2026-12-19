"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { STEPS, PHASES, stepsOfPhase } from "@/lib/how";
import { sceneReady, webglOK } from "@/components/story/shared";
import { lockScroll, pageBox, scrollByY, scrollTop, scrollToY } from "@/lib/scroll";
import type { SpiralApi } from "./spiral";
import { drawCardArt, loadPhotos } from "./cardArt";

const N = STEPS.length;
const pad = (i: number) => String(i + 1).padStart(2, "0");
const STEP_SVH = 46; // scroll length per card
const WORD = ["How", "we", "work"];
/** letters of the lettering, numbered across the lines (for the scroll wave) */
const WORD_CH = WORD.reduce<{ w: string; chs: { ch: string; i: number }[] }[]>((acc, w) => {
  const start = acc.reduce((n, x) => n + x.chs.length, 0);
  acc.push({ w, chs: [...w].map((ch, i) => ({ ch, i: start + i })) });
  return acc;
}, []);

/**
 * "How we work": the steps as photo cards on their spiral, over giant faded lettering that moves with the scroll.
 * Click (or Enter) opens a card: it presses, then flies into a slot beside its details.
 */
export function HowWeWork() {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = sectionRef.current!;
    const $ = <E extends HTMLElement = HTMLElement>(s: string) => section.querySelector<E>(s)!;
    const $$ = <E extends HTMLElement = HTMLElement>(s: string) => [...section.querySelectorAll<E>(s)];
    const track = $(".build-track");
    const pin = $(".build-pin");
    const stage = $(".build-stage");
    const canvas = $<HTMLCanvasElement>(".build-stage canvas");
    const live = $(".bs-live");
    const cursor = $(".bs-cursor");
    const caseLayer = $(".bs-case"), slotEl = $(".bs-case-slot"), panel = $(".bs-case-panel");
    const caseBgs = $$<HTMLImageElement>(".bs-case-bg img");
    const reduceMQ = matchMedia("(prefers-reduced-motion: reduce)");
    const touchOnly = matchMedia("(hover: none) and (pointer: coarse)").matches;
    const html = document.documentElement;
    const photos = STEPS.map((b) => b.photo);

    /* ───── no WebGL: a static grid of the same card art ───── */
    const drawFallback = () => $$<HTMLCanvasElement>(".bs-fallback canvas").forEach((cv, i) => drawCardArt(cv, STEPS[i]));
    const fallback = () => {
      section.classList.add("no-spiral");
      drawFallback();
      document.fonts?.ready.then(drawFallback);
      loadPhotos(photos, drawFallback);
    };
    if (!webglOK()) {
      fallback();
      return;
    }

    // the spiral (three.js, the card art, its photos) is built after the story's 3D scene is ready (or 8 s after load),
    // in idle time: not during the first render, and not mid-scroll as the section comes near. Sooner if it comes into view.
    let spiral: SpiralApi | null = null, alive = true, built = false, idleId = 0, waitT = 0, artT = 0;
    const redrawAll = () => { clearTimeout(artT); artT = window.setTimeout(() => spiral?.redrawArt(), 60); };
    const build = () => {
      if (built) return;
      built = true;
      import("./spiral").then(({ createSpiral }) => {
        if (!alive) return;
        try {
          spiral = createSpiral(canvas, stage);
        } catch (e) {
          console.error(e);
          fallback();
          return;
        }
        // the art was drawn with whatever fonts were in; redraw once they are, if they were not
        const fonts = ['800 64px "Archivo"', '500 20px "JetBrains Mono"'];
        if (document.fonts && !fonts.every((f) => document.fonts.check(f))) Promise.all(fonts.map((f) => document.fonts.load(f))).then(redrawAll, () => {});
        loadPhotos(photos, (src) => spiral?.redrawArt(src)); // only the cards with that photo
      }, (e) => { console.error(e); if (alive) fallback(); });
    };
    const whenIdle = () => { idleId = "requestIdleCallback" in window ? requestIdleCallback(build, { timeout: 4000 }) : setTimeout(build, 1500) as unknown as number; };
    const afterLoad = () => {
      waitT = window.setTimeout(whenIdle, 8000);
      sceneReady.then(() => { clearTimeout(waitT); if (alive) whenIdle(); });
    };
    if (document.readyState === "complete") afterLoad();
    else addEventListener("load", afterLoad, { once: true });

    // cached page boxes and Lenis's scroll value: these run every frame, after other scripts' style writes
    const maxScroll = () => Math.max(1, pageBox(track).height - pageBox(pin).height);
    const progress = () => clamp((scrollTop() - pageBox(track).top) / maxScroll()) * (N - 1);
    const cardY = (i: number) => pageBox(track).top + (clamp(i, 0, N - 1) / (N - 1)) * maxScroll();
    const toCard = (i: number, smooth = true) => scrollToY(cardY(i), smooth && !reduceMQ.matches);

    /* ───── the card in front: announced to screen readers, shown in the caption and the kind rail ───── */
    const nowNum = $(".bs-now-num"), nowI = $(".bs-now-i"), nowKind = $(".bs-now-kind"), nowTitle = $(".bs-now-title");
    const kindBtns = $$(".bs-kind"), ticks = $$(".bs-kind-ticks i");
    const replay = (el: HTMLElement) => { el.classList.remove("is-in"); void el.offsetWidth; el.classList.add("is-in"); };
    let active = -1, activeKind = -1;
    function setActive(i: number) {
      if (i === active) return;
      active = i;
      const b = STEPS[i];
      live.textContent = `${pad(i)} of ${N}: ${b.name}. ${b.title}. Press Enter for details.`;
      nowI.textContent = pad(i);
      replay(nowNum);
      nowTitle.textContent = b.title;
      replay(nowTitle);
      ticks.forEach((t) => t.classList.toggle("is-on", Number(t.dataset.card) === i));
      if (b.kind === activeKind) return;
      activeKind = b.kind;
      nowKind.style.setProperty("--c", PHASES[b.kind].colour);
      nowKind.replaceChildren(...PHASES[b.kind].name.split(" ").map((w, j) => {
        const outer = document.createElement("span"), inner = document.createElement("span");
        outer.className = "w";
        inner.textContent = w;
        inner.style.setProperty("--j", String(j));
        outer.append(inner, " ");
        return outer;
      }));
      replay(nowKind);
      kindBtns.forEach((k, j) => k.classList.toggle("is-on", j === b.kind));
    }
    setActive(0);

    /* ───── detail view ───── */
    let openIdx = -1, bgFlip = 0;
    const caseKicker = $(".bs-case-kicker-text"), caseDot = $(".bs-case-dot"), caseName = $(".bs-case-name"), caseTitle = $(".bs-case-title");
    const caseBody = $(".bs-case-body"), caseInc = $(".bs-case-includes"), caseKind = $(".bs-case-kind"), caseGuard = $(".bs-case-guard");
    function fillCase(i: number) {
      const b = STEPS[i], k = PHASES[b.kind];
      caseDot.style.background = k.colour;
      caseKicker.textContent = `${k.name} · ${pad(i)} / ${N}`;
      caseName.textContent = b.name;
      caseTitle.textContent = b.title;
      caseBody.textContent = b.text;
      caseInc.replaceChildren(...b.includes.map((x, j) => {
        const li = document.createElement("li");
        li.textContent = x;
        li.style.setProperty("--j", String(j));
        return li;
      }));
      caseKind.textContent = k.name;
      caseGuard.textContent = k.detail;
      // the photo, large and soft, behind everything (two layers cross-fade between cards)
      bgFlip ^= 1;
      caseBgs[bgFlip].src = b.photo;
      caseBgs[bgFlip].classList.add("is-on");
      caseBgs[bgFlip ^ 1].classList.remove("is-on");
      // replay the panel's entrance
      panel.classList.remove("is-in");
      void panel.offsetWidth;
      panel.classList.add("is-in");
    }
    let lastFocus: HTMLElement | null = null;
    function openCase(i: number) {
      const prev = openIdx;
      if (prev < 0) lastFocus = document.activeElement as HTMLElement;
      openIdx = i;
      section.classList.add("is-case-open");
      html.classList.add("case-open");
      caseLayer.setAttribute("aria-hidden", "false");
      lockScroll(true);
      toCard(i, false);
      fillCase(i);
      spiral?.open(i, prev);
      requestAnimationFrame(() => $<HTMLButtonElement>(".bs-case-close").focus({ preventScroll: true }));
    }
    function closeCase() {
      if (openIdx < 0) return;
      spiral?.close(openIdx);
      openIdx = -1;
      section.classList.remove("is-case-open");
      html.classList.remove("case-open");
      caseLayer.setAttribute("aria-hidden", "true");
      caseBgs.forEach((im) => im.classList.remove("is-on"));
      lockScroll(false);
      (lastFocus ?? stage).focus({ preventScroll: true });
    }

    const offs: (() => void)[] = [];
    const on = (el: EventTarget, ev: string, fn: (e: Event) => void, opt?: AddEventListenerOptions) => {
      el.addEventListener(ev, fn, opt);
      offs.push(() => el.removeEventListener(ev, fn, opt));
    };
    on($(".bs-case-close"), "click", closeCase);
    kindBtns.forEach((k, j) => on(k, "click", () => toCard(stepsOfPhase(j)[0].i)));
    on($(".bs-case-prev"), "click", () => openIdx >= 0 && openCase((openIdx - 1 + N) % N));
    on($(".bs-case-next"), "click", () => openIdx >= 0 && openCase((openIdx + 1) % N));
    on($(".bs-case-cta"), "click", () => closeCase());
    on(caseLayer, "click", (e) => { if (e.target === caseLayer || (e.target as HTMLElement).classList.contains("bs-case-slot")) closeCase(); });

    // keep wheel/touch on the page from moving the spiral while the detail view is open (Lenis handles most of it)
    const blockScroll = (e: Event) => {
      if (openIdx < 0 || panel.contains(e.target as Node)) return;
      e.preventDefault();
    };
    on(window, "wheel", blockScroll, { passive: false });
    on(window, "touchmove", blockScroll, { passive: false });

    on(document, "keydown", (e) => {
      const k = (e as KeyboardEvent).key;
      if (openIdx < 0) return;
      if (k === "Escape") { closeCase(); return; }
      if (k === "ArrowRight" || k === "ArrowDown") { e.preventDefault(); openCase((openIdx + 1) % N); }
      else if (k === "ArrowLeft" || k === "ArrowUp") { e.preventDefault(); openCase((openIdx - 1 + N) % N); }
      else if (k === "Tab") {
        const f = [...caseLayer.querySelectorAll<HTMLElement>("button,a[href]")].filter((x) => x.offsetParent);
        if (!f.length) return;
        const first = f[0], lastEl = f[f.length - 1];
        if ((e as KeyboardEvent).shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!(e as KeyboardEvent).shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
    });
    on(stage, "keydown", (e) => {
      if (openIdx >= 0) return;
      const k = (e as KeyboardEvent).key;
      const cur = Math.round(clamp(progress(), 0, N - 1));
      const go = (i: number) => { e.preventDefault(); toCard(i); };
      if (k === "ArrowDown" || k === "ArrowRight" || k === "PageDown") go(cur + 1);
      else if (k === "ArrowUp" || k === "ArrowLeft" || k === "PageUp") go(cur - 1);
      else if (k === "Home") go(0);
      else if (k === "End") go(N - 1);
      else if (k === "Enter" || k === " ") { e.preventDefault(); openCase(cur); }
    });

    /* ───── pointer: hover (lean, lift, cursor ring), drag to travel, click to open ───── */
    const pointer = { x: 0, y: 0, on: false };
    let hovered = -1, cx = -200, cy = -200, fx = -200, fy = -200;
    let dragging = false, moved = false, sx = 0, sy = 0, lx = 0, ly = 0;
    on(pin, "pointermove", (e) => {
      const ev = e as PointerEvent;
      if (ev.pointerType === "touch") return;
      const r = pin.getBoundingClientRect();
      pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -(((ev.clientY - r.top) / r.height) * 2 - 1);
      pointer.on = true;
      cx = ev.clientX; cy = ev.clientY;
    });
    on(pin, "pointerleave", () => { pointer.on = false; hovered = -1; });
    on(stage, "pointerdown", (e) => {
      const ev = e as PointerEvent;
      if (ev.button !== 0 || openIdx >= 0 || ev.pointerType === "touch") return;
      dragging = true; moved = false;
      sx = lx = ev.clientX; sy = ly = ev.clientY;
      stage.classList.add("is-grabbing");
      cursor.classList.add("is-down");
      stage.setPointerCapture(ev.pointerId);
    });
    on(stage, "pointermove", (e) => {
      if (!dragging) return;
      const ev = e as PointerEvent;
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 5) moved = true;
      if (moved) scrollByY(-((ev.clientY - ly) * 2.2 + (ev.clientX - lx) * 1.4));
      lx = ev.clientX; ly = ev.clientY;
    });
    const endDrag = (e: Event) => {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove("is-grabbing");
      cursor.classList.remove("is-down");
      try { stage.releasePointerCapture((e as PointerEvent).pointerId); } catch {}
      if (!moved && openIdx < 0 && hovered >= 0) openCase(hovered);
      else if (moved) scheduleSnap();
    };
    on(stage, "pointerup", endDrag);
    on(stage, "pointercancel", endDrag);
    let tsx = 0, tsy = 0;
    on(stage, "touchstart", (e) => { const t = (e as TouchEvent).touches[0]; if (t) { tsx = t.clientX; tsy = t.clientY; } }, { passive: true });
    on(stage, "touchend", (e) => {
      const t = (e as TouchEvent).changedTouches[0];
      if (!t || openIdx >= 0 || Math.hypot(t.clientX - tsx, t.clientY - tsy) > 10) return;
      const r = pin.getBoundingClientRect();
      const i = spiral?.pick(((t.clientX - r.left) / r.width) * 2 - 1, -(((t.clientY - r.top) / r.height) * 2 - 1)) ?? -1;
      if (i >= 0) openCase(i);
    }, { passive: true });

    /* ───── snap to the nearest card once scrolling settles ───── */
    let snapT = 0;
    function scheduleSnap() {
      clearTimeout(snapT);
      snapT = window.setTimeout(() => {
        if (openIdx >= 0 || dragging) return;
        const r = track.getBoundingClientRect();
        if (r.top > 0 || r.bottom < pin.offsetHeight) return;
        const p = progress(), n = Math.round(p);
        if (Math.abs(p - n) > 0.01) toCard(n);
      }, 180);
    }
    on(window, "scroll", scheduleSnap, { passive: true });
    // 0 while the section is still sliding up over the title screen, 1 once it is pinned (drives the parallax layers)
    const enter = () => (reduceMQ.matches ? 1 : clamp(1 - (pageBox(section).top - scrollTop()) / innerHeight));

    /* ───── render loop (only while the section is on screen) ───── */
    const ro = new ResizeObserver(() => spiral?.resize());
    ro.observe(stage);
    let visible = false, raf = 0;
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) build();
      if (visible && !raf) raf = requestAnimationFrame(tick);
    });
    io.observe(section);

    let wp = 0, we = 0;
    function tick(now: number) {
      if (!visible || document.hidden) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      if (!spiral) return;
      const ent = enter();
      const out = spiral.frame({
        progress: progress(),
        pointer: { x: pointer.x, y: pointer.y, on: pointer.on && !touchOnly },
        openIdx,
        slot: openIdx >= 0 ? slotEl.getBoundingClientRect() : null,
        pin: pin.getBoundingClientRect(),
        reduce: reduceMQ.matches,
        dragging,
        enter: ent,
      }, now);
      setActive(out.front);
      // the giant lettering: eased copies of the spiral position and the slide-in
      const k = reduceMQ.matches ? 1 : 0.12;
      wp += (clamp(out.disp / (N - 1)) - wp) * k;
      we += (ent - we) * k;
      section.style.setProperty("--wp", wp.toFixed(4));
      section.style.setProperty("--we", we.toFixed(4));
      hovered = out.hovered;
      stage.classList.toggle("is-hovering", hovered >= 0 && !dragging);
      // the cursor ring: follows with a little lag, grows over a card
      if (!touchOnly && pointer.on && openIdx < 0) {
        if (fx < -100) { fx = cx; fy = cy; }
        fx += (cx - fx) * 0.25;
        fy += (cy - fy) * 0.25;
        cursor.style.transform = `translate3d(${fx.toFixed(1)}px,${fy.toFixed(1)}px,0)`;
        cursor.classList.add("is-vis");
        cursor.classList.toggle("is-card", hovered >= 0 && !dragging);
      } else {
        cursor.classList.remove("is-vis", "is-card");
      }
    }
    const onVis = () => { if (!document.hidden && visible && !raf) raf = requestAnimationFrame(tick); };
    document.addEventListener("visibilitychange", onVis);

    return () => {
      alive = false;
      removeEventListener("load", afterLoad);
      clearTimeout(waitT);
      if ("cancelIdleCallback" in window) cancelIdleCallback(idleId); else clearTimeout(idleId);
      cancelAnimationFrame(raf);
      clearTimeout(snapT);
      clearTimeout(artT);
      offs.forEach((f) => f());
      document.removeEventListener("visibilitychange", onVis);
      ro.disconnect();
      io.disconnect();
      if (openIdx >= 0) lockScroll(false);
      html.classList.remove("case-open");
      spiral?.dispose();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="build how"
      id="how"
      data-scroll-stop=""
      aria-label="How we work: the steps"
      data-light-zone
      style={{ "--n": N, "--step": `${STEP_SVH}svh` } as CSSProperties}
    >
      <div className="build-track">
        <div className="build-pin">
          {/* giant lettering behind the cards: faint, drifting line against line, with a fill that follows the scroll */}
          <div className="bs-word" aria-hidden="true">
            {WORD_CH.map(({ w, chs }, l) => (
              <div key={w} className={`bs-word-line l${l}`}>
                <span className="bs-word-ghost">
                  {chs.map(({ ch, i }) => <span key={i} className="bs-ch" style={{ "--i": i } as CSSProperties}>{ch}</span>)}
                </span>
                <span className="bs-word-fill">{w}</span>
              </div>
            ))}
          </div>

          {/* the card in front, in words: number, kind and title (behind the canvas, like the lettering) */}
          <div className="bs-now" aria-hidden="true">
            <p className="bs-now-num"><span className="bs-now-m"><span className="bs-now-i">01</span></span><span className="bs-now-n">/{N}</span></p>
            <p className="bs-now-kind" />
            <p className="bs-now-title" />
          </div>
          {/* the four kinds, one tick per card; click to jump to a kind */}
          <nav className="bs-kinds" aria-label="Jump to a phase">
            {PHASES.map((k, j) => (
              <button key={k.name} type="button" className="bs-kind" style={{ "--c": k.colour } as CSSProperties}>
                <span className="bs-kind-name">{k.name}</span>
                <span className="bs-kind-ticks" aria-hidden="true">
                  {stepsOfPhase(j).map(({ i }) => <i key={i} data-card={i} />)}
                </span>
              </button>
            ))}
          </nav>

          {/* the open card's photo, large and soft, behind the canvas */}
          <div className="bs-case-bg" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" />
          </div>

          <div
            className="build-stage"
            tabIndex={0}
            role="group"
            aria-roledescription="carousel"
            aria-label={`How we work: ${N} steps. Scroll or use the arrow keys to move through them, Enter to open the one in front.`}
          >
            <canvas aria-hidden="true" />
          </div>
          <p className="sr-only bs-live" aria-live="polite" />
          <div className="bs-cursor" aria-hidden="true">
            <svg viewBox="0 0 20 20"><path d="M6 14 14 6M7.5 6H14v6.5" /></svg>
          </div>

          <div className="bs-case" role="dialog" aria-modal="true" aria-labelledby="bs-case-name" aria-hidden="true">
            <div className="bs-case-slot" />
            <div className="bs-case-panel" data-lenis-prevent>
              <div className="bs-case-kicker"><span className="bs-case-dot" /><span className="bs-case-kicker-text" /></div>
              <h3 className="bs-case-name" id="bs-case-name" />
              <p className="bs-case-title" />
              <p className="bs-case-body" />
              <ul className="bs-case-includes" aria-label="Includes" />
              <dl className="bs-case-meta">
                <div><dt>Phase</dt><dd className="bs-case-kind" /></div>
                <div><dt>Why</dt><dd className="bs-case-guard" /></div>
              </dl>
              <div className="bs-case-actions">
                <a className="bs-case-cta" href="#start">Start with a call <span aria-hidden="true">↗</span></a>
                <button type="button" className="bs-round bs-case-prev" aria-label="Previous step">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5l-5 5 5 5" /></svg>
                </button>
                <button type="button" className="bs-round bs-case-next" aria-label="Next step">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5l5 5-5 5" /></svg>
                </button>
              </div>
            </div>
            <button type="button" className="bs-round bs-case-close" aria-label="Close">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </div>
        </div>
      </div>

      {/* without WebGL: the same cards as a plain grid */}
      <ul className="bs-fallback">
        {STEPS.map((b) => (
          <li key={b.name}>
            <canvas width={1024} height={640} aria-hidden="true" />
            <h3>{b.name}</h3>
            <p>{b.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function clamp(x: number, a = 0, b = 1) {
  return Math.min(b, Math.max(a, x));
}
