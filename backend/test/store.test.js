import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import { app } from "../src/app.js";
import { User, Product, Order, storeSettings } from "../src/models/index.js";

let mongo, customer, admin, category, product;
const headers = (token) => ({ Authorization: "Bearer " + token });
const address = {
  name: "Test Buyer",
  mobile: "9876543210",
  pin: "700001",
  line: "12 Test Road",
};
before(async () => {
  process.env.JWT_SECRET = randomBytes(48).toString("hex");
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(mongo.getUri("test"));
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
  await storeSettings();
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});
test("registration hashes passwords and ignores client roles; login and role guards work", async () => {
  const body = {
    name: "Customer",
    email: "buyer@example.test",
    password: "customer-pw-123",
    role: "admin",
  };
  const registered = await request(app)
    .post("/api/auth/register")
    .send(body)
    .expect(201);
  assert.equal(registered.body.user.role, "customer");
  const record = await User.findOne({ email: body.email }).select(
    "+passwordHash",
  );
  assert.notEqual(record.passwordHash, body.password);
  await request(app)
    .post("/api/auth/login")
    .send({ ...body, password: "incorrect" })
    .expect(401);
  const login = await request(app)
    .post("/api/auth/login")
    .send(body)
    .expect(200);
  customer = login.body.token;
  await request(app).get("/api/admin/overview").expect(401);
  await request(app)
    .get("/api/admin/overview")
    .set(headers(customer))
    .expect(403);
  const staff = {
    name: "Staff",
    email: "staff@example.test",
    password: "another-test-password",
  };
  await request(app).post("/api/auth/register").send(staff).expect(201);
  await User.updateOne({ email: staff.email }, { role: "admin" });
  admin = (await request(app).post("/api/auth/login").send(staff).expect(200))
    .body.token;
});
test("admin manages categories, product pricing and stock; invalid changes are rejected", async () => {
  category = (
    await request(app)
      .post("/api/admin/categories")
      .set(headers(admin))
      .send({ name: "Grains", image: "/images/basmati.jpg" })
      .expect(201)
  ).body;
  const body = {
    name: "Rice",
    category: category._id,
    price: 100,
    mrp: 120,
    stock: 5,
    unit: "1 kg",
    description: "Rice grains",
    image: "/images/basmati.jpg",
  };
  await request(app)
    .post("/api/admin/products")
    .set(headers(customer))
    .send(body)
    .expect(403);
  await request(app)
    .post("/api/admin/products")
    .set(headers(admin))
    .send({ ...body, price: 130 })
    .expect(400);
  product = (
    await request(app)
      .post("/api/admin/products")
      .set(headers(admin))
      .send(body)
      .expect(201)
  ).body;
  await request(app)
    .put("/api/admin/products/" + product._id)
    .set(headers(admin))
    .send({ ...body, stock: 6 })
    .expect(200);
  const spare = (
    await request(app)
      .post("/api/admin/products")
      .set(headers(admin))
      .send({ ...body, name: "Spare" })
      .expect(201)
  ).body;
  await request(app)
    .delete("/api/admin/products/" + spare._id)
    .set(headers(admin))
    .expect(204);
  const result = await request(app)
    .get("/api/products?q=Rice&maxPrice=100")
    .expect(200);
  assert.equal(result.body.length, 1);
  await request(app)
    .delete("/api/admin/categories/" + category._id)
    .set(headers(admin))
    .expect(409);
});
test("checkout validates PIN and stock, computes totals, and applies retries and cancellation once", async () => {
  const payload = {
    requestId: "checkout-1",
    address,
    items: [{ product: product._id, quantity: 2, price: 1 }],
    total: 1,
    discount: 999,
  };
  const send = (b) =>
    request(app).post("/api/orders").set(headers(customer)).send(b);
  await send({ ...payload, address: { ...address, pin: "110001" } }).expect(
    422,
  );
  await send({
    ...payload,
    items: [{ product: product._id, quantity: 10 }],
  }).expect(409);
  const { body: o } = await send(payload).expect(201);
  assert.deepEqual(
    [o.subtotal, o.discount, o.delivery, o.total],
    [240, 40, 30, 230],
  );
  assert.equal((await send(payload).expect(201)).body._id, o._id);
  assert.equal((await Product.findById(product._id)).stock, 4);
  await request(app)
    .patch("/api/admin/orders/" + o._id)
    .set(headers(admin))
    .send({ status: "Cancelled" })
    .expect(200);
  assert.equal((await Product.findById(product._id)).stock, 6);
  assert.equal(await Order.countDocuments(), 1);
});
test("simultaneous checkouts cannot oversell the last units", async () => {
  const send = (requestId) =>
    request(app)
      .post("/api/orders")
      .set(headers(customer))
      .send({
        requestId,
        address,
        items: [{ product: product._id, quantity: 5 }],
      });
  const results = await Promise.all([send("last-a"), send("last-b")]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await Product.findById(product._id)).stock, 1);
});

test("buyer pin, owner delivery, staff handover and location cleanup", async () => {
  const pin = { lat: 22.57, lng: 88.36 };
  const payload = {
    requestId: "map-test",
    address,
    items: [{ product: product._id, quantity: 1 }],
  };
  await request(app)
    .post("/api/orders")
    .set(headers(customer))
    .send({ ...payload, dropoff: { lat: 95, lng: 0 } })
    .expect(400);
  const order = (
    await request(app)
      .post("/api/orders")
      .set(headers(customer))
      .send({ ...payload, dropoff: pin })
      .expect(201)
  ).body;
  const url = "/api/deliveries/" + order._id;
  const staff = {
    name: "Rider",
    email: "rider@example.test",
    password: "delivery-test-123",
  };
  const rider = (
    await request(app)
      .post("/api/deliveries/staff")
      .set(headers(admin))
      .send(staff)
      .expect(201)
  ).body;
  const riderToken = (
    await request(app).post("/api/auth/login").send(staff).expect(200)
  ).body.token;
  const other = (
    await request(app)
      .post("/api/auth/register")
      .send({ ...staff, email: "other@example.test" })
      .expect(201)
  ).body.token;
  const owner = (await request(app).get("/api/me").set(headers(admin))).body;
  const update = (token, body) =>
    request(app)
      .put(url + "/position")
      .set(headers(token))
      .send(body);
  const point = { ...pin, at: new Date().toISOString() };
  await request(app).get(url).set(headers(other)).expect(404);
  await request(app).get(url).set(headers(riderToken)).expect(404);
  await request(app)
    .put(url + "/assignment")
    .set(headers(admin))
    .send({ courier: owner._id })
    .expect(204);
  await update(admin, point).expect(409);
  for (const status of ["Confirmed", "Packed"])
    await request(app)
      .patch("/api/admin/orders/" + order._id)
      .set(headers(admin))
      .send({ status })
      .expect(200);
  const startBuyer = token => request(app).post(url + "/buyer-sharing").set(headers(token));
  const shareBuyer = (token, session) => request(app).put(url + "/buyer-position").set(headers(token)).send({...point,session});
  await startBuyer(customer).expect(409);
  await request(app)
    .post(url + "/start")
    .set(headers(admin))
    .expect(200);
  await update(admin, point).expect(204);
  await startBuyer(other).expect(409);
  const consent = (await startBuyer(customer).expect(200)).body.session;
  await shareBuyer(other, consent).expect(409);
  await shareBuyer(customer, consent).expect(204);
  assert.equal((await request(app).get(url).set(headers(admin))).body.buyerPosition.lat, pin.lat);
  await request(app).delete(url + "/buyer-sharing").set(headers(customer)).expect(204);
  await shareBuyer(customer, consent).expect(409);
  assert.equal((await request(app).get(url).set(headers(admin))).body.buyerPosition, undefined);
  const renewed = (await startBuyer(customer).expect(200)).body.session;
  await shareBuyer(customer, renewed).expect(204);
  await update(customer, point).expect(403);
  const tracking = (
    await request(app).get(url).set(headers(customer)).expect(200)
  ).body;
  assert.deepEqual(tracking.dropoff, pin);
  assert.equal(tracking.position.lat, pin.lat);
  await request(app)
    .put(url + "/assignment")
    .set(headers(admin))
    .send({ courier: rider._id })
    .expect(204);
  await update(admin, point).expect(409);
  assert.equal(
    (await request(app).get(url).set(headers(riderToken))).body.position,
    undefined,
  );
  await update(riderToken, point).expect(204);
  assert.equal((await request(app).get(url).set(headers(riderToken))).body.buyerPosition, undefined);
  await request(app)
    .post(url + "/finish")
    .set(headers(riderToken))
    .expect(204);
  await update(riderToken, point).expect(409);
  await shareBuyer(customer, renewed).expect(409);
  assert.equal((await request(app).get(url).set(headers(admin))).body.buyerPosition, undefined);
  await request(app).get(url).set(headers(riderToken)).expect(404);
  assert.equal(
    (await request(app).get(url).set(headers(customer))).body.position,
    undefined,
  );
});
