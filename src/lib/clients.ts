/**
 * Client strip (horizontal scroll section). SAMPLE CONTENT: the names and results are placeholders,
 * replace them with real clients (and their permission) before launch.
 * Photos: Unsplash (Unsplash License), `https://images.unsplash.com/photo-<id>`, see README › Assets.
 */
export type Client = {
  name: string;
  sector: string;
  photo: string;
  stat: string;
  statLabel: string;
  /** the meme box: a reaction face and its caption */
  meme: { face: string; text: string };
};

export const CLIENTS: Client[] = [
  { name: "Northside Grill", sector: "Restaurant", photo: "media/clients/grill.webp", stat: "38%", statLabel: "more late orders taken", meme: { face: "😎", text: "2 a.m. orders? handled." } },
  { name: "Sunday Stack", sector: "Brunch café", photo: "media/clients/brunch.webp", stat: "0", statLabel: "missed bookings in 3 months", meme: { face: "🥹", text: "first weekend off in 3 years" } },
  { name: "Brew Theory", sector: "Coffee roasters", photo: "media/clients/coffee.webp", stat: "6 h", statLabel: "saved every week on wholesale", meme: { face: "🤌", text: "chef's kiss to the reorders" } },
  { name: "Clearview Clinic", sector: "Health clinic", photo: "media/clients/clinic.webp", stat: "92%", statLabel: "of reminders confirmed", meme: { face: "🫡", text: "appointment confirmed, sir" } },
  { name: "Studio Nine", sector: "Hair salon", photo: "media/clients/salon.webp", stat: "3×", statLabel: "faster rebooking", meme: { face: "💅", text: "the calendar? immaculate" } },
  { name: "Parcelpoint", sector: "Logistics", photo: "media/clients/warehouse.webp", stat: "1,200", statLabel: "tickets triaged a day", meme: { face: "🤯", text: "wait, it answered all of them?" } },
  { name: "Threadline", sector: "Boutique retail", photo: "media/clients/boutique.webp", stat: "24/7", statLabel: "stock answers on chat", meme: { face: "🫠", text: "me before: 40 unread DMs" } },
  { name: "Corner Counter", sector: "Neighbourhood café", photo: "media/clients/counter.webp", stat: "85%", statLabel: "of supplier invoices matched", meme: { face: "😴", text: "the team sleeps. the agent doesn't." } },
];
