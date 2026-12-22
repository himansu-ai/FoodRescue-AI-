import { useEffect, useRef } from "react";
import L from "leaflet";

const MARKER_COLORS = {
  donor: "#059669",
  pickup: "#059669",
  ngo: "#2563eb",
  delivery: "#2563eb",
  volunteer: "#f59e0b",
  busy: "#e11d48",
};

function createPin(color, emoji) {
  return L.divIcon({
    className: "custom-fr-pin",
    html: `<div style="
      background:${color};
      width:34px;height:34px;border-radius:50%;
      border:3px solid white;
      box-shadow:0 3px 10px rgba(0,0,0,0.28);
      display:flex;align-items:center;justify-content:center;
      font-size:15px;color:white;font-weight:700;
    ">${emoji}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

const ICONS = {
  donor: createPin(MARKER_COLORS.donor, "🍽"),
  pickup: createPin(MARKER_COLORS.pickup, "🍽"),
  ngo: createPin(MARKER_COLORS.ngo, "🏠"),
  delivery: createPin(MARKER_COLORS.delivery, "🏠"),
  volunteer: createPin(MARKER_COLORS.volunteer, "🛵"),
  busy: createPin(MARKER_COLORS.busy, "⛔"),
};

/**
 * Interactive Leaflet Map (OpenStreetMap tiles — zero API key required).
 * Supports pickup/NGO/volunteer markers, live route polylines, and click-to-pick coordinates.
 */
export default function LiveMap({
  markers = [],
  polylines = [],
  center = [20.2961, 85.8245],
  zoom = 13,
  height = "320px",
  onPickLocation,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (onPickLocation) {
      map.on("click", (e) => {
        onPickLocation({
          latitude: Number(e.latlng.lat.toFixed(6)),
          longitude: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    markers.forEach((m) => {
      if (m.lat == null || m.lng == null) return;
      const lat = Number(m.lat);
      const lng = Number(m.lng);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;
      bounds.push([lat, lng]);
      const icon = ICONS[m.type] || ICONS.donor;
      const marker = L.marker([lat, lng], { icon }).addTo(group);
      if (m.label || m.sublabel) {
        marker.bindPopup(
          `<div style="font-family:Inter,sans-serif;min-width:140px">
            <strong style="font-size:13px">${m.label || ""}</strong>
            ${m.sublabel ? `<div style="font-size:11px;color:#475569;margin-top:2px">${m.sublabel}</div>` : ""}
          </div>`
        );
      }
    });

    polylines.forEach((line) => {
      if (!line.points || line.points.length < 2) return;
      L.polyline(line.points, {
        color: line.color || "#059669",
        weight: 3.5,
        dashArray: line.dashed ? "8, 8" : undefined,
        opacity: 0.85,
      }).addTo(group);
    });

    if (bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], zoom);
    }
  }, [markers, polylines, zoom]);

  return (
    <div
      ref={containerRef}
      style={{ height, width: "100%" }}
      className="z-0 overflow-hidden rounded-2xl border border-slate-200"
    />
  );
}
