"use client";

import { API_URL } from "@/lib/api";
import { FormEvent, useEffect, useState } from "react";
import AuditHistory from "@/components/admin/AuditHistory";
import AdminShell from "@/components/admin/AdminShell";

type Service = {
  id: number;
  name: string;
  pricing_type: "per_kg" | "fixed";
  rate: string | number;
  is_active: boolean;
};

type ServiceForm = {
  name: string;
  pricing_type: "per_kg" | "fixed";
  rate: string;
  is_active: boolean;
};

export default function SettingsPage() {
  const [services, setServices] = useState<Service[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState<ServiceForm>({
    name: "",
    pricing_type: "per_kg",
    rate: "",
    is_active: true,
  });

  useEffect(() => {
    async function loadServices() {
      const token = localStorage.getItem("washease_token");

      if (!token) {
        setError("Authentication token not found.");
        setIsLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/staff/services`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error(
            `Unable to load services (${response.status}).`
          );
        }

        const data = await response.json();
        setServices(Array.isArray(data) ? data : []);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load services."
        );
      } finally {
        setIsLoading(false);
      }
    }

    loadServices();
  }, []);

  function resetForm() {
    setEditingId(null);
    setForm({
      name: "",
      pricing_type: "per_kg",
      rate: "",
      is_active: true,
    });
  }

  function editService(service: Service) {
    setEditingId(service.id);
    setForm({
      name: service.name,
      pricing_type: service.pricing_type,
      rate: String(service.rate),
      is_active: service.is_active,
    });
    setError("");
    setSuccess("");
  }

  async function saveService(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const token = localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    const rate = Number(form.rate);

    if (!form.name.trim()) {
      setError("Service name is required.");
      return;
    }

    if (!form.rate.trim() || !Number.isFinite(rate) || rate < 0) {
      setError("Enter a valid rate of zero or greater.");
      return;
    }

    setIsSaving(true);
    setError("");
    setSuccess("");

    try {
      const isEditing = editingId !== null;

      const response = await fetch(
        isEditing
          ? `${API_URL}/staff/services/${editingId}`
          : `${API_URL}/staff/services`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: form.name.trim(),
            pricing_type: form.pricing_type,
            rate,
            is_active: form.is_active,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ?? `Unable to save service (${response.status}).`
        );
      }

      const saved: Service = data.service;

      setServices((current) => {
        const exists = current.some((service) => service.id === saved.id);

        return exists
          ? current.map((service) =>
              service.id === saved.id ? saved : service
            )
          : [...current, saved].sort((a, b) =>
              a.name.localeCompare(b.name)
            );
      });

      setSuccess(
        isEditing
          ? "Service updated successfully."
          : "Service created successfully."
      );

      resetForm();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save service."
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AdminShell title="Settings">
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

        <section className="grid gap-6 xl:grid-cols-[1.4fr_0.8fr]">
          <div className="overflow-hidden rounded-md border border-[color:var(--line)] bg-white">
            <div className="border-b border-[color:var(--line)] px-3 py-2.5">
              <h2 className="font-semibold text-[color:var(--ink)]">
                Laundry Services
              </h2>
              <p className="mt-1 text-xs text-[color:var(--ink-muted)]">
                Active services are available in customer booking.
              </p>
            </div>

            {isLoading ? (
              <p className="p-5 text-sm text-[color:var(--ink-muted)]">
                Loading services...
              </p>
            ) : services.length === 0 ? (
              <p className="p-5 text-sm text-[color:var(--ink-muted)]">
                No services configured.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-[color:var(--surface-sunken)] text-xs uppercase tracking-wide text-[color:var(--ink-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2">Service</th>
                      <th scope="col" className="px-3 py-2">Pricing</th>
                      <th scope="col" className="px-3 py-2">Rate</th>
                      <th scope="col" className="px-3 py-2">Status</th>
                      <th scope="col" className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[color:var(--line)]">
                    {services.map((service) => (
                      <tr key={service.id}>
                        <td className="px-3 py-2.5 font-medium text-[color:var(--ink)]">
                          {service.name}
                        </td>

                        <td className="px-3 py-2.5 text-[color:var(--ink-muted)]">
                          {service.pricing_type === "per_kg"
                            ? "Per kilogram"
                            : "Fixed"}
                        </td>

                        <td className="px-3 py-2.5 text-[color:var(--ink)]">
                          ₱{Number(service.rate).toFixed(2)}
                          {service.pricing_type === "per_kg" ? "/kg" : ""}
                        </td>

                        <td className="px-3 py-2.5">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                              service.is_active
                                ? "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)]"
                                : "bg-[color:var(--surface-hover)] text-[color:var(--ink-faint)]"
                            }`}
                          >
                            {service.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => { editService(service); document.getElementById("service-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
                            className="rounded border border-[color:var(--accent-line)] px-3 py-1.5 text-xs font-medium text-[color:var(--accent)]"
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
            id="service-form"
            onSubmit={saveService}
            className="h-fit rounded-md border border-[color:var(--line)] bg-white p-5"
          >
            <h2 className="font-semibold text-[color:var(--ink)]">
              {editingId === null ? "Add Service" : "Edit Service"}
            </h2>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  Service name
                </span>

                <input
                  value={form.name}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="Example: Wash & Dry"
                  className="w-full rounded border border-[color:var(--line-strong)] px-3 py-2.5 text-sm outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  Pricing type
                </span>

                <select
                  value={form.pricing_type}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      pricing_type: event.target.value as
                        | "per_kg"
                        | "fixed",
                    }))
                  }
                  className="w-full rounded border border-[color:var(--line-strong)] bg-white px-3 py-2.5 text-sm"
                >
                  <option value="per_kg">Per kilogram</option>
                  <option value="fixed">Fixed price</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[color:var(--ink-muted)]">
                  {form.pricing_type === "per_kg" ? "Rate per kilogram (₱)" : "Price per order (₱)"}
                </span>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.rate}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      rate: event.target.value,
                    }))
                  }
                  className="w-full rounded border border-[color:var(--line-strong)] px-3 py-2.5 text-sm outline-none"
                />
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
                Active service
              </label>
            </div>

            <p className="mt-4 rounded bg-[color:var(--surface-sunken)] p-3 text-sm text-[color:var(--ink-muted)]">{form.rate && Number(form.rate) >= 0 ? form.pricing_type === "per_kg" ? `Example: 5 kg × ₱${Number(form.rate).toFixed(2)} = ₱${(Number(form.rate) * 5).toFixed(2)}` : `Each order costs ₱${Number(form.rate).toFixed(2)}` : "Enter a rate to preview the charge."} {form.is_active ? "Customers can book this service." : "This service is hidden from new bookings."}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className="rounded bg-[color:var(--accent)] px-4 py-2.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {isSaving
                  ? "Saving..."
                  : editingId === null
                    ? "Add Service"
                    : "Save Changes"}
              </button>

              {editingId !== null && (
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
        <AuditHistory />
      </div>
    </AdminShell>
  );
}