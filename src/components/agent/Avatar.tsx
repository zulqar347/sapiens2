"use client";

import { useEffect, useRef } from "react";
import { media } from "@/lib/media";
import type { AgentState } from "./useOrderAgent";

const LABEL: Record<AgentState, string> = { idle: "Ready", listening: "Listening", thinking: "Thinking", speaking: "Speaking" };

/**
 * Illustrated stand-in until the generated media exists: blinks and breathes; the state (data-state on .avatar)
 * opens the mouth while speaking, tilts the head while listening and lifts the eyes while thinking (all CSS).
 */
function Face() {
  return (
    <svg className="face" viewBox="0 0 300 300" aria-hidden="true">
      <path className="av-body" d="M38 300c8-58 56-84 112-84s104 26 112 84z" />
      <path className="av-collar" d="M128 218l22 26 22-26" />
      <g className="av-tilt">
        <rect className="av-skin-2" x="134" y="170" width="32" height="52" rx="14" />
        <path className="av-hair" d="M78 132c0-58 34-84 72-84s72 26 72 84l2 70c-14 8-30 6-36-4H112c-6 10-22 12-36 4z" />
        <g className="av-head">
          <circle className="av-skin-2" cx="94" cy="132" r="10" />
          <circle className="av-skin-2" cx="206" cy="132" r="10" />
          <ellipse className="av-skin" cx="150" cy="128" rx="56" ry="64" />
          <path className="av-hair" d="M92 120c2-46 36-60 64-58 34 2 54 24 54 52-20-12-40-26-60-34-14 20-36 34-58 40z" />
          <g className="av-brows">
            <path d="M116 106q11-7 22-2" />
            <path d="M162 104q11-5 22 2" />
          </g>
          <g className="av-eyes">
            <g className="av-look">
              <ellipse cx="128" cy="125" rx="5.5" ry="7" />
              <ellipse cx="172" cy="125" rx="5.5" ry="7" />
              <circle className="av-glint" cx="130" cy="122" r="1.8" />
              <circle className="av-glint" cx="174" cy="122" r="1.8" />
            </g>
          </g>
          <circle className="av-cheek" cx="114" cy="148" r="9" />
          <circle className="av-cheek" cx="186" cy="148" r="9" />
          <path className="av-nose" d="M150 130q-5 13 0 17" />
          <path className="av-smile" d="M136 161q14 11 28 0" />
          <g className="av-talk">
            <ellipse cx="150" cy="163" rx="11" ry="8" />
            <ellipse className="av-tongue" cx="150" cy="167" rx="6" ry="3" />
          </g>
          <path className="av-headset" d="M96 140q2 30 30 32" />
          <circle className="av-headset-mic" cx="129" cy="172" r="4.5" />
          <circle className="av-earring" cx="94" cy="148" r="3.5" />
        </g>
      </g>
    </svg>
  );
}

/**
 * Realistic avatar: a portrait plus idle / listening / speaking (/ thinking) loops of the same person,
 * cross-faded by state. Until those files exist, the illustrated Face stands in.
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
        <Face />
      )}
      <p className="avatar-state" aria-live="polite">
        <span className="avatar-dot" />
        {name} · {LABEL[state]}
      </p>
    </div>
  );
}
