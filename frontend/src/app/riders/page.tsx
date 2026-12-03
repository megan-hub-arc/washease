"use client";

import { API_URL } from "@/lib/api";
import { useEffect, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";

type Rider = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  availability: string;
  rider_on_duty: boolean;
  current_run: { id: number } | null;
  planned_run_ids: number[];
};

export default function RidersPage() {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingContact, setSavingContact] = useState(false);
  const [success, setSuccess] = useState("");
  const [filter, setFilter] = useState("All");
  const [savingId, setSavingId] = useState<number | null>(null);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadRiders() {
      const token = localStorage.getItem("washease_token");

      if (!token) {
        setError("Authentication token not found.");
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/staff/riders`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error(
            `Unable to load riders (${response.status}).`
          );
        }

        const data = await response.json();

        setRiders(Array.isArray(data) ? data : []);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load riders."
        );
      } finally {
        setIsLoading(false);
      }
    }

    loadRiders();
  }, []);

  async function saveContact(event: React.FormEvent) {
    event.preventDefault(); setError(""); setSuccess(""); setSavingContact(true);
    try {
      const headers = { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` };
      const response = await fetch(`${API_URL}/staff/riders${editingId ? `/${editingId}` : ""}`, { method: editingId ? "PUT" : "POST", headers, body: JSON.stringify({ name: name.trim(), phone: phone.trim() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(Object.values(data.errors ?? {}).flat().join(" ") || data.message || "Unable to save rider.");
      const refreshed = await fetch(`${API_URL}/staff/riders`, { headers });
      if (!refreshed.ok) throw new Error("Rider saved, but the list could not refresh. Reload this page before adding again.");
      setRiders(await refreshed.json()); setSuccess(data.message); setEditingId(null); setName(""); setPhone("");
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to save rider."); } finally { setSavingContact(false); }
  }
  async function updateDuty(rider: Rider) {
    setError(""); setSavingId(rider.id);
    try {
      const headers = { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` };
      const response = await fetch(`${API_URL}/staff/riders/${rider.id}/duty`, { method: "PUT", headers, body: JSON.stringify({ rider_on_duty: !rider.rider_on_duty }) });
      if (!response.ok) throw new Error("Unable to update duty status.");
      const refreshed = await fetch(`${API_URL}/staff/riders`, { headers });
      if (!refreshed.ok) throw new Error("Unable to refresh riders.");
      setRiders(await refreshed.json());
    } catch (e) { setError(e instanceof Error ? e.message : "Duty update failed."); } finally { setSavingId(null); }
  }
  return (
    <AdminShell title="Riders">
      <div className="mx-auto max-w-7xl space-y-6">
{error && (
          <div role="alert" className="rounded-md border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] px-4 py-3 text-sm text-[color:var(--bad-fg)]">
            {error}
          </div>
        )}

        {success && <p role="status" className="rounded bg-[color:var(--ok-bg)] p-4 text-[color:var(--ok-fg)]">{success}</p>}
        <details className="rounded-md border border-[color:var(--line)] bg-white p-5" open={editingId !== null ? true : undefined}><summary className="cursor-pointer font-semibold text-[color:var(--accent)]">{editingId ? "Edit rider contact" : "Add a rider"}</summary><form id="rider-contact" onSubmit={saveContact} className="scroll-mt-24 pt-4"><h2 className="font-semibold">{editingId ? "Edit rider contact" : "Add rider"}</h2><p className="mt-2 text-sm text-[color:var(--ink-muted)]">Record the name and work phone staff use for delivery coordination.</p><div className="mt-4 flex flex-wrap items-end gap-3"><label className="text-sm">Name<input required maxLength={255} disabled={savingContact} value={name} onChange={e => setName(e.target.value)} className="mt-1 block rounded border p-3" /></label><label className="text-sm">Work phone<input type="tel" required maxLength={30} disabled={savingContact} value={phone} onChange={e => setPhone(e.target.value)} className="mt-1 block rounded border p-3" /></label><button disabled={savingContact || savingId !== null} className="rounded bg-[color:var(--accent)] px-4 py-3 text-white">{savingContact ? "Saving..." : editingId ? "Save contact" : "Add rider"}</button>{editingId && <button type="button" disabled={savingContact} onClick={() => { setEditingId(null); setName(""); setPhone(""); }} className="rounded border px-4 py-3">Cancel</button>}</div></form></details>
        <section className="grid gap-4 sm:grid-cols-2">
          <SummaryCard label="Registered Riders" value={riders.length} />
          <div className="rounded-md border border-[color:var(--line)] bg-white p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--ink-muted)]">
              Assignment
            </p>
            <p className="mt-2 text-sm text-[color:var(--ink-muted)]">
              Rider assignment is managed from the Deliveries module.
            </p>
          </div>
        </section>

        <div className="flex flex-wrap gap-2">{["All", "Available", "Assigned, awaiting departure", "Out on delivery", "Awaiting return", "Off duty"].map(value => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded border px-3 py-2 text-sm ${filter === value ? "bg-[color:var(--accent)] text-white" : "bg-white"}`}>{value} · {riders.filter(rider => value === "All" || rider.availability === value).length}</button>)}</div>
        <a href="/deliveries" className="inline-block rounded border px-4 py-2 font-semibold">Plan deliveries or confirm rider return →</a>
        <section className="overflow-hidden rounded-md border border-[color:var(--line)] bg-white">
          <div className="border-b border-[color:var(--line)] px-3 py-2.5">
            <h2 className="font-semibold text-[color:var(--ink)]">
              Delivery Riders
            </h2>
            <p className="mt-1 text-xs text-[color:var(--ink-muted)]">
              Personnel available when creating delivery runs.
            </p>
          </div>

          {isLoading ? (
            <p className="p-5 text-sm text-[color:var(--ink-muted)]">
              Loading riders...
            </p>
          ) : riders.filter(rider => filter === "All" || rider.availability === filter).length === 0 ? (
            <p className="p-5 text-sm text-[color:var(--ink-muted)]">
              No riders found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-[color:var(--surface-sunken)] text-xs uppercase tracking-wide text-[color:var(--ink-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2">Rider</th>
                    <th scope="col" className="px-3 py-2">Email</th>
                    <th scope="col" className="px-3 py-2">Phone</th>
                    <th scope="col" className="px-3 py-2">Availability / run</th><th scope="col" className="px-3 py-2">Duty</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[color:var(--line)]">
                  {riders.filter(rider => filter === "All" || rider.availability === filter).map((rider) => (
                    <tr key={rider.id}>
                      <td className="px-3 py-2.5 font-medium text-[color:var(--ink)]">
                        {rider.name}
                      </td>

                      <td className="px-3 py-2.5 text-[color:var(--ink-muted)]">
                        {rider.email || "Not provided"}
                      </td>

                      <td className="px-3 py-2.5 text-[color:var(--ink-muted)]">
                        {rider.phone ?? "—"}
                      </td>

                      <td className="px-3 py-2.5">
                        <span className="rounded-full bg-[color:var(--accent-tint)] px-2.5 py-1 text-xs font-medium text-[color:var(--accent)]">
                          {rider.availability}
                        </span>
                        <p className="mt-2 text-xs">{rider.current_run ? `Current run #${rider.current_run.id}` : rider.planned_run_ids.length ? `Planned runs: ${rider.planned_run_ids.join(", ")}` : "No active run"}</p>
                      </td>
                      <td className="px-3 py-2.5"><button type="button" disabled={savingId !== null || savingContact} onClick={() => updateDuty(rider)} className="rounded border px-3 py-2">{savingId === rider.id ? "Saving..." : rider.rider_on_duty ? "Mark off duty" : "Mark on duty"}</button><button type="button" disabled={savingContact} onClick={() => { setEditingId(rider.id); setName(rider.name); setPhone(rider.phone || ""); setSuccess(""); document.getElementById("rider-contact")?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="mt-2 block rounded border px-3 py-2">Edit contact</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-md border border-[color:var(--line)] bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--ink-muted)]">
        {label}
      </p>
      <p className="mt-2 text-[18px] font-semibold text-[color:var(--ink)]">
        {value}
      </p>
    </div>
  );
}