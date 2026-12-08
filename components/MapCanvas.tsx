"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type { PublicOrder } from "@/lib/types";
import { DROP_POINTS, RESTAURANTS } from "@/lib/data";
import { routeFor } from "@/lib/orders";

export interface FleetRider {
  id: string;
  name: string;
  lat: number;
  lng: number;
  stage?: string;
}

export function MapCanvas({
  order,
  riders = [],
  height = 380,
  compact = false,
}: {
  order?: PublicOrder | null;
  riders?: FleetRider[];
  height?: number;
  compact?: boolean;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const riderRef = useRef<any>(null);
  const fleetRef = useRef<any>(null);
  const LRef = useRef<any>(null);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box.current || mapRef.current) return;
      LRef.current = L;

      const map = L.map(box.current, {
        center: [12.945, 80.16],
        zoom: 12,
        zoomControl: !compact,
        attributionControl: true,
        scrollWheelZoom: false,
      });
      mapRef.current = map!;

      // Keyless dark basemap (Esri Dark Gray Canvas). No API key, no watermark.
      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
        {
          maxZoom: 16,
          attribution: "Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ",
        }
      ).addTo(map);

      layerRef.current = L.layerGroup().addTo(map);
      riderRef.current = L.layerGroup().addTo(map);
      fleetRef.current = L.layerGroup().addTo(map);
      drawStatic();
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function kitchenIcon(active: boolean) {
    const L = LRef.current;
    return L.divIcon({
      className: "",
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      html: `<div style="width:14px;height:14px;border-radius:4px;background:${active ? "#ffb03a" : "rgba(255,255,255,0.35)"};box-shadow:0 0 0 4px ${active ? "rgba(255,176,58,0.18)" : "rgba(255,255,255,0.06)"}"></div>`,
    });
  }

  function hubIcon() {
    const L = LRef.current;
    return L.divIcon({
      className: "",
      iconSize: [24, 24],
      iconAnchor: [12, 12],
      html: `<div style="width:20px;height:20px;border-radius:50%;background:#46e0a1;border:2px solid rgba(70,224,161,0.5);box-shadow:0 0 0 10px rgba(70,224,161,0.14)"></div>`,
    });
  }

  function drawStatic() {
    const L = LRef.current;
    const map = mapRef.current;
    if (!L || !map || !layerRef.current) return;
    layerRef.current.clearLayers();

    const route = routeFor(order?.restaurantIds[0] ?? "r1");
    const latlngs = route.map((p) => [p.lat, p.lng]);
    L.polyline(latlngs, { color: "#ff6a00", weight: 5, opacity: 0.85, lineCap: "round" }).addTo(layerRef.current);
    L.polyline(latlngs, { color: "#ffb03a", weight: 1.5, opacity: 0.5, dashArray: "6 8" }).addTo(layerRef.current);

    for (const r of RESTAURANTS) {
      const active = order?.restaurantIds?.includes(r.id);
      L.marker([r.lat, r.lng], { icon: kitchenIcon(Boolean(active)), title: r.name })
        .bindPopup(`<b>${r.name}</b><br/>${r.area} · ${r.batchEtaMins} min batch`)
        .addTo(layerRef.current);
    }

    for (const d of DROP_POINTS) {
      L.marker([d.lat, d.lng], { icon: hubIcon(), title: d.name })
        .bindPopup(`<b>${d.name}</b><br/>${d.walkMins} min walk · ${d.host}`)
        .addTo(layerRef.current);
    }

    if (order) {
      map.fitBounds(L.latLngBounds(latlngs).pad(0.25), { animate: false });
    } else {
      map.setView([12.945, 80.16], 12);
    }
  }

  // Redraw markers when the order or its position changes.
  useEffect(() => {
    drawStatic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.restaurantIds?.[0]]);

  useEffect(() => {
    const L = LRef.current;
    if (!L || !mapRef.current || !riderRef.current || !order) return;
    const pos: [number, number] = [order.riderLat, order.riderLng];
    if (!riderRef.current.getLayers().length) {
      const icon = L.divIcon({
        className: "",
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `<div style="width:30px;height:30px;border-radius:50%;background:#ff6a00;border:3px solid #fff;display:grid;place-items:center;box-shadow:0 0 0 12px rgba(255,106,0,0.18)"><span style="font-size:14px">🛵</span></div>`,
      });
      L.marker(pos, { icon, zIndexOffset: 1000 })
        .bindPopup(`<b>${order.rider?.name ?? "Rider"}</b><br/>Batch of ${order.headcount}`)
        .addTo(riderRef.current);
    } else {
      const marker = riderRef.current.getLayers()[0];
      marker.setLatLng(pos);
    }
    mapRef.current.panTo(pos, { animate: true, duration: 1.1 });
  }, [order?.riderLat, order?.riderLng, order?.id, order?.rider?.name, order?.headcount]);

  // Ops fleet: every active rider at once.
  useEffect(() => {
    const L = LRef.current;
    if (!L || !fleetRef.current) return;
    fleetRef.current.clearLayers();
    for (const r of riders) {
      const icon = L.divIcon({
        className: "",
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        html: `<div style="width:22px;height:22px;border-radius:50%;background:#8c7cff;border:2px solid #fff;display:grid;place-items:center;font-size:11px">🛵</div>`,
      });
      L.marker([r.lat, r.lng], { icon })
        .bindPopup(`<b>${r.name}</b><br/>${r.stage ?? "en route"}`)
        .addTo(fleetRef.current);
    }
  }, [riders]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[#0a0c10]" style={{ height }}>
      <div ref={box} className="h-full w-full" style={{ background: "#0a0c10" }} />
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[500] flex items-start justify-between gap-2">
        <span className="pill !bg-black/60 !backdrop-blur-md">
          <span className="live-dot" />
          Live map · Chennai
        </span>
        {order && (
          <span className="pill pill-brand !bg-black/70 !backdrop-blur-md">
            {order.stage === "DELIVERED" ? "Delivered" : `${order.minutesLeft} min out`}
          </span>
        )}
      </div>
      <div className="pointer-events-none absolute bottom-1 right-1 z-[500] text-[9px] text-white/35">
        Tiles © Esri · OpenStreetMap data
      </div>
    </div>
  );
}
