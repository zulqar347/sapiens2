/**
 * Everything the order agent knows about the business.
 * SAMPLE DATA: replace the menu, hours, area and persona with your own.
 * The server prices every order from this file, never from what the model or browser sends.
 */

export type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number; // in `currency` units
  description?: string;
  /** Words customers might say for this item (used by demo mode's matcher). */
  aliases?: string[];
};

export const business = {
  name: "Sapiens Kitchen", // sample business the demo agent takes orders for
  currency: "USD",
  currencySymbol: "$",
  locale: "en-US",
  deliveryFee: 3.5,
  minimumForDelivery: 15,
  /** Plain-language strings, read to the model and shown in the UI. */
  hours: "Every day, 11:00 to 22:00. Last orders 21:30.",
  deliveryArea: "Within 6 km of the kitchen (Downtown, Riverside and Old Town).",
  pickupAddress: "14 Harbour Street",
  /** BCP-47 tags. The first one is the default for speech recognition and speech. */
  languages: [
    { tag: "en-US", label: "English" },
    { tag: "ur-PK", label: "اردو" },
  ],
} as const;

export const agentPersona = {
  name: "Maya",
  role: "Order assistant",
  /** Browser speech: preferred voice names, tried in order (first match wins). */
  preferredVoices: ["Google UK English Female", "Samantha", "Microsoft Aria", "Karen", "Female"],
  rate: 1.0,
  pitch: 1.0,
  style: "warm, calm and brief",
};

export const menu: MenuItem[] = [
  { id: "margherita", name: "Margherita pizza", category: "Pizza", price: 11, aliases: ["margherita", "margarita", "cheese pizza"] },
  { id: "pepperoni", name: "Pepperoni pizza", category: "Pizza", price: 13, aliases: ["pepperoni"] },
  { id: "veg-supreme", name: "Veggie supreme pizza", category: "Pizza", price: 12.5, aliases: ["veggie", "vegetable pizza", "veg pizza"] },
  { id: "chicken-tikka-wrap", name: "Chicken tikka wrap", category: "Wraps", price: 8.5, aliases: ["tikka wrap", "chicken wrap", "wrap"] },
  { id: "falafel-wrap", name: "Falafel wrap", category: "Wraps", price: 7.5, aliases: ["falafel"] },
  { id: "caesar-salad", name: "Caesar salad", category: "Salads", price: 7, aliases: ["caesar", "salad"] },
  { id: "fries", name: "Fries", category: "Sides", price: 3.5, aliases: ["fries", "chips"] },
  { id: "garlic-bread", name: "Garlic bread", category: "Sides", price: 4, aliases: ["garlic bread"] },
  { id: "lemonade", name: "Mint lemonade", category: "Drinks", price: 3, aliases: ["lemonade", "mint lemonade"] },
  { id: "cola", name: "Cola", category: "Drinks", price: 2, aliases: ["cola", "coke", "soda"] },
  { id: "brownie", name: "Chocolate brownie", category: "Dessert", price: 4.5, aliases: ["brownie"] },
];

export const menuById = new Map(menu.map((m) => [m.id, m]));

export function formatMoney(n: number) {
  return new Intl.NumberFormat(business.locale, { style: "currency", currency: business.currency }).format(n);
}
