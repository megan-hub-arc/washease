"use client";

import ServicePicker from "@/components/ServicePicker";

import { WashEaseMark } from "@/components/Wordmark";
import WorkspaceIcon from "@/components/WorkspaceIcon";
import CustomerLiveUpdates from "@/components/CustomerLiveUpdates";
import CustomerAccount from "@/components/CustomerAccount";
import RequestedTimeFields from "@/components/RequestedTimeFields";
import { requestTimestamp, requestedTimeLabel } from "@/lib/requested-times";
import { API_URL } from "@/lib/api";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
};

type Address = {
  id: number;
  label: string | null;
  address: string;
  zone: string | null;
  notes: string | null;
  delivery_zone_id: number | null;
};

type Service = {
  id: number;
  name: string;
  pricing_type: "per_kg" | "fixed";
  rate: string;
  is_active: boolean;
};

type Order = {
  id: number;
  order_number: string;
  service_type: string;
  weight: string | null;
  total_amount: string;
  status: string;
  payment_status: string;
  payment_preference: string | null;
  payment_method: string | null;
  delivery_run?: { status: string; rider: { name: string; phone: string | null } } | null;
  delivery_status: string;
  requested_at: string | null;
  pickup_requested_at: string | null;
  delivery_requested_at: string | null;
};

export default function CustomerPage() {
  const router = useRouter();

  const [section, setSection] = useState("Home");
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [highlightedOrders, setHighlightedOrders] = useState<number[]>([]);
  useEffect(() => {
    if (!highlightedOrders.length) return;
    const timer = window.setTimeout(() => setHighlightedOrders([]), 10000);
    return () => window.clearTimeout(timer);
  }, [highlightedOrders]);
  const [user, setUser] = useState<User | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [orderFilter, setOrderFilter] = useState("Active");
  const [refreshingOrders, setRefreshingOrders] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isBooking, setIsBooking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [selectedServiceIds, setSelectedServiceIds] = useState<number[]>([]);
  const [paymentPreference, setPaymentPreference] = useState("Cash");
  const [requestedTimes, setRequestedTimes] = useState({ pickup: "", delivery: "" });
  const [bookingNotes, setBookingNotes] = useState("");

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

    if (
      parsedUser.role === "admin" ||
      parsedUser.role === "staff"
    ) {
      router.replace("/dashboard");
      return;
    }

    if (parsedUser.role !== "customer") {
      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");
      router.replace("/");
      return;
    }

    async function loadCustomerData() {
      try {
        const headers = {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        };

        const [
          profileResponse,
          addressesResponse,
          servicesResponse,
          ordersResponse,
        ] = await Promise.all([
          fetch(`${API_URL}/customer/profile`, { headers }),
          fetch(`${API_URL}/addresses`, { headers }),
          fetch(`${API_URL}/services`, { headers }),
          fetch(`${API_URL}/orders`, { headers }),
        ]);

        if (
          profileResponse.status === 401 ||
          addressesResponse.status === 401 ||
          servicesResponse.status === 401 ||
          ordersResponse.status === 401
        ) {
          localStorage.removeItem("washease_token");
          localStorage.removeItem("washease_user");
          router.replace("/");
          return;
        }

        if (
          !profileResponse.ok ||
          !addressesResponse.ok ||
          !servicesResponse.ok ||
          !ordersResponse.ok
        ) {
          throw new Error("Unable to load customer information.");
        }

        const profileData = await profileResponse.json();
        const addressesData = await addressesResponse.json();
        const servicesData = await servicesResponse.json();
        const ordersData = await ordersResponse.json();

        const authenticatedUser = profileData.user as User;

        if (
          authenticatedUser.role === "admin" ||
          authenticatedUser.role === "staff"
        ) {
          localStorage.setItem(
            "washease_user",
            JSON.stringify(authenticatedUser)
          );

          router.replace("/dashboard");
          return;
        }

        if (authenticatedUser.role !== "customer") {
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
        setAddresses(Array.isArray(addressesData) ? addressesData : []);
        setServices(Array.isArray(servicesData) ? servicesData : []);
        setOrders(Array.isArray(ordersData) ? ordersData : []);
      } catch (error) {
        if (error instanceof Error) {
          setError(error.message);
        } else {
          setError("Unable to load customer information.");
        }
      } finally {
        setIsLoading(false);
      }
    }

    loadCustomerData();
  }, [router]);

  useEffect(() => {
    const showOrder = () => { setOrderFilter("All"); setSection("Orders"); };
    window.addEventListener("washease:show-customer-order", showOrder);
    return () => window.removeEventListener("washease:show-customer-order", showOrder);
  }, []);

  async function handleBooking(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedAddressId || selectedServiceIds.length === 0) {
      setError("Please select an address and at least one service.");
      return;
    }

    const token = localStorage.getItem("washease_token");

    if (!token) {
      router.replace("/");
      return;
    }

    setIsBooking(true);

    try {
      const response = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          address_id: Number(selectedAddressId),
          service_ids: selectedServiceIds,
          payment_preference: paymentPreference,
          notes: bookingNotes.trim() || null,
          pickup_requested_at: requestTimestamp(requestedTimes.pickup),
          delivery_requested_at: requestTimestamp(requestedTimes.delivery),
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        localStorage.removeItem("washease_token");
        localStorage.removeItem("washease_user");
        router.replace("/");
        return;
      }

      if (!response.ok) {
        if (response.status === 404 || (response.status === 422 && data.errors?.address_id)) {
          setSelectedAddressId("");
          const current = await fetch(`${API_URL}/addresses`, {
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store",
          }).catch(() => null);
          if (current?.status === 401) {
            localStorage.removeItem("washease_token"); localStorage.removeItem("washease_user"); router.replace("/"); return;
          }
          if (current?.ok) {
            const addresses = await current.json().catch(() => null);
            if (Array.isArray(addresses)) setAddresses(addresses);
          }
          throw new Error("The selected address or service is no longer available. Choose a current address and service, then try again. You can add an address in Account.");
        }
        throw new Error(response.status >= 500
          ? "Booking could not be completed. Check your orders before trying again."
          : data.errors ? Object.values(data.errors).flat().join(" ") : "Unable to create booking. Check your details and try again.");
      }

      setOrders((currentOrders) => [
        data.order as Order,
        ...currentOrders,
      ]);

      setSelectedAddressId("");
      setSelectedServiceIds([]);
      setBookingNotes("");
      setRequestedTimes({ pickup: "", delivery: "" });

      setSection("Orders");
      setSuccess(
        `Booking ${data.order.order_number} was created successfully.`
      );
    } catch (error) {
      if (error instanceof Error) {
        setError(error.message);
      } else {
        setError("Unable to create booking.");
      }
    } finally {
      setIsBooking(false);
    }
  }

  async function handleLogout() {
    const token = localStorage.getItem("washease_token");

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
      // Local session is still cleared if the server is unavailable.
    } finally {
      localStorage.removeItem("washease_token");
      localStorage.removeItem("washease_user");
      router.replace("/");
    }
  }

  async function refreshOrders() {
    setRefreshingOrders(true); setError("");
    try {
      const response = await fetch(`${API_URL}/orders`, { headers: { Accept: "application/json", Authorization: `Bearer ${localStorage.getItem("washease_token")}` } });
      if (response.status === 401) { localStorage.removeItem("washease_token"); localStorage.removeItem("washease_user"); router.replace("/"); return; }
      if (!response.ok) throw new Error("Unable to refresh orders. Existing information is still shown; try again.");
      setOrders(await response.json()); setLastRefreshed(new Date().toLocaleTimeString("en-PH"));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to refresh orders."); } finally { setRefreshingOrders(false); }
  }

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-[color:var(--ink-faint)]">
          Loading your WashEase account...
        </p>
      </main>
    );
  }

  const activeOrders = orders.filter(order => order.status !== "Delivered");
  const featuredOrder = activeOrders[0];

  return (
    <main className="laundry-background min-h-screen">
      <header className="border-b border-[color:var(--line)] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
          <div className="flex items-center gap-3">
            <WashEaseMark className="h-8 w-8 shrink-0" />
            <h1 className="display text-[16px] font-bold tracking-[-0.03em] text-[color:var(--ink)]">
              Wash<span className="text-[color:var(--accent)]">Ease</span>
            </h1>

          </div>

          {/* Signing out belongs with the rest of the account, not in the
              header where it is the most prominent thing on every screen. */}
          <button
            type="button"
            onClick={() => { setSection("Account"); window.scrollTo({ top: 0, behavior: "instant" }); }}
            aria-current={section === "Account" ? "page" : undefined}
            className="flex h-10 items-center gap-2 rounded-full border border-[color:var(--line-strong)] py-1 pl-1 pr-3 hover:bg-[color:var(--surface-hover)]"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--accent-tint)] text-[12px] font-bold text-[color:var(--accent)]">
              {(user?.name ?? "?").split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase()}
            </span>
            <span className="text-sm font-medium text-[color:var(--ink)]">Account</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-3xl space-y-5 px-5 pt-6 pb-28">
        <section hidden={section !== "Home"} className="laundry-welcome flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-[color:var(--accent)]">Your laundry, in order</p>
            <h2 className="break-words text-[18px] font-bold tracking-tight text-[color:var(--ink)]">Hi, {user?.name.split(" ")[0] ?? "there"}</h2>
            <p className="mt-1 text-sm text-[color:var(--ink-muted)]">Here’s the latest on your laundry.</p>
          </div>

          {/* Updates live behind the bell rather than in a card of their own,
              so the first screen stays the order and the booking button. */}
          <button
            type="button"
            aria-expanded={updatesOpen}
            aria-controls="customer-updates"
            onClick={() => setUpdatesOpen(open => !open)}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition ${
              updatesOpen
                ? "border-[color:var(--accent)] bg-[color:var(--accent)] text-white"
                : "border-[color:var(--accent-line)] bg-white text-[color:var(--accent)]"
            }`}
          >
            <span className="sr-only">
              {unreadCount > 0 ? `${unreadCount} unread order updates` : "Order updates"}
            </span>
            <WorkspaceIcon name="bell" className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-[color:var(--bad-fg)] px-1 text-[10px] font-bold leading-[18px] text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>
        </section>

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


        <div hidden={section !== "Account"} className="space-y-5">
          {user && <CustomerAccount user={user} addresses={addresses} onProfileSaved={setUser} onAddressesSaved={(updated) => {
            setAddresses(updated);
            if (!updated.some(address => String(address.id) === selectedAddressId)) setSelectedAddressId("");
          }} />}

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md border border-[color:var(--line-strong)] bg-white px-5 font-semibold text-[color:var(--ink)] hover:bg-[color:var(--surface-hover)]"
          >
            <WorkspaceIcon name="signOut" className="h-5 w-5" />
            Sign out
          </button>
        </div>

        <section hidden={section !== "Home"} className="space-y-5">
          {/* The reason anyone opens this app comes first. */}
          <button type="button" onClick={() => setSection("Book")} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[color:var(--accent)] px-5 py-3 font-semibold text-white hover:bg-[color:var(--accent-hover)]"><WorkspaceIcon name="plus" className="h-5 w-5" />Book a pickup</button>
          {featuredOrder ? <article className={`rounded-md border bg-white p-5 shadow-sm ${highlightedOrders.includes(featuredOrder.id) ? "border-[color:#7fc3a3] ring-2 ring-[color:#c4e2d3]" : "border-[color:var(--line)]"}`}>
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-[15px] font-semibold">Your active order</h3><span className="rounded bg-[color:var(--accent-tint)] px-3 py-1.5 text-xs font-semibold text-[color:var(--accent)]">{featuredOrder.delivery_run?.status === "Started" ? "Out on delivery" : featuredOrder.status}</span></div>
            <p className="mt-2 text-sm text-[color:var(--ink-faint)]">{featuredOrder.order_number} · {featuredOrder.service_type}</p>
            <OrderProgressCompact order={featuredOrder} />
            <div className="mt-5 border-t border-[color:var(--line)] pt-4"><p className="text-xs text-[color:var(--ink-faint)]">Requested delivery</p><p className="mt-1 text-sm font-semibold">{requestedTimeLabel(featuredOrder.delivery_requested_at)}</p><p className="mt-1 text-xs text-[color:var(--ink-faint)]">Your requested time; contact the shop to confirm arrangements.</p></div>
            <button type="button" onClick={() => setSection("Orders")} className="mt-4 min-h-11 w-full rounded-md border border-[color:var(--accent-line)] px-4 text-sm font-semibold text-[color:var(--accent)]">View order details{activeOrders.length > 1 ? ` and ${activeOrders.length - 1} other active orders` : ""} →</button>
          </article> : <article className="rounded-md border border-[color:var(--line)] bg-white p-6"><h3 className="text-[15px] font-semibold">Ready for your next laundry day?</h3><p className="mt-2 text-sm leading-6 text-[color:var(--ink-muted)]">No active orders. Book a pickup, or open Orders to review your previous laundry.</p></article>}

        </section>
        {/* Order updates belong beside the orders they are about, not on the
            booking form or the price list. */}
        <div
          id="customer-updates"
          hidden={section === "Home" ? !updatesOpen : section !== "Orders"}
        >
          {user && (
            <CustomerLiveUpdates
              compact={section === "Home"}
              onOrdersUpdated={setOrders}
              onOrderChanges={setHighlightedOrders}
              onUnreadCount={setUnreadCount}
            />
          )}
        </div>
        <section hidden={section !== "Book"} className="rounded-md border border-[color:var(--line)] bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h3 className="text-[15px] font-semibold text-[color:var(--ink)]">
              Book a pickup
            </h3>

            <p className="mt-1 text-sm text-[color:var(--ink-faint)]">
              Choose where we should collect your laundry and the
              service you need.
            </p>
          </div>

          {addresses.length === 0 && <p className="mb-4 text-sm">Add a pickup address first. <button type="button" onClick={() => setSection("Account")} className="font-semibold text-[color:var(--accent)] underline">Open Account</button></p>}
          <form onSubmit={handleBooking} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="booking-address"
                  className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
                >
                  Pickup address
                </label>

                <select
                  id="booking-address"
                  value={selectedAddressId}
                  onChange={(event) =>
                    setSelectedAddressId(event.target.value)
                  }
                  disabled={
                    isBooking || addresses.length === 0
                  }
                  required
                  className="w-full rounded-md border border-[color:var(--line-strong)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:bg-[color:var(--surface-hover)]"
                >
                  <option value="">
                    Select an address
                  </option>

                  {addresses.map((address) => (
                    <option
                      key={address.id}
                      value={address.id}
                    >
                      {address.label
                        ? `${address.label} — ${address.address}`
                        : address.address}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <ServicePicker
                  services={services}
                  selectedIds={selectedServiceIds}
                  onChange={setSelectedServiceIds}
                  disabled={isBooking || services.length === 0}
                  idPrefix="booking-service"
                />
              </div>
            </div>

            <label className="block text-sm font-medium text-[color:var(--ink)]">Payment on delivery
              <select value={paymentPreference} onChange={event => setPaymentPreference(event.target.value)} disabled={isBooking} className="mt-2 w-full rounded-md border border-[color:var(--line-strong)] p-3">
                <option value="Cash">Cash</option><option value="GCash">GCash</option>
              </select>
              <span className="mt-1 block text-xs text-[color:var(--ink-faint)]">Pay the rider outside WashEase. This preference stays fixed after booking; staff confirms the actual method collected.</span>
            </label>
            <RequestedTimeFields value={requestedTimes} onChange={setRequestedTimes} disabled={isBooking} />
            <div>
              <label
                htmlFor="booking-notes"
                className="mb-2 block text-sm font-medium text-[color:var(--ink)]"
              >
                Laundry / pickup instructions
              </label>

              <textarea
                id="booking-notes"
                value={bookingNotes}
                onChange={(event) =>
                  setBookingNotes(event.target.value)
                }
                placeholder="Optional instructions for your laundry pickup"
                rows={3}
                maxLength={500}
                disabled={isBooking}
                className="w-full resize-none rounded-md border border-[color:var(--line-strong)] bg-white px-4 py-3 text-sm text-[color:var(--ink)] outline-none focus:border-[color:var(--accent)] focus:ring-2 focus:ring-[color:var(--accent-tint)] disabled:bg-[color:var(--surface-hover)]"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[color:var(--ink-faint)]">
                For per-kilo services, the final amount is
                calculated after your laundry is weighed.
              </p>

              <button
                type="submit"
                disabled={
                  isBooking ||
                  addresses.length === 0 ||
                  services.length === 0
                }
                className="rounded-md bg-[color:var(--accent)] px-5 py-3 text-sm font-semibold text-white hover:bg-[color:var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-[color:var(--surface-hover)] disabled:text-[color:var(--ink-faint)]"
              >
                {isBooking
                  ? "Booking..."
                  : "Book pickup"}
              </button>
            </div>
          </form>
        </section>

        <section hidden={section !== "Orders"} className="rounded-md border border-[color:var(--line)] bg-white p-5 shadow-sm">
          <h3 className="text-[15px] font-semibold text-[color:var(--ink)]">
            Track your orders
          </h3>

          <div className="mt-4 flex flex-wrap gap-2">{["Active", "Completed", "All"].map(value => <button type="button" key={value} aria-pressed={orderFilter === value} onClick={() => setOrderFilter(value)} className={`rounded border px-4 py-2 text-sm ${orderFilter === value ? "bg-[color:var(--ink)] text-white" : "bg-white"}`}>{value}</button>)}<button type="button" disabled={refreshingOrders} onClick={refreshOrders} className="rounded border px-4 py-2 text-sm">{refreshingOrders ? "Refreshing..." : "Refresh status"}</button></div><p className="mt-2 text-xs text-[color:var(--ink-muted)]">Status reflects information reported by staff. Updates are checked automatically every 15 seconds while this page is visible.{lastRefreshed ? ` Last refreshed at ${lastRefreshed}.` : ""}</p>
          {orders.filter(order => orderFilter === "All" || (orderFilter === "Completed" ? order.status === "Delivered" : order.status !== "Delivered")).length === 0 ? (
            <p className="mt-4 text-sm text-[color:var(--ink-faint)]">
              No orders in this view. Choose All to see your full history.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {orders.filter(order => orderFilter === "All" || (orderFilter === "Completed" ? order.status === "Delivered" : order.status !== "Delivered")).map((order) => (
                <div
                  key={order.id}
                  id={`customer-order-${order.id}`}
                  tabIndex={-1}
                  className={`scroll-mt-24 focus:outline-2 focus:outline-blue-600 space-y-4 rounded-md border p-4 ${highlightedOrders.includes(order.id) ? "border-[color:#7fc3a3] bg-[color:var(--ok-bg)] ring-2 ring-[color:#c4e2d3]" : "border-[color:var(--line)]"}`}
                >
                  <div>
                    <p className="font-semibold text-[color:var(--ink)]">
                      {order.order_number}
                    </p>

                    <p className="text-sm text-[color:var(--ink-faint)]">
                      {order.service_type}
                    </p>
                    <p className="text-xs text-[color:var(--ink-faint)]">Payment preference: {order.payment_preference || "Not recorded"} · {order.payment_status}{order.payment_method ? ` via ${order.payment_method}` : ""}</p>
                    <p className="text-xs text-[color:var(--ink-muted)]">Requested pickup: {requestedTimeLabel(order.pickup_requested_at)}<br />Requested delivery: {requestedTimeLabel(order.delivery_requested_at)}</p>
                    {order.delivery_run && <p className="text-xs text-[color:var(--ink-faint)]">Rider: {order.delivery_run.rider.name} · {order.delivery_run.rider.phone || "Contact the shop"}</p>}
                  </div>

                  <OrderProgress order={order} />
                  <div>
                    {/* The ladder above already marks the stage; this line is
                        only worth printing when the rider is actually out,
                        which the stage list cannot show. */}
                    {order.delivery_run?.status === "Started" && order.status !== "Delivered" && (
                      <p className="text-sm font-medium text-[color:var(--accent)]">Out on delivery now</p>
                    )}

                    <p className="text-sm text-[color:var(--ink-faint)]">
                      {order.weight
                        ? `${order.weight} kg · ₱${Number(
                            order.total_amount
                          ).toFixed(2)}`
                        : Number(order.total_amount) > 0 ? `₱${Number(order.total_amount).toFixed(2)}` : "Final price pending weighing"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <nav aria-label="Customer navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-[color:var(--line)] bg-white pb-[env(safe-area-inset-bottom)] shadow-lg">
        <div className="mx-auto grid max-w-3xl grid-cols-4">
          {([
            { label: "Home", icon: "home" },
            { label: "Book", icon: "plus" },
            { label: "Orders", icon: "orders" },
            { label: "Account", icon: "people" },
          ] as const).map(item => {
            const active = section === item.label;
            const openCount = orders.filter(order => order.status !== "Delivered").length;

            return (
              <button
                key={item.label}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => { setSection(item.label); window.scrollTo({ top: 0, behavior: "instant" }); }}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-3 text-[11px] font-semibold ${
                  active ? "bg-[color:var(--accent-tint)] text-[color:var(--accent)]" : "text-[color:var(--ink-muted)]"
                }`}
              >
                <span className="relative">
                  <WorkspaceIcon name={item.icon} className="h-6 w-6" />
                  {item.label === "Orders" && openCount > 0 && (
                    <span className="absolute -right-2 -top-1 min-w-[16px] rounded-full bg-[color:var(--accent)] px-1 text-[10px] font-bold leading-4 text-white">
                      {openCount}
                    </span>
                  )}
                </span>
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}

function OrderProgressCompact({ order }: { order: Order }) {
  const stages = ["Pending", "Confirmed", "Picked Up", "Processing", "Ready for Delivery", "Delivered"];
  const current = stages.indexOf(order.status);

  return (
    <div className="mt-4">
      <ol aria-label={`Progress for ${order.order_number}`} className="flex items-center gap-1">
        {stages.map((stage, index) => (
          <li
            key={stage}
            aria-current={index === current ? "step" : undefined}
            className="flex min-w-0 flex-1 items-center gap-1"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-full rounded-full ${
                index < current
                  ? "bg-[color:var(--ok-fg)]"
                  : index === current
                    ? "bg-[color:var(--accent)]"
                    : "bg-[color:var(--line)]"
              }`}
            />
            <span className="sr-only">
              {stage}{index === current ? " — current stage" : index < current ? " — done" : ""}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[13px] text-[color:var(--ink-muted)]">
        Stage <strong className="font-semibold text-[color:var(--ink)]">{current + 1} of {stages.length}</strong>
        {" \u00b7 "}
        <span className="font-semibold text-[color:var(--accent)]">{stages[current] ?? order.status}</span>
      </p>
    </div>
  );
}

function OrderProgress({ order }: { order: Order }) {
  const stages = ["Pending", "Confirmed", "Picked Up", "Processing", "Ready for Delivery", "Delivered"];
  const current = stages.indexOf(order.status);
  return <ol aria-label={`Progress for ${order.order_number}`} className="mt-5 space-y-0">{stages.map((stage, index) => <li key={stage} aria-current={index === current ? "step" : undefined} className="relative flex gap-3 pb-4 last:pb-0">
    {index < stages.length - 1 && <span aria-hidden="true" className={`absolute top-6 left-[11px] h-full w-px ${index < current ? "bg-[color:#7fc3a3]" : "bg-[color:var(--line)]"}`} />}
    <span aria-hidden="true" className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${index < current ? "border-[color:var(--ok-fg)] bg-[color:var(--ok-fg)] text-white" : index === current ? "border-[color:var(--accent)] bg-[color:var(--accent-tint)]" : "border-[color:var(--line-strong)] bg-white"}`}>{index < current ? <WorkspaceIcon name="check" className="h-4 w-4" /> : index === current ? <span className="h-2 w-2 rounded-full bg-[color:var(--accent)]" /> : null}</span>
    <span className={`pt-0.5 text-sm ${index === current ? "font-semibold text-[color:var(--accent)]" : index < current ? "text-[color:var(--ink)]" : "text-[color:var(--ink-faint)]"}`}>{stage}{index === current && <span className="ml-2 text-xs font-normal">Current stage</span>}</span>
  </li>)}</ol>;
}
