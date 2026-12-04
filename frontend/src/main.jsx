import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { Store, useStore } from "./store";
import { Header, Footer, Loading, Empty } from "./components";
import { Home, Shop, Categories, Detail } from "./pages/Catalog";
import { Auth, Gate, Profile } from "./pages/Account";
import { Cart, Checkout, Orders } from "./pages/Orders";
import { Admin } from "./pages/Admin";
import { Track, DeliveryDesk } from "./pages/Deliveries";
import "./styles.css";
function App() {
  const { busy, error, refresh } = useStore();
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main className="wrap" id="main">
        {busy ? (
          <Loading />
        ) : error ? (
          <div className="empty" role="alert">
            <h2>Store temporarily unavailable</h2>
            <p>{error}</p>
            <button className="primary" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : (
          <Routes>
            <Route
              path="/deliveries"
              element={
                <Gate>
                  <DeliveryDesk />
                </Gate>
              }
            />
            <Route
              path="/track/:id"
              element={
                <Gate>
                  <Track />
                </Gate>
              }
            />
            <Route path="/" element={<Home />} />
            <Route path="/shop" element={<Shop />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/product/:id" element={<Detail />} />
            <Route
              path="/wishlist"
              element={
                <Gate>
                  <Shop wishlist />
                </Gate>
              }
            />
            <Route path="/cart" element={<Cart />} />
            <Route path="/login" element={<Auth />} />
            <Route
              path="/profile"
              element={
                <Gate>
                  <Profile />
                </Gate>
              }
            />
            <Route
              path="/checkout"
              element={
                <Gate>
                  <Checkout />
                </Gate>
              }
            />
            <Route
              path="/orders"
              element={
                <Gate>
                  <Orders />
                </Gate>
              }
            />
            <Route
              path="/confirmation/:id"
              element={
                <Gate>
                  <Orders confirmation />
                </Gate>
              }
            />
            <Route
              path="/admin/:tab?"
              element={
                <Gate admin>
                  <Admin />
                </Gate>
              }
            />
            <Route
              path="*"
              element={
                <Empty title="Page not found">
                  <Link to="/">Return home</Link>
                </Empty>
              }
            />
          </Routes>
        )}
      </main>
      <Footer />
      <Toaster position="top-center" />
    </>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <Store>
      <App />
    </Store>
  </BrowserRouter>,
);
