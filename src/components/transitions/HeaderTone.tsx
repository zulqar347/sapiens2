"use client";

import { useEffect } from "react";
import { pageBox, scrollTop } from "@/lib/scroll";

/** Switches the fixed header to its dark style while a dark section ([data-dark-zone]) sits under it, and back to
 *  light (with a white fade) when a white section ([data-light-zone]) slides over that dark one. */
export function HeaderTone() {
  useEffect(() => {
    const html = document.documentElement;
    let raf = 0;
    const check = () => {
      raf = 0;
      const y = 36;
      let dark = false;
      let bare = false;
      const light = [...document.querySelectorAll<HTMLElement>("[data-light-zone]")].some((el) => {
        const b = pageBox(el), t = b.top - scrollTop(), r = { top: t, bottom: t + b.height, height: b.height };
        return r.top <= y && r.bottom >= y && r.height > 0;
      });
      for (const el of document.querySelectorAll<HTMLElement>("[data-dark-zone]")) {
        const b = pageBox(el), t = b.top - scrollTop(), r = { top: t, bottom: t + b.height, height: b.height };
        if (r.top > y || r.bottom < y || r.height === 0) continue;
        const raw = el.style.getPropertyValue("--m");
        const m = raw === "" ? 1 : Number(raw);
        if (m > 0.82) dark = true;
        else if (m > 0.02) bare = true; // mid-morph: the paper fade would draw a light band over the iris
      }
      if (light) dark = bare = false;
      html.classList.toggle("on-dark", dark);
      html.classList.toggle("header-bare", bare && !dark);
      html.classList.toggle("on-white", light);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(check); };
    check();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    addEventListener("headertone", on);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      removeEventListener("headertone", on);
      html.classList.remove("on-dark", "header-bare", "on-white");
    };
  }, []);
  return null;
}
