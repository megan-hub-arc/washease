"use client";

import { useEffect, useState } from "react";

export type RequestedTimes = { pickup: string; delivery: string };

/** Philippine local time as the value a datetime-local input expects. */
function manilaNow(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const get = (type: string) => parts.find(part => part.type === type)?.value ?? "00";

  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export default function RequestedTimeFields({ value, onChange, disabled = false }: {
  value: RequestedTimes; onChange: (value: RequestedTimes) => void; disabled?: boolean;
}) {
  /*
   * A pickup cannot be requested for a time that has already passed — nobody
   * can collect laundry from yesterday. Setting `min` makes the browser's own
   * calendar grey those dates out and refuse them, so the rule is visible in
   * the picker rather than only in an error message after submitting.
   */
  const [earliest, setEarliest] = useState(manilaNow);

  useEffect(() => {
    const tick = setInterval(() => setEarliest(manilaNow()), 60_000);

    return () => clearInterval(tick);
  }, []);

  // Delivery comes back after the pickup, so it can never be earlier than one.
  const earliestDelivery = value.pickup && value.pickup > earliest ? value.pickup : earliest;

  const input = "mt-1 w-full rounded-md border border-[color:var(--line-strong)] px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-[color:var(--accent)] disabled:bg-[color:var(--surface-hover)]";

  return <fieldset disabled={disabled} className="space-y-3">
    <legend className="text-sm font-semibold text-[color:var(--ink)]">Requested times (optional)</legend>
    <div className="grid gap-4 md:grid-cols-2">
      <label className="text-sm font-medium text-[color:var(--ink)]">Pickup date and time
        <input
          type="datetime-local"
          className={input}
          min={earliest}
          value={value.pickup}
          onChange={event => onChange({ ...value, pickup: event.target.value })}
        />
      </label>
      <label className="text-sm font-medium text-[color:var(--ink)]">Delivery date and time
        <input
          type="datetime-local"
          className={input}
          min={earliestDelivery}
          value={value.delivery}
          onChange={event => onChange({ ...value, delivery: event.target.value })}
        />
      </label>
    </div>
    <p className="text-xs text-[color:var(--ink-muted)]">All times are Philippine time (PHT). Dates that have already passed cannot be chosen, and delivery must come after pickup. Requests are subject to staff review and laundry processing time. Leave blank if no time was requested.</p>
  </fieldset>;
}
