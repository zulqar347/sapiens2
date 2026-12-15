"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { business } from "@/lib/business";
import { emptyOrder, priceOrder, orderToDraft, type Order } from "@/lib/order";
import { demoReply, demoScript, emptyDraft } from "@/lib/demo";
import { createSpeaker, listenOnce, sttSupported, type Listener, type Speaker } from "@/lib/speech";

export type AgentState = "idle" | "listening" | "thinking" | "speaking";
export type Line = { id: number; role: "user" | "agent" | "system"; text: string; interim?: boolean };

const STATIC = process.env.NEXT_PUBLIC_STATIC_EXPORT === "1";
const API = "api/agent"; // relative: works at / and under a sub-path
const noop = () => () => {};

export function useOrderAgent() {
  const [state, setState] = useState<AgentState>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [order, setOrder] = useState<Order>(emptyOrder);
  const [mode, setMode] = useState<"checking" | "live" | "demo">(STATIC ? "demo" : "checking");
  const [lang, setLang] = useState<string>(business.languages[0].tag);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<{ id: string; demo: boolean } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [demoRunning, setDemoRunning] = useState(false);

  const apiMessages = useRef<unknown[]>([]);
  const speaker = useRef<Speaker | null>(null);
  const listener = useRef<Listener | null>(null);
  const idRef = useRef(1);
  const demoAbort = useRef(false);
  const orderRef = useRef(order);
  useEffect(() => { orderRef.current = order; }, [order]);
  const canListen = useSyncExternalStore(noop, sttSupported, () => false);

  useEffect(() => {
    if (STATIC) return;
    fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "status" }) })
      .then((r) => r.json())
      .then((d: { live?: boolean }) => setMode(d.live ? "live" : "demo"))
      .catch(() => setMode("demo"));
  }, []);

  useEffect(() => {
    speaker.current?.cancel();
    speaker.current = createSpeaker(muted);
  }, [muted]);

  useEffect(() => () => { speaker.current?.cancel(); listener.current?.abort(); demoAbort.current = true; }, []);

  const push = useCallback((role: Line["role"], text: string, interim = false) => {
    const id = idRef.current++;
    setLines((ls) => [...ls, { id, role, text, interim }]);
    return id;
  }, []);
  const patch = useCallback((id: number, text: string, interim: boolean) => {
    setLines((ls) => ls.map((l) => (l.id === id ? { ...l, text, interim } : l)));
  }, []);

  const say = useCallback(async (text: string) => {
    push("agent", text);
    setState("speaking");
    await (speaker.current ?? createSpeaker(muted)).speak(text, lang);
    setState("idle");
  }, [lang, muted, push]);

  /** One turn: the customer's words in, the agent's reply out. */
  const send = useCallback(async (raw: string, shown = false) => {
    const text = raw.trim();
    if (!text) return;
    setError(null);
    setConfirmed(null);
    speaker.current?.cancel();
    if (!shown) push("user", text);
    setState("thinking");

    if (mode !== "live") {
      await new Promise((r) => setTimeout(r, 650));
      const { reply, draft } = demoReply(text, orderToDraft(orderRef.current));
      setOrder(priceOrder(draft));
      await say(reply);
      return;
    }
    try {
      const res = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "chat", text, messages: apiMessages.current, lang }),
      });
      const data = (await res.json()) as { reply?: string; messages?: unknown[]; order?: Order | null; error?: string };
      if (!res.ok || data.error) throw new Error(data.error || `Agent error ${res.status}`);
      if (data.messages) apiMessages.current = data.messages;
      if (data.order) setOrder(data.order);
      await say(data.reply || "Sorry, could you say that again?");
    } catch (e) {
      setState("idle");
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }, [lang, mode, push, say]);

  /** Mic: tap to talk, tap again to stop early. */
  const toggleMic = useCallback(() => {
    if (state === "listening") {
      listener.current?.stop();
      return;
    }
    if (!canListen) {
      setError("Speech recognition isn't available in this browser. Type your order instead.");
      return;
    }
    speaker.current?.cancel();
    setError(null);
    let lineId: number | null = null;
    const l = listenOnce(
      lang,
      (interim) => {
        if (lineId === null) lineId = push("user", interim, true);
        else patch(lineId, interim, true);
      },
      (final) => {
        listener.current = null;
        if (!final) {
          if (lineId !== null) setLines((ls) => ls.filter((x) => x.id !== lineId));
          setState("idle");
          return;
        }
        if (lineId !== null) patch(lineId, final, false);
        else push("user", final);
        void send(final, true);
      },
      (msg) => setError(msg)
    );
    if (!l) {
      setError("The microphone isn't available here. Type your order instead.");
      return;
    }
    listener.current = l;
    setState("listening");
  }, [canListen, lang, patch, push, send, state]);

  const reset = useCallback(() => {
    demoAbort.current = true;
    speaker.current?.cancel();
    listener.current?.abort();
    apiMessages.current = [];
    setLines([]);
    setOrder(emptyOrder);
    setConfirmed(null);
    setError(null);
    setState("idle");
    setDemoRunning(false);
  }, []);

  /** Scripted conversation (works with no API key and no microphone). */
  const playDemo = useCallback(async () => {
    reset();
    await new Promise((r) => setTimeout(r, 60));
    demoAbort.current = false;
    setDemoRunning(true);
    let draft = { ...emptyDraft };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    for (const step of demoScript) {
      if (demoAbort.current) return;
      // the customer "speaks": words appear as live transcript
      setState("listening");
      const words = step.user.split(" ");
      const id = push("user", "", true);
      for (let i = 1; i <= words.length; i++) {
        if (demoAbort.current) return;
        patch(id, words.slice(0, i).join(" "), i < words.length);
        await wait(90);
      }
      setState("thinking");
      await wait(700);
      if (demoAbort.current) return;
      draft = { ...draft, ...step.draft };
      setOrder(priceOrder(draft));
      await say(step.agent);
      await wait(350);
    }
    setDemoRunning(false);
  }, [patch, push, reset, say]);

  const confirm = useCallback(async () => {
    if (order.missing.length) return;
    setConfirming(true);
    setError(null);
    try {
      if (mode !== "live") {
        await new Promise((r) => setTimeout(r, 600));
        setConfirmed({ id: `DEMO-${Date.now().toString(36).toUpperCase().slice(-5)}`, demo: true });
      } else {
        const res = await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "confirm", order: orderToDraft(order) }),
        });
        const data = (await res.json()) as { ok?: boolean; orderId?: string; error?: string };
        if (!res.ok || !data.ok || !data.orderId) throw new Error(data.error || "Could not confirm the order.");
        setConfirmed({ id: data.orderId, demo: false });
      }
      await say(`Your order is confirmed. Thank you${order.customerName ? `, ${order.customerName.split(" ")[0]}` : ""}!`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm the order.");
    } finally {
      setConfirming(false);
    }
  }, [mode, order, say]);

  return {
    state, lines, order, mode, lang, setLang, muted, setMuted, error, setError,
    confirmed, confirming, demoRunning, canListen,
    send, toggleMic, playDemo, reset, confirm,
  };
}
