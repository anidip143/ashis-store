import { lazy, Suspense, useState } from "react";
const LeafletMap = lazy(() => import("./LeafletMap"));
export function DeliveryMap(props) {
  return (
    <Suspense fallback={<p>Loading map…</p>}>
      <LeafletMap {...props} />
    </Suspense>
  );
}
export function PinPicker({ value, onChange }) {
  const [opened, setOpened] = useState(false),
    [error, setError] = useState("");
  function locate() {
    if (!navigator.geolocation) {
      setError("Location is unavailable. Tap the map to place your pin.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        onChange({ lat: p.coords.latitude, lng: p.coords.longitude });
        setError("");
      },
      () => setError("Location unavailable. Tap the map to place your pin."),
      { timeout: 15000, enableHighAccuracy: true },
    );
  }
  return (
    <section>
      <button
        type="button"
        className="secondary"
        onClick={() => setOpened(!opened)}
      >
        {opened
          ? "Close map"
          : value
            ? "Edit delivery pin"
            : "Add delivery pin (optional)"}
      </button>
      {opened && (
        <>
          <p>
            Tap the delivery entrance on the map, or use your current location.
            Your pin will be shared with the shop and your assigned courier.
          </p>
          <button type="button" className="plain" onClick={locate}>
            Use my location
          </button>
          <DeliveryMap dropoff={value} onPick={onChange} />
          {error && <p role="status">{error}</p>}
        </>
      )}
      {value && (
        <p>
          Selected pin: {value.lat.toFixed(5)}, {value.lng.toFixed(5)} ·{" "}
          <button
            type="button"
            className="plain"
            onClick={() => onChange(null)}
          >
            Remove pin
          </button>
        </p>
      )}
    </section>
  );
}
