"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { KINDS } from "@/lib/builds";
import { pageBox, scrollTop } from "@/lib/scroll";

/**
 * Between the agent section and "What we build": the closed tray is uncovered, its four glass slabs fly
 * into a fanned deck (the .deck-card elements are the landing targets the 3D scene reads), and then a
 * dark iris morphs open from the deck into the "What we build" title screen. That screen then stays pinned while the
 * white card section slides up over it like the next card in a deck (see StackFx).
 */
const FAN = [-5, -1.6, 1.6, 5];

export function Handoff() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current!;
    const morph = el.querySelector<HTMLElement>(".handoff-morph")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, last = "";
    const update = () => {
      raf = 0;
      const vh = innerHeight;
      const top = pageBox(el).top - scrollTop();
      // the iris opens once the slabs have landed (see Story readProgress), over the rest of the pin
      const m = Math.min(1, Math.max(0, (-top - 0.5 * vh) / (0.9 * vh)));
      const e = reduce ? (m > 0.5 ? 1 : 0) : m * m * (3 - 2 * m);
      const v = e.toFixed(4);
      if (v === last) return; // unchanged: no style writes, and HeaderTone needn't look again
      last = v;
      morph.style.setProperty("--m", v);
      el.style.setProperty("--m", v);
      dispatchEvent(new Event("headertone")); // HeaderTone reads --m, which only changes here
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();

    // deck cards: lean towards the pointer (the landed glass slab behind follows via data-tilt-x/y), click opens the service
    const cards = [...el.querySelectorAll<HTMLAnchorElement>(".deck-card")];
    const offs: (() => void)[] = [];
    cards.forEach((card, i) => {
      const move = (e: PointerEvent) => {
        if (e.pointerType === "touch" || reduce) return;
        const r = card.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5, ny = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--tx", `${(-ny * 10).toFixed(2)}deg`);
        card.style.setProperty("--ty", `${(nx * 12).toFixed(2)}deg`);
        card.style.setProperty("--gx", `${((nx + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty("--gy", `${((ny + 0.5) * 100).toFixed(1)}%`);
      };
      const leave = () => { card.style.setProperty("--tx", "0deg"); card.style.setProperty("--ty", "0deg"); };
      const click = (e: MouseEvent) => {
        e.preventDefault();
        const img = card.querySelector("img");
        dispatchEvent(new CustomEvent("service:open", { detail: { index: i, from: img?.getBoundingClientRect() ?? card.getBoundingClientRect() } }));
      };
      card.addEventListener("pointermove", move);
      card.addEventListener("pointerleave", leave);
      card.addEventListener("click", click);
      offs.push(() => { card.removeEventListener("pointermove", move); card.removeEventListener("pointerleave", leave); card.removeEventListener("click", click); });
    });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      offs.forEach((f) => f());
      cancelAnimationFrame(raf);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section ref={ref} className="handoff" id="handoff" data-scroll-stop="1.4" aria-label="From the tray to what we build">
      <div className="handoff-pin">
        <ul className="deck" aria-label="Services">
          {KINDS.map((k, i) => (
            <li key={k.name} className="deck-slot" style={{ "--i": i } as CSSProperties}>
              <a
                href={`#service-${k.slug}`}
                className="deck-card"
                data-roll={FAN[i]}
                style={{ "--c": k.colour, "--r": `${FAN[i]}deg`, "--i": i } as CSSProperties}
                aria-label={`${k.name}: ${k.blurb} Open details.`}
              >
                <span className="deck-photo" aria-hidden="true">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={k.photo} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="deck-shine" aria-hidden="true" />
                <span className="deck-num" aria-hidden="true">0{i + 1}</span>
                <span className="deck-body" aria-hidden="true">
                  <span className="deck-name">{k.name}</span>
                  <span className="deck-blurb">{k.blurb}</span>
                </span>
                <span className="deck-go" aria-hidden="true">
                  <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" /></svg>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <p className="return-step">Ship to your stack</p>
        <div className="handoff-morph" data-dark-zone>
          <div className="handoff-title">
            <p className="handoff-kicker"><span aria-hidden="true" />Services</p>
            <h2 className="handoff-word" id="build-title">What we build</h2>
            <p className="handoff-lead">Four kinds of work. Most engagements combine two or three, starting with one process your team already runs every day.</p>
          </div>
        </div>
        <div className="stack-shade" aria-hidden="true" />
      </div>
    </section>
  );
}
