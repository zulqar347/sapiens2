"use client";

import { useState, type FormEvent } from "react";
import { Magnetic } from "@/components/ui/Magnetic";
import { KINDS } from "@/lib/builds";

type State = { s: "idle" | "sending" | "sent" | "error"; msg?: string; name?: string };

/** "Start a project": a short form that emails the request to the team (POST /api/contact), next to the voice agent. */
export function StartBand() {
  const [st, setSt] = useState<State>({ s: "idle" });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = { name: f.get("name"), email: f.get("email"), message: f.get("message"), website: f.get("website"), kinds: f.getAll("kinds") };
    setSt({ s: "sending" });
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      setSt({ s: "sent", name: String(body.name).split(" ")[0] });
    } catch (err) {
      setSt({ s: "error", msg: (err as Error).message || "Something went wrong. Please try again." });
    }
  };

  return (
    <section className="start-band" id="start" data-scroll-stop="" aria-labelledby="start-title" data-reveal>
      <div className="sb-intro">
        <p className="sb-eyebrow"><i aria-hidden="true" />Start a project</p>
        <h2 id="start-title">Tell us the process. <span>We&apos;ll build the agent.</span></h2>
        <ol className="sb-steps">
          <li><b>1</b>Tell us what slows your team down.</li>
          <li><b>2</b>We reply within one working day.</li>
          <li><b>3</b>A short call, then a plan and a price.</li>
        </ol>
        <a className="sb-maya" href="#agent">Rather talk it through? <span>Talk to Maya ↗</span></a>
      </div>

      <div className="sb-card">
        {st.s === "sent" ? (
          <div className="sb-done" role="status">
            <svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
            <h3>Thanks, {st.name}.</h3>
            <p>Your request is with us. We&apos;ll email you within one working day.</p>
            <button type="button" className="sb-again" onClick={() => setSt({ s: "idle" })}>Send another request</button>
          </div>
        ) : (
          <form onSubmit={submit} aria-busy={st.s === "sending"}>
            <div className="sb-row">
              <label className="sb-f">
                <input name="name" required maxLength={120} autoComplete="name" placeholder=" " />
                <span>Your name</span>
              </label>
              <label className="sb-f">
                <input name="email" type="email" required maxLength={200} autoComplete="email" placeholder=" " />
                <span>Work email</span>
              </label>
            </div>
            <fieldset className="sb-kinds">
              <legend>What are you interested in? <em>(optional)</em></legend>
              {KINDS.map((k) => (
                <label key={k.slug}><input type="checkbox" name="kinds" value={k.name} /><span>{k.name}</span></label>
              ))}
            </fieldset>
            <label className="sb-f sb-msg">
              <textarea name="message" required maxLength={4000} rows={4} placeholder=" " />
              <span>What would you like an agent to handle?</span>
            </label>
            {/* honeypot: hidden from people, filled by bots */}
            <input className="sb-hp" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            <div className="sb-send">
              <p className={st.s === "error" ? "sb-err" : "sb-note"} role={st.s === "error" ? "alert" : undefined}>
                {st.s === "error" ? st.msg : "We only use your details to reply to you."}
              </p>
              <Magnetic>
                <button className="cta" type="submit" disabled={st.s === "sending"}>
                  {st.s === "sending" ? "Sending…" : "Send request"}
                  <span className="cta-arrow" aria-hidden="true">
                    <svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  </span>
                </button>
              </Magnetic>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
