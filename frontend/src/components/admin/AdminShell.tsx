"use client";

import WorkspaceIcon, { type IconName } from "@/components/WorkspaceIcon";
import Wordmark, { WashEaseMark } from "@/components/Wordmark";
import { API_URL } from "@/lib/api";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";

type User = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: string;
};

type AdminShellProps = {
  children: ReactNode;
  title: string;
  headerContent?: ReactNode;
};


/*
 * Nine destinations is too many to scan as one list, so they are grouped by
 * what the person came to do. The first group has no heading because Overview
 * is where everyone lands.
 */
const navigation: {
  heading?: string;
  items: { label: string; href: string; icon: IconName; description: string }[];
}[] = [
  {
    items: [
      { label: "Overview", href: "/dashboard", icon: "home", description: "Today's workload and what needs doing next" },
    ],
  },
  {
    heading: "Laundry",
    items: [
      { label: "Orders", href: "/orders", icon: "orders", description: "Confirm bookings, record weights, move orders along" },
      { label: "Deliveries", href: "/deliveries", icon: "deliveries", description: "Prioritised queue, batches and rider runs" },
    ],
  },
  {
    heading: "People",
    items: [
      { label: "Customers", href: "/customers", icon: "people", description: "Customer records, addresses and booking history" },
      { label: "Riders", href: "/riders", icon: "riders", description: "Who is available, who is out, who is due back" },
    ],
  },
  {
    heading: "Money",
    items: [
      { label: "Payments", href: "/payments", icon: "payments", description: "Outstanding balances and collected payments" },
      { label: "Reports", href: "/reports", icon: "reports", description: "Bookings and revenue over a chosen period" },
    ],
  },
  {
    heading: "Setup",
    items: [
      { label: "Zones", href: "/zones", icon: "zones", description: "Service area bands measured from the shop" },
      { label: "Settings", href: "/settings", icon: "settings", description: "Services, prices and what customers can book" },
    ],
  },
];

const allNavItems = navigation.flatMap(group => group.items);


export default function AdminShell({
  children,
  title,
  headerContent,
}: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [sessionError, setSessionError] = useState("");
  const [sessionRevision, setSessionRevision] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("washease_token");
    const storedUser = localStorage.getItem("washease_user");

    if (!token || !storedUser) {
      router.replace("/");
      return;
    }

    let parsedUser: User;

    try {
      parsedUser = JSON.parse(storedUser) as User;
    } catch {
      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");
      router.replace("/");
      return;
    }

    if (parsedUser.role === "customer") {
      router.replace("/customer");
      return;
    }

    if (
      parsedUser.role !== "admin" &&
      parsedUser.role !== "staff"
    ) {
      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");
      router.replace("/");
      return;
    }

    async function validateSession() {
      setSessionError("");
      try {
        const response = await fetch(`${API_URL}/user`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.status === 401) {
          localStorage.removeItem("washease_token");
          localStorage.removeItem("washease_user");
          router.replace("/");
          return;
        }

        if (!response.ok) {
          throw new Error(
            "Unable to validate staff session."
          );
        }

        const authenticatedUser =
          (await response.json()) as User;

        if (authenticatedUser.role === "customer") {
          localStorage.setItem(
            "washease_user",
            JSON.stringify(authenticatedUser)
          );

          router.replace("/customer");
          return;
        }

        if (
          authenticatedUser.role !== "admin" &&
          authenticatedUser.role !== "staff"
        ) {
          localStorage.removeItem("washease_token");
          localStorage.removeItem("washease_user");
          router.replace("/");
          return;
        }

        localStorage.setItem(
          "washease_user",
          JSON.stringify(authenticatedUser)
        );

        setUser(authenticatedUser);
      } catch {
        setSessionError("WashEase could not verify your session. Check the connection and try again. Your saved session has been kept.");
      }
    }

    validateSession();
  }, [router, sessionRevision]);

  async function handleSignOut() {
    const token = localStorage.getItem("washease_token");

    setIsSigningOut(true);

    try {
      if (token) {
        await fetch(`${API_URL}/logout`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
      }
    } catch {
      // Remove the local session even if the backend is unavailable.
    } finally {
      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");

      setAccountOpen(false);
      setUser(null);

      router.replace("/");
    }
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="max-w-sm space-y-3 p-6 text-center">
          <WashEaseMark className="mx-auto h-9 w-9" />
          <p role={sessionError ? "alert" : "status"} className="text-[13px] text-[color:var(--ink-muted)]">
            {sessionError || "Loading WashEase\u2026"}
          </p>
          {sessionError && (
            <button onClick={() => setSessionRevision(value => value + 1)} className="btn btn-primary">
              Retry connection
            </button>
          )}
        </div>
      </main>
    );
  }

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const pageDescription = allNavItems.find(item => item.href === pathname)?.description;

  function isActive(href: string) {
    return pathname === href;
  }

  return (
    <div className="staff-workspace min-h-screen">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:p-3">
        Skip to page content
      </a>

      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-[#17222b]/25 lg:hidden"
        />
      )}

      <aside
        id="staff-navigation"
        className={`fixed inset-y-0 left-0 z-40 flex w-56 flex-col border-r border-[color:var(--line)] bg-white transition-transform lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <Link
          href="/dashboard"
          onClick={() => setSidebarOpen(false)}
          className="flex items-center gap-2.5 border-b border-[color:var(--line)] px-4 py-3.5"
        >
          <Wordmark subtitle="Hydro Wash Laundry Shop" />
        </Link>

        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-2 py-3">
          {navigation.map(group => (
            <div key={group.heading ?? "primary"} className={group.heading ? "mt-4" : ""}>
              {group.heading && (
                <p className="eyebrow px-2.5 pb-1.5">{group.heading}</p>
              )}
              {group.items.map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  onClick={() => setSidebarOpen(false)}
                  className={`relative mb-0.5 flex min-h-10 items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 text-[13px] ${
                    isActive(item.href)
                      ? "bg-[color:var(--accent-tint)] font-semibold text-[color:var(--accent)]"
                      : "text-[color:var(--ink-muted)] hover:bg-[color:var(--surface-hover)] hover:text-[color:var(--ink)]"
                  }`}
                >
                  {isActive(item.href) && (
                    <span aria-hidden="true" className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[color:var(--accent)]" />
                  )}
                  <WorkspaceIcon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
                  {item.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-[color:var(--line)] p-3">
          <p className="mb-2 text-[11px] text-[color:var(--ink-faint)]">
            Signed in as <span className="capitalize">{user.role}</span>
          </p>
          <button type="button" onClick={handleSignOut} disabled={isSigningOut} className="btn btn-quiet w-full">
            {isSigningOut ? "Signing out\u2026" : "Sign out"}
          </button>
        </div>
      </aside>

      <div className="lg:pl-56">
        <header className="sticky top-0 z-20 flex min-h-13 items-center justify-between gap-4 border-b border-[color:var(--line)] bg-white px-4 py-2 sm:px-6">
          <div className={`flex items-center gap-2.5 ${headerContent ? "min-w-0 flex-1 max-w-2xl" : "min-w-0"}`}>
            <button
              type="button"
              aria-label="Toggle navigation"
              aria-controls="staff-navigation"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(open => !open)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[color:var(--line-strong)] lg:hidden"
            >
              <WorkspaceIcon name="menu" className="h-4 w-4" />
            </button>
            <span className={`min-w-0 shrink-0 ${headerContent ? "hidden sm:block" : ""}`}>
              <h1 className="text-[15px] font-semibold leading-tight tracking-[-0.015em]">{title}</h1>
              {pageDescription && (
                <span className="block truncate text-[11.5px] leading-tight text-[color:var(--ink-faint)]">
                  {pageDescription}
                </span>
              )}
            </span>
            {headerContent}
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              aria-expanded={accountOpen}
              aria-controls="staff-account"
              onClick={() => setAccountOpen(open => !open)}
              className="flex min-h-9 items-center gap-2 rounded px-1.5 hover:bg-[color:var(--surface-hover)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--accent-tint)] text-[11px] font-semibold text-[color:var(--accent)]">
                {initials}
              </span>
              <span className="hidden text-left sm:block">
                <strong className="block text-[13px] font-medium leading-tight">{user.name}</strong>
                <span className="text-[11px] capitalize text-[color:var(--ink-faint)]">{user.role}</span>
              </span>
              <WorkspaceIcon name="chevronDown" className="h-3.5 w-3.5 text-[color:var(--ink-faint)]" />
            </button>

            {accountOpen && (
              <div id="staff-account" className="panel absolute right-0 mt-1.5 w-64 p-4 shadow-[0_8px_24px_-8px_rgba(23,34,43,0.18)]">
                <p className="text-[13px] font-semibold">{user.name}</p>
                <p className="mt-0.5 break-all text-[12px] text-[color:var(--ink-muted)]">{user.email}</p>
                <p className="text-[12px] text-[color:var(--ink-muted)]">{user.phone || "No phone recorded"}</p>
                <button type="button" onClick={handleSignOut} disabled={isSigningOut} className="btn btn-primary mt-3 w-full">
                  {isSigningOut ? "Signing out\u2026" : "Sign out"}
                </button>
              </div>
            )}
          </div>
        </header>

        <main id="main-content" className="mx-auto max-w-[1400px] p-4 sm:px-6 sm:py-5">
          {children}
        </main>
      </div>
    </div>
  );
}
