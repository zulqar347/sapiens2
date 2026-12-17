import { Magnetic } from "@/components/ui/Magnetic";

/** The call to action after the card spiral (kept out of the spiral so that section shows only the cards). */
export function StartBand() {
  return (
    <section className="start-band" id="start" data-scroll-stop="" aria-label="Start a project">
      <p>Not sure where to start? Most projects begin with one process and one agent.</p>
      <Magnetic>
        <a className="cta" href="#agent">
          Launch a project
          <span className="cta-arrow" aria-hidden="true">
            <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </a>
      </Magnetic>
    </section>
  );
}
