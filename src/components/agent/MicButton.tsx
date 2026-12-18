"use client";

import { motion, useReducedMotion } from "motion/react";
import type { AgentState } from "./useOrderAgent";

export function MicButton({ state, onClick, disabled, calling }: { state: AgentState; onClick: () => void; disabled?: boolean; calling?: boolean }) {
  const reduce = useReducedMotion();
  const listening = state === "listening" || !!calling; // in a live call the button hangs up
  const label = calling ? "End the call" : listening ? "Stop listening" : state === "speaking" ? "Interrupt and talk" : "Talk to the agent";
  return (
    <div className="mic-wrap" data-state={state}>
      {listening && !reduce && (
        <>
          <span className="mic-pulse" style={{ animationDelay: "0s" }} aria-hidden="true" />
          <span className="mic-pulse" style={{ animationDelay: ".6s" }} aria-hidden="true" />
        </>
      )}
      <motion.button
        type="button"
        className="mic"
        aria-label={label}
        aria-pressed={listening}
        title={label}
        onClick={onClick}
        disabled={disabled}
        whileHover={reduce ? undefined : { scale: 1.04 }}
        whileTap={reduce ? undefined : { scale: 0.92 }}
        transition={{ type: "spring", stiffness: 420, damping: 22 }}
      >
        {listening ? (
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
            <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        )}
      </motion.button>
    </div>
  );
}
