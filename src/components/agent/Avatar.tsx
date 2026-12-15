"use client";

import { useEffect, useRef } from "react";
import { media } from "@/lib/media";
import type { AgentState } from "./useOrderAgent";

const LABEL: Record<AgentState, string> = { idle: "Ready", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

/**
 * Realistic avatar: a portrait plus idle / listening / speaking (/ thinking) loops of the same person,
 * cross-faded by state. Until those files exist, a glass "voice orb" stands in.
 */
export function Avatar({ state, name }: { state: AgentState; name: string }) {
  const a = media.avatar;
  const vids = useRef<Partial<Record<AgentState, HTMLVideoElement | null>>>({});

  useEffect(() => {
    if (!a) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const active: AgentState = state === "thinking" && !a.thinking ? "idle" : state;
    (Object.keys(vids.current) as AgentState[]).forEach((k) => {
      const v = vids.current[k];
      if (!v) return;
      if (k === active && !reduce) {
        v.currentTime = 0;
        v.play().catch(() => {});
      } else v.pause();
    });
  }, [state, a]);

  return (
    <div className="avatar" data-state={state}>
      {a ? (
        <div className="avatar-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.portrait} alt={`${name}, the order assistant`} />
          {(["idle", "listening", "thinking", "speaking"] as AgentState[]).map((k) => {
            const src = k === "thinking" ? a.thinking ?? a.idle : a[k];
            const on = (state === "thinking" && !a.thinking ? "idle" : state) === k;
            return (
              <video
                key={k}
                ref={(el) => { vids.current[k] = el; }}
                src={src}
                muted
                loop
                playsInline
                preload={k === "idle" ? "auto" : "metadata"}
                aria-hidden="true"
                className={on ? "is-on" : ""}
              />
            );
          })}
        </div>
      ) : (
        <div className="orb" aria-hidden="true">
          <div className="orb-ring r1" />
          <div className="orb-ring r2" />
          <div className="orb-core">
            <div className="orb-bars">
              {Array.from({ length: 5 }, (_, i) => <span key={i} style={{ "--i": i } as React.CSSProperties} />)}
            </div>
          </div>
          <span className="orb-initial">{name.slice(0, 1)}</span>
        </div>
      )}
      <p className="avatar-state" aria-live="polite">
        <span className="avatar-dot" />
        {name} · {LABEL[state]}
      </p>
    </div>
  );
}
