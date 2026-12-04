import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function LeafletMap({ dropoff, position, buyerPosition, onPick }) {
  const element = useRef(null),
    map = useRef(null),
    layer = useRef(null),
    pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    const view = L.map(element.current, { scrollWheelZoom: false }).setView(
      [22.57, 88.36],
      12,
    );
    map.current = view;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      referrerPolicy: "strict-origin-when-cross-origin",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(view);
    layer.current = L.layerGroup().addTo(view);
    view.on("click", (e) =>
      pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }),
    );
    return () => {
      view.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const view = map.current;
    layer.current.clearLayers();
    const points = [];
    for (const [point, name, color] of [
      [dropoff, "Drop-off", "#157347"],
      [position, "Courier", "#1d4ed8"],
      [buyerPosition, "Buyer", "#9333ea"],
    ]) {
      if (!point) continue;
      const coords = [point.lat, point.lng];
      points.push(coords);
      L.circleMarker(coords, {
        radius: 8,
        color: "#fff",
        weight: 3,
        fillColor: color,
        fillOpacity: 1,
      })
        .bindTooltip(name, {
          permanent: true,
          direction: name === "Buyer" ? "top" : name === "Courier" ? "left" : "right",
        })
        .addTo(layer.current);
    }
    if (points.length)
      view.fitBounds(points, { padding: [65, 45], maxZoom: 16 });
  }, [dropoff?.lat, dropoff?.lng, position?.lat, position?.lng, buyerPosition?.lat, buyerPosition?.lng]);
  return (
    <div
      ref={element}
      aria-label="Delivery map"
      style={{
        height: 285,
        width: "100%",
        position: "relative",
        zIndex: 0,
        borderRadius: 12,
        margin: "12px 0",
      }}
    />
  );
}
