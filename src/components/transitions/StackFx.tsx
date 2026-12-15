"use client";

import { useEffect } from "react";

/**
 * Sticky card stacking. Two places on the page work like a deck of cards: the section underneath stays pinned and
 * recedes (scales down, lifts a little, darkens) while the next section slides up over it with rounded top corners.
 *
 *   hero (#story, pinned stage + fixed 3D canvas)  ←  Talk to Maya (#agent)
 *   "What we build" title (#handoff pin)           ←  the card spiral (#products)
 *
 * The overlap itself is plain CSS (the covering section has a negative top margin, the one below a sticky pin);
 * this only writes progress values as CSS variables on <html>, and CSS turns them into motion:
 *   --s-hero   0→1 as the agent card covers the hero, back to 0 as it leaves again (the tray grows back)
 *   --e-hero   0→1 while the agent card slides in (shade on the hero)
 *   --a-in     0→1 while the agent card slides in, then stays 1 (drives the agent section's fly-in)
 *   --s-build  0→1 as the card spiral covers the title screen
 *   --r-agent, --r-build  corner radius of the covering card, easing to 0 as it docks
 *   --bd       the dark backdrop seen around a receding layer
 */
export function StackFx() {
  useEffect(() => {
    const html = document.documentElement;
    const agent = document.getElementById("agent");
    const build = document.getElementById("products");
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    let raf = 0;
    const set = (k: string, v: number) => html.style.setProperty(k, v.toFixed(4));

    const update = () => {
      raf = 0;
      const vh = innerHeight;
      let bd = 0;
      if (agent) {
        const r = agent.getBoundingClientRect();
        const enter = r.top > 0 ? clamp((vh - r.top) / vh) : 1;
        const s = r.top > 0 ? enter : clamp(r.bottom / vh);
        set("--s-hero", s);
        set("--e-hero", r.bottom < vh ? 0 : enter);
        set("--a-in", enter);
        set("--r-agent", clamp(r.top / (0.3 * vh)));
        bd = s;
      }
      if (build) {
        const r = build.getBoundingClientRect();
        const s = r.top > 0 ? clamp((vh - r.top) / vh) : 1;
        set("--s-build", s);
        if (r.top > 0) bd = Math.max(bd, s);
        set("--r-build", clamp(r.top / (0.3 * vh)));
      }
      set("--bd", bd);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      ["--s-hero", "--e-hero", "--a-in", "--r-agent", "--s-build", "--r-build", "--bd"].forEach((k) => html.style.removeProperty(k));
    };
  }, []);
  return null;
}
