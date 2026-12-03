"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { customerOrderFeedback, type FeedbackOrder } from "@/lib/customer-feedback";
import { useRouter } from "next/navigation";
import { connectCustomerLive } from "@/lib/customer-live";
import { API_URL } from "@/lib/api";
import { requestedTimeLabel } from "@/lib/requested-times";

type Notice = { id: string; read_at: string | null; created_at: string; data: { order_id: number; order_number: string; message: string } };

export default function CustomerLiveUpdates<T extends FeedbackOrder>({ onOrdersUpdated, onOrderChanges, onUnreadCount, compact = false }: { onOrdersUpdated: (orders: T[]) => void; onOrderChanges?: (ids: number[]) => void; onUnreadCount?: (count: number) => void; compact?: boolean }) {
  const router = useRouter();
  const previous = useRef<FeedbackOrder[] | null>(null);
  const [update, setUpdate] = useState<{ message: string; orderIds: number[] } | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastSynced, setLastSynced] = useState("");
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const [readingId, setReadingId] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let syncPending = false;
    let controller: AbortController | null = null;
    let stopped = false;
    async function sync() {
      if (disposed || stopped || document.visibilityState !== "visible") return;
      if (inFlight) { syncPending = true; return; }
      const token = localStorage.getItem("washease_token");
      if (!token) { stopped = true; router.replace("/"); return; }
      inFlight = true;
      controller = new AbortController();
      const activeController = controller;
      const timeout = window.setTimeout(() => activeController.abort(), 10000);
      try {
        const headers = { Accept: "application/json", Authorization: `Bearer ${token}` };
        const failures: string[] = [];
        const load = async (path: string) => {
          const response = await fetch(`${API_URL}${path}`, { headers, signal: activeController.signal, cache: "no-store" });
          if (response.status === 401) {
            stopped = true; localStorage.removeItem("washease_token"); localStorage.removeItem("washease_user"); router.replace("/");
            throw new Error("Session expired.");
          }
          if (!response.ok) throw new Error("Refresh failed.");
          return response.json();
        };
        await Promise.all([
          (async () => {
            try {
              const orders = await load("/orders");
              if (!Array.isArray(orders)) throw new Error("Invalid orders.");
              if (disposed || stopped) return;
              const feedback = customerOrderFeedback(previous.current, orders as T[]);
              previous.current = orders as T[];
              if (feedback) { setUpdate(feedback); onOrderChanges?.(feedback.orderIds); }
              onOrdersUpdated(orders as T[]);
            } catch { failures.push("Orders could not refresh; previously loaded orders are still shown."); }
          })(),
          (async () => {
            try {
              const notices = await load(`/customer/notifications?page=${page}`);
              if (!notices || !Array.isArray(notices.notifications)) throw new Error("Invalid notifications.");
              if (disposed || stopped) return;
              setNotifications(notices.notifications); setUnreadCount(notices.unread_count); setLastPage(notices.last_page);
            } catch { failures.push("Saved notifications could not refresh; previously loaded notifications are still shown."); }
          })(),
        ]);
        if (disposed || stopped) return;
        if (failures.length) { setError(failures.join(" ")); return; }
        setLastSynced(new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date()));
        setError("");
      } catch (error) {
        if (!disposed) setError(activeController.signal.aborted ? "The update check timed out. Previously loaded information is still shown." : error instanceof Error ? error.message : "Automatic updates failed. Retrying while this page is open.");
      } finally {
        window.clearTimeout(timeout);
        inFlight = false;
        if (!disposed) setLoading(false);
        if (syncPending && !disposed) { syncPending = false; void sync(); }
      }
    }
    const visible = () => { if (document.visibilityState === "visible") void sync(); };
    const online = () => { void sync(); };
    void sync();
    let disconnectLive = () => {};
    try {
      disconnectLive = connectCustomerLive(() => { void sync(); }, connected => {
        if (!disposed) setLiveConnected(connected);
      });
    } catch { /* The periodic checks remain available if live setup fails. */ }
    const interval = window.setInterval(() => { void sync(); }, 15000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", online);
    return () => { disposed = true; disconnectLive(); controller?.abort(); window.clearInterval(interval); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", online); };
  }, [onOrdersUpdated, onOrderChanges, page, revision, router]);

  useEffect(() => {
    if (!update) return;
    const timer = window.setTimeout(() => setUpdate(null), 10000);
    return () => window.clearTimeout(timer);
  }, [update]);

  function showUpdatedOrder() {
    if (!update) return;
    const id = update.orderIds[0];
    window.dispatchEvent(new CustomEvent("washease:show-customer-order", { detail: id }));
    window.setTimeout(() => openOrder(id), 0);
    setUpdate(null);
  }

  async function markRead(id: string) {
    setReadingId(id); setReadError("");
    try {
      const response = await fetch(`${API_URL}/customer/notifications/${id}/read`, { method: "PUT", headers: { Accept: "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` } });
      if (response.status === 401) { localStorage.removeItem("washease_token"); localStorage.removeItem("washease_user"); router.replace("/"); return; }
      if (!response.ok) throw new Error("Could not mark this notification as read. Try again.");
      setNotifications(current => current.map(notice => notice.id === id ? { ...notice, read_at: new Date().toISOString() } : notice));
      setRevision(value => value + 1);
    } catch (error) { setReadError(error instanceof Error ? error.message : "Could not mark notification as read."); }
    finally { setReadingId(null); }
  }

  function openOrder(id: number) {
    const target = document.getElementById(`customer-order-${id}`);
    if (target) { target.scrollIntoView({ behavior: "smooth", block: "center" }); target.focus({ preventScroll: true }); }
  }

  /*
   * The count is drawn twice: here, and on whatever bell summons this panel.
   * This effect is declared last on purpose — the component's own data fetch
   * must stay the first effect, which is the order its tests step through.
   */
  useEffect(() => { onUnreadCount?.(unreadCount); }, [unreadCount, onUnreadCount]);

  return <section aria-label="Order notifications" className={compact ? "rounded-md border border-[color:var(--line)] bg-white p-4" : "rounded-md border border-[color:var(--line)] bg-white p-5 shadow-sm"}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-sm font-semibold text-[color:var(--ink)]">Order updates <span className="text-sm font-normal text-[color:var(--ink-muted)]">{unreadCount} unread</span></h3><p className={compact ? "sr-only" : "mt-1 text-xs text-[color:var(--ink-muted)]"}>{liveConnected ? "Live updates connected. We also check every 15 seconds." : "Automatic checks every 15 seconds while this page is visible."}{lastSynced ? ` Last checked: ${lastSynced} PHT.` : " Checking for updates…"}</p></div>
      <button type="button" disabled={loading} onClick={() => { setLoading(true); setRevision(value => value + 1); }} className="min-h-11 rounded border border-[color:var(--line-strong)] px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-blue-600">Check now</button>
    </div>
    {update && createPortal(<aside aria-label="Latest order update" className="fixed inset-x-4 top-24 z-50 mx-auto max-w-md rounded-md border border-[color:#c4e2d3] bg-white p-4 shadow-xl sm:left-auto sm:right-6 sm:mx-0 sm:w-96">
      <div className="flex items-start gap-3"><span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--ok-bg)] font-bold text-[color:var(--ok-fg)]">✓</span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[color:var(--ink)]">Order updated</p><p role="status" aria-live="polite" aria-atomic="true" className="mt-1 break-words text-sm text-[color:var(--ink)]">{update.message}</p><button type="button" onClick={showUpdatedOrder} className="mt-2 min-h-11 rounded px-3 text-sm font-semibold text-[color:var(--accent)] hover:bg-[color:var(--accent-tint)]">View order →</button></div><button type="button" aria-label="Dismiss order update" onClick={() => setUpdate(null)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded text-[16px] text-[color:var(--ink-muted)] hover:bg-[color:var(--surface-sunken)]">×</button></div>
    </aside>, document.body)}
    {error && <p role="status" className="mt-3 rounded bg-[color:var(--warn-bg)] p-3 text-sm text-[color:var(--warn-fg)]">{error} We retry every 15 seconds.</p>}
    {readError && <p role="alert" className="mt-3 text-sm text-[color:var(--bad-fg)]">{readError}</p>}
    <details className={compact ? "mt-2" : "mt-4"}>
      <summary className="cursor-pointer text-sm font-semibold text-[color:var(--accent)]">View saved notifications</summary>
      {loading ? <p className="mt-3 text-sm text-[color:var(--ink-muted)]">Loading updates…</p> : !notifications.length ? <p className="mt-3 text-sm text-[color:var(--ink-muted)]">No notifications yet. New bookings and staff updates will appear here.</p> : <ul className="mt-3 space-y-3">{notifications.map(notice => <li key={notice.id} className={`rounded-md border p-4 ${notice.read_at ? "border-[color:var(--line)]" : "border-[color:var(--accent-line)] bg-[color:var(--accent-tint)]"}`}>
        <p className="text-sm font-semibold text-[color:var(--ink)]">{notice.data.order_number}{!notice.read_at && <span className="ml-2 text-xs text-[color:var(--accent)]">Unread</span>}</p><p className="mt-1 text-sm text-[color:var(--ink)]">{notice.data.message}</p><p className="mt-2 text-xs text-[color:var(--ink-muted)]">{requestedTimeLabel(notice.created_at)}</p>
        <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { window.dispatchEvent(new CustomEvent("washease:show-customer-order", { detail: notice.data.order_id })); window.setTimeout(() => openOrder(notice.data.order_id), 0); }} className="rounded border border-[color:var(--line-strong)] bg-white px-3 py-2 text-sm">View order</button>{!notice.read_at && <button type="button" disabled={readingId !== null} onClick={() => markRead(notice.id)} className="rounded border border-[color:var(--accent-line)] bg-white px-3 py-2 text-sm disabled:opacity-50">{readingId === notice.id ? "Saving…" : "Mark as read"}</button>}</div>
      </li>)}</ul>}
      {lastPage > 1 && <div className="mt-4 flex items-center gap-3"><button type="button" disabled={page === 1} onClick={() => setPage(value => value - 1)} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Newer</button><span className="text-xs">Page {page} of {lastPage}</span><button type="button" disabled={page >= lastPage} onClick={() => setPage(value => value + 1)} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Older</button></div>}
    </details>
  </section>;
}
