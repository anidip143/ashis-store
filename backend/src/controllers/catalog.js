import { Product, Category, Order } from "../models/index.js";
import { str, num, id, photo } from "../utils/validate.js";
import { fail } from "../middleware/security.js";
export async function products(req, res) {
  const query = {};
  if (req.query.category) query.category = id(req.query.category);
  if (req.query.q) {
    const escaped = Array.from(str(req.query.q, "search"))
      .map((c) => ("\\^$.*+?()[]{}|".includes(c) ? "\\" + c : c))
      .join("");
    query.name = { $regex: escaped, $options: "i" };
  }
  if (req.query.maxPrice)
    query.price = { $lte: num(Number(req.query.maxPrice), "maximum price") };
  const sort = {
    priceAsc: { price: 1 },
    priceDesc: { price: -1 },
    name: { name: 1 },
  }[req.query.sort] || { _id: 1 };
  const [items, sales] = await Promise.all([
    Product.find(query).populate("category").sort(sort).lean(),
    Order.aggregate([
      { $match: { status: "Delivered" } },
      { $unwind: "$items" },
      { $group: { _id: "$items.product", units: { $sum: "$items.quantity" } } },
    ]),
  ]);
  const sold = new Map(sales.map((row) => [String(row._id), row.units]));
  res.json(
    items.map((item) => ({
      ...item,
      unitsSold: sold.get(String(item._id)) || 0,
    })),
  );
}
export async function saveProduct(req, res) {
  const b = req.body;
  const data = {
    name: str(b.name, "product name"),
    unit: str(b.unit, "unit"),
    description: str(b.description, "description", 2000),
    category: id(b.category),
    image: photo(b.image),
    stock: num(b.stock, "stock"),
    mrp: num(b.mrp, "MRP"),
    price: num(b.price, "selling price"),
  };
  if (!data.price || data.price > data.mrp)
    fail(400, "Selling price must be positive and at most MRP.");
  if (!(await Category.exists({ _id: data.category })))
    fail(400, "Choose an existing category.");
  const p = req.params.id
    ? await Product.findByIdAndUpdate(id(req.params.id), data, {
        new: true,
        runValidators: true,
      })
    : await Product.create(data);
  if (!p) fail(404, "Product not found.");
  res.status(req.params.id ? 200 : 201).json(p);
}
