import { createContext, useContext, useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
export const api = axios.create({ baseURL: "/api", timeout: 20000 });
api.interceptors.request.use((c) => {
  const token = localStorage.getItem("store-token");
  if (token) c.headers.Authorization = "Bearer " + token;
  return c;
});
export const message = (e) =>
  e.response?.data?.message || "Could not reach the store. Please try again.";
export const money = (n) => "₹" + Number(n).toLocaleString("en-IN");
export function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
const Context = createContext(null);
export const useStore = () => useContext(Context);
export function Store({ children }) {
  const [products, setProducts] = useState([]),
    [categories, setCategories] = useState([]),
    [settings, setSettings] = useState({});
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [user, setUser] = useState(null),
    [authBusy, setAuthBusy] = useState(true);
  const [cart, setCart] = useState(() => read("store-cart", {}));
  const [pin, setPin] = useState(() => read("store-pin", ""));
  async function refresh() {
    try {
      const [p, c, s] = await Promise.all(
        ["/products", "/categories", "/settings"].map((path) => api.get(path)),
      );
      setProducts(p.data);
      setCategories(c.data);
      setSettings(s.data);
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    refresh();
    if (localStorage.getItem("store-token"))
      api
        .get("/me")
        .then((r) => setUser(r.data))
        .catch((e) => {
          if (e.response?.status === 401)
            localStorage.removeItem("store-token");
          else toast.error(message(e));
        })
        .finally(() => setAuthBusy(false));
    else setAuthBusy(false);
  }, []);
  useEffect(() => {
    localStorage.setItem("store-cart", JSON.stringify(cart));
  }, [cart]);
  function quantity(p, n) {
    if (n > p.stock) {
      toast.error("Only " + p.stock + " available.");
      return;
    }
    setCart((old) => {
      const c = { ...old };
      if (n > 0) c[p._id] = n;
      else delete c[p._id];
      return c;
    });
  }
  function signIn(data) {
    localStorage.setItem("store-token", data.token);
    setUser(data.user);
  }
  function logout() {
    window.google?.accounts?.id?.disableAutoSelect();
    localStorage.removeItem("store-token");
    setUser(null);
  }
  async function save(p) {
    try {
      const { data } = await api.put("/me/wishlist/" + p._id, {
        saved: !user.wishlist.includes(p._id),
      });
      setUser(data);
    } catch (e) {
      toast.error(message(e));
    }
  }
  function rememberPin(value) {
    setPin(value);
    localStorage.setItem("store-pin", JSON.stringify(value));
  }
  return (
    <Context.Provider
      value={{
        products,
        categories,
        settings,
        busy,
        error,
        refresh,
        user,
        setUser,
        authBusy,
        signIn,
        logout,
        cart,
        setCart,
        quantity,
        save,
        pin,
        rememberPin,
      }}
    >
      {children}
    </Context.Provider>
  );
}
