import type Lenis from "lenis";

/** The page's Lenis instance (null with reduced motion), so sections can scroll, lock and snap through it. */
let lenis: Lenis | null = null;
export const setLenis = (l: Lenis | null) => { lenis = l; };
export const getLenis = () => lenis;

export function scrollToY(y: number, smooth = true, duration?: number) {
  if (lenis) lenis.scrollTo(y, smooth ? { duration: duration ?? 0.9 } : { immediate: true });
  else window.scrollTo({ top: y, behavior: smooth ? "smooth" : "auto" });
}

export function scrollByY(dy: number) {
  if (lenis) lenis.scrollTo(lenis.targetScroll + dy, { immediate: true });
  else window.scrollBy(0, dy);
}

/** Stop wheel/touch scrolling (while a dialog is open). */
export function lockScroll(on: boolean) {
  if (lenis) {
    if (on) lenis.stop();
    else lenis.start();
  }
  document.documentElement.classList.toggle("scroll-locked", on);
}

/** An element's box in page coordinates, from layout (so it ignores transforms). Cached until the page changes size:
 *  scroll handlers use it instead of getBoundingClientRect, which forces a layout every frame once anything has
 *  written styles in that frame. Don't use it for position:sticky elements (their offsetTop moves while stuck). */
let boxes = new WeakMap<HTMLElement, { top: number; height: number }>();
let watching = false;
export function pageBox(el: HTMLElement) {
  if (!watching && typeof ResizeObserver !== "undefined") {
    watching = true;
    new ResizeObserver(() => { boxes = new WeakMap(); }).observe(document.body);
  }
  let b = boxes.get(el);
  if (!b) {
    let top = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
    boxes.set(el, (b = { top, height: el.offsetHeight }));
  }
  return b;
}

/** The scroll position without touching layout: Lenis keeps it as a number. (Reading window.scrollY forces a layout
 *  when anything has written styles earlier in the frame; without Lenis there is no other source.) */
export const scrollTop = () => (lenis ? lenis.scroll : window.scrollY);
