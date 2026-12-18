"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/SiteHeader";

export type LeadRow = {
  id: string; source: "form" | "voice"; name: string; email: string; kinds: string[]; message: string; summary: string;
  transcript: { role: "user" | "assistant"; text: string }[]; recordingUrl: string; endedReason: string; data: string; createdAt: string;
};

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const title = (r: LeadRow) => r.name || (r.source === "voice" ? "Caller (no name given)" : "No name");
const snippet = (r: LeadRow) => r.message || r.summary || r.transcript.find((t) => t.role === "user")?.text || "";

/** The leads inbox: counts, search, a form/voice filter, the list, and the selected lead in full. */
export function LeadsPanel({ rows, error, logout }: { rows: LeadRow[]; error: string; logout: () => Promise<void> }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [src, setSrc] = useState<"all" | "form" | "voice">("all");
  const [sel, setSel] = useState<string | null>(null);
  const [now] = useState(() => Date.now()); // fixed at load; Refresh reloads the data anyway

  const needle = q.trim().toLowerCase();
  const shown = rows.filter((r) => (src === "all" || r.source === src) &&
    (!needle || [r.name, r.email, r.message, r.summary, r.kinds.join(" "), ...r.transcript.map((t) => t.text)].join(" ").toLowerCase().includes(needle)));
  const cur = shown.find((r) => r.id === sel) ?? shown[0];
  const week = rows.filter((r) => now - new Date(r.createdAt).getTime() < 7 * 864e5).length;
  const count = (s: "form" | "voice") => rows.filter((r) => r.source === s).length;

  return (
    <main className="adm">
      <header className="adm-top">
        <div className="adm-brand"><BrandMark small /><span>Sapiens Square</span><b>Leads</b></div>
        <div className="adm-top-act">
          <button type="button" className="adm-btn" onClick={() => router.refresh()}>↻ Refresh</button>
          <form action={logout}><button className="adm-btn" type="submit">Sign out</button></form>
        </div>
      </header>

      <section className="adm-stats" aria-label="Totals">
        <p><b>{rows.length}</b>All leads</p>
        <p><b>{week}</b>Last 7 days</p>
        <p><b>{count("form")}</b>From the form</p>
        <p><b>{count("voice")}</b>Calls with Maya</p>
      </section>

      {error && <p className="adm-error" role="alert">{error}</p>}

      <div className="adm-tools">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names, emails, messages, transcripts…" aria-label="Search leads" />
        <div className="adm-tabs" role="group" aria-label="Show">
          {(["all", "form", "voice"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={src === s} onClick={() => setSrc(s)}>
              {s === "all" ? "All" : s === "form" ? "Form" : "Voice calls"}
            </button>
          ))}
        </div>
      </div>

      {!shown.length ? (
        <p className="adm-empty">
          {rows.length ? "No leads match that search." : "No leads yet. Requests from the “Start a project” form and calls with Maya will show up here."}
        </p>
      ) : (
        <div className="adm-split">
          <ul className="adm-list" aria-label="Leads">
            {shown.map((r) => (
              <li key={r.id}>
                <button type="button" aria-current={r.id === cur?.id} onClick={() => setSel(r.id)}>
                  <span className="adm-row-top">
                    <strong>{title(r)}</strong>
                    <time suppressHydrationWarning>{when(r.createdAt)}</time>
                  </span>
                  <span className="adm-row-mid"><i className={`adm-tag is-${r.source}`}>{r.source === "form" ? "Form" : "Voice"}</i>{r.email}</span>
                  <span className="adm-row-snip">{snippet(r)}</span>
                </button>
              </li>
            ))}
          </ul>

          {cur && (
            <article className="adm-detail" aria-label={`Lead: ${title(cur)}`}>
              <header>
                <div>
                  <i className={`adm-tag is-${cur.source}`}>{cur.source === "form" ? "Start a project form" : "Call with Maya"}</i>
                  <h2>{title(cur)}</h2>
                  <p><time suppressHydrationWarning>{new Date(cur.createdAt).toLocaleString()}</time>{cur.email && <> · {cur.email}</>}</p>
                </div>
                {cur.email && (
                  <a className="cta" href={`mailto:${cur.email}?subject=${encodeURIComponent("Your project with Sapiens Square")}`}>
                    Reply by email<span className="cta-arrow" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                  </a>
                )}
              </header>

              {!!cur.kinds.length && <div className="adm-chips">{cur.kinds.map((k) => <span key={k}>{k}</span>)}</div>}
              {cur.message && <section><h3>What they need</h3><p className="adm-msg">{cur.message}</p></section>}
              {cur.summary && <section><h3>Call summary</h3><p className="adm-msg">{cur.summary}</p></section>}
              {cur.recordingUrl && <section><h3>Recording</h3><audio controls preload="none" src={cur.recordingUrl} /></section>}
              {!!cur.transcript.length && (
                <section>
                  <h3>Transcript</h3>
                  <div className="adm-chat">
                    {cur.transcript.map((t, i) => <p key={i} className={`is-${t.role}`}><b>{t.role === "user" ? "Caller" : "Maya"}</b>{t.text}</p>)}
                  </div>
                </section>
              )}
              {cur.data && <section><h3>Details Vapi picked out</h3><pre>{cur.data}</pre></section>}
              {cur.endedReason && <p className="adm-foot">Call ended: {cur.endedReason}</p>}
            </article>
          )}
        </div>
      )}
    </main>
  );
}
