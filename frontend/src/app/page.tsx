"use client";


import PasswordInput from "@/components/PasswordInput";

import Link from "next/link";
import { API_URL } from "@/lib/api";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type LoginResponse = {
  message: string;
  token: string;
  user: {
    id: number;
    name: string;
    email: string | null;
    phone: string | null;
    role: string;
  };
};

export default function Home() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setIsLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/login`,
        {
          method: "POST",
          signal: AbortSignal.timeout(15000),
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            login: email.trim(),
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ?? "Email, phone or password is incorrect."
        );
      }

      const loginData = data as LoginResponse;

      localStorage.setItem(
        "washease_token",
        loginData.token
      );

      localStorage.setItem(
        "washease_user",
        JSON.stringify(loginData.user)
      );

      if (
        loginData.user.role === "admin" ||
        loginData.user.role === "staff"
      ) {
        router.push("/dashboard");
        return;
      }

      if (loginData.user.role === "customer") {
        router.push("/customer");
        return;
      }

      setError(
        `The ${loginData.user.role} role does not have a web portal.`
      );

      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");
    } catch (error) {
      if (error instanceof Error) {
        setError(error instanceof TypeError || error.name === "TimeoutError" ? "We could not reach WashEase. Check your connection and try again." : error.message);
      } else {
        setError("Unable to sign in. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="w-full max-w-md">
        <div className="mb-5 text-center">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="mx-auto mb-2.5 h-8 w-8 text-[color:var(--accent)]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
            <circle cx="10" cy="10" r="7.25" />
            <path d="M4 11.2c1.6-1.5 3-1.5 4.6 0s3 1.5 4.6 0 3-1.5 4.6 0" />
          </svg>

          <h1 className="text-[17px] font-semibold tracking-[-0.015em] text-[color:var(--ink)]">
            WashEase
          </h1>

          <p className="mt-0.5 text-[13px] text-[color:var(--ink-muted)]">
            Laundry pickup and delivery management
          </p>
        </div>

        <div className="rounded-md border border-[color:var(--line)] bg-white p-8 shadow-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
              >
                Email or phone number
              </label>

              <input
                id="email"
                type="text"
                autoComplete="username"
                value={email}
                onChange={(event) =>
                  setEmail(event.target.value)
                }
                placeholder="you@example.com or 09123456789"
                required
                disabled={isLoading}
                className="w-full rounded-md border border-[color:var(--line-strong)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none transition focus:border-[color:var(--accent)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:bg-[color:var(--surface-hover)]"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
              >
                Password
              </label>

              <PasswordInput
                autoComplete="current-password"
                id="password"
                value={password}
                onChange={(event) =>
                  setPassword(event.target.value)
                }
                placeholder="Enter your password"
                required
                disabled={isLoading}
                className="w-full rounded-md border border-[color:var(--line-strong)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none transition focus:border-[color:var(--accent)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:bg-[color:var(--surface-hover)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] px-4 py-3 text-sm text-[color:var(--bad-fg)]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-md bg-[color:var(--accent)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[color:var(--accent-hover)] active:bg-[color:var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-[color:var(--accent-line)]"
            >
              {isLoading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-[color:var(--ink-muted)]">
            New to WashEase?{" "}
            <Link href="/register" className="font-semibold text-[color:var(--accent)] underline hover:text-[color:var(--accent)]">
              Create an account
            </Link>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-[color:var(--ink-faint)]">
          WashEase Laundry Pickup & Delivery Management System
        </p>
      </section>
    </main>
  );
}