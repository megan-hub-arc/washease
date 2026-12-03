"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";
import AdminShell from "@/components/admin/AdminShell";
import WorkspaceIcon from "@/components/WorkspaceIcon";

type Order = { id: number; order_number: string; status: string; weight: string | null; payment_status: string; delivery_run_id: number | null; user: { name: string }; address: { delivery_zone: { is_active: boolean } | null } | null };
type Rider = { id: number; name: string; availability: string; current_run: { id: number; status: string; returned_at: string | null; total_load_kg: string; capacity_kg: string } | null };

function nextAction(order: Order) {
  const href = `/orders?order=${order.id}`;
  if (order.status === "Pending") return { label: "Confirm booking", href };
  if (["Picked Up", "Processing", "Ready for Delivery"].includes(order.status) && Number(order.weight || 0) <= 0) return { label: "Record weight", href };
  if (order.status === "Confirmed") return { label: "Record pickup", href };
  if (order.status === "Picked Up") return { label: "Start processing", href };
  if (order.status === "Processing") return { label: "Review progress", href };
  if (order.status === "Ready for Delivery" && !order.address?.delivery_zone?.is_active) return { label: "Check delivery zone", href };
  if (order.status === "Ready for Delivery" && !order.delivery_run_id) return { label: "Plan delivery", href: "/deliveries" };
  if (order.status === "Delivered" && order.payment_status === "Unpaid") return { label: "Review collection", href };
  return null;
}

export default function DashboardPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [updatedAt, setUpdatedAt] = useState("");
  const [search, setSearch] = useState("");
  const [returningId, setReturningId] = useState<number | null>(null);
  const returnInFlight = useRef(false);
  const [returnFeedback, setReturnFeedback] = useState("");
  const [returnError, setReturnError] = useState("");
  const [date, setDate] = useState("");

  useEffect(() => {
    let stopped = false;
    let inFlight = false;
    let controller: AbortController | undefined;
    async function load() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller?.abort(), 10000);
      try {
        const token = localStorage.getItem("washease_token");
        if (!token) throw new Error("Sign in to load your workspace.");
        const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };
        const responses = await Promise.all([fetch(`${API_URL}/staff/orders`, { headers, signal: controller.signal }), fetch(`${API_URL}/staff/riders`, { headers, signal: controller.signal })]);
        if (responses.some(response => !response.ok)) throw new Error("Unable to refresh the workspace. Check your connection and retry.");
        const [newOrders, newRiders] = await Promise.all(responses.map(response => response.json()));
        if (!stopped) {
          setOrders(newOrders); setRiders(newRiders); setError("");
          setDate(new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }));
          setUpdatedAt(new Date().toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Asia/Manila" }));
        }
      } catch (problem) {
        if (!stopped) setError(problem instanceof Error && problem.name !== "AbortError" ? problem.message : "Refresh timed out. Check your connection and retry.");
      } finally {
        window.clearTimeout(timeout); inFlight = false;
        if (!stopped) setLoading(false);
      }
    }
    void load();
    const timer = window.setInterval(() => { void load(); }, 15000);
    const resume = () => { void load(); };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    return () => { stopped = true; controller?.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [revision]);

  async function confirmRiderReturn(rider: Rider) {
    const run = rider.current_run;
    if (returnInFlight.current || !run || run.status !== "Completed" || run.returned_at) return;
    returnInFlight.current = true;
    setReturningId(rider.id); setReturnFeedback(""); setReturnError("");
    try {
      const response = await fetch(`${API_URL}/staff/delivery-runs/${run.id}/return`, {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` },
        signal: AbortSignal.timeout(10000),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Unable to confirm rider return.");
      setReturnFeedback(`Return confirmed for ${rider.name}. Refreshing availability…`);
    } catch (problem) {
      setReturnError(problem instanceof Error && !["TimeoutError", "AbortError"].includes(problem.name) ? problem.message : "The request timed out. Check the refreshed rider status before trying again; the return may already have saved.");
    } finally {
      // Reload even after network failure: the mutation may have reached the server.
      setLoading(true); setRevision(value => value + 1);
      setReturningId(null); returnInFlight.current = false;
    }
  }

  const queue = orders.map(order => ({ order, action: nextAction(order) })).filter(item => item.action);
  const filtered = queue.filter(({ order }) => `${order.order_number} ${order.user.name}`.toLowerCase().includes(search.trim().toLowerCase()));
  const ready = orders.filter(order => order.status === "Ready for Delivery" && !order.delivery_run_id).length;
  const cards: { label: string; value: number; href: string; hint: string; spine: string }[] = [
    { label: "New bookings", value: orders.filter(order => order.status === "Pending").length, href: "/orders", hint: "awaiting confirmation", spine: "var(--honey)" },
    { label: "In processing", value: orders.filter(order => order.status === "Processing").length, href: "/orders", hint: "at the shop", spine: "var(--accent-soft)" },
    { label: "Ready to assign", value: ready, href: "/deliveries", hint: "weighed, unassigned", spine: "var(--ok-fg)" },
    { label: "Awaiting return", value: riders.filter(rider => rider.availability === "Awaiting return").length, href: "/deliveries", hint: "riders out", spine: "var(--hold-fg)" },
  ];
  const sortedRiders = [...riders].sort((a, b) =>
    (b.availability === "Awaiting return" ? 2 : b.availability === "Out on delivery" ? 1 : 0) -
    (a.availability === "Awaiting return" ? 2 : a.availability === "Out on delivery" ? 1 : 0) ||
    a.name.localeCompare(b.name));
  const statusPill = (status: string) =>
    status === "Pending" ? "pill pill-warn" : status === "Processing" ? "pill pill-info" : status === "Delivered" ? "pill pill-ok" : "pill pill-hold";

  // The shop trades 7:30am to 7pm, so the band can say whether it is open
  // rather than leaving staff to work that out from the clock.
  const manilaNow = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Manila" }));
  const openMinutes = manilaNow.getHours() * 60 + manilaNow.getMinutes();
  const isOpen = openMinutes >= 450 && openMinutes < 1140;

  return (
    <AdminShell
      title="Overview"
      headerContent={
        <div className="min-w-0 flex-1">
          <label htmlFor="work-search" className="sr-only">Search the work queue by customer or order number</label>
          <input
            id="work-search"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search customer or order number"
            className="input"
          />
        </div>
      }
    >
      <div className="space-y-4">
        {/* The one place the brand speaks at full volume. */}
        <section className="shop-band flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="eyebrow eyebrow-accent">Hydro Wash Laundry Shop</p>
            <h2 className="display mt-1 text-[24px] font-bold leading-none tracking-[-0.03em]">
              Today&rsquo;s work
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[color:var(--ink-muted)]">
              <span>{date || "\u2014"}</span>
              <span aria-hidden="true" className="text-[color:var(--ink-faint)]">&middot;</span>
              <span className={isOpen ? "pill pill-ok" : "pill pill-neutral"}>
                {isOpen ? "Open until 7:00 PM" : "Closed \u00b7 opens 7:30 AM"}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setRevision(value => value + 1)} className="btn btn-quiet">Refresh</button>
            <Link href="/customers" className="btn btn-primary">
              <WorkspaceIcon name="plus" className="h-4 w-4" />
              New booking
            </Link>
          </div>
        </section>

        <p className="-mt-1 text-[11px] text-[color:var(--ink-faint)]">
          {updatedAt ? `Updated ${updatedAt} \u00b7 refreshes every 15 seconds while this page is visible` : "Loading\u2026"}
        </p>

        {error && (
          <div role="alert" className="notice notice-bad">
            <span>
              {error} {updatedAt && "Figures below may be out of date."}{" "}
              <button type="button" onClick={() => setRevision(value => value + 1)} className="font-semibold underline">Retry</button>
            </span>
          </div>
        )}

        <div>
          <p className="section-rule eyebrow">Workload</p>
          <div className="panel grid grid-cols-2 divide-x divide-y divide-[color:var(--line)] overflow-hidden sm:grid-cols-4 sm:divide-y-0">
            {cards.map(card => (
              <Link
                key={card.label}
                href={card.href}
                className="metric"
                style={{ "--spine": card.spine } as React.CSSProperties}
              >
                <span className="eyebrow block">{card.label}</span>
                <strong className="metric-value">
                  {loading || (error && !updatedAt) ? "\u2014" : card.value}
                </strong>
                <span className="metric-hint">{card.hint}</span>
              </Link>
            ))}
          </div>
        </div>

        <p className="section-rule eyebrow">In the shop</p>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section className="panel overflow-hidden">
            <div className="panel-head">
              <h3 className="panel-title">Orders needing action</h3>
              <Link href="/orders" className="btn-link inline-flex items-center gap-1 text-[12px]">
                All orders <WorkspaceIcon name="chevronRight" className="h-3 w-3" />
              </Link>
            </div>

            {loading ? (
              <p role="status" className="px-4 py-6 text-[13px] text-[color:var(--ink-muted)]">Loading orders\u2026</p>
            ) : error && !updatedAt ? (
              <p className="px-4 py-6 text-[13px] text-[color:var(--ink-muted)]">Order data unavailable. Retry above.</p>
            ) : !filtered.length ? (
              <p className="px-4 py-6 text-[13px] text-[color:var(--ink-muted)]">
                {search ? "No matching orders." : "Nothing needs action. Check Deliveries for active runs."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="grid-table min-w-[520px]">
                  <caption className="sr-only">Orders requiring staff attention and their next action</caption>
                  <thead>
                    <tr>
                      <th scope="col">Customer</th>
                      <th scope="col">Order</th>
                      <th scope="col">Status</th>
                      <th scope="col">Next action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, 8).map(({ order, action }) => (
                      <tr key={order.id}>
                        <td className="font-medium">{order.user.name}</td>
                        <td className="num text-[color:var(--ink-muted)]">{order.order_number}</td>
                        <td><span className={statusPill(order.status)}>{order.status}</span></td>
                        <td>
                          <Link href={action!.href} className="btn-link text-[12px]">{action!.label}</Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {filtered.length > 8 && (
              <p className="border-t border-[color:var(--line)] px-4 py-2.5 text-[11px] text-[color:var(--ink-faint)]">
                Showing 8 of {filtered.length}. Open Orders for the full list.
              </p>
            )}
          </section>

          <section className="panel overflow-hidden">
            <div className="panel-head">
              <h3 className="panel-title">Riders</h3>
              <Link href="/riders" className="btn-link inline-flex items-center gap-1 text-[12px]">
                All riders <WorkspaceIcon name="chevronRight" className="h-3 w-3" />
              </Link>
            </div>

            <div className="border-b border-[color:var(--line)] px-4 py-2.5">
              <p className="text-[12px] text-[color:var(--ink-muted)]">
                {loading ? "Checking delivery readiness\u2026" : <><strong className="num font-semibold text-[color:var(--ink)]">{ready}</strong> ready and unassigned</>}
              </p>
              <Link href="/deliveries" className="btn btn-primary mt-2 w-full">Plan delivery runs</Link>
            </div>

            {returnFeedback && <p role="status" className="notice notice-ok m-3">{returnFeedback}</p>}
            {returnError && <p role="alert" className="notice notice-bad m-3">{returnError}</p>}

            <div className="divide-y divide-[color:var(--line)]">
              {loading ? (
                <p className="px-4 py-4 text-[13px] text-[color:var(--ink-muted)]">Loading rider availability\u2026</p>
              ) : !riders.length ? (
                <p className="px-4 py-4 text-[13px] text-[color:var(--ink-muted)]">
                  {error ? "Rider data unavailable." : "No riders added yet."}{" "}
                  <Link href="/riders" className="btn-link">Open Riders</Link>
                </p>
              ) : sortedRiders.slice(0, 4).map(rider => (
                <article key={rider.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="min-w-0 break-words text-[13px] font-medium">{rider.name}</strong>
                    <span className={rider.availability === "Available" ? "pill pill-ok" : rider.availability === "Awaiting return" ? "pill pill-warn" : "pill pill-hold"}>
                      {rider.availability}
                    </span>
                  </div>
                  {rider.current_run && (
                    <p className="num mt-1 text-[11px] text-[color:var(--ink-faint)]">
                      Run #{rider.current_run.id} \u00b7 {rider.current_run.total_load_kg} / {rider.current_run.capacity_kg} kg
                    </p>
                  )}
                  {rider.current_run && ["Started", "Completed"].includes(rider.current_run.status) && !rider.current_run.returned_at ? (
                    <div className="mt-2">
                      <p id={`return-help-${rider.id}`} className="mb-1.5 text-[11px] leading-4 text-[color:var(--ink-muted)]">
                        {rider.current_run.status === "Started"
                          ? "Finish all deliveries in this run before confirming return."
                          : "Confirm only after the rider is physically back at the shop."}
                      </p>
                      <button
                        type="button"
                        aria-describedby={`return-help-${rider.id}`}
                        disabled={rider.current_run.status !== "Completed" || returningId !== null || !!error}
                        onClick={() => { void confirmRiderReturn(rider); }}
                        className="btn btn-quiet"
                      >
                        {returningId === rider.id ? "Confirming\u2026" : "Confirm returned"}
                      </button>
                    </div>
                  ) : (
                    <Link href={rider.availability === "Off duty" ? "/riders" : "/deliveries"} className="btn-link mt-1.5 inline-block text-[12px]">
                      {rider.availability === "Awaiting return" ? "Review return" : rider.availability === "Available" ? "Plan a delivery" : rider.availability === "Off duty" ? "Review duty status" : "View current trips"}
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>

        <p className="text-[11px] leading-4 text-[color:var(--ink-faint)]">
          Counts cover the current workload across all booking dates. Revenue and date-based summaries are in{" "}
          <Link href="/reports" className="btn-link">Reports</Link>.
        </p>
      </div>
    </AdminShell>
  );
}
