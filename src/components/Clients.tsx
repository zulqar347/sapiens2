"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { CLIENTS } from "@/lib/clients";
import { pageBox, scrollTop } from "@/lib/scroll";

/**
 * Clients: a pinned strip that scrolls sideways as the page scrolls down. The section is as tall as the strip is wide
 * (minus one screen), and the strip's x follows the section's progress. The card nearest the centre is in focus; the rest blur. Each card's meme box slides against the card
 * (--d: the card's distance from the screen centre, in screen widths). Reduced motion: a plain swipeable row.
 */
export function Clients() {
  const secRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sec = secRef.current!, track = trackRef.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      sec.classList.add("is-static");
      return;
    }
    const cards = [...track.querySelectorAll<HTMLElement>(".cl-card")];
    let raf = 0, dist = 0, lastP = "", mids: number[] = [];
    const update = () => {
      raf = 0;
      const p = Math.min(1, Math.max(0, (scrollTop() - pageBox(sec).top) / Math.max(1, dist)));
      if (p.toFixed(4) === lastP) return; // off screen (or still): nothing moves, so no style writes
      lastP = p.toFixed(4);
      const x = p * dist;
      track.style.transform = `translate3d(${(-x).toFixed(1)}px,0,0)`;
      sec.style.setProperty("--p", p.toFixed(4));
      // card centres are measured in size(): no layout reads here, after the writes above; the nearest card is the sharp one
      let best = cards[0], bestD = Infinity;
      for (const [i, c] of cards.entries()) {
        const d = (mids[i] - x - innerWidth / 2) / innerWidth;
        c.style.setProperty("--d", d.toFixed(3));
        if (Math.abs(d) < bestD) { bestD = Math.abs(d); best = c; }
      }
      if (!best.classList.contains("is-focus")) cards.forEach((c) => c.classList.toggle("is-focus", c === best));
    };
    const size = () => {
      dist = Math.max(0, track.scrollWidth - innerWidth);
      mids = cards.map((c) => c.offsetLeft + c.offsetWidth / 2);
      sec.style.height = `${dist + innerHeight}px`;
      lastP = "";
      // a scroll stop at the intro and at each card centred (SmoothScroll reads them)
      sec.dataset.scrollStops = [0, ...cards.map((c) => Math.round(Math.min(dist, Math.max(0, c.offsetLeft + c.offsetWidth / 2 - innerWidth / 2))))].join(",");
      update();
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(track);
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      removeEventListener("scroll", on);
      removeEventListener("resize", size);
    };
  }, []);

  return (
    <section ref={secRef} className="clients" id="clients" aria-labelledby="clients-title" data-light-zone data-scroll-stop="">
      <div className="cl-pin">
        <div ref={trackRef} className="cl-track">
          <header className="cl-intro">
            <p className="cl-kicker"><span aria-hidden="true" />Clients</p>
            <h2 id="clients-title" className="cl-title">They sleep. Their business doesn&apos;t.</h2>
          </header>
          {CLIENTS.map((c, i) => (
            <article key={c.name} className="cl-card" style={{ "--i": i } as CSSProperties}>
              <img src={c.photo} alt="" loading="lazy" decoding="async" />
              <div className="cl-meme" aria-label={`${c.meme.face} ${c.meme.text}`}>
                <span className="cl-face" aria-hidden="true">{c.meme.face}</span>
                <span className="cl-meme-text" aria-hidden="true">{c.meme.text}</span>
              </div>
              <div className="cl-body">
                <p className="cl-sector">{c.sector}</p>
                <h3 className="cl-name">{c.name}</h3>
                <p className="cl-stat"><strong>{c.stat}</strong> {c.statLabel}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="cl-progress" aria-hidden="true"><i /></div>
      </div>
    </section>
  );
}
