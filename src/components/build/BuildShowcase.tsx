"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { BUILDS, KINDS, firstOfKind } from "@/lib/builds";
import { lockScroll, pageBox, scrollTop, scrollToY } from "@/lib/scroll";

const N = BUILDS.length;
const pad = (i: number) => String(i + 1).padStart(2, "0");

/** the giant name sits either side of the card: the card's centre x and its half width plus a gap, on the 1440 grid */
const HERO_X = 695, SIDE = 226 + 26;
/** one-word names, split where both halves still read */
const SPLIT: Record<string, string> = { Handoffs: "Hand|offs", Warehouse: "Ware|house", Approvals: "Appro|vals", Escalation: "Escal|ation" };
/** stage colours per kind: the brand guide's dark mode (#0f1d1b cards, #091110 background, #1d3531 borders), light text, one accent each */
const THEMES: Record<string, string>[] = [
  { A: "#0f1d1b", B: "#16302b", Deep: "#091110", Glow: "#1d3531", Ink: "#e8f3f0", Sub: "#9fb5b0", Esp: "#091110", Gold: "#3ab394", Tip: "#3ab394", Sh: "#000000", Disc: "#e8f3f0", Hex: "#091110", dark: "1" },
  { A: "#0f1d1b", B: "#16302b", Deep: "#091110", Glow: "#1d3531", Ink: "#e8f3f0", Sub: "#9fb5b0", Esp: "#091110", Gold: "#3ab394", Tip: "#2a8fa8", Sh: "#000000", Disc: "#e8f3f0", Hex: "#091110", dark: "1" },
  { A: "#0f1d1b", B: "#16302b", Deep: "#091110", Glow: "#1d3531", Ink: "#e8f3f0", Sub: "#9fb5b0", Esp: "#091110", Gold: "#3ab394", Tip: "#dce8e4", Sh: "#000000", Disc: "#e8f3f0", Hex: "#091110", dark: "1" },
  { A: "#0f1d1b", B: "#16302b", Deep: "#091110", Glow: "#1d3531", Ink: "#e8f3f0", Sub: "#9fb5b0", Esp: "#091110", Gold: "#3ab394", Tip: "#ffffff", Sh: "#000000", Disc: "#e8f3f0", Hex: "#091110", dark: "1" },
];

/**
 * "What we build" as a showcase stage: one build at a time, a floating photo card over its giant name, the details
 * around the edges. While the stage fills the screen, each wheel gesture (or arrow, thumb, key, swipe) moves one build:
 * the card swings out and the next swings in, the letters sink and rise, the panel text slides through its masks and
 * the colours change. At the first and last build a new gesture scrolls the page on. Clicking the card opens its details.
 */
export function BuildShowcase() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const section = ref.current!;
    const $ = <E extends HTMLElement = HTMLElement>(s: string) => section.querySelector<E>(s)!;
    const $$ = <E extends HTMLElement = HTMLElement>(s: string) => [...section.querySelectorAll<E>(s)];
    const pin = $(".bsh-pin"), giant = $(".bsh-giant"), float = $(".bsh-float"), shadow = $(".bsh-shadow");
    const layers = $$(".bsh-layer"), thumbs = $$(".bsh-thumb"), track = $(".bsh-trk"), rail = $(".bsh-rail"), pill = $(".bsh-pill");
    const prevBtn = $<HTMLButtonElement>(".bsh-arrow[data-step='-']"), nextBtn = $<HTMLButtonElement>(".bsh-arrow[data-step='+']");
    const live = $(".bsh-live"), detail = $(".bsh-detail"), openBtn = $(".bsh-open");
    const html = document.documentElement;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobileMQ = matchMedia("(max-width: 820px), (max-aspect-ratio: 1/1)");
    const u = () => Math.min(innerWidth / 1440, innerHeight / 900) * (mobileMQ.matches ? 1.6 : 1);

    let cur = 0, busy = false, queued: number | null = null, token = 0, isOpen = false, introDone = false;

    /* ───── colours: text and accents switch (their text is mid-slide), the background cross-fades ───── */
    const bgs = $$(".bsh-bg");
    let bgi = 0;
    const BG = ["A", "B", "Deep", "Glow"];
    const theme = (i: number, instant = false) => {
      const t = THEMES[BUILDS[i].kind];
      if (instant) section.classList.add("notr");
      if (!instant) bgi = 1 - bgi;
      const bg = bgs[bgi];
      for (const k of BG) bg.style.setProperty(`--t${k}`, t[k]);
      bgs.forEach((b) => b.classList.toggle("is-on", b === bg));
      for (const k in t) if (k !== "dark") section.style.setProperty(`--t${k}`, t[k]);
      section.style.setProperty("--m", t.dark); // HeaderTone: dark header only over the dark themes
      dispatchEvent(new Event("headertone"));
      if (instant) { void section.offsetWidth; section.classList.remove("notr"); }
    };

    /* ───── the giant name, in two halves on either side of the card (one line above it on phones):
       one span per letter, in one mask per word ───── */
    const halves = (name: string) => {
      const s = SPLIT[name];
      if (s) return s.split("|");
      const i = name.indexOf(" ");
      return i < 0 ? [name, ""] : [name.slice(0, i), name.slice(i + 1)];
    };
    const probe = document.createElement("span");
    probe.className = "bsh-probe";
    pin.append(probe);
    const words = (el: HTMLElement, name: string, hidden: boolean) => {
      const chars: HTMLElement[] = [];
      el.replaceChildren();
      el.classList.toggle("joined", name in SPLIT);
      halves(name).forEach((part, hi) => {
        const half = document.createElement("span");
        half.className = hi ? "g gr" : "g gl";
        el.append(half);
        part.split(" ").filter(Boolean).forEach((w, wi) => {
          if (wi) { const sp = document.createElement("span"); sp.className = "sp"; half.append(sp); }
          const we = document.createElement("span");
          we.className = "w";
          for (const ch of w) {
            const c = document.createElement("span");
            c.className = "ch";
            c.textContent = ch;
            c.style.setProperty("--i", String(chars.length));
            if (hidden) c.style.transform = "translateY(105%)";
            we.append(c);
            chars.push(c);
          }
          half.append(we);
        });
      });
      return chars;
    };
    const sizeGiant = (name: string) => {
      words(probe, name, false);
      if (mobileMQ.matches) {
        const em = probe.offsetWidth / 100; // layout width: the section may be scaled while it slides in
        giant.style.fontSize = `${Math.min(96 * u(), Math.min(innerWidth * 0.94, 640 * u()) / em).toFixed(1)}px`;
        return;
      }
      // each half fills the room on its side of the card, both at one size
      const U = u(), X = (x: number) => innerWidth / 2 + (x - 720) * U;
      const [l, r] = [...probe.children].map((h) => (h as HTMLElement).offsetWidth / 100 || 0.01);
      const roomL = X(HERO_X - SIDE) - innerWidth * 0.03, roomR = innerWidth * 0.97 - X(HERO_X + SIDE);
      giant.style.fontSize = `${Math.min(170 * U, roomL / l, roomR / r).toFixed(1)}px`;
    };
    const buildGiant = (name: string, hidden: boolean) => { sizeGiant(name); return words(giant, name, hidden); };

    /* ───── text around the stage ([data-f] slots; the ones in a .mask slide) ───── */
    const fields = (i: number): Record<string, string> => {
      const b = BUILDS[i], k = KINDS[b.kind];
      return {
        kind: k.name, count: `${pad(i)} / ${N}`, num: pad(i), name: b.name, title: b.title, text: b.text,
        inc0: b.includes[0], inc1: b.includes[1], inc2: b.includes[2], guard: k.detail, short: k.short,
      };
    };
    const slots = $$("[data-f]");
    const slideText = (el: HTMLElement, text: string) => {
      el.getAnimations().forEach((a) => a.cancel());
      el.animate([{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(-100%)", opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" })
        .onfinish = () => {
          el.textContent = text;
          el.animate([{ transform: "translateY(100%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }], { duration: 420, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
        };
    };
    const fill = (i: number, animate: boolean) => {
      const f = fields(i), tk = token;
      for (const el of slots) {
        const v = f[el.dataset.f!];
        if (animate && el.parentElement!.classList.contains("mask")) slideText(el, v);
        else if (animate && el.classList.contains("bsh-desc")) {
          el.animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 600, easing: "ease" });
          setTimeout(() => { if (tk === token) el.textContent = v; }, 240);
        } else el.textContent = v;
      }
    };

    /* ───── selector: the rail keeps the current thumb in view, the white pill glides behind it ───── */
    let pillAnim: Animation | null = null;
    const placeRail = (instant: boolean) => {
      const th = thumbs[cur];
      const c = th.offsetLeft + th.offsetWidth / 2;
      const maxOff = Math.max(0, track.scrollWidth - rail.clientWidth + 36 * u());
      track.style.transform = `translateX(${-Math.max(0, Math.min(c - rail.clientWidth / 2, maxOff))}px)`;
      const x = c - pill.offsetWidth / 2;
      if (instant || reduce) {
        pillAnim?.cancel();
        pill.style.transform = `translateX(${x}px)`;
      } else {
        const m = getComputedStyle(pill).transform;
        const from = m && m !== "none" ? new DOMMatrix(m).m41 : x;
        pillAnim?.cancel();
        pillAnim = pill.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${x}px)` }], { duration: 750, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
      }
      prevBtn.disabled = cur === 0;
      nextBtn.disabled = cur === N - 1;
    };

    /* ───── changing build ───── */
    function go(next: number) {
      if (next < 0 || next >= N || next === cur) return;
      if (busy) { queued = next; return; }
      const prev = cur, dir = next > prev ? 1 : -1;
      cur = next;
      const tk = ++token, b = BUILDS[cur];
      thumbs[prev].classList.remove("is-cur");
      thumbs[prev].removeAttribute("aria-current");
      thumbs[cur].classList.add("is-cur");
      thumbs[cur].setAttribute("aria-current", "true");
      section.style.setProperty("--p", String(cur / (N - 1)));
      live.textContent = `${pad(cur)} of ${N}: ${b.title}.`;
      theme(cur, reduce);
      placeRail(reduce);

      if (reduce) {
        layers[prev].classList.remove("is-on");
        layers[cur].classList.add("is-on");
        fill(cur, false);
        buildGiant(b.name, false);
        return;
      }
      busy = true;
      fill(cur, true);
      shadow.animate([{ opacity: 1 }, { opacity: 0.35, offset: 0.4 }, { opacity: 1 }], { duration: 1100, easing: "ease-in-out" });

      const oldL = layers[prev], newL = layers[cur];
      const outA = oldL.animate(
        [{ transform: "translateX(0) rotate(0deg)", opacity: 1 }, { transform: `translateX(${-dir * 34}%) rotate(${-dir * 7}deg)`, opacity: 0 }],
        { duration: 380, easing: "cubic-bezier(.45,0,.55,1)", fill: "forwards" },
      );
      outA.onfinish = () => { oldL.classList.remove("is-on"); outA.cancel(); };
      newL.classList.add("is-on");
      const inA = newL.animate(
        [{ transform: `translateX(${dir * 34}%) rotate(${dir * 7}deg)`, opacity: 0 }, { transform: "translateX(0) rotate(0deg)", opacity: 1 }],
        { duration: 820, delay: 380, easing: "cubic-bezier(.22,1,.36,1)", fill: "both" },
      );

      const oldChars = [...giant.querySelectorAll<HTMLElement>(".ch")];
      let sinkLast: Animation | null = null;
      oldChars.forEach((ch, k) => {
        sinkLast = ch.animate([{ transform: getComputedStyle(ch).transform, opacity: 1 }, { transform: "translateY(105%) rotate(-10deg)", opacity: 0.4 }], { duration: 340, delay: k * 16, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" });
      });
      const raise = () => {
        if (tk !== token) return;
        buildGiant(b.name, true).forEach((ch, k) => {
          ch.animate([{ transform: "translateY(110%) rotate(14deg) scaleY(1.25)", opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "translateY(0) rotate(0deg) scaleY(1)", opacity: 1 }], { duration: 900, delay: k * 36, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
        });
      };
      if (sinkLast) (sinkLast as Animation).onfinish = raise;
      else raise();

      inA.onfinish = () => {
        inA.cancel(); // its end state is the resting state
        busy = false;
        const q = queued;
        queued = null;
        if (q !== null && q !== cur) go(q);
      };
    }

    /* ───── wheel: one scroll, one build (the page only moves on past the first or last build).
       A scroll is a run of wheel events in one direction with no pause over 200ms: a trackpad flick with all its
       momentum, or one turn of the wheel. Only a clear new push inside the momentum counts as a second scroll. ───── */
    const docked = () => Math.abs(section.getBoundingClientRect().top) < 3;
    let lastWheel = 0, lastDir = 0, lastA = 0, lastStep = 0, gestureStart = 0, stepped = false, dockedSince = Infinity;
    const onWheel = (e: WheelEvent) => {
      const scale = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
      const dx = e.deltaX * scale, dy = e.deltaY * scale;
      const raw = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
      const a = Math.abs(raw);
      if (a < 0.5) return;
      const now = performance.now(), dir = Math.sign(raw);
      const push = a > lastA * 2.5 && a > 40 && now - lastStep > 900;
      if (now - lastWheel > 200 || dir !== lastDir || push) { gestureStart = now; stepped = false; }
      lastWheel = now;
      lastDir = dir;
      lastA = a;
      if (isOpen || html.classList.contains("scroll-locked") || !docked()) { dockedSince = Infinity; return; }
      if (dockedSince === Infinity) dockedSince = now;
      const carried = gestureStart < dockedSince; // the scroll that brought the page here doesn't also step
      const atEnd = (dir > 0 && cur === N - 1) || (dir < 0 && cur === 0);
      if (atEnd && !carried && !stepped) return; // a new scroll at either end: let the page move on
      e.preventDefault();
      e.stopPropagation(); // keep it from Lenis (window, bubble phase)
      if (carried || stepped) return;
      stepped = true;
      lastStep = now;
      go(cur + dir);
    };

    /* ───── keys, swipe, clicks ───── */
    const onKey = (e: KeyboardEvent) => {
      if (isOpen) {
        if (e.key === "Escape") setOpen(false);
        else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go((cur + (e.key === "ArrowRight" ? 1 : -1) + N) % N); }
        return;
      }
      if (!docked() || html.classList.contains("scroll-locked")) return;
      if ((e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); }
      else if (e.key === "Enter" && e.target === document.body) setOpen(true);
    };
    let tx = 0, ty = 0;
    const onTs = (e: TouchEvent) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; };
    const onTe = (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(isOpen ? (cur + (dx < 0 ? 1 : -1) + N) % N : cur + (dx < 0 ? 1 : -1));
    };
    const onClick = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      const t = el.closest<HTMLElement>("[data-go],[data-step],[data-dstep],.bsh-open,.bsh-open-act,.bsh-close,.bsh-details");
      if (!t) { if (isOpen && !detail.contains(el)) setOpen(false); return; } // a click beside the details closes them
      if (t.dataset.go) go(Number(t.dataset.go));
      else if (t.dataset.step) go(cur + (t.dataset.step === "+" ? 1 : -1));
      else if (t.dataset.dstep) go((cur + (t.dataset.dstep === "+" ? 1 : -1) + N) % N);
      else if (t.classList.contains("bsh-open")) setOpen(!isOpen);
      else if (t.classList.contains("bsh-open-act")) setOpen(true);
      else if (t.classList.contains("bsh-close")) setOpen(false);
      else {
        setOpen(false);
        dispatchEvent(new CustomEvent("service:open", { detail: { index: BUILDS[cur].kind, from: layers[cur].getBoundingClientRect() } }));
      }
    };
    const sectionTop = () => section.getBoundingClientRect().top + scrollY;
    // "Examples" in a service sheet: show that build and open its details
    const onBuildOpen = (e: Event) => {
      scrollToY(sectionTop(), false);
      go((e as CustomEvent<{ index: number }>).detail.index);
      setTimeout(() => setOpen(true), 250);
    };
    // the header's "Systems" link lands on the stage: bring up the first integration build
    const onDocClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest?.('a[href="#systems"]')) setTimeout(() => go(firstOfKind(3)), 500);
    };

    /* ───── details: the card slides aside and the details come in beside it (page scroll is locked meanwhile) ───── */
    function setOpen(o: boolean) {
      if (o === isOpen) return;
      isOpen = o;
      section.classList.toggle("is-open", o);
      detail.inert = !o;
      openBtn.setAttribute("aria-expanded", String(o));
      lockScroll(o);
      if (o) requestAnimationFrame(() => $(".bsh-close").focus({ preventScroll: true }));
      else openBtn.focus({ preventScroll: true });
    }

    /* ───── float, tilt and parallax (eased toward the mouse), only while the section is on screen ───── */
    const pxEls = $$(".px");
    const fine = matchMedia("(pointer: fine)").matches;
    let mxT = 0, myT = 0, mx = 0, my = 0, raf = 0, visible = false;
    const pxLast = new Map<HTMLElement, string>();
    const onMove = (e: PointerEvent) => { mxT = (e.clientX / innerWidth) * 2 - 1; myT = (e.clientY / innerHeight) * 2 - 1; };
    const onLeave = () => { mxT = 0; myT = 0; };
    function tick(t: number) {
      if (!visible) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      mx += (mxT - mx) * 0.07;
      my += (myT - my) * 0.07;
      const uu = u();
      if (!mobileMQ.matches) for (const el of pxEls) {
        const d = Number(el.dataset.d || 0);
        const v = `${(-mx * d * uu).toFixed(1)}px ${(-my * d * 0.6 * uu).toFixed(1)}px`;
        if (pxLast.get(el) !== v) { pxLast.set(el, v); el.style.translate = v; }
      }
      const bob = introDone ? Math.sin((t / 1000) * ((Math.PI * 2) / 4.2)) : 0;
      float.style.transform = `translate3d(${(mx * 8 * uu).toFixed(2)}px,${(bob * -7 * uu).toFixed(2)}px,0) rotateY(${(mx * 9).toFixed(2)}deg) rotateX(${(-my * 5).toFixed(2)}deg)`;
      shadow.style.transform = `translate(-50%,-50%) scale(${(1 + bob * 0.05).toFixed(4)},1)`;
    }
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible && !raf && !reduce) raf = requestAnimationFrame(tick);
    });
    io.observe(section);

    /* ───── intro: plays once, as the stage docks ───── */
    const runIntro = () => {
      pin.classList.remove("pre");
      if (reduce) { introDone = true; return; }
      const uu = u();
      const fadeUp = (el: Element, delay: number, dist = 14) => {
        const base = el.classList.contains("bc") ? "translateX(-50%) " : ""; // keep the centring transform
        return el.animate(
        [{ opacity: 0, transform: `${base}translateY(${dist * uu}px)` }, { opacity: 1, transform: `${base}translateY(0)` }],
        { duration: 800, delay, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" },
      );
      };
      giant.querySelectorAll<HTMLElement>(".ch").forEach((ch, k) => {
        ch.animate([{ transform: "translateY(110%) rotate(14deg) scaleY(1.25)", opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "translateY(0) rotate(0deg) scaleY(1)", opacity: 1 }], { duration: 1100, delay: 120 + k * 50, easing: "cubic-bezier(.16,1,.3,1)", fill: "backwards" });
      });
      $(".bsh-shoe").animate([
        { opacity: 0, transform: "translate(-50%,-50%) translateY(-14%) scale(.94) rotate(-4deg)" },
        { opacity: 1, offset: 0.35 },
        { opacity: 1, transform: "translate(-50%,-50%) translateY(1.2%) scale(1.005) rotate(.4deg)", offset: 0.72 },
        { opacity: 1, transform: "translate(-50%,-50%)" },
      ], { duration: 1500, delay: 380, easing: "cubic-bezier(.33,1,.68,1)", fill: "backwards" });
      shadow.animate([{ opacity: 0, transform: "translate(-50%,-50%) scale(.5,.6)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1,1)" }], { duration: 1300, delay: 520, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
      fadeUp($(".bsh-acct"), 650);
      fadeUp($(".bsh-prod-title"), 720);
      $$(".bsh-head-row").forEach((r, k) => fadeUp(r, 800 + k * 90, 12));
      fadeUp($(".bsh-desc"), 1000);
      fadeUp($(".bsh-ship"), 1080);
      $$(".bsh-act").forEach((b, k) => fadeUp(b, 1120 + k * 70, 10));
      [prevBtn, ...thumbs, nextBtn].forEach((el, k) => {
        const lift = el.classList.contains("is-cur") ? `translateY(${-31 * uu}px) ` : "";
        el.animate([{ opacity: 0, transform: `${lift}scale(.55)` }, { opacity: 1, transform: `${lift}scale(1)` }], { duration: 700, delay: 760 + k * 55, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "backwards" });
      });
      pill.animate([{ clipPath: "inset(60% 0 0 0 round 999px)", opacity: 0 }, { clipPath: "inset(0 round 999px)", opacity: 1 }], { duration: 700, delay: 980, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
      setTimeout(() => { introDone = true; }, 1900);
    };
    let introRaf = 0, introPlayed = false;
    const onScroll = () => {
      if (introPlayed || introRaf) return;
      introRaf = requestAnimationFrame(() => {
        introRaf = 0;
        if (pageBox(section).top - scrollTop() < innerHeight * 0.25) { introPlayed = true; runIntro(); }
      });
    };

    const onResize = () => { sizeGiant(BUILDS[cur].name); placeRail(true); };

    // first build, no animation
    theme(0, true);
    fill(0, false);
    buildGiant(BUILDS[0].name, false);
    placeRail(true);
    thumbs[0].setAttribute("aria-current", "true");
    document.fonts?.ready.then(onResize);
    // the bold face can swap in after fonts.ready: when it does, the probe changes size, so measure again
    const fontRO = new ResizeObserver(() => sizeGiant(BUILDS[cur].name));
    fontRO.observe(probe);
    onScroll();

    addEventListener("wheel", onWheel, { capture: true, passive: false });
    addEventListener("keydown", onKey);
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onResize);
    addEventListener("build:open", onBuildOpen);
    document.addEventListener("click", onDocClick);
    if (fine && !reduce) { addEventListener("pointermove", onMove, { passive: true }); document.addEventListener("mouseleave", onLeave); }
    pin.addEventListener("touchstart", onTs, { passive: true });
    pin.addEventListener("touchend", onTe, { passive: true });
    pin.addEventListener("click", onClick);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(introRaf);
      io.disconnect();
      probe.remove();
      removeEventListener("wheel", onWheel, { capture: true });
      removeEventListener("keydown", onKey);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onResize);
      fontRO.disconnect();
      removeEventListener("build:open", onBuildOpen);
      document.removeEventListener("click", onDocClick);
      removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      pin.removeEventListener("touchstart", onTs);
      pin.removeEventListener("touchend", onTe);
      pin.removeEventListener("click", onClick);
      if (isOpen) lockScroll(false);
    };
  }, []);

  const hex = (
    <svg className="hx" viewBox="0 0 100 112" aria-hidden="true">
      <path d="M50 5 L93 30 L93 82 L50 107 L7 82 L7 30 Z" />
    </svg>
  );
  const at = (x: number, y: number) => ({ "--x": x, "--y": y }) as CSSProperties;

  return (
    <section ref={ref} className="build bsh" id="products" aria-label="What we build" data-dark-zone data-scroll-stop="">
      <span className="anchor" id="systems" style={{ top: 0 }} />
      <div className="bsh-track">
        <div className="bsh-pin pre" role="group" aria-roledescription="carousel" aria-label={`What we build: ${N} example builds. Scroll, swipe or use the arrow keys to change build.`}>
          <div className="bsh-bg" aria-hidden="true" />
          <div className="bsh-bg" aria-hidden="true" />
          {/* top left: the kind */}
          <div className="bsh-acct tl px" data-d="8" style={at(55, 16)}>
            <span className="bsh-hex acct-hex">{hex}<b className="mask"><span data-f="num" /></b></span>
            <span className="bsh-acct-meta">
              <span className="bsh-acct-l">Kind of build</span>
              <span className="bsh-acct-v mask"><span data-f="kind" /></span>
            </span>
            <span className="bsh-gold mask"><span data-f="short" /></span>
          </div>

          {/* top right: the build (what it includes is in the detail view) */}
          <aside className="bsh-prod tr px" data-d="8" style={at(1388, 18)}>
            <p className="bsh-prod-title">What we build</p>
            <div className="bsh-list">
              <div className="bsh-head-row">
                <span className="bsh-hex head-hex">{hex}<b className="mask"><span data-f="num" /></b></span>
                <span className="bsh-head-info">
                  <span className="bsh-name mask"><span data-f="name" /></span>
                  <span className="bsh-sub mask"><span data-f="title" /></span>
                </span>
              </div>
            </div>
          </aside>

          {/* the centrepiece: giant name, shadow, floating card (all twelve stacked; one shows) */}
          <div className="bsh-hero">
            <p className="bsh-giant px" data-d="14" aria-hidden="true" style={{ ...at(HERO_X, 362), "--side": SIDE } as CSSProperties} />
            <div className="bsh-shadow c" aria-hidden="true" style={at(700, 556)} />
            <div className="bsh-shoe c" style={at(695, 362)}>
              <div className="bsh-float">
                {BUILDS.map((b, i) => (
                  <figure key={b.name} className={`bsh-layer${i === 0 ? " is-on" : ""}`} aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={b.photo} alt="" loading="lazy" decoding="async" />
                    <figcaption>
                      <span className="bsh-card-kind">{KINDS[b.kind].short}</span>
                      <strong>{b.headline[0]}</strong>
                      <strong>{b.headline[1]}</strong>
                    </figcaption>
                  </figure>
                ))}
                <button type="button" className="bsh-open" aria-expanded="false" aria-label="Show the details of this build">
                  <span className="bsh-open-i" aria-hidden="true">+</span>
                </button>
              </div>
            </div>
          </div>

          {/* the selector: arrows, a rail of photo discs, the white pill behind the current one */}
          <nav className="bsh-sel c px" data-d="5" aria-label="Choose a build" style={at(720, 604)}>
            <button type="button" className="bsh-arrow" data-step="-" aria-label="Previous build">
              <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="15 5 8 12 15 19" /></svg>
            </button>
            <div className="bsh-rail">
              <div className="bsh-trk">
                <div className="bsh-pill" aria-hidden="true"><span className="bsh-pill-g" /><span className="bsh-pill-l">Now</span></div>
                {BUILDS.map((b, i) => (
                  <button key={b.name} type="button" className={`bsh-thumb${i === 0 ? " is-cur" : ""}`} data-go={i} aria-label={`${pad(i)}: ${b.title}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <span className="bsh-disc"><img src={b.photo} alt="" loading="lazy" decoding="async" /></span>
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="bsh-arrow" data-step="+" aria-label="Next build">
              <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 5 16 12 9 19" /></svg>
            </button>
          </nav>

          {/* bottom row */}
          <p className="bsh-desc bl px" data-d="6" data-f="text" style={at(56, 752)} />
          <div className="bsh-ship bc px" data-d="6" style={at(513, 836)} aria-hidden="true">
            <span className="bsh-hex cube-hex">{hex}<b data-f="num" /></span>
            <span className="bsh-bar"><i /><span className="bsh-bar-t" data-f="count" /></span>
            <span className="bsh-ship-l">builds</span>
          </div>
          <button type="button" className="bsh-act bsh-open-act bl px" data-d="6" style={at(56, 834)}>
            <span className="bsh-key">↵</span><span>Open details</span>
          </button>
          <button type="button" className="bsh-act bsh-details bc px" data-d="6" style={at(1022, 834)}>
            <span className="bsh-key">+</span><span>Service sheet</span>
          </button>
          <a className="bsh-act br px" data-d="6" href="#agent" style={at(1388, 834)}>
            <span className="bsh-key">↗</span><span>Talk to Maya</span>
          </a>

          {/* the details of the build in front, opened from its card */}
          <div className="bsh-detail" role="dialog" aria-labelledby="bsh-d-name" inert>
            <button type="button" className="bsh-round bsh-close" aria-label="Close details">
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
            <p className="bsh-d-kicker"><i /><span data-f="kind" /> · <span data-f="count" /></p>
            <h3 className="bsh-d-name" id="bsh-d-name" data-f="name" />
            <p className="bsh-d-sub" data-f="title" />
            <p className="bsh-d-text" data-f="text" />
            <ul className="bsh-d-inc" aria-label="Includes">
              {[0, 1, 2].map((j) => <li key={j} data-f={`inc${j}`} />)}
            </ul>
            <p className="bsh-d-guard" data-f="guard" />
            <div className="bsh-d-actions">
              <button type="button" className="bsh-d-act bsh-details"><span className="bsh-key">+</span>Service sheet</button>
              <a className="bsh-d-act" href="#agent"><span className="bsh-key">↗</span>Talk to Maya</a>
              <span className="bsh-d-nav">
                <button type="button" className="bsh-round" data-dstep="-" aria-label="Previous build">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5l-5 5 5 5" /></svg>
                </button>
                <button type="button" className="bsh-round" data-dstep="+" aria-label="Next build">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5l5 5-5 5" /></svg>
                </button>
              </span>
            </div>
          </div>

          <p className="sr-only bsh-live" aria-live="polite" />
        </div>
      </div>
    </section>
  );
}
