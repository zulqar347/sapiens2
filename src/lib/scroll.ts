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
