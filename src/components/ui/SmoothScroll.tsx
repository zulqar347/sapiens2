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
      lenis = new Lenis({ anchors: { offset: 0 }, lerp: 0.11, smoothWheel: true });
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

    html.classList.add("has-js");
    const refresh = () => ScrollTrigger.refresh();
    addEventListener("load", refresh);
    return () => {
      removeEventListener("load", refresh);
      ctx.revert();
      if (tickerFn) gsap.ticker.remove(tickerFn);
      lenis?.destroy();
      setLenis(null);
    };
  }, []);
  return null;
}
