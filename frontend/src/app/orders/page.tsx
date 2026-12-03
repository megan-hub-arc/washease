"use client";

import RiderRunLink, { type CreatedRiderLink } from "@/components/admin/RiderRunLink";
import OrderRequestedTimes from "@/components/admin/OrderRequestedTimes";
import { requestedTimeLabel } from "@/lib/requested-times";
import { API_URL } from "@/lib/api";
import { useEffect, useMemo, useRef, useState } from "react";
import DeliveryAssignment, { type DeliveryRun } from "@/components/admin/DeliveryAssignment";
import AdminShell from "@/components/admin/AdminShell";

type DeliveryZone = {
  id: number;
  name: string;
  is_active: boolean;
};

type Address = {
  id: number;
  address: string;
  zone: string | null;
  delivery_zone: DeliveryZone | null;
};

type Customer = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
};

type Order = {
  id: number;
  order_number: string;
  service_type: string;
  weight: string | number | null;
  total_amount: string | number;
  payment_status: string;
  payment_method: string | null;
  paid_at?: string | null;
  notes: string | null;
  payment_preference: string | null;
  delivery_sequence: number | null;
  delivery_run_id: number | null;
  delivery_run: DeliveryRun | null;
  status: string;
  delivery_status: string | null;
  requested_at: string | null;
  pickup_requested_at: string | null;
  delivery_requested_at: string | null;
  created_at: string;
  user: Customer;
  address: Address | null;
};

const filters = [
  "All",
  "Pending",
  "Confirmed",
  "Picked Up",
  "Processing",
  "Ready for Delivery",
  "Delivered",
];

const paymentMethods = [
  "Cash",
  "GCash",
];

export default function OrdersPage() {
  const [syncNotice, setSyncNotice] = useState("");
  const [syncError, setSyncError] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedFilter, setSelectedFilter] = useState("All");
  const lastOrderTrigger = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrder, setSelectedOrder] =
    useState<Order | null>(null);

  useEffect(() => {
    let disposed = false;
    let inFlight = false;
    let firstLoad = true;
    let openedRequestedId: number | null = null;
    let signature: string | null = null;
    const controller = new AbortController();
    async function loadOrders() {
      if (disposed || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      const token = localStorage.getItem("washease_token");

      if (!token) {
        setError("Authentication token not found.");
        setIsLoading(false);
        inFlight = false;
        return;
      }

      try {
        const response = await fetch(
          `${API_URL}/staff/orders`,
          {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
            cache: "no-store",
            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load orders (${response.status}).`
          );
        }

        const data = await response.json();

        const loaded: Order[] = Array.isArray(data) ? data : [data];
        if (disposed) return;
        const nextSignature = JSON.stringify(loaded);
        if (signature !== null && signature !== nextSignature) setSyncNotice("Orders updated automatically. New bookings and status changes are now shown.");
        signature = nextSignature;
        setSyncError("");
        setOrders(loaded);
        const requestedId = Number(new URLSearchParams(window.location.search).get("order"));
        const requestedOrder = loaded.find(item => item.id === requestedId);
        if (requestedOrder && openedRequestedId !== requestedId) { setSelectedOrder(requestedOrder); openedRequestedId = requestedId; }
        if (requestedId > 0 && !requestedOrder) setError(`Order #${requestedId} was not found or is unavailable to this account.`);
      } catch (error) {
        if (disposed) return;
        if (!firstLoad) { setSyncError("Order updates could not connect. Keeping existing orders and retrying every 15 seconds."); return; }
        if (error instanceof Error) {
          setError(error.message);
        } else {
          setError("Unable to load orders.");
        }
      } finally {
        inFlight = false;
        firstLoad = false;
        if (!disposed) setIsLoading(false);
      }
    }

    void loadOrders();
    const visible = () => { void loadOrders(); };
    const interval = window.setInterval(visible, 15000);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("online", visible);
    return () => { disposed = true; controller.abort(); window.clearInterval(interval); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", visible); };
  }, []);

  const selectedOrderId = selectedOrder?.id;
  useEffect(() => {
    if (!selectedOrderId) return;
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById("order-workspace");
      panel?.scrollIntoView({ block: "start" });
      panel?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedOrderId]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesFilter =
        selectedFilter === "All" ||
        order.status === selectedFilter;

      const matchesSearch =
        !query ||
        order.order_number.toLowerCase().includes(query) ||
        order.user?.name?.toLowerCase().includes(query) ||
        order.service_type?.toLowerCase().includes(query) ||
        order.address?.delivery_zone?.name
          ?.toLowerCase()
          .includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [orders, search, selectedFilter]);

  function filterCount(filter: string) {
    if (filter === "All") {
      return orders.length;
    }

    return orders.filter(
      (order) => order.status === filter
    ).length;
  }

  function handleOrderUpdated(updatedOrder: Order) {
    setOrders((currentOrders) =>
      currentOrders.map((currentOrder) =>
        currentOrder.id === updatedOrder.id
          ? {
              ...currentOrder,
              ...updatedOrder,
              user:
                updatedOrder.user ??
                currentOrder.user,
              address:
                updatedOrder.address ??
                currentOrder.address,
            }
          : currentOrder
      )
    );

    setSelectedOrder((currentOrder) => {
      if (
        !currentOrder ||
        currentOrder.id !== updatedOrder.id
      ) {
        return currentOrder;
      }

      return {
        ...currentOrder,
        ...updatedOrder,
        user:
          updatedOrder.user ??
          currentOrder.user,
        address:
          updatedOrder.address ??
          currentOrder.address,
      };
    });
  }

  function openOrder(order: Order) {
    lastOrderTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedOrder(order);
    setTimeout(() => {
      const workspace = document.getElementById("order-workspace");
      workspace?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
      workspace?.focus({ preventScroll: true });
    }, 0);
  }

  return (
    <AdminShell title="Orders">
      <p className="mb-3 text-xs text-[color:var(--ink-muted)]">Orders update every 15 seconds while this page is visible. Open order forms stay unchanged; reopen an order to load its latest details.</p>
      {syncNotice && <div role="status" className="mb-4 flex justify-between gap-3 rounded-md bg-[color:var(--accent-tint)] p-4 text-sm text-[color:var(--accent)]"><p>{syncNotice}</p><button type="button" onClick={() => setSyncNotice("")} aria-label="Dismiss update notice">×</button></div>}
      {syncError && <p role="status" className="mb-4 rounded-md bg-[color:var(--warn-bg)] p-3 text-sm text-[color:var(--warn-fg)]">{syncError}</p>}
      <section>
        {selectedOrder && (
          <OrderManagementPanel
            key={selectedOrder.id}
            order={selectedOrder}
            onClose={() => { setSelectedOrder(null); lastOrderTrigger.current?.focus(); }}
            onUpdated={handleOrderUpdated}
          />
        )}
        <div>
          <p className="mt-1 text-sm text-[color:var(--ink-muted)]">
            {orders.length} total{" "}
            {orders.length === 1 ? "order" : "orders"}
          </p>
        </div>

        <div className="mt-5 flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative xl:w-72">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--ink-muted)]">
              ⌕
            </span>

            <input
              type="search"
              aria-label="Search orders by number, customer, service or zone"
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Order number or customer name"
              className="w-full rounded-md border border-[color:var(--line)] bg-white py-2.5 pl-10 pr-4 text-sm text-[color:var(--ink)] outline-none transition focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-tint)]"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {filters.map((filter) => (
              <button
                aria-pressed={selectedFilter === filter}
                key={filter}
                type="button"
                onClick={() =>
                  setSelectedFilter(filter)
                }
                className={`whitespace-nowrap rounded border px-2.5 py-1.5 text-[12px] font-medium transition ${
                  selectedFilter === filter
                    ? "border-[color:var(--accent)] bg-[color:var(--accent-tint)] text-[color:var(--accent)]"
                    : "border-[color:var(--line)] bg-white text-[color:var(--ink-muted)] hover:bg-[color:var(--surface-sunken)]"
                }`}
              >
                {filter} {filterCount(filter)}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="mt-5 rounded-md border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] px-4 py-3 text-sm text-[color:var(--bad-fg)]">
            {error}
          </div>
        )}

        <p role="status" className="mt-3 text-sm text-[color:var(--ink-muted)]">{isLoading ? "Loading orders…" : `${filteredOrders.length} matching orders`}</p>
        {!isLoading && filteredOrders.length === 0 && <div className="mt-4 rounded-md border bg-white p-5"><p>No orders match this search and status.</p><button type="button" onClick={() => { setSearch(""); setSelectedFilter("All"); }} className="mt-3 min-h-11 rounded border px-4 py-2 text-[color:var(--accent)]">Clear search and show all orders</button></div>}
        <div className="mt-4 grid gap-3 xl:hidden">{!isLoading && filteredOrders.map(order => <OrderCard key={order.id} order={order} onManage={() => openOrder(order)} />)}</div>
        <div className="mt-5 hidden xl:block overflow-hidden rounded-md border border-[color:var(--line)] bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left">
              <thead className="bg-[color:var(--surface-sunken)]">
                <tr className="border-b border-[color:var(--line)] text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-faint)]">
                  <th scope="col" className="px-3 py-2.5">
                    Order ID
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Customer
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Service
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Weight
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Zone
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Status
                  </th>

                  <th scope="col" className="px-3 py-2.5">
                    Payment
                  </th>

                  <th scope="col" className="px-3 py-2.5 text-right">
                    Amount
                  </th>

                  <th scope="col" className="px-3 py-2.5 text-right">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {isLoading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-5 py-12 text-center text-sm text-[color:var(--ink-muted)]"
                    >
                      Loading orders...
                    </td>
                  </tr>
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-5 py-12 text-center text-sm text-[color:var(--ink-muted)]"
                    >
                      No orders found.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => (
                    <OrderRow
                      key={order.id}
                      order={order}
                      onManage={() =>
                        openOrder(order)
                      }
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>


      </section>
    </AdminShell>
  );
}

function OrderManagementPanel({
  order,
  onClose,
  onUpdated,
}: {
  order: Order;
  onClose: () => void;
  onUpdated: (order: Order) => void;
}) {
  const [createdLink, setCreatedLink] = useState<CreatedRiderLink>();
  const [section, setSection] = useState(() => {
    const requested = new URLSearchParams(window.location.search).get("section");
    if (Number(order.weight || 0) <= 0 && order.status !== "Delivered") return "details";
    return ["details", "delivery", "payment", "progress"].includes(requested ?? "") ? requested! : "progress";
  });
  const hasWeight = Number(order.weight || 0) > 0;
  const hasZone = !!order.address?.delivery_zone?.is_active;
  const nextStatus = filters[filters.indexOf(order.status) + 1];
  const weightLocked = !!order.delivery_run_id || order.payment_status === "Paid";
  const deliveryHelp = order.status === "Delivered" ? "Delivery is complete. Review payment if collection is still outstanding."
    : order.delivery_run?.status === "Started" ? "The assigned rider has departed. Reassignment is locked; update delivery when the customer receives the laundry."
    : order.status !== "Ready for Delivery" ? "Rider assignment becomes available when laundry is Ready for Delivery. Complete the processing stages first."
    : Number(order.weight || 0) <= 0 ? "Record a positive laundry weight in Weigh & review before automatic prioritization."
    : !order.address?.delivery_zone ? "Assign a delivery zone to this customer’s address before automatic prioritization."
    : order.delivery_status !== "Scheduled" ? "This order has not entered the automatic queue. Check weight and active zone; use Queue recovery in Deliveries for an older ready order."
    : "This order can be assigned or moved to a planned run before departure.";

  const [status, setStatus] =
    useState(order.status);

  const [weight, setWeight] = useState(
    order.weight ? String(order.weight) : ""
  );

  const [paymentStatus, setPaymentStatus] =
    useState(order.payment_status);

  const [paymentMethod, setPaymentMethod] =
    useState(order.payment_method ?? "Cash");

  const [isSavingStatus, setIsSavingStatus] =
    useState(false);

  const [isSavingWeight, setIsSavingWeight] =
    useState(false);

  const [isSavingPayment, setIsSavingPayment] =
    useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function updateStatus() {
    const token =
      localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    setError("");
    setMessage("");
    setIsSavingStatus(true);

    try {
      const response = await fetch(
        `${API_URL}/orders/${order.id}/status`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ??
            "Unable to update status."
        );
      }

      onUpdated(data.order);

      setMessage(
        `Order status updated to ${data.order.status}.`
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update status."
      );
    } finally {
      setIsSavingStatus(false);
    }
  }

  async function updateWeight() {
    const token =
      localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    const numericWeight = Number(weight);

    if (
      !Number.isFinite(numericWeight) ||
      numericWeight <= 0
    ) {
      setError(
        "Enter a valid weight greater than 0 kg."
      );
      return;
    }

    setError("");
    setMessage("");
    setIsSavingWeight(true);

    try {
      const response = await fetch(
        `${API_URL}/staff/orders/${order.id}/weight`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            weight: numericWeight,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ??
            "Unable to update laundry weight."
        );
      }

      onUpdated(data.order);

      setWeight(
        String(data.order.weight ?? "")
      );

      setMessage(
        `Weight saved. Total amount: ₱${Number(
          data.order.total_amount
        ).toFixed(2)}`
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update laundry weight."
      );
    } finally {
      setIsSavingWeight(false);
    }
  }

  async function updatePayment() {
    const token =
      localStorage.getItem("washease_token");

    if (!token) {
      setError("Authentication token not found.");
      return;
    }

    setError("");
    setMessage("");
    setIsSavingPayment(true);

    try {
      const response = await fetch(
        `${API_URL}/staff/orders/${order.id}/payment`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            payment_status: paymentStatus,
            payment_method:
              paymentStatus === "Paid"
                ? paymentMethod
                : null,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.message ??
            "Unable to update payment."
        );
      }

      onUpdated(data.order);

      setPaymentStatus(
        data.order.payment_status
      );

      setPaymentMethod(
        data.order.payment_method ?? "Cash"
      );

      setMessage(
        data.order.payment_status === "Paid"
          ? `Payment recorded as Paid via ${data.order.payment_method}.`
          : "Payment status changed to Unpaid."
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update payment."
      );
    } finally {
      setIsSavingPayment(false);
    }
  }

  const paymentChanged =
    paymentStatus !== order.payment_status ||
    (paymentStatus === "Paid" &&
      paymentMethod !==
        (order.payment_method ?? "Cash"));

  return (
    <div tabIndex={-1} role="region" aria-label="Manage selected order" id="order-workspace" className="mt-5 scroll-mt-24 rounded-md border border-[color:var(--line)] bg-white p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-faint)]">
            Manage order
          </p>

          <h3 className="mt-1 text-[15px] font-bold text-[color:var(--ink)]">
            {order.order_number}
          </h3>

          <p className="mt-1 text-sm text-[color:var(--ink-muted)]">
            {order.user?.name} ·{" "}
            {order.service_type}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="rounded border border-[color:var(--line)] px-3 py-2 text-sm text-[color:var(--ink-muted)] hover:bg-[color:var(--surface-sunken)]"
        >
          Close
        </button>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded border border-[color:#f0cfcd] bg-[color:var(--bad-bg)] px-4 py-3 text-sm text-[color:var(--bad-fg)]">
          {error}
        </div>
      )}

      {message && (
        <div role="status" className="mt-4 rounded border border-[color:#c4e2d3] bg-[color:var(--ok-bg)] px-4 py-3 text-sm text-[color:var(--ok-fg)]">
          {message}
        </div>
      )}

      {createdLink && <RiderRunLink key={`created-${createdLink.runId}`} runId={createdLink.runId} initial={createdLink} />}
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Order sections">{[["details", "1. Weigh & review"], ["progress", "2. Processing"], ["delivery", "3. Delivery"], ["payment", "4. Payment"]].map(([value, label]) => <button type="button" key={value} aria-pressed={section === value} onClick={() => setSection(value)} className={`rounded border px-4 py-2 text-sm font-semibold ${section === value ? "bg-[color:var(--accent)] text-white" : "bg-white text-[color:var(--ink)]"}`}>{label}</button>)}</div>
      <div className="mt-4 rounded-md border border-[color:var(--accent-line)] bg-[color:var(--accent-tint)] p-4 text-sm">Current stage: <strong>{order.status}</strong> · Payment: <strong>{order.payment_status}</strong>{nextStatus && <span className="block mt-1">Next stage: {nextStatus}{nextStatus === "Delivered" && order.delivery_run?.status !== "Started" ? " — depart the assigned run in Deliveries first." : ""}</span>}</div>
      {order.status !== "Delivered" && <div className="mt-4 rounded-md border border-[color:var(--line)] bg-[color:var(--surface-sunken)] p-4 text-sm"><h4 className="font-semibold">Delivery preparation · Zone → Time → Load</h4><dl className="mt-3 grid gap-3 sm:grid-cols-3"><div><dt className="text-[color:var(--ink-muted)]">Zone · from customer address</dt><dd className="mt-1 font-semibold">{hasZone ? order.address?.delivery_zone?.name : "Active zone missing"}</dd>{!hasZone && <a href="/zones" className="mt-2 inline-block font-semibold text-[color:var(--accent)]">Assign address in Zones →</a>}</div><div><dt className="text-[color:var(--ink-muted)]">Time · requested delivery</dt><dd className="mt-1 font-semibold">{requestedTimeLabel(order.delivery_requested_at)}</dd>{!order.delivery_requested_at && <p className="mt-1 text-xs text-[color:var(--ink-muted)]">No requested time: placed last within its zone.</p>}<button type="button" onClick={() => setSection("delivery")} className="mt-2 font-semibold text-[color:var(--accent)]">Review requested times →</button></div><div><dt className="text-[color:var(--ink-muted)]">Load · actual laundry weight</dt><dd className="mt-1 font-semibold">{hasWeight ? `${order.weight} kg` : "Weight not recorded"}</dd>{!hasWeight && <button type="button" onClick={() => { setSection("details"); requestAnimationFrame(() => { const input = document.getElementById("order-weight"); input?.scrollIntoView({ block: "center" }); input?.focus(); }); }} className="mt-2 font-semibold text-[color:var(--accent)]">Record weight below →</button>}</div></dl>{(!hasWeight || !hasZone) && <p className="mt-3 rounded bg-[color:var(--warn-bg)] p-3 text-[color:var(--warn-fg)]">Next action: {!hasWeight ? "record the actual laundry weight" : "assign this address to an active zone in the existing Zones workspace"}. Ready status remains blocked until weight and zone are complete.</p>}</div>}
      <div className="mt-5">
        <div hidden={section !== "details"}>
          {weightLocked && <div className="mb-3 rounded bg-[color:var(--warn-bg)] p-3 text-sm"><p>{order.delivery_run_id ? `Weight is locked because this order is assigned to run #${order.delivery_run_id}.` : "Weight is locked because payment was recorded as Paid."}</p>{!order.delivery_run_id && !hasWeight && <><p className="mt-2">This older record was marked paid before weighing. Review and correct its payment record first; do not change a genuine payment without checking the collection.</p><button type="button" onClick={() => setSection("payment")} className="mt-2 min-h-11 rounded border bg-white px-3 font-semibold text-[color:var(--accent)]">Review payment record</button></>}</div>}
          <label
            htmlFor="order-weight"
            className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
          >
            Actual laundry weight (kg)
          </label>

          <input
            id="order-weight"
            disabled={weightLocked || isSavingWeight}
            type="number"
            min="0.01"
            step="0.01"
            value={weight}
            onChange={(event) =>
              setWeight(event.target.value)
            }
            placeholder="e.g. 5.60"
            className="w-full rounded-md border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-tint)]"
          />

          <button
            type="button"
            onClick={updateWeight}
            disabled={isSavingWeight || weightLocked}
            className="mt-3 rounded-md border border-[color:var(--accent)] bg-white px-4 py-2.5 text-sm font-semibold text-[color:var(--accent)] transition hover:bg-[color:var(--accent-tint)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSavingWeight
              ? "Saving..."
              : "Save weight & calculate"}
          </button>
        </div>

      </div>
      <div hidden={section !== "details" && section !== "delivery"} className="mt-5 space-y-3 rounded-md bg-[color:var(--surface-sunken)] p-4 text-sm">
        <p><strong>Customer instructions:</strong> {order.notes || "No instructions provided"}</p>
        <p><strong>Address:</strong> {order.address?.address || "No address"}</p>
        <p><strong>Customer phone:</strong> {order.user?.phone || "Not provided"}</p>
        <p><strong>Booking payment preference:</strong> {order.payment_preference || "Not recorded (older order)"}</p>
        <p><strong>Delivery:</strong> {order.delivery_status || "Unscheduled"} · Sequence {order.delivery_sequence ?? "—"}</p>
        <p><strong>Rider:</strong> {order.delivery_run ? `${order.delivery_run.rider.name} · ${order.delivery_run.rider.phone || "No phone"} · Run #${order.delivery_run.id} (${order.delivery_run.status})` : "Not assigned"}</p>
      </div>
      {section === "delivery" && <p role="status" className="mt-4 rounded-md border border-[color:var(--line)] bg-white p-4 text-sm leading-6">{deliveryHelp}</p>}
      {section === "delivery" && <OrderRequestedTimes order={order} onSaved={updated => onUpdated(updated as Order)} />}
      {section === "delivery" && order.status === "Ready for Delivery" && order.delivery_status === "Scheduled" && (!order.delivery_run || order.delivery_run.status === "Planned") && <div className="mt-4"><DeliveryAssignment onRiderLink={setCreatedLink} selectedWeight={Number(order.weight || 0)} orderIds={[order.id]} onAssigned={() => {
        fetch(`${API_URL}/staff/orders`, { headers: { Accept: "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` } })
          .then(response => { if (!response.ok) throw new Error("Unable to refresh order."); return response.json(); })
          .then((orders: Order[]) => { const updated = orders.find(item => item.id === order.id); if (updated) onUpdated(updated); })
          .catch((e: Error) => setError(e.message));
      }} /></div>}
      {section === "delivery" && <a href="/deliveries" className="mt-4 inline-block rounded border px-4 py-2 text-sm font-semibold">Open delivery planning →</a>}
      {section === "payment" && !hasWeight && <p role="status" className="mt-4 rounded bg-[color:var(--warn-bg)] p-3 text-sm">Save the actual laundry weight in Laundry &amp; customer before confirming payment. You can still correct an older erroneous Paid record to Unpaid after checking it.</p>}
      <div className="mt-5 space-y-5">
        <div hidden={section !== "progress"}>
          <label
            htmlFor="order-status"
            className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
          >
            Order status
          </label>

          <select
            id="order-status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value)
            }
            className="w-full rounded-md border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-tint)]"
          >
            {filters
              .filter((filter) => filter === order.status || filter === nextStatus)
              .map((filter) => (
                <option
                  key={filter}
                  value={filter}
                >
                  {filter}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={updateStatus}
            disabled={
              isSavingStatus ||
              status === order.status || (status === "Ready for Delivery" && (!hasWeight || !hasZone)) || (status === "Delivered" && order.delivery_run?.status !== "Started")
            }
            className="mt-3 rounded-md bg-[color:var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--accent)] disabled:cursor-not-allowed disabled:bg-[color:var(--surface-hover)] disabled:text-[color:var(--ink-faint)]"
          >
            {isSavingStatus
              ? "Updating..."
              : `Move to ${status === order.status ? nextStatus || order.status : status}`}
          </button>
        </div>

        <div hidden={section !== "payment"}>
          <p className="mb-3 text-sm text-[color:var(--ink-muted)]">Booking preference: {order.payment_preference || "Not recorded"}. Record the method actually collected.</p>
          <label
            htmlFor="payment-status"
            className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
          >
            Payment status
          </label>

          <select
            id="payment-status"
            value={paymentStatus}
            onChange={(event) =>
              setPaymentStatus(
                event.target.value
              )
            }
            className="w-full rounded-md border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-tint)]"
          >
            <option value="Unpaid">
              Unpaid
            </option>
            <option value="Paid">
              Paid
            </option>
          </select>

          {paymentStatus === "Paid" && (
            <>
              <label
                htmlFor="payment-method"
                className="mb-2 mt-3 block text-sm font-medium text-[color:var(--ink)]"
              >
                Payment method
              </label>

              <select
                id="payment-method"
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value
                  )
                }
                className="w-full rounded-md border border-[color:var(--line)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-4 focus:ring-[color:var(--accent-tint)]"
              >
                {paymentMethods.map(
                  (method) => (
                    <option
                      key={method}
                      value={method}
                    >
                      {method}
                    </option>
                  )
                )}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={updatePayment}
            disabled={
              isSavingPayment ||
              !paymentChanged || (paymentStatus === "Paid" && !hasWeight)
            }
            className="mt-3 rounded-md bg-[color:var(--ok-fg)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[color:var(--ok-fg)] disabled:cursor-not-allowed disabled:bg-[color:#c4e2d3]"
          >
            {isSavingPayment
              ? "Saving..."
              : "Save payment"}
          </button>
        </div>
      </div>

      <div className="mt-5 border-t border-[color:var(--line)] pt-4">
        <div className="grid gap-3 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-[color:var(--ink-faint)]">
              Current status
            </p>

            <p className="mt-1 font-semibold text-[color:var(--ink)]">
              {order.status}
            </p>
          </div>

          <div>
            <p className="text-xs text-[color:var(--ink-faint)]">
              Current weight
            </p>

            <p className="mt-1 font-semibold text-[color:var(--ink)]">
              {order.weight
                ? `${order.weight} kg`
                : "Not recorded"}
            </p>
          </div>

          <div>
            <p className="text-xs text-[color:var(--ink-faint)]">
              Current amount
            </p>

            <p className="mt-1 font-semibold text-[color:var(--ink)]">
              ₱
              {Number(
                order.total_amount ?? 0
              ).toLocaleString("en-PH", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
          </div>

          <div>
            <p className="text-xs text-[color:var(--ink-faint)]">
              Payment
            </p>

            <p className="mt-1 font-semibold text-[color:var(--ink)]">
              {order.payment_status}
              {order.payment_status ===
                "Paid" &&
              order.payment_method
                ? ` · ${order.payment_method}`
                : ""}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function OrderCard({ order, onManage }: { order: Order; onManage: () => void }) {
  const onDelivery = order.status === "Ready for Delivery" && order.delivery_run?.status === "Started";
  return <article className="rounded-md border border-[color:var(--line)] bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-[color:var(--ink)]">{order.order_number}</h3><p className="mt-1 text-sm text-[color:var(--ink)]">{order.user?.name ?? "Unknown customer"}</p></div><StatusBadge status={onDelivery ? "Out on delivery" : order.status} /></div>
    <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-[color:var(--ink-muted)]">Service / weight</dt><dd className="mt-1 text-[color:var(--ink)]">{order.service_type} · {order.weight ? `${order.weight} kg` : "Weight needed"}</dd></div><div><dt className="text-[color:var(--ink-muted)]">Zone</dt><dd className="mt-1 text-[color:var(--ink)]">{order.address?.delivery_zone?.name ?? order.address?.zone ?? "Unassigned"}</dd></div><div><dt className="text-[color:var(--ink-muted)]">Amount</dt><dd className="mt-1 font-semibold">₱{Number(order.total_amount).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</dd></div><div><dt className="text-[color:var(--ink-muted)]">Payment</dt><dd className="mt-1">{order.payment_status}{order.payment_status === "Paid" && order.payment_method ? ` via ${order.payment_method}` : ""}</dd></div></dl>
    <button type="button" onClick={onManage} aria-label={`Manage order ${order.order_number}`} className="mt-4 min-h-11 w-full rounded border border-[color:var(--accent-line)] px-4 py-2 font-semibold text-[color:var(--accent)] focus-visible:outline-2 focus-visible:outline-blue-600">Manage order</button>
  </article>;
}

function OrderRow({
  order,
  onManage,
}: {
  order: Order;
  onManage: () => void;
}) {
  const amount = Number(
    order.total_amount ?? 0
  );

  return (
    <tr className="border-b border-[color:var(--line)] last:border-b-0 hover:bg-[color:var(--surface-sunken)]">
      <td className="px-3 py-2.5">
        <p className="whitespace-nowrap font-semibold text-[color:var(--ink)]">
          {order.order_number}
        </p>

        <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
          {formatDate(order.created_at)}
        </p>
      </td>

      <td className="px-3 py-2.5">
        <p className="font-medium text-[color:var(--ink)]">
          {order.user?.name ??
            "Unknown customer"}
        </p>

        <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
          {order.user?.phone ??
            order.user?.email ??
            "—"}
        </p>
      </td>

      <td className="px-3 py-2.5 text-sm text-[color:var(--ink-muted)]">
        {order.service_type}
      </td>

      <td className="px-3 py-2.5 text-sm text-[color:var(--ink-muted)]">
        {order.weight
          ? `${order.weight} kg`
          : "—"}
      </td>

      <td className="whitespace-nowrap px-3 py-2.5 text-sm text-[color:var(--ink-muted)]">
        {order.address?.delivery_zone?.name ??
          order.address?.zone ??
          "Unassigned"}
      </td>

      <td className="px-3 py-2.5">
        <StatusBadge status={order.status} />
      </td>

      <td className="px-3 py-2.5">
        <div>
          <PaymentBadge
            status={order.payment_status}
          />

          {order.payment_status === "Paid" &&
            order.payment_method && (
              <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
                {order.payment_method}
              </p>
            )}
        </div>
      </td>

      <td className="px-3 py-2.5 text-right font-semibold text-[color:var(--ink)]">
        ₱
        {amount.toLocaleString("en-PH", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}
      </td>

      <td className="px-3 py-2.5 text-right">
        <button
          type="button"
          onClick={onManage}
          className="rounded border border-[color:var(--accent-line)] bg-white px-3 py-2 text-xs font-semibold text-[color:var(--accent)] transition hover:bg-[color:var(--accent-tint)]"
        >
          Manage
        </button>
      </td>
    </tr>
  );
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  const style =
    status === "Delivered"
      ? "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)]"
      : status === "Ready for Delivery"
        ? "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)]"
        : status === "Processing"
          ? "bg-[color:var(--accent-tint)] text-[color:var(--accent)]"
          : status === "Picked Up"
            ? "bg-[color:var(--hold-bg)] text-[color:var(--hold-fg)]"
            : status === "Confirmed"
              ? "bg-[color:var(--accent-tint)] text-[color:var(--accent)]"
              : "bg-[color:var(--warn-bg)] text-[color:var(--warn-fg)]";

  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${style}`}
    >
      {status}
    </span>
  );
}

function PaymentBadge({
  status,
}: {
  status: string;
}) {
  const isPaid = status === "Paid";

  return (
    <span
      className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${
        isPaid
          ? "bg-[color:var(--ok-bg)] text-[color:var(--ok-fg)]"
          : "bg-[color:var(--warn-bg)] text-[color:var(--warn-fg)]"
      }`}
    >
      {status}
    </span>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-PH", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}