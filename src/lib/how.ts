/** "How we work": four phases, two steps each, shown as cards on the spiral (HowWeWork.tsx). */
import type { Build, Kind } from "@/lib/builds";

export type Phase = Pick<Kind, "name" | "colour" | "ink" | "detail">;

export const PHASES: Phase[] = [
  { name: "Understand", colour: "#1c2b28", ink: "#f7faf9", detail: "We start from one process your team already runs." },
  { name: "Build", colour: "#3ab394", ink: "#ffffff", detail: "The agent works inside your tools, with limits you set." },
  { name: "Prove", colour: "#dce8e4", ink: "#1c2b28", detail: "Nothing goes live until it passes your cases." },
  { name: "Run", colour: "#ffffff", ink: "#1c2b28", detail: "Every run is logged, and we keep improving it." },
];

const S = (kind: number, name: string, title: string, headline: [string, string], text: string, includes: string[], layout: Build["layout"], photo: string): Build =>
  ({ kind, name, title, headline, text, includes, layout, seed: name.length * 7 + kind * 13, photo: `media/photos/${photo}.webp` });

export const STEPS: Build[] = [
  S(0, "Discovery", "A call about one process", ["Start with", "one process."],
    "We talk through the one process that costs your team the most time, and who runs it today.",
    ["Who does the work today", "Where the time goes", "What a good result looks like"], "band", "planner-reviewer"),
  S(0, "Process map", "Mapping the process", ["Every step,", "written down."],
    "We sit with the people who run it and write down each step, tool and decision, exceptions included.",
    ["Steps and decisions", "Tools and data it touches", "The exceptions"], "full", "handoffs"),
  S(1, "Prototype", "A working prototype", ["Real cases,", "working early."],
    "A first agent that handles real cases from your process, so you can judge it on your own work.",
    ["Runs on your real cases", "Scoped access to your tools", "Review in your team chat"], "side", "ticket-triage"),
  S(1, "Limits", "Tools and limits", ["You decide", "what it can do."],
    "We connect the tools it needs and agree what it may do alone and what waits for a person.",
    ["Scoped permissions", "Approval rules", "Hand-off to a person"], "band", "approvals"),
  S(2, "Evaluation", "Tested on your cases", ["Passes your", "cases first."],
    "A set of real cases from your team that the agent has to pass, run again on every change.",
    ["Cases from your team", "Pass and fail report", "Run on every change"], "full", "eval-suites"),
  S(2, "Pilot", "A pilot with your team", ["Your team,", "in the loop."],
    "The agent works alongside your team, and a person checks its work before anything goes out.",
    ["Side by side with people", "Every action reviewed", "Weekly check-in"], "side", "team-chat"),
  S(3, "Launch", "Going live", ["Live, and", "on the record."],
    "The agent takes on the work by itself, and every run is logged in a view a person can read.",
    ["Live run logs", "Approvals where you want them", "A person on call"], "band", "run-logs"),
  S(3, "Improve", "Improving every month", ["Better", "every month."],
    "We review the logs with you, fix what went wrong and add the next process when you are ready.",
    ["Monthly review", "Fixes from real runs", "The next process"], "full", "kind-ops"),
];

export const stepsOfPhase = (k: number) => STEPS.map((b, i) => ({ b, i })).filter((x) => x.b.kind === k);
