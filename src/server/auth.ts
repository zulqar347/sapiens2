import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

/** Admin login: one account from ADMIN_EMAIL / ADMIN_PASSWORD, a session cookie signed with AUTH_SECRET. */
const COOKIE = "sq_admin";
const WEEK = 7 * 24 * 3600;

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) throw new Error("AUTH_SECRET is missing or too short");
  return s;
};
const sign = (v: string) => createHmac("sha256", secret()).update(v).digest("hex");
// compare hashes, so different lengths don't leak through timing
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));

export function checkLogin(email: string, password: string) {
  const E = process.env.ADMIN_EMAIL, P = process.env.ADMIN_PASSWORD;
  if (!E || !P) return false;
  return same(email.trim().toLowerCase(), E.trim().toLowerCase()) && same(password, P);
}

export async function startSession() {
  const exp = String(Math.floor(Date.now() / 1000) + WEEK);
  (await cookies()).set(COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: WEEK, path: "/",
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function isAdmin() {
  const [exp, mac] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (!exp || !mac || Number(exp) * 1000 < Date.now()) return false;
  return same(mac, sign(exp));
}
