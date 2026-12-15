/**
 * Demo mode: no API key, no network. A scripted conversation for the "Play demo" button,
 * plus a small rule-based matcher so typed messages still fill the order card in the preview.
 */
import { business, menu } from "./business";
import { formatMoney } from "./business";
import { priceOrder, type OrderDraftInput } from "./order";

export type DemoStep = { user: string; agent: string; draft: Partial<OrderDraftInput> };

export const demoScript: DemoStep[] = [
  {
    user: "Hi, I'd like two margherita pizzas and a mint lemonade.",
    agent: "Two Margherita pizzas and a mint lemonade, got it. Is this for delivery or pickup?",
    draft: { items: [{ item_id: "margherita", quantity: 2, notes: null }, { item_id: "lemonade", quantity: 1, notes: null }] },
  },
  {
    user: "Delivery please, to 22 River Road, flat 3.",
    agent: "Delivering to 22 River Road, flat 3. What name should I put the order under?",
    draft: { fulfilment: "delivery", address: "22 River Road, flat 3" },
  },
  {
    user: "Sara Khan. My number is 0300 123 4567.",
    agent: "Thanks Sara. When would you like it?",
    draft: { customer_name: "Sara Khan", phone: "0300 123 4567" },
  },
  {
    user: "Around 7:30, and please add garlic bread. Extra napkins too.",
    agent: "Two Margherita pizzas, a garlic bread and a mint lemonade, delivered at seven thirty. With delivery that's thirty two dollars fifty. Press Confirm order when you're ready.",
    draft: { time: "7:30 pm", notes: "Extra napkins", items: [
      { item_id: "margherita", quantity: 2, notes: null },
      { item_id: "lemonade", quantity: 1, notes: null },
      { item_id: "garlic-bread", quantity: 1, notes: null },
    ] },
  },
];

export const emptyDraft: OrderDraftInput = {
  customer_name: null, phone: null, items: [], fulfilment: null, address: null, time: null, notes: null,
};

const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

/** Very small offline "agent": pulls details out of a typed message and asks for the next missing one. */
export function demoReply(text: string, draft: OrderDraftInput): { reply: string; draft: OrderDraftInput } {
  const t = ` ${text.toLowerCase().replace(/[.,!?]/g, " ")} `;
  const next: OrderDraftInput = { ...draft, items: draft.items.map((i) => ({ ...i })) };
  const added: string[] = [];

  for (const m of menu) {
    const words = [m.name.toLowerCase(), ...(m.aliases ?? [])];
    const hit = words.find((w) => t.includes(` ${w} `) || t.includes(` ${w}s `));
    if (!hit) continue;
    const before = t.slice(0, t.indexOf(hit)).trim().split(/\s+/).slice(-2);
    let q = 1;
    for (const w of before.reverse()) {
      if (/^\d+$/.test(w)) { q = Number(w); break; }
      if (NUM[w]) { q = NUM[w]; break; }
    }
    const existing = next.items.find((i) => i.item_id === m.id);
    if (existing) existing.quantity = /\b(another|more|extra)\b/.test(t) ? existing.quantity + q : q;
    else next.items.push({ item_id: m.id, quantity: q, notes: null });
    added.push(`${q} ${m.name}`);
  }
  if (/\b(remove|no more|cancel)\b/.test(t)) {
    next.items = next.items.filter((i) => !added.some((a) => a.endsWith(menu.find((m) => m.id === i.item_id)!.name)));
  }
  if (/\bpick ?up\b|\bcollect\b/.test(t)) { next.fulfilment = "pickup"; next.address = null; }
  if (/\bdeliver/.test(t)) next.fulfilment = "delivery";
  const addr = text.match(/\b(?:to|at|address is)\s+(\d+[^,.!?]*(?:,[^.!?]*)?)/i);
  if (addr && next.fulfilment !== "pickup" && /\d/.test(addr[1]) && !/^\d{1,2}(:\d{2})?\s*(am|pm)?$/i.test(addr[1].trim())) {
    next.address = addr[1].trim();
    next.fulfilment = next.fulfilment ?? "delivery";
  }
  const name = text.match(/\b(?:my name is|name is|this is|i am|i'm|under)\s+([A-Za-z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+)?)/i);
  if (name && !menu.some((m) => name[1].toLowerCase().includes(m.name.toLowerCase()))) next.customer_name = name[1].replace(/\b\w/g, (c) => c.toUpperCase());
  const phone = text.match(/(\+?\d[\d\s-]{6,}\d)/);
  if (phone) next.phone = phone[1].trim();
  const time = text.match(/\b(asap|as soon as possible|now|\d{1,2}(?::\d{2})?\s*(?:am|pm)|at\s+\d{1,2}(?::\d{2})?|in\s+\d+\s+min(?:ute)?s?)\b/i);
  if (time) next.time = /asap|soon|now/i.test(time[1]) ? "as soon as possible" : time[1].replace(/^at\s+/i, "");

  const o = priceOrder(next);
  const said = added.length ? `${added.join(" and ")}, got it. ` : "";
  let ask: string;
  if (!o.lines.length) ask = `What would you like? We have pizzas, wraps, salads, sides and drinks. Hours: ${business.hours}`;
  else if (!o.fulfilment) ask = "Delivery or pickup?";
  else if (o.fulfilment === "delivery" && !o.address) ask = "What's the delivery address?";
  else if (!o.customerName) ask = "What name should I put it under?";
  else if (o.missing.includes("phone")) ask = "And a phone number, please?";
  else if (!o.time) ask = "When would you like it?";
  else ask = `That's ${formatMoney(o.total)} in total. Press Confirm order when you're ready.`;
  return { reply: (said + ask).trim(), draft: next };
}
