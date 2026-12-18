/**
 * POST /api/vapi — voice calls with Maya, saved as leads (one document per call, matched by callId).
 *  - from the browser when a call ends:   { callId, transcript: [{ role, text }] }
 *  - from Vapi's server ("Server URL" in the assistant, with the secret sent as the x-vapi-secret header or
 *    Authorization: Bearer): the end-of-call-report, which adds the summary, extracted data and the recording.
 *    Ignored unless VAPI_WEBHOOK_SECRET is set and matches.
 * Named route.api.ts so the static export leaves it out.
 */
import { leads, type Lead } from "@/server/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Turn = NonNullable<Lead["transcript"]>[number];
const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const turns = (list: unknown): Turn[] =>
  (Array.isArray(list) ? list : []).slice(0, 400).flatMap((m) => {
    const role = m?.role === "user" ? "user" : m?.role === "assistant" || m?.role === "bot" ? "assistant" : null;
    const text = str(m?.text ?? m?.message, 2000);
    return role && text ? [{ role, text } as Turn] : [];
  });

export async function POST(req: Request) {
  let b: Record<string, unknown> & { message?: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    b = await req.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const now = new Date();
  const col = await leads();

  if (b.message) {
    const secret = process.env.VAPI_WEBHOOK_SECRET;
    const sent = req.headers.get("x-vapi-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!secret || sent !== secret) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const m = b.message;
    if (m.type !== "end-of-call-report") return Response.json({ ok: true }); // other server messages: nothing to store
    const callId = str(m.call?.id, 100);
    if (!callId) return Response.json({ error: "No call id" }, { status: 422 });
    const data = m.analysis?.structuredData;
    await col.updateOne(
      { callId },
      {
        $set: {
          transcript: turns(m.artifact?.messages ?? m.messages),
          summary: str(m.analysis?.summary ?? m.summary, 4000),
          structuredData: data,
          recordingUrl: str(m.artifact?.recordingUrl ?? m.recordingUrl, 1000),
          endedReason: str(m.endedReason, 200),
          // if the assistant extracts these (Analysis → Structured data), they show as the lead's name and email
          ...(str(data?.name, 120) && { name: str(data.name, 120) }),
          ...(str(data?.email, 200) && { email: str(data.email, 200) }),
          updatedAt: now,
        },
        $setOnInsert: { source: "voice", createdAt: now },
      },
      { upsert: true }
    );
    return Response.json({ ok: true });
  }

  // from the browser: only fills the transcript if Vapi's own report hasn't already
  const callId = typeof b.callId === "string" && /^[\w-]{8,100}$/.test(b.callId) ? b.callId : null;
  const transcript = turns(b.transcript);
  if (!callId || !transcript.length) return Response.json({ error: "Nothing to save" }, { status: 422 });
  await col.updateOne(
    { callId },
    { $setOnInsert: { source: "voice", transcript, createdAt: now } }, // callId comes from the filter
    { upsert: true }
  );
  return Response.json({ ok: true });
}
