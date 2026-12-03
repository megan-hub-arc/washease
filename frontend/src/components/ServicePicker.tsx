"use client";

import WorkspaceIcon, { type IconName } from "@/components/WorkspaceIcon";

export type PickableService = {
  id: number;
  name: string;
  pricing_type: string;
  rate: string | number;
  is_delivery?: boolean;
};

function peso(value: number): string {
  return `₱${value.toFixed(2)}`;
}

/**
 * Services are named by each shop, so the glyph is matched on what the name
 * says rather than on an id the shop never sees. Anything unrecognised falls
 * back to the basket, which is true of every service a laundry sells.
 */
export function glyphFor(service: PickableService): IconName {
  if (service.is_delivery) return "deliveries";
  const name = service.name.toLowerCase();
  if (name.includes("wash")) return "wash";
  if (name.includes("dry")) return "dry";
  if (name.includes("fold")) return "fold";
  if (name.includes("press") || name.includes("iron")) return "press";
  if (name.includes("deliver") || name.includes("pickup")) return "deliveries";
  return "orders";
}

/**
 * Lets a shop's services be chosen in any combination, rather than as one
 * fixed package. Shows what is payable now and what still depends on weight,
 * because per-kilo lines cannot be priced until the laundry is weighed.
 */
export default function ServicePicker({
  services,
  selectedIds,
  onChange,
  disabled = false,
  idPrefix = "service",
}: {
  services: PickableService[];
  selectedIds: number[];
  onChange: (next: number[]) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const chosen = services.filter((service) => selectedIds.includes(service.id));

  const fixedTotal = chosen
    .filter((service) => service.pricing_type !== "per_kg")
    .reduce((sum, service) => sum + Number(service.rate), 0);

  const perKgTotal = chosen
    .filter((service) => service.pricing_type === "per_kg")
    .reduce((sum, service) => sum + Number(service.rate), 0);

  function toggle(id: number) {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((value) => value !== id)
        : [...selectedIds, id]
    );
  }

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="text-sm font-medium text-[color:var(--ink)]">
        Services
        <span className="ml-1 font-normal text-[color:var(--ink-muted)]">
          — choose any combination
        </span>
      </legend>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {services.map((service) => {
          const isChosen = selectedIds.includes(service.id);
          const perKg = service.pricing_type === "per_kg";

          return (
            <label
              key={service.id}
              htmlFor={`${idPrefix}-${service.id}`}
              className="service-option"
              data-chosen={isChosen}
            >
              <input
                id={`${idPrefix}-${service.id}`}
                type="checkbox"
                checked={isChosen}
                onChange={() => toggle(service.id)}
                className="sr-only"
              />
              <span className="service-glyph" aria-hidden="true">
                {isChosen ? (
                  <WorkspaceIcon name="check" className="h-[17px] w-[17px]" />
                ) : (
                  <WorkspaceIcon name={glyphFor(service)} className="h-[17px] w-[17px]" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-medium text-[color:var(--ink)]">
                    {service.name}
                  </span>
                  <span className="service-price text-[13px] text-[color:var(--ink)]">
                    {peso(Number(service.rate))}
                  </span>
                </span>
                <span className="flex items-baseline justify-between gap-2">
                  <span className="service-unit">
                    {perKg ? "charged by weight" : "flat rate"}
                  </span>
                  <span className="service-unit">{perKg ? "per kg" : "per order"}</span>
                </span>
              </span>
            </label>
          );
        })}
      </div>

      {chosen.length > 0 && (
        <p className="mt-3 text-sm text-[color:var(--ink)]">
          {perKgTotal > 0 ? (
            <>
              <strong>{peso(perKgTotal)} per kg</strong>
              {fixedTotal > 0 && <> plus <strong>{peso(fixedTotal)}</strong></>}
              . Final amount is set once the laundry is weighed.
            </>
          ) : (
            <>
              Total <strong>{peso(fixedTotal)}</strong>.
            </>
          )}
        </p>
      )}
    </fieldset>
  );
}
