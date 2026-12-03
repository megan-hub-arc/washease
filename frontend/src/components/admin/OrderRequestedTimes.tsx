"use client";

import { useState, type FormEvent } from "react";
import { API_URL } from "@/lib/api";
import { requestTimestamp, requestedTimeInput, requestedTimeLabel } from "@/lib/requested-times";
import RequestedTimeFields from "@/components/RequestedTimeFields";

type TimingOrder = { id: number; status: string; delivery_run_id: number | null; pickup_requested_at: string | null; delivery_requested_at: string | null };
export default function OrderRequestedTimes({ order, onSaved }: { order: TimingOrder; onSaved: (order: unknown) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState({ pickup: requestedTimeInput(order.pickup_requested_at), delivery: requestedTimeInput(order.delivery_requested_at) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const locked = order.status === "Delivered" || order.delivery_run_id !== null;
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`${API_URL}/staff/orders/${order.id}/requested-times`, { method: "PUT", headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` }, body: JSON.stringify({ pickup_requested_at: requestTimestamp(value.pickup), delivery_requested_at: requestTimestamp(value.delivery) }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.errors ? Object.values(data.errors).flat().join(" ") : data.message || "Could not update requested times.");
      onSaved(data.order); setEditing(false); setMessage(data.message);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not update requested times."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4 rounded-md border border-[color:var(--line)] p-4">
    <p className="text-sm"><strong>Requested pickup:</strong> {requestedTimeLabel(order.pickup_requested_at)}</p>
    <p className="mt-1 text-sm"><strong>Requested delivery:</strong> {requestedTimeLabel(order.delivery_requested_at)}</p>
    <p className="mt-2 text-xs text-[color:var(--ink-muted)]">Delivery priority uses the requested delivery time within each zone. These are customer requests, not confirmed appointments.</p>
    {error && <div role="alert" className="mt-3 rounded-md border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] p-3 text-sm text-[color:var(--bad-fg)]"><p className="font-semibold">The time change was not confirmed as saved.</p><p className="mt-1">{error}</p><p className="mt-2">Check the order’s saved times before retrying. Rejected changes do not notify the customer.</p></div>}{message && <p role="status" className="mt-3 text-sm text-[color:var(--ok-fg)]">{message}</p>}
    {locked ? <p className="mt-3 text-xs text-[color:var(--ink-muted)]">Requested times are locked after rider assignment or delivery.</p> : editing ? <form onSubmit={save} className="mt-4 space-y-3">
      <RequestedTimeFields value={value} onChange={setValue} disabled={busy} />
      <p className="rounded bg-[color:var(--accent-tint)] p-3 text-xs leading-5 text-[color:var(--accent)]">Agree changes with the customer before saving. A changed time is saved and a customer notification is created only after a successful save. Choose a future date for any new time; an unchanged historical pickup may stay as recorded.</p>
      <p className="text-xs text-[color:var(--warn-fg)]">Saving automatically updates this order’s delivery priority when it is Ready, has a positive weight, and belongs to an active zone. Assigned runs remain locked.</p>
      <div className="flex gap-2"><button disabled={busy} className="rounded bg-[color:var(--accent-hover)] px-4 py-2 text-sm font-semibold text-white">{busy ? "Saving…" : "Save requested times"}</button><button type="button" disabled={busy} onClick={() => setEditing(false)} className="rounded border px-4 py-2 text-sm">Cancel</button></div>
    </form> : <button type="button" onClick={() => { setValue({ pickup: requestedTimeInput(order.pickup_requested_at), delivery: requestedTimeInput(order.delivery_requested_at) }); setEditing(true); setMessage(""); }} className="mt-3 rounded border px-4 py-2 text-sm font-semibold">Edit requested times</button>}
  </div>;
}
