"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * A section's top edge that morphs as it scrolls in: a soft dome → a travelling wave → a flat line.
 * The shape is drawn in a 1000×200 box; the fill continues into the section below.
 */
const DOME = [0, 200, 220, 200, 300, 14, 520, 14, 740, 14, 800, 200, 1000, 200];
const WAVE = [0, 170, 200, 100, 380, 60, 540, 110, 700, 160, 840, 120, 1000, 150];
const FLAT = [0, 200, 250, 200, 400, 200, 500, 200, 650, 200, 800, 200, 1000, 200];

function path(t: number) {
  // t: 1 = dome, 0.5 = wave, 0 = flat
  const a = t > 0.5 ? WAVE : FLAT, b = t > 0.5 ? DOME : WAVE;
  const k = t > 0.5 ? (t - 0.5) * 2 : t * 2;
  const v = a.map((x, i) => (x + (b[i] - x) * k).toFixed(1));
  return `M${v[0]},${v[1]} C${v[2]},${v[3]} ${v[4]},${v[5]} ${v[6]},${v[7]} C${v[8]},${v[9]} ${v[10]},${v[11]} ${v[12]},${v[13]} L1000,201 L0,201Z`;
}

/** rest: the shape it settles on once scrolled in (0 = flat). An edge at the very bottom of the page never scrolls past, so it rests on a wave. */
export function MorphEdge({ fill, behind = "transparent", end = "top 25%", rest = 0 }: { fill: string; behind?: string; end?: string; rest?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const shape = useRef<SVGPathElement>(null);

  useEffect(() => {
    const el = wrap.current!, p = shape.current!;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      p.setAttribute("d", path(rest));
      return;
    }
    p.setAttribute("d", path(1));
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top bottom",
      end,
      scrub: true,
      onUpdate: (self) => p.setAttribute("d", path(1 - self.progress * (1 - rest))),
    });
    return () => st.kill();
  }, [end, rest]);

  return (
    <div ref={wrap} className="morph-edge" style={{ background: behind }} aria-hidden="true">
      <svg viewBox="0 0 1000 200" preserveAspectRatio="none">
        <path ref={shape} d={path(1)} fill={fill} />
      </svg>
    </div>
  );
}
