"use client";

import { API_URL } from "@/lib/api";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PickMode, ZoneMapData } from "./ZoneMap";

// Leaflet reaches for `window` as soon as it loads, so the map never renders
// on the server.
const ZoneMap = dynamic(() => import("./ZoneMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[460px] items-center justify-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc] text-sm text-[#64748b]">
      Loading map…
    </div>
  ),
});

const BAND_COLORS = ["#1d4ed8", "#0f766e", "#b45309", "#7c2d12", "#581c87"];

function authHeaders(): HeadersInit {
  const token =
    typeof window === "undefined" ? null : localStorage.getItem("washease_token");

  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${token ?? ""}`,
  };
}

export default function ZoneMapPanel() {
  const [data, setData] = useState<ZoneMapData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pickMode, setPickMode] = useState<PickMode>("none");
  const [barangayName, setBarangayName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // Fetching is kept free of state updates so the caller decides whether the
  // result is still wanted — an unmount mid-request must not set state.
  const fetchMap = useCallback(async (): Promise<ZoneMapData> => {
    const response = await fetch(`${API_URL}/staff/zone-map`, {
      headers: authHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Unable to load the zone map (${response.status}).`);
    }

    return response.json();
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const next = await fetchMap();
        if (cancelled) return;
        setData(next);
        setError("");
      } catch (caught) {
        if (cancelled) return;
        setError(
          caught instanceof Error ? caught.message : "Unable to load the zone map."
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchMap]);

  const handlePick = useCallback(
    async (latitude: number, longitude: number) => {
      if (isSaving) return;
      setIsSaving(true);
      setNotice("");
      setError("");

      try {
        if (pickMode === "shop") {
          const response = await fetch(`${API_URL}/staff/shop-location`, {
            method: "PUT",
            headers: authHeaders(),
            body: JSON.stringify({ latitude, longitude }),
          });
          if (!response.ok) throw new Error("Could not save the shop location.");
          setNotice(
            "Shop location saved. Every band is measured from this point."
          );
        } else if (pickMode === "barangay") {
          const name = barangayName.trim();
          if (name === "") {
            setError("Type the barangay name first, then click its location.");
            return;
          }
          const response = await fetch(`${API_URL}/staff/barangays`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ name, latitude, longitude }),
          });
          if (!response.ok) throw new Error(`Could not pin ${name}.`);
          setNotice(
            `${name} pinned. Addresses recorded in ${name} can now be placed.`
          );
          setBarangayName("");
        }

        setPickMode("none");
        setData(await fetchMap());
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Could not save that.");
      } finally {
        setIsSaving(false);
      }
    },
    [barangayName, fetchMap, isSaving, pickMode]
  );

  const placedCount = useMemo(
    () => (data?.addresses ?? []).filter((address) => address.latitude !== null).length,
    [data]
  );

  const activeBands = useMemo(
    () => (data?.bands ?? []).filter((band) => band.is_active),
    [data]
  );

  const hasShop =
    data?.shop?.latitude !== null && data?.shop?.latitude !== undefined;

  return (
    <section className="overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e8f0] px-5 py-4">
        <div>
          <h2 className="font-semibold text-[#0f172a]">Service area map</h2>
          <p className="mt-0.5 text-sm text-[#64748b]">
            Zones are distance bands measured in a straight line from the shop.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPickMode(pickMode === "shop" ? "none" : "shop");
              setNotice(
                pickMode === "shop" ? "" : "Click the map to place the shop."
              );
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
              pickMode === "shop"
                ? "bg-[#0f172a] text-white"
                : "border border-[#cbd5e1] text-[#0f172a]"
            }`}
          >
            {pickMode === "shop" ? "Click the map…" : "Set shop location"}
          </button>

          <div className="flex items-center gap-1.5">
            <input
              id="barangay-name"
              value={barangayName}
              onChange={(event) => setBarangayName(event.target.value)}
              placeholder="Barangay name"
              className="w-40 rounded-lg border border-[#cbd5e1] px-2.5 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                setPickMode(pickMode === "barangay" ? "none" : "barangay");
                setNotice(
                  pickMode === "barangay"
                    ? ""
                    : "Click where that barangay sits."
                );
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                pickMode === "barangay"
                  ? "bg-[#0f172a] text-white"
                  : "border border-[#cbd5e1] text-[#0f172a]"
              }`}
            >
              {pickMode === "barangay" ? "Click the map…" : "Pin barangay"}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="border-b border-red-200 bg-red-50 px-5 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && !error && (
        <div role="status" className="border-b border-sky-200 bg-sky-50 px-5 py-2.5 text-sm text-sky-800">
          {notice}
        </div>
      )}
      {!isLoading && !hasShop && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-sm text-amber-900">
          The shop has no location yet, so no address can be zoned automatically.
          Use <strong>Set shop location</strong> to place it.
        </div>
      )}

      <div className="p-5">
        {isLoading || data === null ? (
          <div className="flex h-[460px] items-center justify-center rounded-lg border border-[#e2e8f0] bg-[#f8fafc] text-sm text-[#64748b]">
            Loading map…
          </div>
        ) : (
          <ZoneMap data={data} pickMode={pickMode} onPick={handlePick} />
        )}

        {data !== null && (
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {activeBands.map((band, index) => (
              <span key={band.id} className="inline-flex items-center gap-1.5 text-[#334155]">
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ background: BAND_COLORS[index % BAND_COLORS.length] }}
                />
                {band.name}
                <span className="text-[#64748b]">
                  {band.is_catch_all
                    ? "everything further out"
                    : band.radius_km === null
                      ? "no radius set"
                      : `within ${band.radius_km} km`}
                </span>
              </span>
            ))}
          </div>
        )}

        {data !== null && (
          <p className="mt-3 text-sm text-[#64748b]">
            {placedCount} of {data.addresses.length} addresses plotted.
            {data.unplaced_count > 0 && (
              <>
                {" "}
                <strong className="text-[#b45309]">
                  {data.unplaced_count} cannot be placed
                </strong>{" "}
                — their barangay has no pin and they have no coordinates of their own.
              </>
            )}
          </p>
        )}
      </div>
    </section>
  );
}
