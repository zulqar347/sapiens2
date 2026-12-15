"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { KINDS, buildsOfKind } from "@/lib/builds";
import { lockScroll } from "@/lib/scroll";

type Open = { index: number; from: DOMRect | null };

/**
 * Full-screen details for one of the four services, opened from a deck card (or a #service-… link).
 * The card's photo grows from where it was into the sheet's big photo (a FLIP done with the Web Animations API),
 * then the text rises in. Escape, the close button or the backdrop close it; it shrinks back into its card.
 */
export function ServiceDetail() {
  const [open, setOpen] = useState<Open | null>(null);
  const [shown, setShown] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const reduce = useRef(false);

  const close = useCallback(() => {
    if (!open) return;
    const card = document.querySelectorAll<HTMLElement>(".deck-card img")[open.index];
    const to = card?.getBoundingClientRect();
    const visible = to && to.bottom > 0 && to.top < innerHeight && to.width > 0;
    setShown(false);
    const done = () => {
      setOpen(null);
      lockScroll(false);
      document.documentElement.classList.remove("service-open");
      lastFocus.current?.focus({ preventScroll: true });
      if (location.hash.startsWith("#service-")) history.replaceState(null, "", location.pathname + location.search);
    };
    const ph = photoRef.current;
    if (ph && visible && !reduce.current) flip(ph, to!, true).finished.then(done, done);
    else setTimeout(done, reduce.current ? 0 : 320);
  }, [open]);

  // open from a deck card (custom event) or from a #service-<slug> link
  useEffect(() => {
    reduce.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<{ index: number; from: DOMRect }>).detail;
      lastFocus.current = document.activeElement as HTMLElement;
      setOpen({ index: d.index, from: d.from });
      history.replaceState(null, "", `#service-${KINDS[d.index].slug}`);
    };
    const fromHash = () => {
      const m = location.hash.match(/^#service-(.+)$/);
      const i = m ? KINDS.findIndex((k) => k.slug === m[1]) : -1;
      if (i >= 0) setOpen((o) => (o?.index === i ? o : { index: i, from: null }));
    };
    addEventListener("service:open", onOpen);
    addEventListener("hashchange", fromHash);
    fromHash();
    return () => { removeEventListener("service:open", onOpen); removeEventListener("hashchange", fromHash); };
  }, []);

  // entrance: lock the page, grow the photo out of the card, then show the text
  useEffect(() => {
    if (!open) return;
    lockScroll(true);
    document.documentElement.classList.add("service-open");
    const ph = photoRef.current!;
    const raf = requestAnimationFrame(() => {
      setShown(true);
      if (open.from && !reduce.current) flip(ph, open.from, false);
      sheetRef.current?.querySelector<HTMLElement>(".sd-close")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  // keyboard: Escape closes, Tab stays inside
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab") return;
      const f = [...(sheetRef.current?.querySelectorAll<HTMLElement>("a[href],button") ?? [])];
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;
  const k = KINDS[open.index];
  const examples = buildsOfKind(open.index);
  const next = (open.index + 1) % KINDS.length;

  return (
    <div
      ref={sheetRef}
      className={`sd ${shown ? "is-shown" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sd-title"
      data-lenis-prevent
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="sd-sheet">
        <div className="sd-photo" ref={photoRef}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={k.photo} alt="" />
          <span className="sd-photo-num" aria-hidden="true">0{open.index + 1}</span>
        </div>

        <div className="sd-body">
          <p className="sd-kicker"><span aria-hidden="true" />Service 0{open.index + 1} of {KINDS.length}</p>
          <h2 className="sd-title" id="sd-title">{k.name}</h2>
          <p className="sd-about">{k.about}</p>

          <h3 className="sd-h">What you get</h3>
          <ul className="sd-chips">
            {k.delivers.map((d, j) => <li key={d} style={{ "--j": j } as CSSProperties}>{d}</li>)}
          </ul>

          <h3 className="sd-h">Examples</h3>
          <ul className="sd-examples">
            {examples.map(({ b, i }, j) => (
              <li key={b.name} style={{ "--j": j } as CSSProperties}>
                <button
                  type="button"
                  className="sd-ex"
                  onClick={() => {
                    close();
                    setTimeout(() => dispatchEvent(new CustomEvent("build:open", { detail: { index: i } })), reduce.current ? 0 : 700);
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={b.photo} alt="" loading="lazy" />
                  <span>{b.name}</span>
                </button>
              </li>
            ))}
          </ul>

          <p className="sd-guard"><strong>Guardrail</strong>{k.detail}</p>

          <div className="sd-actions">
            <a className="cta" href="#agent" onClick={() => close()}>
              Talk to Maya
              <span className="cta-arrow" aria-hidden="true">
                <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </a>
            <button
              type="button"
              className="sd-next"
              onClick={() => { setShown(false); setTimeout(() => { setOpen({ index: next, from: null }); history.replaceState(null, "", `#service-${KINDS[next].slug}`); }, 260); }}
            >
              Next: {KINDS[next].name} <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        <button type="button" className="sd-close" aria-label="Close" onClick={close}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
        </button>
      </div>
    </div>
  );
}

/** Animate `el` between its own box and `rect` (reverse: towards the rect). Uses transform, so it stays on the compositor. */
function flip(el: HTMLElement, rect: DOMRect, reverse: boolean) {
  const to = el.getBoundingClientRect();
  const sx = rect.width / to.width, sy = rect.height / to.height;
  const dx = rect.left - to.left, dy = rect.top - to.top;
  const away = { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})`, borderRadius: "18px" };
  const home = { transform: "none", borderRadius: getComputedStyle(el).borderRadius };
  return el.animate(reverse ? [home, away] : [away, home], {
    duration: reverse ? 560 : 820,
    easing: "cubic-bezier(.7,0,.2,1)",
    fill: reverse ? "forwards" : "none",
  });
}
