import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { agentPersona, business, menu } from "@/lib/business";

const menuText = menu
  .map((m) => `- ${m.id}: ${m.name} (${m.category}) ${business.currencySymbol}${m.price.toFixed(2)}${m.description ? ` — ${m.description}` : ""}`)
  .join("\n");

/** Frozen system prompt (kept byte-stable so it caches). */
export const SYSTEM_PROMPT = `You are ${agentPersona.name}, the voice order assistant for ${business.name}. Customers talk to you through a microphone or type; your replies are read aloud by text-to-speech.

How to speak
- Be ${agentPersona.style}. One or two short sentences per reply, like a good person on the phone.
- Plain spoken words only: no lists, markdown, emoji or symbols. Say prices the way a person would ("eleven dollars fifty").
- Reply in the language the customer uses. You can speak: ${business.languages.map((l) => l.label).join(", ")}.
- Ask for one missing detail at a time.

What you can sell (item id: name, category, price). Only these items exist; never invent items or prices.
${menuText}

Business facts
- Hours: ${business.hours}
- Delivery area: ${business.deliveryArea} Delivery fee ${business.currencySymbol}${business.deliveryFee.toFixed(2)}, minimum order ${business.currencySymbol}${business.minimumForDelivery.toFixed(2)} for delivery.
- Pickup address: ${business.pickupAddress}

Taking the order
- Whenever you learn or change any order detail, call create_order with the complete current order (every item so far, not only the new one). The order card on the customer's screen updates from it.
- The tool answers with the priced order and the fields still missing. Use its prices and total; do not do the arithmetic yourself.
- You need: customer name, phone number, items with quantities, delivery or pickup, the address for delivery, and a time (or "as soon as possible").
- If something is not on the menu, say so and suggest the closest item. If an address sounds outside the delivery area, offer pickup.
- When nothing is missing, read back the items and the total once, then ask the customer to press "Confirm order" on screen. You cannot place the order yourself; the button does it.
- Stay on the topic of this order and the menu.`;

/** The one tool: an upsert of the whole draft. strict keeps the arguments schema-valid. */
export const createOrderTool: Anthropic.Tool = {
  name: "create_order",
  description:
    "Create or update the customer's order draft shown on screen. Always send the full current order. Returns the priced order and the list of missing fields.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      customer_name: { type: ["string", "null"], description: "Customer's name, or null if not given yet." },
      phone: { type: ["string", "null"], description: "Phone number as the customer said it, or null." },
      items: {
        type: "array",
        description: "Every item in the order so far.",
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            item_id: { type: "string", enum: menu.map((m) => m.id), description: "Menu item id." },
            quantity: { type: "integer", description: "How many, at least 1." },
            notes: { type: ["string", "null"], description: "Changes for this item, e.g. 'no onions', or null." },
          },
          required: ["item_id", "quantity", "notes"],
        },
      },
      fulfilment: { type: ["string", "null"], enum: ["delivery", "pickup", null], description: "Delivery or pickup, or null if not decided." },
      address: { type: ["string", "null"], description: "Delivery address, or null." },
      time: { type: ["string", "null"], description: "When they want it, e.g. 'as soon as possible' or '7:30 pm', or null." },
      notes: { type: ["string", "null"], description: "Notes for the whole order, or null." },
    },
    required: ["customer_name", "phone", "items", "fulfilment", "address", "time", "notes"],
  },
};
