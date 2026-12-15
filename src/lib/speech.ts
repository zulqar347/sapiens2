"use client";

import { agentPersona } from "./business";

/* ───────── Speech to text: browser Web Speech API ───────── */

type SRResult = { isFinal: boolean; 0: { transcript: string } };
type SREvent = { resultIndex: number; results: ArrayLike<SRResult> };
type SR = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export function sttSupported() {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export type Listener = { stop: () => void; abort: () => void };

/** Listens for one utterance. onInterim gets the live words, onFinal the result ("" if nothing heard). */
export function listenOnce(
  lang: string,
  onInterim: (text: string) => void,
  onFinal: (text: string) => void,
  onError: (msg: string) => void
): Listener | null {
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = false;
  rec.interimResults = true;
  let finalText = "";
  let interim = "";
  let done = false;
  rec.onresult = (e) => {
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript;
      else interim += r[0].transcript;
    }
    onInterim((finalText + " " + interim).trim());
  };
  rec.onerror = (e) => {
    if (e.error === "no-speech" || e.error === "aborted") return;
    onError(e.error === "not-allowed" ? "Microphone access was blocked. You can type instead." : `Speech recognition error: ${e.error}`);
  };
  rec.onend = () => {
    if (done) return;
    done = true;
    onFinal((finalText || interim).trim());
  };
  try {
    rec.start();
  } catch {
    return null;
  }
  return { stop: () => rec.stop(), abort: () => { done = true; rec.abort(); } };
}

/* ───────── Text to speech: browser speechSynthesis by default, API when configured ───────── */

export interface Speaker {
  speak(text: string, lang: string): Promise<void>;
  cancel(): void;
}

function pickVoice(lang: string): SpeechSynthesisVoice | null {
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const base = lang.split("-")[0];
  const sameLang = voices.filter((v) => v.lang.replace("_", "-").toLowerCase().startsWith(base.toLowerCase()));
  for (const want of agentPersona.preferredVoices) {
    const v = sameLang.find((x) => x.name.toLowerCase().includes(want.toLowerCase()));
    if (v) return v;
  }
  return sameLang.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ?? sameLang[0] ?? null;
}

class BrowserSpeaker implements Speaker {
  speak(text: string, lang: string) {
    return new Promise<void>((resolve) => {
      if (typeof speechSynthesis === "undefined") return resolve();
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = agentPersona.rate;
      u.pitch = agentPersona.pitch;
      // Some browsers never fire onend; cap by a reading-time estimate.
      const cap = setTimeout(resolve, 1500 + text.length * 85);
      u.onend = u.onerror = () => { clearTimeout(cap); resolve(); };
      speechSynthesis.speak(u);
    });
  }
  cancel() {
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }
}

/** Server TTS (see src/app/api/tts/route.api.ts). Enable with NEXT_PUBLIC_TTS_PROVIDER=api. */
class ApiSpeaker implements Speaker {
  private audio: HTMLAudioElement | null = null;
  async speak(text: string, lang: string) {
    this.cancel();
    const res = await fetch("api/tts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang }) });
    if (!res.ok) return new BrowserSpeaker().speak(text, lang); // fall back to the browser voice
    const url = URL.createObjectURL(await res.blob());
    const a = new Audio(url);
    this.audio = a;
    await new Promise<void>((resolve) => {
      a.onended = a.onerror = () => resolve();
      a.play().catch(() => resolve());
    });
    URL.revokeObjectURL(url);
  }
  cancel() {
    this.audio?.pause();
    this.audio = null;
  }
}

/** Silent speaker: waits roughly as long as the line would take to say. */
class SilentSpeaker implements Speaker {
  private t: ReturnType<typeof setTimeout> | null = null;
  private done: (() => void) | null = null;
  speak(text: string) {
    return new Promise<void>((resolve) => {
      this.done = resolve;
      this.t = setTimeout(resolve, Math.min(6000, 700 + text.length * 45));
    });
  }
  cancel() {
    if (this.t) clearTimeout(this.t);
    this.done?.();
  }
}

export function createSpeaker(muted: boolean): Speaker {
  if (muted || typeof window === "undefined" || typeof speechSynthesis === "undefined") return new SilentSpeaker();
  return process.env.NEXT_PUBLIC_TTS_PROVIDER === "api" ? new ApiSpeaker() : new BrowserSpeaker();
}
