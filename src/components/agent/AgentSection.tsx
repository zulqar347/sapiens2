"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { agentPersona, business } from "@/lib/business";
import { useOrderAgent, type AgentState, type Line } from "./useOrderAgent";
import { Avatar } from "./Avatar";
import { MicButton } from "./MicButton";
import { OrderCard } from "./OrderCard";
import { Magnetic } from "@/components/ui/Magnetic";

/**
 * Talk to Maya: a speaking avatar in the middle, the latest sentences floating beside her while the conversation is
 * live, and the order filling in on the other side. Everything flies in once the section has docked (--a, see CSS).
 */
export function AgentSection() {
  const a = useOrderAgent();
  const [text, setText] = useState("");
  const name = agentPersona.name;

  const busy = a.state === "thinking" || a.demoRunning;
  const micLabel = a.calling && a.state === "thinking" ? "Connecting…" : a.calling && a.state === "listening" ? "Listening… tap to end" : a.state === "listening" ? "Listening…" : a.state === "speaking" ? `${name} is talking` : a.canListen ? "Tap to talk" : "Type below";
  const words = ["Talk", "to", `${name}.`];

  return (
    <section id="agent" className="agent" aria-labelledby="agent-title" data-dark-zone="" data-scroll-stop="">
      <div className="agent-bg" aria-hidden="true">{name}</div>
      {/* glow on the robot's visor in the hero film (only with the robot film, see .hero-robot in globals.css) */}
      <div className="ag-visor" data-state={a.state} aria-hidden="true" />

      <div className="agent-inner">
        <header className="ag-head">
          <h2 id="agent-title" className="ag-title" aria-label={`Talk to ${name}.`}>
            {words.map((w, i) => (
              <span key={w} className="ag-w" aria-hidden="true"><span style={{ "--i": i } as CSSProperties}>{w}</span></span>
            ))}
          </h2>
          <p className="ag-sub">Say your order. Watch it fill in.</p>
        </header>

        <div className="ag-stage">
          <div className="ag-col ag-chat">
            <Captions lines={a.lines} state={a.state} name={name} />
          </div>

          <div className="ag-col ag-center">
            <div className="ag-orb" data-state={a.state}>
              <Avatar state={a.state} name={name} />
            </div>
            <div className="ag-mic">
              <MicButton state={a.state} onClick={a.toggleMic} disabled={a.demoRunning} calling={a.calling} />
              <strong className="ag-mic-label" aria-live="polite">{micLabel}</strong>
            </div>
            <div className="ag-dock">
              <form
                className="talk-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!text.trim() || busy) return;
                  void a.send(text);
                  setText("");
                }}
              >
                <label htmlFor="agent-text" className="sr-only">Type a message to {name}</label>
                <input
                  id="agent-text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Try “Two margheritas for pickup at 7”"
                  autoComplete="off"
                  lang={a.lang}
                  dir="auto"
                />
                <button type="submit" className="send" disabled={!text.trim() || busy} aria-label="Send">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </form>
              {a.error && <p className="t-error" role="alert">{a.error}</p>}
              <div className="ag-tools">
                <Magnetic strength={0.2}>
                  <button type="button" className="pill-btn" onClick={a.playDemo} disabled={a.demoRunning}>
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" /></svg>
                    {a.demoRunning ? "Playing…" : "Play demo"}
                  </button>
                </Magnetic>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => a.setMuted(!a.muted)}
                  aria-pressed={!a.muted}
                  aria-label={a.muted ? "Turn voice on" : "Turn voice off"}
                  title={a.muted ? "Voice off" : "Voice on"}
                >
                  {a.muted ? (
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8zM14 8l4 4M18 8l-4 4" /></svg>
                  ) : (
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4h3l4 3V5L6 8zM13.5 7.5a3.5 3.5 0 0 1 0 5M15.5 5.5a6.5 6.5 0 0 1 0 9" /></svg>
                  )}
                </button>
                <button type="button" className="icon-btn" onClick={a.reset} aria-label="Start a new order" title="New order">
                  <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10a6 6 0 1 0 2-4.5M4 3v3.5h3.5" /></svg>
                </button>
                <div className="ag-langs" role="group" aria-label="Language">
                  {a.mode === "demo" && <span className="ag-mode">Demo</span>}
                  {business.languages.map((l) => (
                    <button
                      key={l.tag}
                      type="button"
                      className={`chip-btn ${a.lang === l.tag ? "is-on" : ""}`}
                      aria-pressed={a.lang === l.tag}
                      onClick={() => a.setLang(l.tag)}
                      lang={l.tag}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="ag-col ag-order">
            <OrderCard order={a.order} onConfirm={a.confirm} confirming={a.confirming} confirmed={a.confirmed} />
          </div>
        </div>
      </div>
    </section>
  );
}

const HIDE_AFTER_MS = 6000;

/** Last `n` sentences of a reply, so a long answer still reads as a caption. */
function tail(text: string, n = 2) {
  return text.split(/(?<=[.!?])\s+/).slice(-n).join(" "); // split only where punctuation meets a space, so "$12.50" stays whole
}

/** The latest two lines float up while the conversation is live and drift away a few seconds after it goes quiet. */
function Captions({ lines, state, name }: { lines: Line[]; state: AgentState; name: string }) {
  const reduce = useReducedMotion();
  const recent = lines.filter((l) => l.role !== "system").slice(-2);
  const last = recent[recent.length - 1];
  const [hiddenAt, setHiddenAt] = useState<number | null>(null);
  useEffect(() => {
    if (state !== "idle" || !last) return;
    const t = setTimeout(() => setHiddenAt(last.id), HIDE_AFTER_MS);
    return () => clearTimeout(t);
  }, [state, last]);
  const visible = state !== "idle" || (!!last && last.id !== hiddenAt);
  const anim = reduce
    ? {}
    : {
        initial: { opacity: 0, y: 28, scale: 0.94, filter: "blur(8px)" },
        animate: { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" },
        exit: { opacity: 0, y: -24, filter: "blur(6px)" },
        transition: { duration: 0.55, ease: [0.2, 0.8, 0.2, 1] as const },
      };

  return (
    <div className="ag-captions" aria-live="polite" aria-label="Conversation">
      <AnimatePresence mode="popLayout">
        {visible && recent.map((l) => (
          <motion.p key={l.id} layout={!reduce} className={`cap cap-${l.role} ${l.interim ? "is-interim" : ""}`} {...anim}>
            <span className="cap-who">{l.role === "user" ? "You" : name}</span>
            {tail(l.text) || "…"}
          </motion.p>
        ))}
        {state === "thinking" && (
          <motion.p key="typing" className="cap cap-agent cap-typing" aria-label={`${name} is thinking`} {...anim}>
            <i /><i /><i />
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
