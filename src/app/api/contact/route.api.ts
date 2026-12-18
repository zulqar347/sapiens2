/**
 * POST /api/contact  { name, email, kinds, message, website }  → { ok } | { error }
 * Saves a project request to MongoDB (shown in /admin) and emails it to CONTACT_TO through Resend (RESEND_API_KEY).
 * Named route.api.ts so the static export leaves it out.
 */
import { KINDS } from "@/lib/builds";
import { leads } from "@/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TO = process.env.CONTACT_TO || "zulqurnainghufran407@gmail.com";
// onboarding@resend.dev only delivers to the address the Resend account was made with; verify a domain to change it
const FROM = process.env.CONTACT_FROM || "Sapiens Square <onboarding@resend.dev>";
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: Request) {
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  if (str(b.website, 200)) return Response.json({ ok: true }); // honeypot: bots fill the hidden field

  const name = str(b.name, 120), email = str(b.email, 200), message = str(b.message, 4000);
  const names = KINDS.map((k) => k.name);
  const kinds = Array.isArray(b.kinds) ? b.kinds.filter((k): k is string => names.includes(k)) : [];
  if (!name || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "Please add your name, a valid email and a few words about the project." }, { status: 422 });
  }

  // saved for the admin panel and emailed; the visitor sees success if either worked, so a request is never lost silently
  const saved = await leads()
    .then((c) => c.insertOne({ source: "form", name, email, kinds, message, createdAt: new Date() }))
    .then(() => true, (e) => { console.error("[contact] could not save to MongoDB:", e); return false; });

  let emailed = false;
  const key = process.env.RESEND_API_KEY;
  if (key) {
    const text = `New project request\n\nName: ${name}\nEmail: ${email}\nInterested in: ${kinds.join(", ") || "Not sure yet"}\n\n${message}\n`;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [TO], reply_to: email, subject: `Project request from ${name}`, text }),
    }).catch(() => null);
    emailed = !!res?.ok;
    if (res && !res.ok) console.error("[contact] Resend answered", res.status, await res.text());
  }
  if (!saved && !emailed) {
    return Response.json({ error: "We could not send that just now. Please try again in a minute." }, { status: 502 });
  }
  return Response.json({ ok: true });
}
