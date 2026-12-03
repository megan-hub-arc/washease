"use client";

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

          return (
            <label
              key={service.id}
              htmlFor={`${idPrefix}-${service.id}`}
              className={`flex cursor-pointer items-start gap-2.5 rounded border px-3 py-2.5 text-sm ${
                isChosen
                  ? "border-[color:var(--ink)] bg-[color:var(--surface-hover)]"
                  : "border-[color:var(--line-strong)] bg-white"
              }`}
            >
              <input
                id={`${idPrefix}-${service.id}`}
                type="checkbox"
                checked={isChosen}
                onChange={() => toggle(service.id)}
                className="mt-0.5 h-4 w-4"
              />
              <span className="min-w-0">
                <span className="block font-medium text-[color:var(--ink)]">
                  {service.name}
                </span>
                <span className="block text-[color:var(--ink-muted)]">
                  {peso(Number(service.rate))}{" "}
                  {service.pricing_type === "per_kg" ? "per kg" : "per order"}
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
