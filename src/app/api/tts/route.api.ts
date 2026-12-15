/**
 * POST /api/tts  { text, lang } → audio (audio/mpeg)
 *
 * Only used when NEXT_PUBLIC_TTS_PROVIDER=api. Browser speechSynthesis is the default.
 * To switch to a hosted voice, call your TTS provider here with a server-side key
 * (TTS_API_KEY in .env.local) and return its audio bytes. Keep the response shape:
 *   return new Response(audioArrayBuffer, { headers: { "content-type": "audio/mpeg" } });
 */
export const runtime = "nodejs";

export async function POST(req: Request) {
  const { text } = (await req.json().catch(() => ({}))) as { text?: string };
  if (!text) return Response.json({ error: "No text" }, { status: 400 });
  return Response.json(
    { error: "No TTS provider configured. Edit src/app/api/tts/route.api.ts or set NEXT_PUBLIC_TTS_PROVIDER=browser." },
    { status: 501 }
  );
}
