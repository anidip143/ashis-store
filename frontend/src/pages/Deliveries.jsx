import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { api, useStore, message } from "../store";
import { Loading, Field } from "../components";
import { DeliveryMap } from "./DeliveryMap";

export function DeliveryDesk() {
  const { user } = useStore(),
    owner = user.role === "admin";
  const [orders, setOrders] = useState(null),
    [staff, setStaff] = useState([]),
    [error, setError] = useState("");
  async function load() {
    try {
      const { data } = await api.get(
        owner ? "/admin/orders" : "/deliveries/mine",
      );
      setOrders(
        data.filter((o) => !["Delivered", "Cancelled"].includes(o.status)),
      );
      if (owner) setStaff((await api.get("/deliveries/staff")).data);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => {
    if (owner || user.role === "rider") load();
  }, [user._id]);
  if (!owner && user.role !== "rider") return <Navigate to="/" replace />;
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api.post(
        "/deliveries/staff",
        Object.fromEntries(new FormData(form)),
      );
      form.reset();
      await load();
      toast.success("Staff account created");
    } catch (err) {
      toast.error(message(err));
    }
  }
  async function assign(order, courier) {
    try {
      await api.put("/deliveries/" + order._id + "/assignment", { courier });
      await load();
      toast.success("Assignment saved");
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <>
      <h1>{owner ? "Manage deliveries" : "My deliveries"}</h1>
      {owner && (
        <details className="panel">
          <summary>Create a delivery staff login</summary>
          <form onSubmit={create}>
            <Field label="Staff name" name="name" />
            <Field label="Email" name="email" type="email" />
            <Field
              label="Password (12+ characters)"
              name="password"
              type="password"
              minLength={12}
              autoComplete="new-password"
            />
            <button className="primary">Create staff account</button>
          </form>
        </details>
      )}
      <button className="plain" onClick={load}>
        Refresh deliveries
      </button>
      {error && <p role="alert">{error}</p>}
      {!orders && !error ? (
        <Loading />
      ) : orders?.length === 0 ? (
        <p>No active deliveries.</p>
      ) : (
        orders?.map((o) => (
          <section className="panel order" key={o._id}>
            <h2>
              #{o._id.slice(-7).toUpperCase()} · {o.address.name}
            </h2>
            <p>
              {o.address.line}, {o.address.pin} · {o.status}
            </p>
            {owner && (
              <label>
                Assign delivery
                <select
                  value={o.courier || ""}
                  onChange={(e) => assign(o, e.target.value)}
                >
                  <option value="" disabled>
                    Select courier
                  </option>
                  <option value={user._id}>Deliver myself</option>
                  {staff.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.email})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Link className="secondary" to={"/track/" + o._id}>
              Open delivery map
            </Link>
          </section>
        ))
      )}
    </>
  );
}

export function Track() {
  const { id } = useParams(),
    { user } = useStore();
  return <TrackingScreen key={user._id + id} id={id} user={user} />;
}
function TrackingScreen({ id, user }) {
  const [order, setOrder] = useState(null),
    [error, setError] = useState(""),
    [sharing, setSharing] = useState(false),
    [status, setStatus] = useState(""),
    [working, setWorking] = useState(false);
  const base = "/deliveries/" + id,
    scope = useRef(0),
    buyer = user.role === "customer";
  useEffect(() => {
    let live = true,
      timer;
    async function poll() {
      try {
        const { data } = await api.get(base);
        if (live) {
          setOrder(data);
          setError("");
          if ((!buyer && data.courier !== user._id) || data.status !== "Out for Delivery")
            setSharing(false);
        }
      } catch (e) {
        if (live) {
          setError(message(e));
          if ([401, 403, 404].includes(e.response?.status)) {
            setSharing(false);
            setOrder(null);
          }
        }
      }
      if (live) timer = setTimeout(poll, 5000);
    }
    poll();
    return () => {
      live = false;
      clearTimeout(timer);
      scope.current++;
    };
  }, [base, user._id, buyer]);
  useEffect(() => {
    if (!sharing) return;
    let live = true,
      pending = false;
    const watch = navigator.geolocation.watchPosition(
      async (p) => {
        if (!live || pending) return;
        pending = true;
        try {
          await api.put(base + (buyer ? "/buyer-position" : "/position"), {
            ...(buyer ? { session: sharing } : {}),
            lat: p.coords.latitude,
            lng: p.coords.longitude,
            at: new Date(p.timestamp).toISOString(),
          });
          if (live)
            setStatus(
              "Location shared at " +
                new Date(p.timestamp).toLocaleTimeString(),
            );
        } catch (e) {
          if (live) {
            setStatus(message(e));
            if ([401, 403, 404, 409].includes(e.response?.status))
              setSharing(false);
          }
        } finally {
          pending = false;
        }
      },
      (err) => {
        if (live) {
          setStatus(
            err.code === 1
              ? "Location permission denied. Allow location in Chrome to share."
              : "GPS unavailable. Waiting for a fresh reading.",
          );
          if (err.code === 1) setSharing(false);
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => {
      live = false;
      navigator.geolocation.clearWatch(watch);
    };
  }, [sharing, base, buyer]);
  async function start() {
    if (!navigator.geolocation) {
      setStatus(
        "Location requires HTTPS or localhost and browser location support.",
      );
      return;
    }
    const current = scope.current;
    setWorking(true);
    try {
      const { data } = await api.post(base + (buyer ? "/buyer-sharing" : "/start"));
      if (scope.current === current) {
        if (!buyer) setOrder(data);
        setSharing(buyer ? data.session : true);
        setStatus("Waiting for GPS permission and a location fix…");
      }
    } catch (e) {
      toast.error(message(e));
    } finally {
      setWorking(false);
    }
  }
  async function stopBuyerSharing() {
    setSharing(false);
    setWorking(true);
    try {
      await api.delete(base + "/buyer-sharing");
      setOrder((current) => ({ ...current, buyerPosition: null }));
      setStatus("Your live location has been removed.");
    } catch (e) {
      setStatus("GPS updates stopped. Could not remove the last position. Please try again.");
      toast.error(message(e));
    } finally {
      setWorking(false);
    }
  }
  async function finish() {
    setWorking(true);
    try {
      await api.post(base + "/finish");
      setSharing(false);
      setOrder({ ...order, status: "Delivered", position: null });
      setStatus("Delivery completed.");
    } catch (e) {
      toast.error(message(e));
    } finally {
      setWorking(false);
    }
  }
  if (!order) return error ? <p role="alert">{error}</p> : <Loading />;
  const assigned =
      order.courier === user._id && ["admin", "rider"].includes(user.role),
    active = order.status === "Out for Delivery",
    pos = active ? order.position : null,
    buyerPos = active ? order.buyerPosition : null;
  return (
    <section className="panel">
      <Link
        className="plain"
        to={user.role === "customer" ? "/orders" : "/deliveries"}
      >
        Back to {user.role === "customer" ? "orders" : "deliveries"}
      </Link>
      <h1>Track order #{id.slice(-7).toUpperCase()}</h1>
      <span className="pill">{order.status}</span>
      <p>
        Deliver to {order.address.name}, {order.address.line},{" "}
        {order.address.pin}
      </p>
      {order.dropoff || pos || buyerPos ? (
        <DeliveryMap dropoff={order.dropoff} position={pos} buyerPosition={buyerPos} />
      ) : (
        <p>No map position available yet.</p>
      )}
      {!order.dropoff && <p>No drop-off pin was selected at checkout.</p>}
      {buyerPos && <p>Last buyer position: {new Date(buyerPos.at).toLocaleString("en-IN")}
        {Date.now() - new Date(buyerPos.at) > 120000 && " · Location may be out of date"}</p>}
      {active && buyer && <div>
        <p>Share your current location with the store owner for this delivery. Keep this screen open for updates.</p>
        {!sharing && <button className="primary" disabled={working} onClick={start}>Share my live location</button>}
        {(sharing || buyerPos) && <button className="secondary" disabled={working} onClick={stopBuyerSharing}>Stop sharing and remove my location</button>}
      </div>}
      {pos ? (
        <p>
          Last courier position: {new Date(pos.at).toLocaleString("en-IN")}
          {Date.now() - new Date(pos.at) > 120000
            ? " · Location may be out of date"
            : ""}
        </p>
      ) : (
        active && <p>Waiting for the courier’s first location update.</p>
      )}
      {assigned && (order.status === "Packed" || active) && (
        <>
          <p>
            Keep this screen open on the phone travelling with the order. The
            buyer and store owner can see your last reported location during
            delivery.
          </p>
          <div className="actions">
            {sharing ? (
              <button
                className="secondary"
                onClick={() => {
                  setSharing(false);
                  setStatus(
                    "Sharing paused. The last reported position remains visible.",
                  );
                }}
              >
                Pause location sharing
              </button>
            ) : (
              <button className="primary" disabled={working} onClick={start}>
                {active
                  ? "Share my location"
                  : "Start delivery and share location"}
              </button>
            )}
            {active && (
              <button className="secondary" disabled={working} onClick={finish}>
                Mark delivered
              </button>
            )}
          </div>
        </>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
