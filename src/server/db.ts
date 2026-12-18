import "server-only";
import { MongoClient, type Collection } from "mongodb";

/** One lead: a form request or a voice call with Maya (merged by callId from the browser and Vapi's report). */
export type Lead = {
  source: "form" | "voice";
  name?: string;
  email?: string;
  kinds?: string[];
  message?: string;
  callId?: string;
  transcript?: { role: "user" | "assistant"; text: string }[];
  summary?: string;
  structuredData?: unknown;
  recordingUrl?: string;
  endedReason?: string;
  createdAt: Date;
  updatedAt?: Date;
};

// one connection per server process (kept on globalThis so dev hot reloads don't open new ones)
const g = globalThis as { _mongo?: Promise<MongoClient> };

export async function leads(): Promise<Collection<Lead>> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");
  g._mongo ??= new MongoClient(uri).connect().catch((e) => {
    g._mongo = undefined; // let the next request retry instead of keeping a failed connection
    throw e;
  });
  return (await g._mongo).db(process.env.MONGODB_DB || "sapienssquare").collection<Lead>("leads");
}
