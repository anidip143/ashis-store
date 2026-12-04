import { useRef, useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  ShoppingBasket,
  ShoppingCart,
  UserRound,
  Search,
  Truck,
  MapPin,
  ChevronDown,
  Grid2X2,
  House,
  Package,
  Heart,
  Plus,
  Minus,
  X,
  Leaf,
  Instagram,
  Facebook,
  Check,
  LoaderCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { useStore, api, message, money } from "./store";
export function Loading() {
  return (
    <p role="status" className="state">
      <LoaderCircle className="spin" /> Loading…
    </p>
  );
}
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <ShoppingBasket size={34} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}
export function Brand() {
  const { settings } = useStore();
  return (
    <Link className="brand" to="/">
      <span className="brand-icon">
        <ShoppingBasket />
        <Leaf className="brand-leaf" />
      </span>
      {settings.name || "Ashis's Store"}
    </Link>
  );
}
export function Header() {
  const { cart, user, settings, pin, rememberPin } = useStore(),
    [query, setQuery] = useState(""),
    [code, setCode] = useState(pin),
    [result, setResult] = useState("");
  const dialog = useRef(),
    nav = useNavigate(),
    loc = useLocation();
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  useEffect(() => {
    setQuery(new URLSearchParams(loc.search).get("q") || "");
    window.scrollTo(0, 0);
  }, [loc.pathname, loc.search]);
  async function check(e) {
    e.preventDefault();
    try {
      const { data } = await api.get("/serviceability/" + code);
      if (data.available) {
        rememberPin(code);
        dialog.current.close();
        toast.success("Delivery available to " + code);
      } else setResult("Delivery is unavailable at this PIN code.");
    } catch (err) {
      setResult(message(err));
    }
  }
  return (
    <>
      <div className="announcement">
        <Truck size={16} /> Free delivery on orders{" "}
        {settings.freeAbove != null
          ? "of " + money(settings.freeAbove) + " or more"
          : "above the store threshold"}
      </div>
      <header className="head">
        <div className="wrap head-inner">
          <Brand />
          <form
            className="search"
            onSubmit={(e) => {
              e.preventDefault();
              nav("/shop?q=" + encodeURIComponent(query));
            }}
          >
            <Search size={19} />
            <input
              aria-label="Search groceries"
              placeholder="Search for groceries, staples and more…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </form>
          <button
            className="location"
            onClick={() => {
              setResult("");
              dialog.current.showModal();
            }}
          >
            <MapPin />
            <span>
              <small>Deliver to</small>
              {pin || "Select location"}
            </span>
            <ChevronDown size={15} />
          </button>
          <Link className="login" to={user ? "/profile" : "/login"}>
            <UserRound size={19} />
            {user ? user.name.split(" ")[0] : "Login"}
          </Link>
          <Link className="cart-link" to="/cart">
            <ShoppingCart size={19} /> Cart <b>{count}</b>
          </Link>
        </div>
      </header>
      <nav className="desktop-nav">
        <div className="wrap">
          <NavLink to="/" end>
            Home
          </NavLink>
          <NavLink to="/shop">Shop</NavLink>
          <NavLink to="/categories">Categories</NavLink>
          <NavLink to="/wishlist">Wishlist</NavLink>
          <NavLink to="/orders">My Orders</NavLink>
          {user?.role === "admin" && <NavLink to="/admin">Dashboard</NavLink>}
        </div>
      </nav>
      <nav className="bottom-nav">
        {[
          [House, "Home", "/"],
          [Grid2X2, "Categories", "/categories"],
          [ShoppingCart, "Cart", "/cart"],
          [Package, "Orders", "/orders"],
          [UserRound, "Profile", "/profile"],
        ].map(([Icon, label, to]) => (
          <NavLink key={to} to={to} end>
            <Icon size={20} />
            {label}
            {label === "Cart" && count > 0 ? " (" + count + ")" : ""}
          </NavLink>
        ))}
      </nav>
      <dialog ref={dialog}>
        <button
          className="close"
          aria-label="Close location picker"
          onClick={() => dialog.current.close()}
        >
          <X />
        </button>
        <MapPin className="green" />
        <h2>Check local delivery</h2>
        <form onSubmit={check}>
          <label>
            Delivery PIN code
            <input
              required
              pattern="[0-9]{6}"
              inputMode="numeric"
              maxLength="6"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button className="primary">Check availability</button>
          {result && <p role="status">{result}</p>}
        </form>
      </dialog>
    </>
  );
}
export function Footer() {
  const { settings: s } = useStore();
  return (
    <footer>
      <div className="wrap foot">
        <div>
          <Brand />
          <p>Fresh Groceries, Delivered to Your Doorstep.</p>
        </div>
        <div>
          <h3>Shop</h3>
          <Link to="/shop">All groceries</Link>
          <Link to="/categories">Categories</Link>
          <Link to="/wishlist">Wishlist</Link>
        </div>
        <div>
          <h3>Your account</h3>
          <Link to="/orders">My orders</Link>
          <Link to="/profile">Profile & addresses</Link>
        </div>
        <div>
          <h3>Store information</h3>
          <p>{s.location || "Local grocery delivery"}</p>
          {s.phone && <a href={"tel:" + s.phone}>{s.phone}</a>}
          {s.email && <a href={"mailto:" + s.email}>{s.email}</a>}
          {s.instagram && (
            <a href={s.instagram}>
              <Instagram size={16} /> Instagram
            </a>
          )}
          {s.facebook && (
            <a href={s.facebook}>
              <Facebook size={16} /> Facebook
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
export function Qty({ p }) {
  const { cart, quantity } = useStore();
  const n = cart[p._id] || 0;
  return n ? (
    <div className="stepper">
      <button
        aria-label={"Decrease " + p.name}
        onClick={() => quantity(p, n - 1)}
      >
        <Minus size={15} />
      </button>
      <b>{n}</b>
      <button
        aria-label={"Increase " + p.name}
        onClick={() => quantity(p, n + 1)}
      >
        <Plus size={15} />
      </button>
    </div>
  ) : (
    <button className="add" disabled={!p.stock} onClick={() => quantity(p, 1)}>
      <Plus size={15} /> Add<span className="sr-only"> {p.name} to cart</span>
    </button>
  );
}
export function Picture({ src, alt = "", ...rest }) {
  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      onError={(e) => {
        e.currentTarget.onerror = null;
        if (!e.currentTarget.src.endsWith("/images/market-basket.jpg"))
          e.currentTarget.src = "/images/market-basket.jpg";
      }}
    />
  );
}
export function Card({ p }) {
  const { user, save } = useStore(),
    nav = useNavigate(),
    location = useLocation(),
    off = Math.round(100 * (1 - p.price / p.mrp));
  return (
    <article className="card">
      <div className="card-photo">
        <Link to={"/product/" + p._id}>
          <Picture src={p.image} alt={p.name} loading="lazy" />
        </Link>
        {off > 0 && <span className="discount">{off}% OFF</span>}
        <button
          className={"heart " + (user?.wishlist.includes(p._id) ? "saved" : "")}
          aria-label={"Save " + p.name}
          aria-pressed={!!user?.wishlist.includes(p._id)}
          onClick={() =>
            user
              ? save(p)
              : nav("/login", { state: { from: location.pathname } })
          }
        >
          <Heart size={16} />
        </button>
      </div>
      <div className="card-info">
        <small>{p.category?.name}</small>
        <h3>
          <Link to={"/product/" + p._id}>{p.name}</Link>
        </h3>
        <span className="muted">{p.unit}</span>
        <div className="card-row">
          <div>
            <strong>{money(p.price)}</strong> <del>{money(p.mrp)}</del>
          </div>
          <Qty p={p} />
        </div>
        <small className="stock">
          {p.stock ? (
            <>
              <Check size={12} /> In stock
            </>
          ) : (
            "Out of stock"
          )}
        </small>
      </div>
    </article>
  );
}
export function Field({ label, ...props }) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  );
}
