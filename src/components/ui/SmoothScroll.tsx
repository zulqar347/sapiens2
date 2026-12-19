"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { setLenis } from "@/lib/scroll";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis smooth scrolling driven by GSAP's ticker, plus the page's scroll-linked motion:
 *  - [data-speed]   parallax layers (background < 1 < foreground), scrubbed with the scroll
 *  - [data-reveal]  one designed reveal per section (see globals.css: .rv-*), toggled once
 * With prefers-reduced-motion: native scrolling, no parallax, reveals shown at once.
 */
export function SmoothScroll() {
  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const html = document.documentElement;

    let lenis: Lenis | null = null;
    let tickerFn: ((time: number) => void) | null = null;
    if (!reduce) {
      /* section stops: a wheel gesture that would carry past a [data-scroll-stop] section lands exactly on it and holds
         there until the wheel goes quiet; the next gesture moves on. data-scroll-stop is an extra offset in screen heights;
         data-scroll-stops lists several stops (px from the element's top, e.g. one per card). Touch scrolling stays native. */
      const docTop = (el: HTMLElement) => {
        let y = 0;
        for (let e: HTMLElement | null = el; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
        return y;
      };
      const stops = () =>
        [...document.querySelectorAll<HTMLElement>("[data-scroll-stop],[data-scroll-stops]")].filter((el) => el.offsetParent).flatMap((el) => {
          const top = docTop(el);
          const list = el.dataset.scrollStops;
          return list ? list.split(",").map((o) => Math.round(top + Number(o))) : [Math.round(top + Number(el.dataset.scrollStop || 0) * innerHeight)];
        });
      let heldAt = -1, lastWheel = 0;
      const virtualScroll = (data: { deltaY: number; event: WheelEvent | TouchEvent }) => {
        const ev = data.event;
        if (ev.type !== "wheel" || !lenis) return true;
        const now = performance.now();
        const quiet = now - lastWheel;
        lastWheel = now;
        if (heldAt >= 0) {
          // same gesture (or its trackpad inertia) still going: swallow it so the section stays put
          if (quiet < 200 && now - heldAt < 1600) {
            if (ev.cancelable) ev.preventDefault();
            return false;
          }
          heldAt = -1;
        }
        const from = lenis.targetScroll, dy = data.deltaY;
        // nearest stop first in the direction of travel
        for (const s of dy ? stops().sort((a, b) => (dy > 0 ? a - b : b - a)) : []) {
          if ((dy > 0 && from < s - 2 && from + dy >= s) || (dy < 0 && from > s + 2 && from + dy <= s)) {
            data.deltaY = s - from; // land exactly on the section
            heldAt = now;
            break;
          }
        }
        return true;
      };
      lenis = new Lenis({ anchors: { offset: 0 }, lerp: 0.11, smoothWheel: true, virtualScroll });
      lenis.on("scroll", ScrollTrigger.update);
      setLenis(lenis);
      tickerFn = (time: number) => lenis!.raf(time * 1000);
      gsap.ticker.add(tickerFn);
      gsap.ticker.lagSmoothing(0);
    }

    const ctx = gsap.context(() => {
      if (!reduce) {
        document.querySelectorAll<HTMLElement>("[data-speed]").forEach((el) => {
          const speed = Number(el.dataset.speed || 1);
          const range = Number(el.dataset.range || 240);
          gsap.fromTo(
            el,
            { y: (1 - speed) * range },
            {
              y: -(1 - speed) * range,
              ease: "none",
              scrollTrigger: { trigger: el.closest("[data-parallax-root]") ?? el, start: "top bottom", end: "bottom top", scrub: true },
            }
          );
        });
      }
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        if (reduce) {
          el.classList.add("is-in");
          return;
        }
        ScrollTrigger.create({
          trigger: el,
          start: el.dataset.revealStart || "top 82%",
          once: true,
          onEnter: () => el.classList.add("is-in"),
        });
      });
    });

    // mark offscreen sections, so their CSS loops pause (globals.css: [data-off])
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.toggleAttribute("data-off", !e.isIntersecting)), { rootMargin: "50% 0px" });
    document.querySelectorAll("main > *, footer").forEach((el) => io.observe(el));

    html.classList.add("has-js");
    const refresh = () => ScrollTrigger.refresh();
    addEventListener("load", refresh);
    return () => {
      removeEventListener("load", refresh);
      io.disconnect();
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      lenis?.destroy();
      setLenis(null);
    };
  }, []);
  return null;
}
