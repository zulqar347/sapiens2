"use client";

import { useEffect, useRef } from "react";
import { pageBox, scrollTop } from "@/lib/scroll";

/**
 * Scroll-driven overlaps. Talk to Maya (#agent) plays over the hero's own film: the hero copy fades and the film dims
 * while the section rises in. The card spiral (#products) stacks on the pinned "What we build" title like a card.
 *
 * The overlap itself is plain CSS (the covering section has a negative top margin, the one below a sticky pin);
 * this only writes progress values as CSS variables, and CSS turns them into motion:
 *   --s-hero   0→1 as the agent section covers the hero, back to 0 as it leaves again (the tray grows back)
 *   --e-hero   0→1 while the agent section comes in (shade on the hero)
 *   --a-in     0→1 while the agent section comes in, then stays 1 (fades the hero copy)
 *   --a-p      0→1 as the docked agent section scrolls away (drifts its giant lettering)
 *   --s-build  0→1 as the card spiral covers the title screen
 *   --r-build  corner radius of the covering card, easing to 0 as it docks
 *   --s-how    0→1 as "How we work" (#how) covers the build stage (the stage recedes, #how flies in as a card)
 *   --r-how    its corner radius, easing to 0 as it docks
 *   --card     on #products / #how themselves: their entrance progress (.card-in reads it)
 * plus the opacity of the dark backdrop seen around a receding layer.
 * Each variable is written only on the elements that read it, and only when it changes: a custom property changed on
 * <html> restyles the whole page, every frame.
 * While the build stage (and later "How we work") is still on its way in it also gets .card-in: it arrives as a small tilted card that grows
 * and straightens as it docks (CSS at the end of globals.css). The class drops once docked so no transform is left on
 * the section (a transform would break the position:fixed cursor inside #products).
 */
export function StackFx() {
  const bdRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const agent = document.getElementById("agent");
    const build = document.getElementById("products");
    const how = document.getElementById("how");
    const q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
    const targets: Record<string, HTMLElement[]> = {
      "--s-hero": q("#gl, .hero-film, .stage"),
      "--e-hero": q(".stage"),
      "--a-in": q(".stage"),
      "--a-p": q(".agent-bg"),
      "--s-build": q(".handoff-pin"),
      "--r-build": [...(build ? [build] : []), ...q(".bsh-pin")], // not inherited (see globals.css): set where it is read
      "--s-how": q(".bsh-pin"),
      "--r-how": how ? [how] : [],
    };
    const last: Record<string, string> = {};
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    let raf = 0;
    // the entrance progress of a covering section, on that section only (not inherited: see globals.css)
    const cardLast = new Map<HTMLElement, string>();
    const card = (el: HTMLElement, v: number) => { const s = v.toFixed(4); if (cardLast.get(el) === s) return; cardLast.set(el, s); el.style.setProperty("--card", s); };
    const set = (k: string, v: number) => {
      const s = v.toFixed(4);
      if (last[k] === s) return;
      last[k] = s;
      for (const el of targets[k]) el.style.setProperty(k, s);
    };

    const update = () => {
      raf = 0;
      const vh = innerHeight;
      // layout boxes (cached) and Lenis's scroll value: no layout read here, and no feedback from the transforms written below
      const st = scrollTop();
      const box = (e: HTMLElement | null) => { if (!e) return undefined; const b = pageBox(e); return { top: b.top - st, bottom: b.top - st + b.height, height: b.height }; };
      const ar = box(agent), br = box(build), hr = box(how);
      let bd = 0;
      if (agent && ar) {
        const enter = ar.top > 0 ? clamp((vh - ar.top) / vh) : 1;
        const s = ar.top > 0 ? enter : clamp(ar.bottom / vh);
        set("--s-hero", s);
        set("--e-hero", ar.bottom < vh ? 0 : enter);
        set("--a-in", enter);
        set("--a-p", clamp(-ar.top / ar.height));
        // content plays in once the section is nearly home: smooth scrolling eases into the last pixels slowly (or stops short)
        agent.classList.toggle("is-out", enter < 0.85);
        bd = s;
      }
      if (build && br) {
        const s = br.top > 0 ? clamp((vh - br.top) / vh) : 1;
        set("--s-build", s);
        card(build, s);
        build.classList.toggle("card-in", s < 1);
        if (br.top > 0) bd = Math.max(bd, s);
        set("--r-build", clamp(br.top / (0.3 * vh)));
      }
      if (how && hr) {
        const s = hr.top > 0 ? clamp((vh - hr.top) / vh) : 1;
        set("--s-how", s);
        card(how, s);
        how.classList.toggle("card-in", s < 1);
        set("--r-how", clamp(hr.top / (0.3 * vh)));
      }
      if (bdRef.current) bdRef.current.style.opacity = bd.toFixed(3);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      for (const [k, els] of Object.entries(targets)) els.forEach((el) => el.style.removeProperty(k));
      [build, how].forEach((el) => el?.style.removeProperty("--card"));
    };
  }, []);
  return <div ref={bdRef} className="stack-bd" aria-hidden="true" />;
}
