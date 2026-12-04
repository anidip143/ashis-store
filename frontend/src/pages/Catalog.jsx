import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ShoppingBasket,
  Leaf,
  Truck,
  ShieldCheck,
  Tag,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useStore, money } from "../store";
import { Card, Qty, Empty, Picture } from "../components";
export function Grid({ items }) {
  return items.length ? (
    <div className="products">
      {items.map((p) => (
        <Card key={p._id} p={p} />
      ))}
    </div>
  ) : (
    <Empty title="No groceries found">
      <Link to="/shop">Browse all groceries</Link>
    </Empty>
  );
}
function CategoryGrid({ items }) {
  return (
    <div className="categories">
      {items.map((c) => (
        <Link className="category" key={c._id} to={"/shop?category=" + c._id}>
          <Picture src={c.image} alt="" />
          <span>{c.name}</span>
        </Link>
      ))}
    </div>
  );
}
function Section({ title, to, children, label = "View all" }) {
  return (
    <section className="shelf">
      <div className="section-top">
        <h2>{title}</h2>
        {to && (
          <Link to={to}>
            {label} <ChevronRight size={16} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
export function Home() {
  const { products, categories } = useStore(),
    [page, setPage] = useState(0);
  const order = [
    "Fresh Vegetables",
    "Fresh Fruits",
    "Rice and Grains",
    "Dal and Pulses",
    "Dairy Products",
    "Oil and Ghee",
  ];
  const sorted = [...categories].sort(
    (a, b) =>
      (order.includes(a.name) ? order.indexOf(a.name) : 99) -
      (order.includes(b.name) ? order.indexOf(b.name) : 99),
  );
  const featured = [...products].sort(
    (a, b) => (b.unitsSold || 0) - (a.unitsSold || 0),
  );
  return (
    <>
      <section className="hero">
        <img
          src="/images/market-basket.jpg"
          alt="Basket of fresh market groceries"
        />
        <div className="hero-copy">
          <span className="eyebrow">
            <Leaf size={15} /> YOUR NEIGHBOURHOOD GROCERY
          </span>
          <h1>
            Fresh Groceries,
            <br />
            <em>
              Delivered to Your
              <br className="hero-break" /> Doorstep.
            </em>
          </h1>
          <p>
            From farm-fresh produce to everyday staples, shop everything your
            kitchen needs.
          </p>
          <Link className="primary" to="/shop">
            <ShoppingBasket size={18} /> Shop Now
          </Link>
        </div>
      </section>
      <section className="shelf">
        <div className="section-top">
          <h2>Shop by Category</h2>
          <div className="section-actions">
            <Link to="/categories">
              View all <ChevronRight size={16} />
            </Link>
            <button
              aria-label="Previous categories"
              disabled={!page}
              onClick={() => setPage(0)}
            >
              <ChevronLeft size={17} />
            </button>
            <button
              aria-label="Next categories"
              disabled={page === 1}
              onClick={() => setPage(1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <CategoryGrid items={sorted.slice(page * 6, page * 6 + 6)} />
      </section>
      <Section title="Bestselling Products" to="/shop">
        <Grid items={featured.slice(0, 4)} />
      </Section>
      <Section title="Daily Essentials" to="/shop">
        <Grid
          items={products
            .filter((p) =>
              [
                "Dairy Products",
                "Rice and Grains",
                "Oil and Ghee",
                "Dal and Pulses",
              ].includes(p.category?.name),
            )
            .filter((_, i) => i % 3 === 0)
            .slice(0, 4)}
        />
      </Section>
      <Section title="Special Offers" to="/shop?sort=discount">
        <Grid
          items={[...products]
            .filter((p) => p.mrp > p.price)
            .sort((a, b) => a.price / a.mrp - b.price / b.mrp)
            .slice(0, 4)}
        />
      </Section>
      <Section title="Why Choose Us">
        <div className="benefits">
          {[
            [
              Leaf,
              "Fresh selection",
              "Produce and staples for your daily shop.",
            ],
            [
              Truck,
              "Local delivery",
              "Delivered within our neighbourhood service area.",
            ],
            [
              ShieldCheck,
              "Easy payments",
              "Pay by cash when your order arrives.",
            ],
          ].map(([Icon, t, d]) => (
            <div key={t}>
              <Icon />
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
export function Categories() {
  const { categories } = useStore();
  return (
    <>
      <h1>Shop by Category</h1>
      <CategoryGrid items={categories} />
    </>
  );
}
export function Shop({ wishlist = false }) {
  const { products, categories, user } = useStore(),
    [params, set] = useSearchParams();
  function filter(k, v) {
    const q = new URLSearchParams(params);
    if (v) q.set(k, v);
    else q.delete(k);
    set(q, { replace: true });
  }
  const q = params.get("q") || "",
    cat = params.get("category") || "",
    price = params.get("price") || "",
    sort = params.get("sort") || "";
  const list = products.filter(
    (p) =>
      (!wishlist || user?.wishlist.includes(p._id)) &&
      (!cat || p.category?._id === cat) &&
      (!price || p.price <= Number(price)) &&
      p.name.toLowerCase().includes(q.toLowerCase()),
  );
  if (sort === "low") list.sort((a, b) => a.price - b.price);
  if (sort === "high") list.sort((a, b) => b.price - a.price);
  if (sort === "discount")
    list.sort((a, b) => a.price / a.mrp - b.price / b.mrp);
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <h1>
        {wishlist
          ? "My Wishlist"
          : q
            ? "Search results for “" + q + "”"
            : "Shop Groceries"}
      </h1>
      <div className="filters">
        <SlidersHorizontal size={19} />
        <label>
          Category
          <select
            value={cat}
            onChange={(e) => filter("category", e.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Maximum price (₹)
          <input
            type="number"
            min="0"
            placeholder="Any price"
            value={price}
            onChange={(e) => filter("price", e.target.value)}
          />
        </label>
        <label>
          Sort by
          <select value={sort} onChange={(e) => filter("sort", e.target.value)}>
            {[
              ["", "Featured"],
              ["low", "Price: low to high"],
              ["high", "Price: high to low"],
              ["name", "Name A–Z"],
              ["discount", "Biggest discount"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <button className="plain" onClick={() => set({})}>
          Clear filters
        </button>
      </div>
      <p className="muted">{list.length} products</p>
      <Grid items={list} />
    </>
  );
}
export function Detail() {
  const { id } = useParams(),
    { products } = useStore(),
    p = products.find((x) => x._id === id);
  if (!p)
    return (
      <Empty title="Product unavailable">
        <Link to="/shop">Return to shop</Link>
      </Empty>
    );
  return (
    <>
      <Link className="crumb" to="/shop">
        Shop / {p.category?.name}
      </Link>
      <div className="detail panel">
        <Picture src={p.image} alt={p.name} />
        <div>
          <p className="eyebrow">{p.category?.name}</p>
          <h1>{p.name}</h1>
          <p>{p.unit}</p>
          <h2>
            {money(p.price)} <del>{money(p.mrp)}</del>
          </h2>
          {p.mrp > p.price && (
            <p className="green">
              <Tag size={16} /> Save {money(p.mrp - p.price)}
            </p>
          )}
          <p>{p.description}</p>
          <p>{p.stock ? p.stock + " in stock" : "Out of stock"}</p>
          <Qty p={p} />
        </div>
      </div>
      <Section title="More in this category">
        <Grid
          items={products
            .filter((x) => x._id !== id && x.category?._id === p.category?._id)
            .slice(0, 4)}
        />
      </Section>
    </>
  );
}
