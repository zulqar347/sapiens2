"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Magnetic } from "@/components/ui/Magnetic";
import { KINDS } from "@/lib/builds";

export function BrandMark({ small }: { small?: boolean }) {
  if (small) {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="#13306e" /><path d="M32 17.5 44.5 24.7v14.6L32 46.5 19.5 39.3V24.7Z" fill="#fff" /></svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lgA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#bcd1ef" /><stop offset=".5" stopColor="#13306e" /><stop offset="1" stopColor="#0a1f44" /></linearGradient>
        <linearGradient id="lgB" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e3eefa" /><stop offset="1" stopColor="#0a1f44" /></linearGradient>
      </defs>
      <path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="url(#lgA)" />
      <path d="M32 3 57 17.5 44.5 24.7 32 17.5 19.5 24.7 7 17.5Z" fill="#d3e2f6" opacity=".75" />
      <path d="M57 17.5v29L44.5 39.3V24.7Z" fill="#13306e" opacity=".55" />
      <path d="M32 17.5 44.5 24.7v14.6L32 46.5 19.5 39.3V24.7Z" fill="#fff" />
      <path d="M32 17.5 44.5 24.7v14.6L32 46.5 19.5 39.3V24.7Z" fill="none" stroke="url(#lgB)" strokeWidth="1.5" />
      <path d="M32 3 57 17.5v29L32 61 7 46.5v-29Z" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1" />
    </svg>
  );
}

/** The header hides while you scroll down and comes back as soon as you scroll up (always shown near the top,
 *  and whenever it holds keyboard focus). */
export function SiteHeader() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current!;
    let last = scrollY, y = last, hidden = false, raf = 0;
    const set = (h: boolean) => {
      if (h === hidden) return;
      hidden = h;
      el.style.transform = h ? "translateY(-130%)" : "";
    };
    const update = () => {
      raf = 0;
      const dy = y - last;
      if (y < 80 || el.contains(document.activeElement)) set(false);
      else if (dy > 6) set(true);
      else if (dy < -6) set(false);
      if (Math.abs(dy) > 6 || y < 80) last = y;
    };
    // scrollY is read here, not in the frame callback: there it would follow other scripts' style writes and force a restyle
    const onScroll = () => { y = scrollY; if (!raf) raf = requestAnimationFrame(update); };
    const onFocus = () => set(false);
    addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", onScroll);
      el.removeEventListener("focusin", onFocus);
    };
  }, []);

  return (
    <header className="site-header" ref={ref}>
      <a className="brand" href="#top" aria-label="Sapiens Square, back to top">
        <BrandMark />
        <span className="brand-name">Sapiens<br />Square</span>
      </a>
      <nav className="nav" aria-label="Primary">
        <ul>
          <li><a className="nav-link" href="#products">Services</a></li>
          <li><a className="nav-link" href="#agent">Agents</a></li>
          <li><a className="nav-link" href="#systems">Systems</a></li>
          <li><a className="nav-link" href="#">Labs</a></li>
        </ul>
        <Magnetic strength={0.18}>
          <a className="launch" href="#start">
            Launch Project
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </a>
        </Magnetic>
      </nav>
    </header>
  );
}

const WORD = "Sapiens Square";
const FT_LINKS: [string, string][] = [["What we build", "#products"], ["Talk to Maya", "#agent"], ["How we work", "#how"], ["Clients", "#clients"], ["Start a project", "#start"]];

/** The footer: a night panel that rises like the site's cards, a slow marquee of what we build, a live "agents on
 *  shift" clock in the visitor's own time, and a giant wordmark whose letters rise in (then lift on hover). */
export function SiteFooter() {
  const clock = useRef<HTMLTimeElement>(null);

  useEffect(() => {
    const fmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
    const tick = () => { if (clock.current) clock.current.textContent = fmt.format(new Date()); };
    tick(); // set after mount, so server and client markup match
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  const kinds = KINDS.map((k) => k.name);
  return (
    <footer className="site-footer ft" data-reveal data-reveal-start="top 80%" data-dark-zone>
      <div className="ft-in">
        <div className="ft-top">
          <h2 className="ft-line">
            <span className="ft-l"><span>While you sleep,</span></span>
            <span className="ft-l"><span>your business keeps working.</span></span>
          </h2>
          <Magnetic>
            <a className="cta ft-cta" href="#start">
              Launch a project
              <span className="cta-arrow" aria-hidden="true">
                <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </a>
          </Magnetic>
        </div>

        <div className="ft-mid">
          <p className="ft-shift"><i className="ft-dot" aria-hidden="true" />Agents on shift · <time ref={clock} /> your time</p>
          <nav className="ft-nav" aria-label="Footer">
            <ul>{FT_LINKS.map(([t, h]) => <li key={h}><a href={h}><span>{t}</span></a></li>)}</ul>
          </nav>
        </div>

        <div className="ft-marquee" aria-hidden="true">
          <div className="ft-mq">
            {/* two identical halves (each the kinds twice, wider than a wide screen); sliding by -50% loops seamlessly */}
            {[0, 1].map((r) => <span key={r}>{[...kinds, ...kinds].map((n, j) => <span key={j}>{n}<i>⬢</i></span>)}</span>)}
          </div>
        </div>

        <p className="ft-word" aria-label={WORD}>
          {[...WORD].map((c, i) => <span key={i} className={c === " " ? "sp" : "ch"} style={{ "--i": i } as CSSProperties} aria-hidden="true">{c === " " ? "" : c}</span>)}
        </p>

        <div className="ft-base">
          <a className="brand" href="#top" aria-label="Sapiens Square, back to top">
            <BrandMark small />
            <span className="brand-name">© 2026 Sapiens Square</span>
          </a>
          <a className="ft-up" href="#top">Back to top <span aria-hidden="true">↑</span></a>
        </div>
      </div>
    </footer>
  );
}
