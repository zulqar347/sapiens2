"use client";

import { useRef, type ReactNode } from "react";
import { media } from "@/lib/media";
import { Magnetic } from "@/components/ui/Magnetic";

type Product = { title: string; text: string; list: string[]; detail: string; glyph: ReactNode; id?: string };

const PRODUCTS: Product[] = [
  {
    title: "Custom agents",
    text: "One agent for one job, built on your data and your rules. Good for work that repeats every day but still needs judgment.",
    list: ["Support ticket triage", "Invoice matching", "Lead research"],
    detail: "You bring one process; we build the agent, its tools and its limits.",
    glyph: (
      <svg className="glyph" viewBox="0 0 40 40" aria-hidden="true"><rect x="6" y="6" width="28" height="28" rx="7" fill="none" stroke="#e48a1c" strokeWidth="2" /><path d="M14 17l-3 3 3 3M26 17l3 3-3 3M22 14l-4 12" fill="none" stroke="#0a0a0a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ),
  },
  {
    title: "Autonomous ops",
    text: "Testing before launch and monitoring after it. Every action is logged, and you decide which ones need a person to approve.",
    list: ["Evaluation suites", "Live run logs", "Approval rules"],
    detail: "Every run leaves a log a person can read.",
    glyph: (
      <svg className="glyph" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="14" fill="none" stroke="#e48a1c" strokeWidth="2" /><path d="M13 20.5l4.5 4.5L27 15.5" fill="none" stroke="#0a0a0a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ),
  },
  {
    title: "Multi-agent systems",
    text: "Several agents with clear roles that hand work to each other, for processes that cross teams and take days, not minutes.",
    list: ["Planner and reviewer roles", "Handoffs between teams", "Escalation to people"],
    detail: "A reviewer checks each handoff before the work moves on.",
    glyph: (
      <svg className="glyph" viewBox="0 0 40 40" aria-hidden="true"><circle cx="11" cy="12" r="4" fill="#e48a1c" /><circle cx="29" cy="12" r="4" fill="none" stroke="#0a0a0a" strokeWidth="2" /><circle cx="20" cy="29" r="4" fill="none" stroke="#0a0a0a" strokeWidth="2" /><path d="M15 12h10M27 15.5l-5 10M13 15.5l5 10" fill="none" stroke="#0a0a0a" strokeWidth="2" strokeLinecap="round" /></svg>
    ),
  },
  {
    id: "systems",
    title: "Systems integration",
    text: "Agents connected to the tools you already use, with scoped permissions and an audit trail for every read and write.",
    list: ["CRM and ERP", "Data warehouse", "Team chat"],
    detail: "Scoped access per tool, and a record of every read and write.",
    glyph: (
      <svg className="glyph" viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="8" width="12" height="10" rx="3" fill="none" stroke="#0a0a0a" strokeWidth="2" /><rect x="23" y="22" width="12" height="10" rx="3" fill="none" stroke="#0a0a0a" strokeWidth="2" /><path d="M17 13h5a4 4 0 0 1 4 4v5" fill="none" stroke="#e48a1c" strokeWidth="2" strokeLinecap="round" /><circle cx="26" cy="22" r="2.2" fill="#e48a1c" /></svg>
    ),
  },
];

const MAX_TILT = 5; // degrees

function ProductCard({ p, i }: { p: Product; i: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const m = media.cards[i];

  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function onMove(e: React.PointerEvent) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    if (reduce()) return;
    // the WebGL slab behind the card reads these and tilts with it
    const tx = ((0.5 - y) * 2 * MAX_TILT).toFixed(2), ty = ((x - 0.5) * 2 * MAX_TILT).toFixed(2);
    el.dataset.tiltX = tx;
    el.dataset.tiltY = ty;
    el.style.setProperty("--rx", `${tx}deg`);
    el.style.setProperty("--ry", `${ty}deg`);
  }
  function start() {
    ref.current?.classList.add("is-hot");
    if (video.current && !reduce()) video.current.play().catch(() => {});
  }
  function end() {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("is-hot");
    el.dataset.tiltX = "0";
    el.dataset.tiltY = "0";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    video.current?.pause();
  }

  return (
    <li
      ref={ref}
      className="product-card"
      id={p.id}
      tabIndex={0}
      onPointerEnter={start}
      onPointerMove={onMove}
      onPointerLeave={end}
      onFocus={start}
      onBlur={end}
    >
      <span className="pc-spot" aria-hidden="true" />
      <div className="pc-media" aria-hidden="true">
        {m ? (
          <video ref={video} src={m.video} poster={m.poster} muted loop playsInline preload="none" />
        ) : (
          <div className={`pc-placeholder pc-ph-${i}`}>{p.glyph}</div>
        )}
        <p className="pc-detail">{p.detail}</p>
      </div>
      <div className="pc-body">
        {m && p.glyph}
        <h3>{p.title}</h3>
        <p>{p.text}</p>
      </div>
      <ul>
        {p.list.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </li>
  );
}

export function Products() {
  return (
    <section className="products" id="products" aria-labelledby="products-title">
      <div className="products-head" data-reveal data-reveal-start="top 90%">
        <h2 id="products-title" className="rv-wipe">What we build</h2>
        <p className="lead">Four kinds of work. Most engagements combine two or three, starting with one process your team already runs every day.</p>
      </div>
      <ul className="product-grid">
        {PRODUCTS.map((p, i) => <ProductCard key={p.title} p={p} i={i} />)}
      </ul>
      <div className="products-foot" id="start">
        <p>Not sure where to start? Most projects begin with one process and one agent.</p>
        <Magnetic>
          <a className="cta" href="#agent">
            Launch a project
            <span className="cta-arrow" aria-hidden="true">
              <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </a>
        </Magnetic>
      </div>
    </section>
  );
}
