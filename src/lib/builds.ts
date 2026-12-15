/** "What we build": the four kinds of work, each shown through three example builds (12 cards in the spiral). */

export type Kind = {
  slug: string;
  name: string;
  short: string;
  colour: string; // card colour
  ink: string; // text colour on the card
  detail: string; // the guardrail line
  blurb: string; // a few words for the deck card
  about: string; // the service detail view
  delivers: string[];
  photo: string; // Unsplash photo, see README › Assets
};

export const KINDS: Kind[] = [
  {
    slug: "custom-agents", name: "Custom agents", short: "Agent", colour: "#0a1f44", ink: "#eaf2fb",
    detail: "You bring one process; we build the agent, its tools and its limits.",
    blurb: "One process, one agent.",
    about: "An agent built around one process your team already runs: it reads what comes in, uses your tools and hands anything unclear to a person.",
    delivers: ["The agent and its tools", "Limits you set", "Hand-off to a person"],
    photo: "media/photos/kind-agents.webp",
  },
  {
    slug: "autonomous-ops", name: "Autonomous ops", short: "Ops", colour: "#1f4fbf", ink: "#ffffff",
    detail: "Every run leaves a log a person can read.",
    blurb: "Runs on its own, on the record.",
    about: "Agents that run recurring work end to end, tested before launch and logged on every run, with approvals where you want them.",
    delivers: ["Evaluation suites", "Live run logs", "Approval rules"],
    photo: "media/photos/kind-ops.webp",
  },
  {
    slug: "multi-agent-systems", name: "Multi-agent systems", short: "Systems", colour: "#d6e6f8", ink: "#0a1f44",
    detail: "A reviewer checks each handoff before the work moves on.",
    blurb: "Agents that plan, do and check.",
    about: "Several agents with one job each: one plans, others do the work, a reviewer checks every step, and people step in when it matters.",
    delivers: ["Planner and reviewer roles", "Handoffs between teams", "Escalation to people"],
    photo: "media/photos/kind-multi.webp",
  },
  {
    slug: "systems-integration", name: "Systems integration", short: "Integration", colour: "#ffffff", ink: "#0a1f44",
    detail: "Scoped access per tool, and a record of every read and write.",
    blurb: "Inside the tools you use.",
    about: "Agents connected to your CRM, ERP, data warehouse and team chat, with scoped access per tool and a record of every read and write.",
    delivers: ["CRM and ERP connectors", "Data warehouse access", "Team chat"],
    photo: "media/photos/kind-systems.webp",
  },
];

export type Layout = "band" | "side" | "full";

export type Build = {
  kind: number; // index into KINDS
  name: string; // short name on the card pill
  title: string;
  headline: [string, string];
  text: string;
  includes: string[];
  layout: Layout;
  seed: number;
  photo: string;
};

const B = (kind: number, name: string, title: string, headline: [string, string], text: string, includes: string[], layout: Layout): Build =>
  ({ kind, name, title, headline, text, includes, layout, seed: name.length * 7 + kind * 13, photo: `media/photos/${PHOTO[name]}.webp` });

const PHOTO: Record<string, string> = {
  "Ticket triage": "ticket-triage", "Eval suites": "eval-suites", "Planner + reviewer": "planner-reviewer", "CRM & ERP": "crm-erp",
  "Invoice match": "invoice-match", "Run logs": "run-logs", Handoffs: "handoffs", Warehouse: "warehouse",
  "Lead research": "lead-research", Approvals: "approvals", Escalation: "escalation", "Team chat": "team-chat",
};

/* interleaved by kind so neighbouring cards change colour, like a printed campaign */
export const BUILDS: Build[] = [
  B(0, "Ticket triage", "Support ticket triage agent", ["Every ticket,", "routed right."],
    "Reads each new ticket, tags it, drafts a first reply and sends it to the right queue. A person approves anything it is unsure about.",
    ["Tagging and routing", "Draft replies", "Hand-off to a person"], "band"),
  B(1, "Eval suites", "Evaluation suites", ["Tested before", "it goes live."],
    "A set of real cases the agent has to pass before launch, run again on every change so quality does not quietly slip.",
    ["Real cases from your team", "Runs on every change", "Pass and fail report"], "full"),
  B(2, "Planner + reviewer", "Planner and reviewer roles", ["One plans.", "One checks."],
    "One agent breaks the work into steps, others carry them out, and a reviewer checks each result before the work moves on.",
    ["Planner agent", "Worker agents", "Reviewer on every step"], "side"),
  B(3, "CRM & ERP", "CRM and ERP connectors", ["Inside the tools", "you already use."],
    "Agents read and write in your CRM and ERP with scoped permissions, so nothing changes about where your team works.",
    ["Scoped permissions", "Read and write actions", "Audit trail"], "band"),
  B(0, "Invoice match", "Invoice matching agent", ["Invoices that", "match themselves."],
    "Checks each invoice against the purchase order and the delivery note, flags any difference and prepares the posting for your finance team.",
    ["Three-way matching", "Exception flags", "Prepared postings"], "full"),
  B(1, "Run logs", "Live run logs", ["Every run,", "on the record."],
    "Each step an agent takes is logged with its inputs, the tools it used and what it produced, in a view a person can read.",
    ["Step-by-step history", "Inputs and outputs", "Search and export"], "side"),
  B(2, "Handoffs", "Handoffs between teams", ["Work that", "crosses teams."],
    "Agents pass the work between sales, operations and finance with the context attached, for processes that take days, not minutes.",
    ["Context travels with the work", "Clear owner at each step", "Status you can follow"], "band"),
  B(3, "Warehouse", "Data warehouse access", ["Answers from", "your own data."],
    "Read-only queries against your data warehouse, limited to the tables you allow, with every query kept in the audit trail.",
    ["Read-only by default", "Allowed tables only", "Every query logged"], "full"),
  B(0, "Lead research", "Lead research agent", ["Know the lead", "before the call."],
    "Reads a company's website, filings and news, then writes a one-page brief into your CRM before the first call.",
    ["Public sources", "One-page brief", "Saved to your CRM"], "side"),
  B(1, "Approvals", "Approval rules", ["You decide", "what needs a yes."],
    "Choose which actions run on their own and which wait for a person, by tool, by amount or by customer.",
    ["Rules per action", "Approve from chat", "Every decision recorded"], "band"),
  B(2, "Escalation", "Escalation to people", ["People step in", "when it matters."],
    "When a case is unclear or high stakes, the system stops and asks the right person, with everything they need to decide.",
    ["Confidence thresholds", "Right person, first time", "Full context attached"], "full"),
  B(3, "Team chat", "Team chat", ["Ask it where", "your team talks."],
    "Agents answer in your team chat, post updates there and ask for approvals in the same thread.",
    ["Answers in threads", "Status updates", "Approvals in chat"], "side"),
];

/** The three builds of a kind, in spiral order. */
export const buildsOfKind = (k: number) => BUILDS.map((b, i) => ({ b, i })).filter((x) => x.b.kind === k);

/** First card of a kind, for anchors such as #systems. */
export const firstOfKind = (k: number) => BUILDS.findIndex((b) => b.kind === k);
