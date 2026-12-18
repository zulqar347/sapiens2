/** /admin: sign in, then every lead (Start a project form + calls with Maya). Named page.api.tsx so the static export leaves it out. */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { checkLogin, endSession, isAdmin, startSession } from "@/server/auth";
import { leads } from "@/server/db";
import { BrandMark } from "@/components/SiteHeader";
import { LeadsPanel, type LeadRow } from "@/components/admin/LeadsPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leads · Sapiens Square", robots: { index: false, follow: false } };

async function login(form: FormData) {
  "use server";
  if (!checkLogin(String(form.get("email") ?? ""), String(form.get("password") ?? ""))) {
    await new Promise((r) => setTimeout(r, 800)); // slows down password guessing
    redirect("/admin?e=1");
  }
  await startSession();
  redirect("/admin");
}

async function logout() {
  "use server";
  await endSession();
  redirect("/admin");
}

export default async function Admin({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (!(await isAdmin())) {
    const { e } = await searchParams;
    return (
      <main className="adm-login">
        <form action={login} className="adm-login-card">
          <div className="adm-brand"><BrandMark small /><span>Sapiens Square</span></div>
          <h1>Sign in to see your leads</h1>
          <label className="sb-f"><input name="email" type="email" required autoComplete="username" placeholder=" " autoFocus /><span>Admin email</span></label>
          <label className="sb-f"><input name="password" type="password" required autoComplete="current-password" placeholder=" " /><span>Password</span></label>
          {e && <p className="sb-err" role="alert">That email and password don&apos;t match.</p>}
          <button className="cta" type="submit">Sign in<span className="cta-arrow" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></span></button>
        </form>
      </main>
    );
  }

  let rows: LeadRow[] = [];
  let error = "";
  try {
    const docs = await (await leads()).find().sort({ createdAt: -1 }).limit(1000).toArray();
    rows = docs.map((d) => ({
      id: d._id.toString(),
      source: d.source,
      name: d.name ?? "",
      email: d.email ?? "",
      kinds: d.kinds ?? [],
      message: d.message ?? "",
      summary: d.summary ?? "",
      transcript: d.transcript ?? [],
      recordingUrl: d.recordingUrl ?? "",
      endedReason: d.endedReason ?? "",
      data: d.structuredData ? JSON.stringify(d.structuredData, null, 2) : "",
      createdAt: new Date(d.createdAt).toISOString(),
    }));
  } catch (e) {
    console.error("[admin] could not load leads:", e);
    error = "Could not reach the database. Check MONGODB_URI and that this computer's IP is allowed in MongoDB Atlas.";
  }
  return <LeadsPanel rows={rows} error={error} logout={logout} />;
}
