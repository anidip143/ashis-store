import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  ShoppingBasket,
  Package,
  Users,
  Settings,
  Grid2X2,
  Plus,
} from "lucide-react";
import { useParams, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { useStore, api, message, money } from "../store";
import { Field, Loading, Picture } from "../components";
const tabs = [
  ["overview", "Overview", LayoutDashboard],
  ["orders", "Orders", Package],
  ["products", "Products", ShoppingBasket],
  ["categories", "Categories", Grid2X2],
  ["customers", "Customers", Users],
  ["settings", "Store settings", Settings],
];
const stages = [
  "Pending",
  "Confirmed",
  "Packed",
  "Out for Delivery",
  "Delivered",
];
function OrderList({ orders, update }) {
  return orders.length ? (
    orders.map((o) => (
      <article key={o._id} className="admin-order">
        <div className="section-top">
          <h3>
            #{o._id.slice(-7).toUpperCase()} · {o.address.name}
          </h3>
          <strong>{money(o.total)}</strong>
        </div>
        <small>
          {new Date(o.createdAt).toLocaleString("en-IN")} · {o.method} ·{" "}
          {o.method === "Online"
            ? o.paid
              ? "Paid"
              : "Awaiting payment"
            : o.status}
        </small>
        <p>{o.items.map((i) => i.quantity + " × " + i.name).join(", ")}</p>
        <p>
          {o.address.line}, {o.address.landmark} {o.address.pin} ·{" "}
          {o.address.mobile}
        </p>
        {update && !["Delivered", "Cancelled"].includes(o.status) ? (
          <label>
            Order status
            <select
              value={o.status}
              onChange={(e) => update(o, e.target.value)}
            >
              <option>{o.status}</option>
              {(o.method === "COD" || o.paid) && (
                <option>{stages[stages.indexOf(o.status) + 1]}</option>
              )}
              {!o.gatewayOrder && <option>Cancelled</option>}
            </select>
          </label>
        ) : (
          <span className="pill">{o.status}</span>
        )}
      </article>
    ))
  ) : (
    <p>No orders yet.</p>
  );
}
function CatalogEditor({ group, done, initial }) {
  const { categories } = useStore(),
    [b, set] = useState(initial),
    [busy, setBusy] = useState(false);
  const edit = (k, v) => set((prev) => ({ ...prev, [k]: v }));
  const product = group === "products";
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const base = "/admin/" + group;
      if (b._id) await api.put(base + "/" + b._id, b);
      else await api.post(base, b);
      toast.success("Saved");
      await done(true);
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="editor" onSubmit={submit}>
      <h3>
        {b._id ? "Edit" : "Add"} {product ? "product" : "category"}
      </h3>
      <Field
        label="Name"
        value={b.name || ""}
        onChange={(e) => edit("name", e.target.value)}
      />
      <Field
        label="Image URL or local /images/ path"
        value={b.image || ""}
        onChange={(e) => edit("image", e.target.value)}
      />
      {b.image && (
        <Picture className="thumbnail" src={b.image} alt="Image preview" />
      )}
      {product && (
        <>
          <label>
            Category
            <select
              required
              value={b.category || ""}
              onChange={(e) => edit("category", e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <Field
            label="Weight or quantity"
            value={b.unit || ""}
            onChange={(e) => edit("unit", e.target.value)}
          />
          <label>
            Description
            <textarea
              required
              value={b.description || ""}
              onChange={(e) => edit("description", e.target.value)}
            />
          </label>
          <div className="form-grid">
            {[
              ["mrp", "Original price (₹)"],
              ["price", "Selling price (₹)"],
              ["stock", "Units in stock"],
            ].map(([k, label]) => (
              <Field
                key={k}
                label={label}
                type="number"
                min={k === "stock" ? 0 : 1}
                value={b[k] ?? ""}
                onChange={(e) =>
                  edit(k, e.target.value === "" ? "" : Number(e.target.value))
                }
              />
            ))}
          </div>
        </>
      )}
      <div className="actions">
        <button className="primary" disabled={busy}>
          Save changes
        </button>
        <button type="button" onClick={() => done(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
function Inventory({ group }) {
  const { products, categories, refresh } = useStore(),
    [edit, setEdit] = useState(null),
    [q, setQ] = useState("");
  async function remove(item) {
    if (!confirm("Delete " + item.name + "?")) return;
    try {
      await api.delete("/admin/" + group + "/" + item._id);
      await refresh();
      toast.success("Deleted");
    } catch (e) {
      toast.error(message(e));
    }
  }
  return edit ? (
    <CatalogEditor
      group={group}
      initial={edit}
      done={async (saved) => {
        if (saved) await refresh();
        setEdit(null);
      }}
    />
  ) : (
    <>
      <div className="actions">
        <input
          aria-label="Filter by name"
          placeholder="Filter by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button className="primary" onClick={() => setEdit({})}>
          <Plus size={16} /> Add {group === "products" ? "product" : "category"}
        </button>
      </div>
      {(group === "products" ? products : categories)
        .filter((p) => p.name.toLowerCase().includes(q.toLowerCase()))
        .map((p) => (
          <div className="line-item" key={p._id}>
            <Picture className="thumbnail" src={p.image} />
            <div className="grow">
              <b>{p.name}</b>
              {group === "products" && (
                <p>
                  {money(p.price)} · {p.stock} in stock
                </p>
              )}
            </div>
            <button
              className="plain"
              onClick={() => setEdit({ ...p, category: p.category?._id })}
            >
              Edit
            </button>
            <button onClick={() => remove(p)}>Delete</button>
          </div>
        ))}
    </>
  );
}
function StoreForm() {
  const { settings, refresh } = useStore(),
    [b, set] = useState({ ...settings, pins: settings.pins.join(", ") }),
    [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.put("/admin/settings", {
        ...b,
        pins: b.pins
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      });
      await refresh();
      toast.success("Store settings saved");
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        {[
          ["name", "Store name"],
          ["phone", "Contact phone"],
          ["email", "Contact email"],
          ["location", "Shop address"],
          ["instagram", "Instagram URL"],
          ["facebook", "Facebook URL"],
          ["pins", "Delivery PIN codes (comma-separated)"],
          ["deliveryFee", "Delivery charge (₹)"],
          ["minimum", "Minimum order (₹)"],
          ["freeAbove", "Free delivery from (₹)"],
        ].map(([k, label], i) => (
          <Field
            key={k}
            label={label}
            type={
              i >= 7
                ? "number"
                : k === "email"
                  ? "email"
                  : ["instagram", "facebook"].includes(k)
                    ? "url"
                    : "text"
            }
            min="0"
            required={i === 0 || i >= 6}
            value={b[k] ?? ""}
            onChange={(e) =>
              set({
                ...b,
                [k]: i >= 7 ? Number(e.target.value) : e.target.value,
              })
            }
          />
        ))}
      </div>
      <button className="primary" disabled={busy}>
        Save store settings
      </button>
    </form>
  );
}
export function Admin() {
  const { tab = "overview" } = useParams(),
    [data, setData] = useState(null),
    [err, setErr] = useState(""),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    setData(null);
    setErr("");
    async function load() {
      try {
        let result = {};
        if (tab === "overview") {
          const [s, o] = await Promise.all([
            api.get("/admin/overview"),
            api.get("/admin/orders"),
          ]);
          result = { stats: s.data, orders: o.data.slice(0, 5) };
        } else if (["orders", "customers"].includes(tab)) {
          result = (await api.get("/admin/" + tab)).data;
        }
        if (live) setData(result);
      } catch (e) {
        if (live) setErr(message(e));
      }
    }
    load();
    return () => {
      live = false;
    };
  }, [tab, retry]);
  async function update(o, status) {
    if (
      status === "Cancelled" &&
      !confirm("Cancel the order and return its stock?")
    )
      return;
    try {
      await api.patch("/admin/orders/" + o._id, { status });
      setRetry((x) => x + 1);
      toast.success("Status updated");
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <div className="admin-layout">
      <aside className="panel admin-nav">
        <h2>Store Admin</h2>
        <Link to="/deliveries">
          <Package size={18} /> Deliveries
        </Link>
        {tabs.map(([k, t, I]) => (
          <Link
            key={k}
            className={tab === k ? "selected" : ""}
            to={"/admin/" + k}
          >
            <I size={18} />
            {t}
          </Link>
        ))}
      </aside>
      <section className="panel">
        <h1>{tabs.find((t) => t[0] === tab)?.[1] || "Unknown section"}</h1>
        {err ? (
          <p role="alert">
            {err} <button onClick={() => setRetry((x) => x + 1)}>Retry</button>
          </p>
        ) : !data ? (
          <Loading />
        ) : (
          <>
            {tab === "overview" && data.stats && (
              <>
                <div className="stats">
                  {Object.entries(data.stats).map(([k, v]) => (
                    <div key={k}>
                      <small>{k === "revenue" ? "Delivered revenue" : k}</small>
                      <strong>{k === "revenue" ? money(v) : v}</strong>
                    </div>
                  ))}
                </div>
                <h2>Recent orders</h2>
                <OrderList orders={data.orders} />
              </>
            )}
            {tab === "orders" && Array.isArray(data) && (
              <OrderList orders={data} update={update} />
            )}{" "}
            {tab === "customers" &&
              Array.isArray(data) &&
              (data.length ? (
                data.map((u) => (
                  <div className="line-item" key={u._id}>
                    <div>
                      <b>{u.name}</b>
                      <p>{u.email}</p>
                      <small>
                        Joined{" "}
                        {new Date(u.createdAt).toLocaleDateString("en-IN")}
                      </small>
                    </div>
                  </div>
                ))
              ) : (
                <p>No customers yet.</p>
              ))}
            {["products", "categories"].includes(tab) && (
              <Inventory key={tab} group={tab} />
            )}{" "}
            {tab === "settings" && <StoreForm />}
          </>
        )}
      </section>
    </div>
  );
}
