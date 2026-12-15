import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { Order } from "@/lib/order";

export type StoredOrder = Order & { id: string; createdAt: string; source: "agent" };

/**
 * Where confirmed orders go:
 *  - ORDER_WEBHOOK_URL set → POSTed there as JSON (Zapier, Make, n8n, Google Apps Script for a Sheet, Slack...)
 *  - otherwise (or as well, when ORDERS_FILE is set) → appended to a local JSON file (default data/orders.json)
 * On Vercel the filesystem is read-only, so use the webhook there.
 */
export async function saveOrder(order: Order): Promise<StoredOrder> {
  const stored: StoredOrder = {
    ...order,
    id: `SQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    createdAt: new Date().toISOString(),
    source: "agent",
  };
  const webhook = process.env.ORDER_WEBHOOK_URL;
  const file = process.env.ORDERS_FILE || (webhook ? "" : "data/orders.json");

  if (webhook) {
    const res = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(stored),
    });
    if (!res.ok) throw new Error(`Order webhook answered ${res.status}`);
  }
  if (file) {
    const abs = path.resolve(/*turbopackIgnore: true*/ process.cwd(), file);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    let list: StoredOrder[] = [];
    try {
      list = JSON.parse(await fs.readFile(abs, "utf8"));
      if (!Array.isArray(list)) list = [];
    } catch {
      list = [];
    }
    list.push(stored);
    await fs.writeFile(abs, JSON.stringify(list, null, 2));
  }
  return stored;
}
