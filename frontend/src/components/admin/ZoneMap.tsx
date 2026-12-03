"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapBand = {
  id: number;
  name: string;
  priority_order: number;
  radius_km: number | null;
  is_catch_all: boolean;
  is_active: boolean;
};

export type MapAddress = {
  id: number;
  label: string | null;
  address: string;
  barangay: string | null;
  customer: string | null;
  delivery_zone_id: number | null;
  delivery_zone_name: string | null;
  latitude: number | null;
  longitude: number | null;
  position_source: "address" | "barangay" | null;
  distance_km: number | null;
};

export type MapBarangay = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
};

export type ZoneMapData = {
  shop: { name: string; latitude: number | null; longitude: number | null } | null;
  bands: MapBand[];
  barangays: MapBarangay[];
  addresses: MapAddress[];
  unplaced_count: number;
};

export type PickMode = "none" | "shop" | "barangay";

/**
 * Band colours, innermost first. Chosen to stay distinguishable against both
 * the street tiles and a blank background, since the tiles may not load.
 */
// Sequential, not categorical: a band further from the shop reads lighter,
// so the rings are legible as distance rather than as unrelated categories.
const BAND_COLORS = ["#0b4f5e", "#1d7f93", "#4aa8ba", "#8fbcc6", "#a79d93"];

function bandColor(bands: MapBand[], zoneId: number | null): string {
  if (zoneId === null) return "#85929d";
  const index = bands.findIndex((band) => band.id === zoneId);
  return index === -1 ? "#85929d" : BAND_COLORS[index % BAND_COLORS.length];
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}

export default function ZoneMap({
  data,
  pickMode = "none",
  onPick,
  height = 460,
}: {
  data: ZoneMapData;
  pickMode?: PickMode;
  onPick?: (latitude: number, longitude: number) => void;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const overlayRef = useRef<LayerGroup | null>(null);
  const pickRef = useRef<{ mode: PickMode; onPick?: (lat: number, lng: number) => void }>({
    mode: pickMode,
    onPick,
  });

  // Keep the click handler reading current props without rebuilding the map.
  useEffect(() => {
    pickRef.current = { mode: pickMode, onPick };
  }, [pickMode, onPick]);

  // Create the map once. Leaflet touches `window`, so this only ever runs in
  // the browser — the component is loaded with ssr disabled.
  useEffect(() => {
    let cancelled = false;

    async function createMap() {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: [8.9475, 125.5406],
        zoom: 13,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);

      L.control.scale({ imperial: false }).addTo(map);

      map.on("click", (event: { latlng: { lat: number; lng: number } }) => {
        const { mode, onPick: handler } = pickRef.current;
        if (mode === "none" || !handler) return;
        handler(event.latlng.lat, event.latlng.lng);
      });

      mapRef.current = map;
      overlayRef.current = L.layerGroup().addTo(map);
      // The container is often sized by CSS after mount; without this the
      // tiles render into a stale viewport and appear as grey blocks.
      setTimeout(() => map.invalidateSize(), 0);
    }

    createMap();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
  }, []);

  // Redraw everything whenever the data changes.
  useEffect(() => {
    let cancelled = false;

    async function draw() {
      const L = await import("leaflet");
      const map = mapRef.current;
      const overlay = overlayRef.current;
      if (cancelled || !map || !overlay) return;

      overlay.clearLayers();

      const shopLat = data.shop?.latitude ?? null;
      const shopLng = data.shop?.longitude ?? null;
      const hasShop = shopLat !== null && shopLng !== null;

      if (hasShop) {
        const radiusBands = data.bands
          .filter((band) => band.is_active && band.radius_km !== null)
          .sort((a, b) => (b.radius_km ?? 0) - (a.radius_km ?? 0));

        // Widest first so the smaller rings draw on top of them.
        radiusBands.forEach((band) => {
          L.circle([shopLat, shopLng], {
            radius: (band.radius_km ?? 0) * 1000,
            color: bandColor(data.bands, band.id),
            weight: 2,
            fillColor: bandColor(data.bands, band.id),
            fillOpacity: 0.06,
          })
            .bindTooltip(`${band.name} — within ${band.radius_km} km`, { sticky: true })
            .addTo(overlay);
        });

        L.marker([shopLat, shopLng], {
          icon: L.divIcon({
            className: "",
            html:
              '<div style="width:18px;height:18px;border-radius:50%;background:#b3321f;' +
              'border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.4)"></div>',
            iconSize: [18, 18],
            iconAnchor: [9, 9],
          }),
          zIndexOffset: 1000,
        })
          .bindTooltip(data.shop?.name ?? "Shop", { permanent: false })
          .addTo(overlay);
      }

      // Addresses without their own pin sit exactly on their barangay's point,
      // so drawing each one would stack identical markers and imply a precision
      // the data does not have. They are counted on the barangay instead.
      const perBarangay = new Map<string, number>();
      data.addresses.forEach((address) => {
        if (address.position_source !== "barangay" || address.barangay === null) return;
        const key = address.barangay.trim().toLowerCase();
        perBarangay.set(key, (perBarangay.get(key) ?? 0) + 1);
      });

      data.barangays.forEach((barangay) => {
        const count = perBarangay.get(barangay.name.trim().toLowerCase()) ?? 0;
        const label = count > 0 ? String(count) : "";

        L.marker([barangay.latitude, barangay.longitude], {
          icon: L.divIcon({
            className: "",
            html:
              '<div style="display:flex;align-items:center;justify-content:center;' +
              'min-width:22px;height:22px;padding:0 5px;border-radius:11px;background:#17222b;' +
              'color:#fff;border:2px solid #fff;font:600 11px system-ui;' +
              'box-shadow:0 0 0 1px rgba(0,0,0,.3)">' +
              escapeHtml(label) +
              "</div>",
            iconSize: [22, 22],
            iconAnchor: [11, 11],
          }),
        })
          .bindTooltip(
            count > 0
              ? `Barangay ${escapeHtml(barangay.name)} — ${count} address${count === 1 ? "" : "es"} placed here`
              : `Barangay ${escapeHtml(barangay.name)} — no addresses`,
            { sticky: true }
          )
          .addTo(overlay);
      });

      // Only addresses with coordinates of their own are drawn individually.
      const placed = data.addresses.filter(
        (address) =>
          address.latitude !== null &&
          address.longitude !== null &&
          address.position_source === "address"
      );

      placed.forEach((address) => {
        const color = bandColor(data.bands, address.delivery_zone_id);
        const lines = [
          `<strong>${escapeHtml(address.customer ?? "Customer")}</strong>`,
          escapeHtml(address.address),
          address.delivery_zone_name
            ? `Zone: ${escapeHtml(address.delivery_zone_name)}`
            : "No zone assigned",
          address.distance_km !== null ? `${address.distance_km} km from shop` : "",
        ].filter(Boolean);

        L.circleMarker([address.latitude as number, address.longitude as number], {
          radius: 6,
          color: "#ffffff",
          weight: 1.5,
          fillColor: color,
          fillOpacity: 0.95,
        })
          .bindPopup(lines.join("<br>"))
          .addTo(overlay);
      });

      // Frame the shop and everything plotted around it.
      const points: [number, number][] = [];
      if (hasShop) points.push([shopLat as number, shopLng as number]);
      data.addresses.forEach((address) => {
        if (address.latitude === null || address.longitude === null) return;
        points.push([address.latitude, address.longitude]);
      });
      data.barangays.forEach((barangay) =>
        points.push([barangay.latitude, barangay.longitude])
      );

      if (points.length > 1) {
        map.fitBounds(L.latLngBounds(points).pad(0.2));
      } else if (points.length === 1) {
        map.setView(points[0], 15);
      }
    }

    draw();

    return () => {
      cancelled = true;
    };
  }, [data]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%", borderRadius: 8, zIndex: 0 }}
      aria-label="Delivery zone map"
    />
  );
}
