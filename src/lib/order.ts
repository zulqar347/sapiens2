import { business, menuById } from "./business";

export type Fulfilment = "delivery" | "pickup";

/** What the agent (or demo script) proposes. Prices are never taken from here. */
export type OrderDraftInput = {
  customer_name: string | null;
  phone: string | null;
  items: { item_id: string; quantity: number; notes: string | null }[];
  fulfilment: Fulfilment | null;
  address: string | null;
  time: string | null;
  notes: string | null;
};

export type OrderLine = { id: string; name: string; quantity: number; unitPrice: number; lineTotal: number; notes: string | null };

export type Order = {
  customerName: string | null;
  phone: string | null;
  lines: OrderLine[];
  fulfilment: Fulfilment | null;
  address: string | null;
  time: string | null;
  notes: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  missing: string[];
  unknownItems: string[];
};

export const emptyOrder: Order = {
  customerName: null,
  phone: null,
  lines: [],
  fulfilment: null,
  address: null,
  time: null,
  notes: null,
  subtotal: 0,
  deliveryFee: 0,
  total: 0,
  missing: ["customer name", "phone", "items", "delivery or pickup", "time"],
  unknownItems: [],
};

const round = (n: number) => Math.round(n * 100) / 100;
const clean = (s: string | null | undefined, max = 200) => {
  const t = (s ?? "").toString().trim().slice(0, max);
  return t ? t : null;
};

/** Prices a draft from the menu and lists what is still missing. Used by server and client. */
export function priceOrder(d: OrderDraftInput): Order {
  const unknownItems: string[] = [];
  const merged = new Map<string, OrderLine>();
  for (const it of d.items ?? []) {
    const m = menuById.get(it.item_id);
    const q = Math.max(0, Math.min(50, Math.floor(Number(it.quantity) || 0)));
    if (!m) {
      unknownItems.push(String(it.item_id));
      continue;
    }
    if (q === 0) continue;
    const prev = merged.get(m.id);
    const quantity = (prev?.quantity ?? 0) + q;
    merged.set(m.id, {
      id: m.id,
      name: m.name,
      quantity,
      unitPrice: m.price,
      lineTotal: round(quantity * m.price),
      notes: clean(it.notes, 120) ?? prev?.notes ?? null,
    });
  }
  const lines = [...merged.values()];
  const subtotal = round(lines.reduce((s, l) => s + l.lineTotal, 0));
  const fulfilment = d.fulfilment === "delivery" || d.fulfilment === "pickup" ? d.fulfilment : null;
  const deliveryFee = fulfilment === "delivery" && lines.length ? business.deliveryFee : 0;
  const order: Order = {
    customerName: clean(d.customer_name, 80),
    phone: clean(d.phone, 32),
    lines,
    fulfilment,
    address: fulfilment === "pickup" ? null : clean(d.address, 200),
    time: clean(d.time, 60),
    notes: clean(d.notes, 300),
    subtotal,
    deliveryFee,
    total: round(subtotal + deliveryFee),
    missing: [],
    unknownItems,
  };
  order.missing = missingFields(order);
  return order;
}

export function missingFields(o: Order): string[] {
  const miss: string[] = [];
  if (!o.customerName) miss.push("customer name");
  if (!o.phone || o.phone.replace(/\D/g, "").length < 7) miss.push("phone");
  if (!o.lines.length) miss.push("items");
  if (!o.fulfilment) miss.push("delivery or pickup");
  if (o.fulfilment === "delivery" && !o.address) miss.push("address");
  if (!o.time) miss.push("time");
  return miss;
}

export function orderToDraft(o: Order): OrderDraftInput {
  return {
    customer_name: o.customerName,
    phone: o.phone,
    items: o.lines.map((l) => ({ item_id: l.id, quantity: l.quantity, notes: l.notes })),
    fulfilment: o.fulfilment,
    address: o.address,
    time: o.time,
    notes: o.notes,
  };
}
