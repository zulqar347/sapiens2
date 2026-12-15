"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { agentPersona, business } from "@/lib/business";
import { useOrderAgent } from "./useOrderAgent";
import { Avatar } from "./Avatar";
import { MicButton } from "./MicButton";
import { OrderCard } from "./OrderCard";
import { Magnetic } from "@/components/ui/Magnetic";

/**
 * Talk to Maya: one bold line, a big voice orb with the mic at its foot, the conversation on one side and the order
 * filling in on the other. Everything flies in as the section slides up over the hero (driven by --a-in from StackFx).
 */
export function AgentSection() {
  const a = useOrderAgent();
  const [text, setText] = useState("");
  const logRef = useRef<HTMLOListElement>(null);
  const name = agentPersona.name;

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [a.lines]);

  const busy = a.state === "thinking" || a.demoRunning;
  const micLabel = a.state === "listening" ? "Listening…" : a.state === "speaking" ? `${name} is talking` : a.canListen ? "Tap to talk" : "Type below";
  const words = ["Talk", "to", `${name}.`];

  return (
    <section id="agent" className="agent" aria-labelledby="agent-title">
      <div className="agent-bg" aria-hidden="true">{name}</div>

      <div className="agent-inner">
        <header className="ag-head">
          <p className="ag-kicker"><span aria-hidden="true" />Live demo · voice ordering</p>
          <h2 id="agent-title" className="ag-title" aria-label={`Talk to ${name}.`}>
            {words.map((w, i) => (
              <span key={w} className="ag-w" aria-hidden="true"><span style={{ "--i": i } as CSSProperties}>{w}</span></span>
            ))}
          </h2>
          <p className="ag-sub">Say your order. Watch it fill in.</p>
        </header>

        <div className="ag-stage">
          <div className="ag-col ag-chat">
            <div className="talk-card">
              <div className="talk-tools">
                <Magnetic strength={0.2}>
                  <button type="button" className="pill-btn" onClick={a.playDemo} disabled={a.demoRunning}>
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor" /></svg>
                    {a.demoRunning ? "Playing…" : "Play demo"}
                  </button>
                </Magnetic>
                <span className="talk-tools-gap" />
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
              </div>

              <ol className="transcript" ref={logRef} aria-label="Conversation" aria-live="polite">
                {a.lines.length === 0 && (
                  <li className="t-empty">
                    <span>Try</span>“Two margheritas for pickup at 7.”
                  </li>
                )}
                {a.lines.map((l) => (
                  <li key={l.id} className={`t-line t-${l.role} ${l.interim ? "is-interim" : ""}`}>
                    <span className="t-who">{l.role === "user" ? "You" : name}</span>
                    <p>{l.text || "…"}</p>
                  </li>
                ))}
                {a.state === "thinking" && (
                  <li className="t-line t-agent t-typing" aria-label={`${name} is thinking`}>
                    <span className="t-who">{name}</span>
                    <p><i /><i /><i /></p>
                  </li>
                )}
              </ol>

              {a.error && <p className="t-error" role="alert">{a.error}</p>}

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
                  placeholder={`Or type to ${name}…`}
                  autoComplete="off"
                  lang={a.lang}
                  dir="auto"
                />
                <button type="submit" className="send" disabled={!text.trim() || busy} aria-label="Send">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </button>
              </form>
            </div>
          </div>

          <div className="ag-col ag-center">
            <div className="ag-orb">
              <Avatar state={a.state} name={name} />
            </div>
            <div className="ag-mic">
              <MicButton state={a.state} onClick={a.toggleMic} disabled={a.demoRunning} />
              <strong className="ag-mic-label" aria-live="polite">{micLabel}</strong>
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

          <div className="ag-col ag-order">
            <OrderCard order={a.order} onConfirm={a.confirm} confirming={a.confirming} confirmed={a.confirmed} />
          </div>
        </div>
      </div>
    </section>
  );
}
