"use client";

import { useEffect, useRef, useState } from "react";
import type { Point } from "../lib/hive-state";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export function MapPicker({
  point,
  german,
  pin,
}: {
  point: Point | null;
  german: boolean;
  pin?: (p: Point) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [initial] = useState(point);
  const interactive = !!pin;
  const callback = useRef(pin);
  useEffect(() => {
    callback.current = pin;
  }, [pin]);
  useEffect(() => {
    const node = ref.current!;
    const center: L.LatLngTuple = initial ? [initial.lat, initial.lng] : [51, 10];
    const map = L.map(node, {
      attributionControl: false,
      zoomControl: interactive,
      dragging: interactive,
      doubleClickZoom: interactive,
      touchZoom: interactive,
      scrollWheelZoom: interactive,
      keyboard: interactive,
      boxZoom: interactive,
    }).setView(center, initial ? 16 : 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      referrerPolicy: "origin",
    }).addTo(map);
    const marker = L.circleMarker(center, {
      radius: 8,
      color: "#382809",
      fillColor: "#ffb421",
      fillOpacity: 1,
    });
    if (initial) marker.addTo(map);
    if (interactive)
      map.on("click", (e) => {
        const { lat, lng } = e.latlng.wrap();
        if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return;
        marker.setLatLng(e.latlng).addTo(map);
        callback.current?.({ lat, lng });
      });
    const resize = new ResizeObserver(() => map.invalidateSize());
    resize.observe(node);
    return () => {
      resize.disconnect();
      map.remove();
    };
  }, [initial, interactive]);
  return <div ref={ref} className="stand-map" aria-label={german ? "Karte" : "Карта"} />;
}
