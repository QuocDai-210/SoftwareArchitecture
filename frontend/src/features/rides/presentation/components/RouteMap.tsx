"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import type { Point, RoadRoute, Simulation } from "../../domain/models";

export function RouteMap({
  mapKey,
  pickup,
  destination,
  route,
  simulation,
  showNearbyDrivers = false,
  loadNearbyDrivers,
  onSelect,
  onLocate,
  locateLabel = "Xem toàn tuyến",
  busy = false,
}: {
  mapKey: string;
  pickup: Point | null;
  destination: Point | null;
  route?: RoadRoute | null;
  simulation: Simulation | null;
  showNearbyDrivers?: boolean;
  loadNearbyDrivers?: (latitude: number, longitude: number) => Promise<Point[]>;
  onSelect?: (latitude: number, longitude: number) => void;
  onLocate?: () => void;
  locateLabel?: string;
  busy?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const layers = useRef<LayerGroup | null>(null);
  const select = useRef(onSelect);
  const loadNearby = useRef(loadNearbyDrivers);
  const fit = useRef<(() => void) | null>(null);
  const fitted = useRef("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [tilesFailed, setTilesFailed] = useState(false);
  const [nearbyDrivers, setNearbyDrivers] = useState<Point[]>([]);
  select.current = onSelect;
  loadNearby.current = loadNearbyDrivers;
  useEffect(() => {
    if (!showNearbyDrivers || !pickup || simulation || !loadNearby.current) {
      setNearbyDrivers([]);
      return;
    }
    let disposed = false;
    const load = () => {
      loadNearby
        .current?.(pickup.latitude, pickup.longitude)
        .then((data) => {
          if (!disposed && Array.isArray(data)) setNearbyDrivers(data);
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 10000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
    };
  }, [showNearbyDrivers, pickup?.latitude, pickup?.longitude, simulation]);
  useEffect(() => {
    if (!container.current) return;
    let disposed = false;
    setReady(false);
    setTilesFailed(false);
    fitted.current = "";
    import("leaflet")
      .then((L) => {
        if (disposed || !container.current) return;
        const instance = L.map(container.current, { zoomControl: false }).setView(
          [10.7769, 106.7009],
          13,
        );
        L.control
          .zoom({ position: "topright", zoomInTitle: "Phóng to", zoomOutTitle: "Thu nhỏ" })
          .addTo(instance);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        })
          .on("tileerror", () => setTilesFailed(true))
          .on("load", () => setError(""))
          .addTo(instance);
        map.current = instance;
        layers.current = L.layerGroup().addTo(instance);
        instance.on("click", (event) => select.current?.(event.latlng.lat, event.latlng.lng));
        setReady(true);
      })
      .catch(() => setError("Không tải được bản đồ."));
    return () => {
      disposed = true;
      map.current?.remove();
      map.current = null;
      layers.current = null;
      fit.current = null;
    };
  }, [mapKey]);
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    import("leaflet").then((L) => {
      if (disposed || !map.current || !layers.current) return;
      const group = layers.current;
      group.clearLayers();
      for (const [point, color, label] of [
        [pickup, "#087b66", "Điểm đón"],
        [destination, "#183b35", "Điểm đến"],
      ] as const) {
        if (point)
          L.circleMarker([point.latitude, point.longitude], {
            radius: 7,
            color: "#fff",
            weight: 3,
            fillColor: color,
            fillOpacity: 1,
          })
            .bindTooltip(label)
            .addTo(group);
      }
      const visibleRoute = simulation?.route ?? route;
      if (visibleRoute)
        L.polyline(
          visibleRoute.coordinates.map((p) => [p[1], p[0]] as [number, number]),
          { color: "#087b66", weight: 4, className: "ride-route" },
        ).addTo(group);
      const topDownBike = (size: number, body: string, helmet: string) =>
        `<svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" style="filter:drop-shadow(0 3px 4px rgba(0,0,0,0.32));" aria-hidden="true">` +
        `<rect x="17.5" y="3" width="5" height="8" rx="2.5" fill="#1f2937"/>` +
        `<rect x="17.5" y="29" width="5" height="8" rx="2.5" fill="#1f2937"/>` +
        `<path d="M9 12.5c3.5-1.4 7.2-2 11-2s7.5.6 11 2" stroke="#1f2937" stroke-width="2.4" stroke-linecap="round"/>` +
        `<circle cx="9" cy="12.5" r="1.7" fill="#374151"/><circle cx="31" cy="12.5" r="1.7" fill="#374151"/>` +
        `<path d="M14.5 11.5c0-2.5 2.4-4.5 5.5-4.5s5.5 2 5.5 4.5v16c0 3-2.4 5.5-5.5 5.5s-5.5-2.5-5.5-5.5v-16Z" fill="${body}" stroke="#ffffff" stroke-width="1.4"/>` +
        `<ellipse cx="20" cy="25.5" rx="3.4" ry="4.8" fill="#1e293b"/>` +
        `<circle cx="20" cy="17.5" r="5.2" fill="${helmet}" stroke="#ffffff" stroke-width="1.5"/>` +
        `<path d="M16.2 15.2c1.1-1.5 2.4-2.1 3.8-2.1s2.7.6 3.8 2.1" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round"/>` +
        `</svg>`;
      if (!simulation) {
        for (const driver of nearbyDrivers) {
          L.marker([driver.latitude, driver.longitude], {
            title: "Tài xế gần đây",
            alt: "Tài xế gần đây",
            icon: L.divIcon({
              className: "nearby-driver-marker",
              iconSize: [30, 30],
              iconAnchor: [15, 15],
              html: topDownBike(30, "#f5b800", "#087b66"),
            }),
          })
            .bindTooltip("Tài xế gần đây")
            .addTo(group);
        }
      }
      if (simulation)
        L.marker([simulation.currentPosition.latitude, simulation.currentPosition.longitude], {
          title: "Tài xế của bạn",
          alt: "Tài xế của bạn",
          icon: L.divIcon({
            className: "vehicle-marker",
            iconSize: [40, 40],
            iconAnchor: [20, 20],
            html: topDownBike(40, "#087b66", "#f5b800"),
          }),
        })
          .bindTooltip("Tài xế của bạn")
          .addTo(group);
      fit.current = () => {
        const instance = map.current;
        if (!instance || !container.current) return;
        const frame = container.current.getBoundingClientRect();
        const sheet = container.current
          .closest(".ride-stage")
          ?.querySelector(".ride-sheet")
          ?.getBoundingClientRect();
        const desktop = window.innerWidth >= 1024;
        const signature = JSON.stringify([
          pickup,
          destination,
          visibleRoute?.coordinates,
          simulation?.tripId,
          simulation?.stage,
          frame.width,
          frame.height,
          sheet?.width,
          sheet?.height,
        ]);
        if (signature === fitted.current) return;
        const points: [number, number][] =
          visibleRoute?.coordinates.map((p) => [p[1], p[0]] as [number, number]) ?? [];
        for (const point of [pickup, destination, simulation?.currentPosition]) {
          if (point) points.push([point.latitude, point.longitude]);
        }
        if (!points.length) return;
        const bottom = desktop ? 30 : frame.bottom - (sheet?.top ?? frame.bottom - 90) + 16;
        const left = desktop && sheet ? sheet.right - frame.left + 24 : 24;
        instance.fitBounds(L.latLngBounds(points), {
          paddingTopLeft: [Math.min(left, frame.width * 0.5), 80],
          paddingBottomRight: [desktop ? 80 : 70, Math.min(bottom, frame.height - 140)],
          maxZoom: 17,
          animate: false,
        });
        fitted.current = signature;
      };
      fit.current();
    });
    return () => {
      disposed = true;
    };
  }, [ready, pickup, destination, route, simulation, nearbyDrivers]);
  useEffect(() => {
    if (!ready || !container.current) return;
    const observer = new ResizeObserver(() => {
      map.current?.invalidateSize({ pan: false });
      fit.current?.();
    });
    observer.observe(container.current);
    const sheet = container.current.closest(".ride-stage")?.querySelector(".ride-sheet");
    if (sheet) observer.observe(sheet);
    return () => observer.disconnect();
  }, [ready]);
  return (
    <section className="route-map" aria-label="Bản đồ hành trình">
      <div ref={container} className="map-canvas relative z-0" />
      <button
        type="button"
        className="map-locate"
        disabled={busy || (!onLocate && !ready)}
        aria-label={onLocate ? locateLabel : "Xem toàn tuyến"}
        title={onLocate ? locateLabel : "Xem toàn tuyến"}
        onClick={() => {
          fitted.current = "";
          if (onLocate) onLocate();
          else fit.current?.();
        }}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 2v3m0 14v3M2 12h3m14 0h3" />
        </svg>
        <span className="sr-only">{onLocate ? locateLabel : "Xem toàn tuyến"}</span>
      </button>
      {(error || tilesFailed) && (
        <p role="status" className="map-notice">
          {error ||
            (tilesFailed
              ? "Một số ô bản đồ chưa tải được. Có thể tiếp tục tìm địa chỉ hoặc chọn điểm."
              : "Bản đồ chưa sẵn sàng. Dùng tìm địa chỉ để đặt xe.")}
        </p>
      )}
    </section>
  );
}
