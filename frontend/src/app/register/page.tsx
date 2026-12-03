"use client";


import PasswordInput from "@/components/PasswordInput";
import { WashEaseMark } from "@/components/Wordmark";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { API_URL } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [barangays, setBarangays] = useState<string[]>([]);

  // Picking from the barangays the shop has pinned means the new address has a
  // position, and therefore a delivery band, the moment the account exists.
  useEffect(() => {
    let cancelled = false;

    fetch(`${API_URL}/barangays`, { headers: { Accept: "application/json" } })
      .then(response => (response.ok ? response.json() : { barangays: [] }))
      .then(data => { if (!cancelled) setBarangays(data.barangays ?? []); })
      .catch(() => { if (!cancelled) setBarangays([]); });

    return () => { cancelled = true; };
  }, []);

  async function register(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    const confirmation = String(form.get("password_confirmation"));
    if (password !== confirmation) { setError("The passwords do not match. Please check both fields."); return; }
    setError(""); setBusy(true);
    try {
      const response = await fetch(`${API_URL}/register`, {
        method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ name: String(form.get("name")).trim(), email: String(form.get("email")).trim(), phone: String(form.get("phone")).trim(), address: String(form.get("address")).trim(), barangay: String(form.get("barangay")).trim(), password, password_confirmation: confirmation }),
      });
      const data = await response.json();
      if (!response.ok) {
        const messages = data.errors ? Object.values(data.errors).flat().join(" ") : data.message;
        throw new Error(messages || "We could not create your account. Please try again.");
      }
      localStorage.setItem("washease_token", data.token);
      localStorage.setItem("washease_user", JSON.stringify(data.user));
      router.push("/customer");
    } catch (caught) {
      setError(caught instanceof TypeError || (caught instanceof Error && caught.name === "TimeoutError") ? "We could not reach WashEase. Check your connection and try again. Your entries are still here." : caught instanceof Error ? caught.message : "Registration failed. Please try again.");
    } finally { setBusy(false); }
  }

  const inputClass = "w-full rounded-md border border-[color:var(--line-strong)] px-4 py-3 text-base text-[color:var(--ink)] focus:outline-2 focus:outline-blue-600";
  return <main className="laundry-background flex min-h-screen items-center justify-center px-4 py-8">
    <section className="w-full max-w-md rounded-md border border-[color:var(--line)] bg-white p-6 shadow-sm sm:p-8">
      <WashEaseMark className="mx-auto mb-3 h-11 w-11" />
      <h1 className="text-[18px] font-bold text-[color:var(--ink)]">Create your WashEase account</h1>
      <p className="mt-2 text-sm text-[color:var(--ink-muted)]">Book laundry pickup and follow your order. Your number and pickup address let the rider reach you.</p>
      <form onSubmit={register} className="mt-6 space-y-4" aria-busy={busy}>
        <fieldset disabled={busy} className="space-y-4 disabled:opacity-70">
          <div><label htmlFor="name" className="mb-1 block text-sm font-medium">Full name</label><input id="name" name="name" required maxLength={255} autoComplete="name" className={inputClass} /></div>
          <div><label htmlFor="register-email" className="mb-1 block text-sm font-medium">Email address</label><input id="register-email" name="email" type="email" required maxLength={255} autoComplete="email" className={inputClass} /></div>
          <div><label htmlFor="phone" className="mb-1 block text-sm font-medium">Mobile number</label><input id="phone" name="phone" type="tel" inputMode="numeric" required maxLength={20} pattern="(09[0-9]{9}|\\+639[0-9]{9}|63 ?9[0-9]{9})" title="A Philippine mobile number, for example 09171234567." placeholder="09171234567" autoComplete="tel" aria-describedby="phone-help" className={inputClass} /><p id="phone-help" className="mt-1 text-xs text-[color:var(--ink-muted)]">The rider calls this number on the day of pickup.</p></div>
          <div><label htmlFor="barangay" className="mb-1 block text-sm font-medium">Barangay</label>{barangays.length > 0 ? <select id="barangay" name="barangay" required defaultValue="" className={inputClass}><option value="" disabled>Choose your barangay</option>{barangays.map(name => <option key={name} value={name}>{name}</option>)}</select> : <input id="barangay" name="barangay" required maxLength={100} placeholder="Doongan" className={inputClass} />}<p className="mt-1 text-xs text-[color:var(--ink-muted)]">This sets which delivery area you fall in.</p></div>
          <div><label htmlFor="address" className="mb-1 block text-sm font-medium">Pickup address</label><textarea id="address" name="address" required rows={2} maxLength={500} autoComplete="street-address" placeholder="House number, street and purok" className={`${inputClass} resize-none`} /></div>
          <div><label htmlFor="new-password" className="mb-1 block text-sm font-medium">Password</label><PasswordInput id="new-password" name="password" required minLength={8} autoComplete="new-password" aria-describedby="password-help" className={inputClass} /><p id="password-help" className="mt-1 text-xs text-[color:var(--ink-muted)]">Use at least 8 characters.</p></div>
          <div><label htmlFor="confirm-password" className="mb-1 block text-sm font-medium">Confirm password</label><PasswordInput passwordLabel="confirm password" id="confirm-password" name="password_confirmation" required minLength={8} autoComplete="new-password" className={inputClass} /></div>
        </fieldset>
        {error && <p role="alert" className="rounded bg-[color:var(--bad-bg)] p-3 text-sm text-[color:var(--bad-fg)]">{error}</p>}
        <button disabled={busy} type="submit" className="min-h-11 w-full rounded-md bg-[color:var(--accent)] px-4 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60">{busy ? "Creating account…" : "Create account"}</button>
      </form>
      <p className="mt-5 text-center text-sm text-[color:var(--ink-muted)]">Already registered? <Link href="/" className="font-semibold text-[color:var(--accent)] underline">Sign in</Link></p>
    </section>
  </main>;
}
