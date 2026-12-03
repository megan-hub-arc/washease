"use client";

import { API_URL } from "@/lib/api";
import { FormEvent, useEffect, useMemo, useState } from "react";
import AdminShell from "@/components/admin/AdminShell";
import ZoneMapPanel from "@/components/admin/ZoneMapPanel";

type DeliveryZone = {
  id: number;
  name: string;
  priority_order: number;
  is_active: boolean;
  radius_km: string | number | null;
  is_catch_all: boolean;
};

type Customer = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
};

type Address = {
  id: number;
  user_id: number;
  archived_at: string | null;
  delivery_zone_id: number | null;
  label: string | null;
  address: string;
  zone: string | null;
  notes: string | null;
  user: Customer;
  delivery_zone: DeliveryZone | null;
};

type ZoneForm = {
  name: string;
  priority_order: string;
  is_active: boolean;
  radius_km: string;
  is_catch_all: boolean;
};

export default function ZonesPage() {
  const [addressSearch, setAddressSearch] = useState("");
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState<ZoneForm>({
    name: "",
    priority_order: "1",
    is_active: true,
    radius_km: "",
    is_catch_all: false,
  });

  const [editingZoneId, setEditingZoneId] = useState<number | null>(null);
  const [isSavingZone, setIsSavingZone] = useState(false);
  const [assigningAddressId, setAssigningAddressId] = useState<number | null>(
    null
  );

  useEffect(() => {
    async function loadData() {
      const token = localStorage.getItem("washease_token");

      if (!token) {
        setError("Authentication token not found.");
        setIsLoading(false);
        return;
      }

      try {
        const [zonesResponse, addressesResponse] = await Promise.all([
          fetch(`${API_URL}/staff/delivery-zones`, {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }),
          fetch(`${API_URL}/staff/addresses`, {
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }),
        ]);

        if (!zonesResponse.ok) {
          throw new Error(
            `Unable to load delivery zones (${zonesResponse.status}).`
          );
        }

        if (!addressesResponse.ok) {
          throw new Error(
            `Unable to load customer addresses (${addressesResponse.status}).`
          );
        }

        const zonesData = await zonesResponse.json();
        const addressesData = await addressesResponse.json();

        setZones(Array.isArray(zonesData) ? zonesData : []);
        setAddresses(Array.isArray(addressesData) ? addressesData : []);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load zone management data."
        );
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const activeZones = useMemo(
    () => zones.filter((zone) => zone.is_active),
    [zones]
  );

  const assignedCount = addresses.filter(
    (address) => address.delivery_zone_id !== null
  ).length;

  const unassignedCount = addresses.length - assignedCount;

  function resetForm() {
    setEditingZoneId(null);
    setForm({
      name: "",
      priority_order: String(zones.length + 1),
      is_active: true,
      radius_km: "",
      is_catch_all: false,
    });
  }

  function startEditing(zone: DeliveryZone) {
    setEditingZoneId(zone.id);
    setForm({
      name: zone.name,
      priority_order: String(zone.priority_order),
      is_active: zone.is_active,
      radius_km: zone.radius_km === null ? "" : String(Number(zone.radius_km)),
      is_catch_all: zone.is_catch_all,
    });
    setError("");
    setSuccess("");
  }

  async function saveZone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const token = localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    const priority = Number(form.priority_order);

    if (!form.name.trim()) {
      setError("Zone name is required.");
      return;
    }

    if (!Number.isInteger(priority) || priority < 1) {
      setError("Priority must be a whole number greater than zero.");
      return;
    }

    const radius = form.radius_km.trim() === "" ? null : Number(form.radius_km);

    if (radius !== null && (!Number.isFinite(radius) || radius < 0.1 || radius > 500)) {
      setError("A radius must be between 0.1 and 500 kilometres, or left blank.");
      return;
    }

    if (radius === null && !form.is_catch_all) {
      setError("Give the zone a radius, or mark it as the zone that takes everything further out.");
      return;
    }

    setIsSavingZone(true);
    setError("");
    setSuccess("");

    try {
      const isEditing = editingZoneId !== null;

      const response = await fetch(
        isEditing
          ? `${API_URL}/staff/delivery-zones/${editingZoneId}`
          : `${API_URL}/staff/delivery-zones`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: form.name.trim(),
            priority_order: priority,
            is_active: form.is_active,
            radius_km: form.is_catch_all ? null : radius,
            is_catch_all: form.is_catch_all,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message ?? `Unable to save zone (${response.status}).`);
      }

      const savedZone: DeliveryZone = data.delivery_zone;

      setZones((currentZones) => {
        const exists = currentZones.some((zone) => zone.id === savedZone.id);

        const nextZones = exists
          ? currentZones.map((zone) =>
              zone.id === savedZone.id ? savedZone : zone
            )
          : [...currentZones, savedZone];

        return nextZones.sort(
          (a, b) => a.priority_order - b.priority_order
        );
      });

      setAddresses((currentAddresses) =>
        currentAddresses.map((address) =>
          address.delivery_zone_id === savedZone.id
            ? {
                ...address,
                delivery_zone: savedZone,
              }
            : address
        )
      );

      setSuccess(
        isEditing
          ? "Delivery zone updated successfully."
          : "Delivery zone created successfully."
      );

      setEditingZoneId(null);
      setForm({
        name: "",
        radius_km: "",
        is_catch_all: false,
        priority_order: String(
          isEditing ? zones.length + 1 : zones.length + 2
        ),
        is_active: true,
      });
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save delivery zone."
      );
    } finally {
      setIsSavingZone(false);
    }
  }

  async function assignAddress(addressId: number, deliveryZoneId: number) {
    const token = localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    setAssigningAddressId(addressId);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API_URL}/staff/addresses/${addressId}/zone`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            delivery_zone_id: deliveryZoneId,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ?? `Unable to assign address (${response.status}).`
        );
      }

      const updatedAddress: Address = data.address;

      setAddresses((currentAddresses) =>
        currentAddresses.map((address) =>
          address.id === updatedAddress.id
            ? {
                ...address,
                ...updatedAddress,
                user: updatedAddress.user ?? address.user,
              }
            : address
        )
      );

      setSuccess("Customer address zone updated successfully.");
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to assign the customer address."
      );
    } finally {
      setAssigningAddressId(null);
    }
  }

  const visibleAddresses = addresses.filter(address => (!onlyUnassigned || !address.delivery_zone_id) && `${address.user?.name || ""} ${address.address}`.toLowerCase().includes(addressSearch.toLowerCase()));

  return (
    <AdminShell title="Delivery Zones">
      <div className="mx-auto max-w-7xl space-y-6">
{error && (
          <div role="alert" className="rounded-md border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] px-4 py-3 text-sm text-[color:var(--bad-fg)]">
            {error}
          </div>
        )}

        {success && (
          <div role="status" className="rounded-md border border-[color:#c4e2d3] bg-[color:var(--ok-bg)] px-4 py-3 text-sm text-[color:var(--ok-fg)]">
            {success}
          </div>
        )}

        {unassignedCount > 0 && <a href="#address-assignment" className="block rounded-md border border-[color:#efdcb6] bg-[color:var(--warn-bg)] p-4 text-sm font-semibold text-[color:var(--warn-fg)]">{unassignedCount} addresses need a zone before delivery scheduling. Assign zones below →</a>}
        <section className="grid gap-4 sm:grid-cols-3">
          <SummaryCard label="Delivery Zones" value={zones.length} />
          <SummaryCard label="Assigned Addresses" value={assignedCount} />
          <SummaryCard label="Unassigned Addresses" value={unassignedCount} />
        </section>

        <ZoneMapPanel />

        <section className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <div className="overflow-hidden rounded-md border border-[color:var(--line)] bg-white">
            <div className="border-b border-[color:var(--line)] px-3 py-2.5">
              <h2 className="font-semibold text-[color:var(--ink)]">
                Configured Zones
              </h2>
              <p className="mt-1 text-xs text-[color:var(--ink-muted)]">
                Lower priority numbers are processed first by zone priority.
              </p>
            </div>

            {isLoading ? (
              <p className="p-5 text-sm text-[color:var(--ink-muted)]">
                Loading delivery zones...
              </p>
            ) : zones.length === 0 ? (
              <p className="p-5 text-sm text-[color:var(--ink-muted)]">
                No delivery zones have been configured.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[color:var(--surface-sunken)] text-xs uppercase tracking-wide text-[color:var(--ink-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2">Zone</th>
                      <th scope="col" className="px-3 py-2">Priority</th>
                      <th scope="col" className="px-3 py-2">Reach</th>
                      <th scope="col" className="px-3 py-2">Status</th>
                      <th scope="col" className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[color:var(--line)]">
                    {zones.map((zone) => (
                      <tr key={zone.id}>
                        <td className="px-3 py-2.5 font-medium text-[color:var(--ink)]">
                          {zone.name}
                        </td>

                        <td className="px-3 py-2.5 text-[color:var(--ink-muted)]">
                          {zone.priority_order}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 num text-[color:var(--ink-muted)]">
                          {zone.is_catch_all
                            ? "Everything further"
                            : zone.radius_km === null
                              ? "Set by hand"
                              : `\u2264 ${Number(zone.radius_km).toFixed(1)} km`}
                        </td>

                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              zone.is_active
                                ? "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)]"
                                : "bg-[color:var(--surface-hover)] text-[color:var(--ink-faint)]"
                            }`}
                          >
                            {zone.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => { startEditing(zone); document.getElementById("zone-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
                            className="rounded border border-[color:var(--accent-line)] px-3 py-1.5 text-xs font-medium text-[color:var(--accent)] hover:bg-[color:var(--surface-sunken)]"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <form
            id="zone-form"
            onSubmit={saveZone}
            className="h-fit rounded-md border border-[color:var(--line)] bg-white p-5"
          >
            <h2 className="font-semibold text-[color:var(--ink)]">
              {editingZoneId === null ? "Add Delivery Zone" : "Edit Delivery Zone"}
            </h2>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  Zone name
                </span>
                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Example: Ampayon"
                  className="w-full rounded border border-[color:var(--line-strong)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  Priority order
                </span>
                <input
                  type="number"
                  min="1"
                  value={form.priority_order}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      priority_order: event.target.value,
                    }))
                  }
                  className="w-full rounded border border-[color:var(--line-strong)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  Radius from the shop (km)
                </span>
                <input
                  type="number"
                  min="0.1"
                  max="500"
                  step="0.1"
                  inputMode="decimal"
                  disabled={form.is_catch_all}
                  value={form.radius_km}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      radius_km: event.target.value,
                    }))
                  }
                  placeholder="Example: 2.5"
                  aria-describedby="radius-help"
                  className="w-full rounded border border-[color:var(--line-strong)] px-3 py-2.5 text-sm outline-none focus:border-[color:var(--accent)] disabled:bg-[color:var(--surface-hover)]"
                />
                <span id="radius-help" className="mt-1.5 block text-xs text-[color:var(--ink-faint)]">
                  An address falls in the smallest zone whose radius reaches it.
                  Changing this re-sorts every address the change moves across the line.
                </span>
              </label>

              <label className="flex items-start gap-2 text-sm text-[color:var(--ink-muted)]">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={form.is_catch_all}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      is_catch_all: event.target.checked,
                      radius_km: event.target.checked ? "" : current.radius_km,
                    }))
                  }
                />
                <span>
                  Takes everything further out
                  <span className="block text-xs text-[color:var(--ink-faint)]">
                    No ring of its own. Only one zone can do this.
                  </span>
                </span>
              </label>

              <label className="flex items-center gap-2 text-sm text-[color:var(--ink-muted)]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      is_active: event.target.checked,
                    }))
                  }
                />
                Active service zone
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={isSavingZone}
                className="rounded bg-[color:var(--accent)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {isSavingZone
                  ? "Saving..."
                  : editingZoneId === null
                    ? "Add Zone"
                    : "Save Changes"}
              </button>

              {editingZoneId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded border border-[color:var(--line-strong)] px-4 py-2.5 text-sm text-[color:var(--ink-muted)]"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section id="address-assignment" className="scroll-mt-24 overflow-hidden rounded-md border border-[color:var(--line)] bg-white">
          <div className="border-b border-[color:var(--line)] px-3 py-2.5">
            <h2 className="font-semibold text-[color:var(--ink)]">
              Customer Address Assignment
            </h2>
            <p className="mt-1 text-xs text-[color:var(--ink-muted)]">
              Assign each customer address to an active delivery zone for ZTLPA
              scheduling.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 border-b p-4"><label className="text-sm">Find address<input type="search" value={addressSearch} onChange={e => setAddressSearch(e.target.value)} placeholder="Customer or address" className="ml-2 rounded border p-2" /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyUnassigned} onChange={e => setOnlyUnassigned(e.target.checked)} />Only addresses without a zone</label></div>
          {isLoading ? (
            <p className="p-5 text-sm text-[color:var(--ink-muted)]">
              Loading customer addresses...
            </p>
          ) : visibleAddresses.length === 0 ? (
            <p className="p-5 text-sm text-[color:var(--ink-muted)]">
              No addresses match these filters. Clear the search or show all addresses.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-[color:var(--surface-sunken)] text-xs uppercase tracking-wide text-[color:var(--ink-muted)]">
                  <tr>
                    <th scope="col" className="px-3 py-2">Customer</th>
                    <th scope="col" className="px-3 py-2">Address</th>
                    <th scope="col" className="px-3 py-2">Current Zone</th>
                    <th scope="col" className="px-3 py-2">Assign Zone</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[color:var(--line)]">
                  {visibleAddresses.map((address) => (
                    <tr key={address.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[color:var(--ink)]">
                          {address.user?.name ?? "Unknown customer"}
                        </p>
                        <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
                          {address.user?.email ?? "No email"}
                        </p>
                      </td>

                      <td className="px-3 py-2.5">
                        <p className="text-[color:var(--ink-muted)]">{address.address}</p>
                        {address.archived_at && <p className="mt-1 text-xs font-medium text-[color:var(--warn-fg)]">Retained for an existing order · no longer a saved address</p>}
                        {address.label && (
                          <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
                            {address.label}
                          </p>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        {address.delivery_zone ? (
                          <span className="rounded-full bg-[color:var(--accent-tint)] px-2.5 py-1 text-xs font-medium text-[color:var(--accent)]">
                            {address.delivery_zone.name}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[color:var(--warn-bg)] px-2.5 py-1 text-xs font-medium text-[color:var(--warn-fg)]">
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td className="px-3 py-2.5">
                        <select
                          aria-label={`Delivery zone for ${address.user?.name || "customer"} at ${address.address}`}
                          value={address.delivery_zone_id ?? ""}
                          disabled={
                            assigningAddressId === address.id ||
                            activeZones.length === 0
                          }
                          onChange={(event) => {
                            const zoneId = Number(event.target.value);

                            if (zoneId) {
                              assignAddress(address.id, zoneId);
                            }
                          }}
                          className="min-w-40 rounded border border-[color:var(--line-strong)] bg-white px-3 py-2 text-sm text-[color:var(--ink-muted)] outline-none disabled:opacity-50"
                        >
                          <option value="">Select zone</option>

                          {activeZones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                              {zone.name}
                            </option>
                          ))}
                        </select>

                        {assigningAddressId === address.id && (
                          <p className="mt-1 text-xs text-[color:var(--ink-muted)]">
                            Saving...
                          </p>
                        )}
                      </td>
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
      <p className="mt-2 text-[18px] font-semibold text-[color:var(--ink)]">{value}</p>
    </div>
  );
}