/**
 * POST /api/agent
 *   { action: "status" }                                 → { live }
 *   { action: "chat", text, messages, lang }             → { reply, messages, order }
 *   { action: "confirm", order }                         → { ok, orderId }
 *
 * The browser keeps the conversation (`messages`, opaque) and sends it back each turn;
 * the server appends to it and never edits earlier turns.
 * Named route.api.ts so the static export (`npm run build:static`) leaves it out.
 */
import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, createOrderTool } from "@/server/agent-prompt";
import { saveOrder } from "@/server/orders-store";
import { missingFields, priceOrder, type Order, type OrderDraftInput } from "@/lib/order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = "claude-opus-5-5";
const MAX_TURNS_KEPT = 80;
const MAX_TOOL_ROUNDS = 4;

type Msg = Anthropic.Beta.BetaMessageParam;

function json(data: unknown, status = 200) {
  return Response.json(data, { status });
}

function asDraft(input: unknown): OrderDraftInput {
  const i = (input ?? {}) as Partial<OrderDraftInput>;
  return {
    customer_name: i.customer_name ?? null,
    phone: i.phone ?? null,
    items: Array.isArray(i.items) ? i.items.slice(0, 40) : [],
    fulfilment: i.fulfilment ?? null,
    address: i.address ?? null,
    time: i.time ?? null,
    notes: i.notes ?? null,
  };
}

export async function POST(req: Request) {
  let body: { action?: string; text?: string; messages?: unknown; lang?: string; order?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  if (body.action === "status") {
    return json({ live: !!process.env.ANTHROPIC_API_KEY });
  }

  if (body.action === "confirm") {
    const order = priceOrder(asDraft(body.order));
    const missing = missingFields(order);
    if (missing.length) return json({ ok: false, error: `Still missing: ${missing.join(", ")}` }, 422);
    try {
      const saved = await saveOrder(order);
      return json({ ok: true, orderId: saved.id, order: saved });
    } catch (err) {
      console.error("saving order failed", err);
      return json({ ok: false, error: "Could not save the order. Please try again." }, 500);
    }
  }

  if (body.action !== "chat") return json({ error: "Unknown action" }, 400);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY is not set", live: false }, 503);

  const text = (body.text ?? "").toString().trim().slice(0, 2000);
  if (!text) return json({ error: "Empty message" }, 400);
  const history = Array.isArray(body.messages) ? (body.messages as Msg[]) : [];
  if (history.length > MAX_TURNS_KEPT) return json({ error: "This conversation is too long. Start a new order." }, 413);

  const lang = (body.lang ?? "").toString().slice(0, 20);
  const messages: Msg[] = [
    ...history,
    { role: "user", content: lang ? `[customer language: ${lang}] ${text}` : text },
  ];

  const client = new Anthropic();
  let order: Order | null = null;

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 4096,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" }, // short spoken replies; raise if answers get careless
        cache_control: { type: "ephemeral" },
        system: SYSTEM_PROMPT,
        tools: [createOrderTool],
        messages,
      });

      messages.push({ role: "assistant", content: response.content });

      if (response.stop_reason === "refusal") {
        return json({ reply: "Sorry, I can't help with that. I can take your food order though.", messages, order });
      }

      const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || !toolUses.length) {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join(" ")
          .trim();
        return json({ reply, messages, order });
      }

      const results: Anthropic.Beta.BetaToolResultBlockParam[] = toolUses.map((tu) => {
        if (tu.name !== "create_order") {
          return { type: "tool_result", tool_use_id: tu.id, is_error: true, content: `Unknown tool ${tu.name}` };
        }
        order = priceOrder(asDraft(tu.input));
        return {
          type: "tool_result",
          tool_use_id: tu.id,
          content: JSON.stringify({
            lines: order.lines.map((l) => ({ name: l.name, quantity: l.quantity, line_total: l.lineTotal })),
            delivery_fee: order.deliveryFee,
            total: order.total,
            missing: order.missing,
            unknown_items: order.unknownItems,
          }),
        };
      });
      messages.push({ role: "user", content: results });
    }
    return json({ reply: "Let me check that again. Could you repeat the last part?", messages, order });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ error: "The API key was rejected." }, 502);
    if (err instanceof Anthropic.RateLimitError) return json({ error: "Busy right now, please try again in a moment." }, 429);
    if (err instanceof Anthropic.BadRequestError) {
      console.error("agent bad request", err.message);
      return json({ error: "The conversation could not be continued. Start a new order." }, 400);
    }
    if (err instanceof Anthropic.APIError) return json({ error: `Agent error ${err.status}` }, 502);
    console.error(err);
    return json({ error: "Agent unavailable" }, 500);
  }
}
