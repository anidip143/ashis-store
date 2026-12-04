import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Trash2, Truck, Banknote, CheckCircle2, Package } from "lucide-react";
import toast from "react-hot-toast";
import { useStore, api, money, message } from "../store";
import { Qty, Empty, Picture, Loading } from "../components";
import { AddressFields } from "./Account";
import { PinPicker } from "./DeliveryMap";
function useBasket() {
  const { cart, products, settings } = useStore(),
    lines = Object.entries(cart).map(([id, n]) => ({
      id,
      n,
      p: products.find((x) => x._id === id),
    })),
    subtotal = lines.reduce((s, { p, n }) => s + (p?.mrp || 0) * n, 0),
    amount = lines.reduce((s, { p, n }) => s + (p?.price || 0) * n, 0),
    delivery = amount >= settings.freeAbove ? 0 : settings.deliveryFee || 0;
  return {
    lines,
    subtotal,
    discount: subtotal - amount,
    delivery,
    total: amount + delivery,
    invalid:
      lines.some(({ p, n }) => !p || n > p.stock) || amount < settings.minimum,
  };
}
function Summary({ value, children }) {
  return (
    <aside className="panel summary">
      <h2>Order summary</h2>
      {[
        ["Subtotal (MRP)", value.subtotal],
        ["Product discount", -value.discount],
        ["Delivery charge", value.delivery],
      ].map(([k, v]) => (
        <div className="summary-row" key={k}>
          <span>{k}</span>
          <b>{k === "Delivery charge" && !v ? "Free" : money(v)}</b>
        </div>
      ))}
      <div className="summary-row total">
        <strong>Final payable</strong>
        <strong>{money(value.total)}</strong>
      </div>
      {children}
    </aside>
  );
}
export function Cart() {
  const basket = useBasket(),
    { settings, setCart } = useStore();
  if (!basket.lines.length)
    return (
      <Empty title="Your cart is empty">
        <Link className="primary" to="/shop">
          Browse groceries
        </Link>
      </Empty>
    );
  return (
    <>
      <h1>Your Cart</h1>
      <div className="checkout-layout">
        <section className="panel">
          {basket.lines.map(({ p, n, id }) => (
            <div className="line-item" key={id}>
              {p && <Picture src={p.image} alt="" />}
              <div className="grow">
                <h3>{p?.name || "Unavailable product"}</h3>
                <small>
                  {p?.unit} · {p ? money(p.price) : "Remove to continue"}
                </small>
                {p && n > p.stock && (
                  <p role="alert">Only {p.stock} available</p>
                )}
              </div>
              {p && <Qty p={p} />}
              <button
                aria-label={"Remove " + (p?.name || "product")}
                onClick={() =>
                  setCart((c) => {
                    const next = { ...c };
                    delete next[id];
                    return next;
                  })
                }
              >
                <Trash2 size={18} />
              </button>
            </div>
          ))}
        </section>
        <Summary value={basket}>
          {basket.invalid ? (
            <p role="alert">
              Check stock and meet the {money(settings.minimum)} minimum to
              continue.
            </p>
          ) : (
            <Link className="primary" to="/checkout">
              Proceed to checkout
            </Link>
          )}
        </Summary>
      </div>
    </>
  );
}
async function onlinePay(order) {
  if (!window.Razorpay)
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = resolve;
      script.onerror = () =>
        reject(new Error("Payment window could not load."));
      document.head.appendChild(script);
    });
  const { data } = await api.post("/orders/" + order._id + "/payment");
  await new Promise((resolve, reject) =>
    new window.Razorpay({
      ...data,
      name: "Ashis's Store",
      prefill: { name: order.address.name, contact: order.address.mobile },
      handler: async (proof) => {
        try {
          await api.post("/orders/" + order._id + "/verify", proof);
          resolve();
        } catch (e) {
          reject(e);
        }
      },
      modal: {
        ondismiss: () =>
          reject(new Error("Payment pending. Resume from My Orders.")),
      },
    }).open(),
  );
}
export function Checkout() {
  const basket = useBasket(),
    { user, pin, settings, setCart, refresh } = useStore(),
    [addresses, setAddresses] = useState([]),
    [a, updateAddress] = useState({ name: user.name, pin }),
    [dropoff, setDropoff] = useState(null),
    [method, setMethod] = useState("COD"),
    [save, setSave] = useState(false),
    [busy, setBusy] = useState(false),
    [err, setErr] = useState(""),
    nav = useNavigate(),
    lock = useRef(false);
  function setA(next) {
    if (next.pin !== a.pin || next.line !== a.line) setDropoff(null);
    updateAddress(next);
  }
  useEffect(() => {
    api
      .get("/addresses")
      .then((r) => {
        setAddresses(r.data);
        if (r.data[0]) setA(r.data[0]);
      })
      .catch((e) => toast.error(message(e)));
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setErr("");
    try {
      const items = basket.lines.map((l) => ({ product: l.id, quantity: l.n })),
        payload = {
          address: a,
          items,
          method,
          dropoff,
          expectedTotal: basket.total,
        };
      const signature = JSON.stringify([user._id, payload]),
        last = JSON.parse(sessionStorage.getItem("checkout-attempt") || "null");
      const requestId =
        last?.signature === signature ? last.requestId : crypto.randomUUID();
      sessionStorage.setItem(
        "checkout-attempt",
        JSON.stringify({ signature, requestId }),
      );
      const { data: o } = await api.post("/orders", { ...payload, requestId });
      if (save) {
        try {
          await api.post("/addresses", a);
        } catch {
          toast.error("Order placed. Address book could not be updated.");
        }
      }
      if (method === "Online")
        try {
          await onlinePay(o);
        } catch (e) {
          toast.error(e.response ? message(e) : e.message);
        }
      setCart({});
      sessionStorage.removeItem("checkout-attempt");
      await refresh();
      nav("/confirmation/" + o._id, { replace: true });
    } catch (error) {
      setErr(message(error));
      if (error.response?.status === 409) await refresh();
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  if (!basket.lines.length)
    return (
      <Empty title="Your cart is empty">
        <Link to="/shop">Browse groceries</Link>
      </Empty>
    );
  return (
    <>
      <h1>Checkout</h1>
      <form className="checkout-layout" onSubmit={submit}>
        <section className="panel">
          <Truck className="green" />
          <h2>Delivery details</h2>
          {addresses.length > 0 && (
            <label>
              Use saved address
              <select
                value={a._id || ""}
                onChange={(e) =>
                  setA(
                    addresses.find((x) => x._id === e.target.value) || {
                      name: user.name,
                      pin,
                    },
                  )
                }
              >
                <option value="">New address</option>
                {addresses.map((x) => (
                  <option key={x._id} value={x._id}>
                    {x.line}, {x.pin}
                  </option>
                ))}
              </select>
            </label>
          )}
          <AddressFields
            value={a}
            onChange={(v) => setA({ ...v, _id: undefined })}
          />
          {!a._id && (
            <label className="inline">
              <input
                type="checkbox"
                checked={save}
                onChange={(e) => setSave(e.target.checked)}
              />{" "}
              Save this address
            </label>
          )}
          <PinPicker value={dropoff} onChange={setDropoff} />
          <h2>Payment method</h2>
          <label className="payment">
            <input
              type="radio"
              checked={method === "COD"}
              onChange={() => setMethod("COD")}
            />
            <Banknote /> Cash on Delivery
          </label>
          {settings.online && (
            <label className="payment">
              <input
                type="radio"
                checked={method === "Online"}
                onChange={() => setMethod("Online")}
              />{" "}
              Razorpay test payment
            </label>
          )}
        </section>
        <Summary value={basket}>
          {basket.lines.map(({ p, n, id }) => (
            <p key={id}>
              {n} × {p?.name || "Unavailable product"}
            </p>
          ))}
          {a.pin?.length === 6 && (
            <p className={settings.pins?.includes(a.pin) ? "green" : "error"}>
              {settings.pins?.includes(a.pin)
                ? "Delivery available"
                : "Outside our delivery area"}
            </p>
          )}
          {err && <p role="alert">{err}</p>}
          <button className="primary" disabled={busy || basket.invalid}>
            {busy ? "Placing order…" : "Place order · " + money(basket.total)}
          </button>
        </Summary>
      </form>
    </>
  );
}
const stages = [
  "Pending",
  "Confirmed",
  "Packed",
  "Out for Delivery",
  "Delivered",
];
export function Orders({ confirmation = false }) {
  const { id } = useParams(),
    [rows, setRows] = useState(null),
    [error, setError] = useState("");
  async function load() {
    try {
      setRows((await api.get("/orders")).data);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, []);
  if (error)
    return (
      <p role="alert">
        {error} <button onClick={load}>Retry</button>
      </p>
    );
  if (!rows) return <Loading />;
  const list = confirmation ? rows.filter((r) => r._id === id) : rows;
  return (
    <>
      {confirmation && list.length > 0 && (
        <div className="success">
          <CheckCircle2 />
          <div>
            <h1>Order received</h1>
            <p>
              Your groceries are booked for delivery to {list[0].address.pin}.
            </p>
          </div>
        </div>
      )}
      {!confirmation && <h1>My Orders</h1>}
      {!list.length && (
        <Empty title="No orders found">
          <Link to="/shop">Shop groceries</Link>
        </Empty>
      )}
      {list.map((o) => (
        <section key={o._id} className="panel order">
          <div className="section-top">
            <h2>
              <Package size={21} /> Order #{o._id.slice(-7).toUpperCase()}
            </h2>
            <span className="pill">{o.status}</span>
          </div>
          <p>
            {new Date(o.createdAt).toLocaleString("en-IN")} ·{" "}
            {o.method === "COD"
              ? "Cash on Delivery"
              : o.paid
                ? "Paid online"
                : "Payment pending"}
          </p>
          {o.status !== "Cancelled" && (
            <ol className="tracking">
              {stages.map((s, i) => (
                <li
                  className={i <= stages.indexOf(o.status) ? "done" : ""}
                  key={s}
                >
                  {s}
                </li>
              ))}
            </ol>
          )}
          {o.items.map((i) => (
            <div className="summary-row" key={i._id}>
              <span>
                {i.quantity} × {i.name} ({i.unit})
              </span>
              <b>{money(i.price * i.quantity)}</b>
            </div>
          ))}
          <p>
            Deliver to {o.address.name}, {o.address.line}, {o.address.pin}
          </p>
          <strong>Total {money(o.total)}</strong>
          <p>
            <Link className="secondary" to={"/track/" + o._id}>
              Track order
            </Link>
          </p>
          {o.method === "Online" && !o.paid && o.status === "Pending" && (
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await onlinePay(o);
                  await load();
                } catch (e) {
                  toast.error(e.response ? message(e) : e.message);
                }
              }}
            >
              Resume payment
            </button>
          )}
        </section>
      ))}
      {confirmation && (
        <Link to="/orders" className="secondary">
          View my orders
        </Link>
      )}
    </>
  );
}
