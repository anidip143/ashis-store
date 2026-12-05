import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation, Navigate } from "react-router-dom";
import toast from "react-hot-toast";
import { LockKeyhole, MapPin, UserRound, Heart, Package } from "lucide-react";
import { api, message, useStore } from "../store";
import { Field, Loading } from "../components";
import { GoogleSignIn } from "../GoogleSignIn";
export function Gate({ children, admin = false }) {
  const { user, authBusy } = useStore(),
    loc = useLocation();
  if (authBusy) return <Loading />;
  if (!user)
    return (
      <Navigate
        to="/login"
        state={{ from: loc.pathname + loc.search }}
        replace
      />
    );
  if (admin && user.role !== "admin") return <Navigate to="/" replace />;
  return children;
}
export function Auth() {
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    { signIn } = useStore(),
    nav = useNavigate(),
    loc = useLocation();
  function completeSignIn(data) {
    signIn(data);
    nav(
      loc.state?.from ||
        { admin: "/admin", rider: "/deliveries" }[data.user.role] ||
        "/profile",
      { replace: true },
    );
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const b = Object.fromEntries(new FormData(e.currentTarget));
      const { data } = await api.post(
        "/auth/" + (register ? "register" : "login"),
        b,
      );
      completeSignIn(data);
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel auth">
      <LockKeyhole className="green" />
      <h1>{register ? "Create an account" : "Welcome back"}</h1>
      <p>
        {register
          ? "Save your addresses and track your grocery orders."
          : "Sign in to your store account."}
      </p>
      <form onSubmit={submit}>
        {register && (
          <Field name="name" label="Full name" autoComplete="name" />
        )}
        <Field
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
        />
        <Field
          label="Password"
          name="password"
          type="password"
          minLength={register ? 8 : 1}
          autoComplete={register ? "new-password" : "current-password"}
        />
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
        </button>
      </form>
      <GoogleSignIn onSuccess={completeSignIn} onBusyChange={setBusy} disabled={busy} />
      <button
        className="plain"
        disabled={busy}
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
      >
        {register
          ? "Already registered? Sign in"
          : "New here? Create an account"}
      </button>
    </div>
  );
}
export function AddressFields({ value, onChange }) {
  return (
    <div className="form-grid">
      {[
        ["name", "Full name", "name"],
        ["mobile", "Mobile number", "tel"],
        ["line", "Full delivery address", "street-address"],
        ["landmark", "Landmark (optional)", "off"],
        ["pin", "PIN code", "postal-code"],
      ].map(([k, label, auto]) => (
        <Field
          key={k}
          label={label}
          required={k !== "landmark"}
          className={k === "line" ? "wide" : ""}
          autoComplete={auto}
          pattern={
            k === "pin"
              ? "[0-9]{6}"
              : k === "mobile"
                ? "[6-9][0-9]{9}"
                : undefined
          }
          inputMode={["pin", "mobile"].includes(k) ? "numeric" : undefined}
          value={value[k] || ""}
          onChange={(e) => onChange({ ...value, [k]: e.target.value })}
        />
      ))}
    </div>
  );
}
export function Profile() {
  const { user, setUser, logout } = useStore(),
    nav = useNavigate(),
    [addresses, setAddresses] = useState(null),
    [edit, setEdit] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    try {
      setAddresses((await api.get("/addresses")).data);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    try {
      if (edit._id) await api.put("/addresses/" + edit._id, edit);
      else await api.post("/addresses", edit);
      setEdit(null);
      await load();
      toast.success("Address saved");
    } catch (err) {
      toast.error(message(err));
    } finally {
      setBusy(false);
    }
  }
  async function rename(e) {
    e.preventDefault();
    try {
      setUser(
        (
          await api.patch("/me", {
            name: new FormData(e.currentTarget).get("name"),
          })
        ).data,
      );
      toast.success("Profile updated");
    } catch (err) {
      toast.error(message(err));
    }
  }
  async function remove(id) {
    if (!confirm("Remove this address?")) return;
    try {
      await api.delete("/addresses/" + id);
      await load();
    } catch (e) {
      toast.error(message(e));
    }
  }
  return (
    <>
      <h1>Your Profile</h1>
      <div className="split">
        <section className="panel">
          <UserRound className="green" />
          <h2>Account details</h2>
          <p>{user.email}</p>
          <form onSubmit={rename}>
            <Field label="Full name" name="name" defaultValue={user.name} />
            <button className="secondary">Save name</button>
          </form>
          {user.googleConnected ? <p className="green">Google account connected</p> : (
            <GoogleSignIn link onSuccess={(data) => {
              setUser(data.user);
              toast.success("Google connected. You can now use Continue with Google.");
            }} />
          )}
          <div className="profile-links">
            <Link to="/orders">
              <Package /> My orders
            </Link>
            <Link to="/wishlist">
              <Heart /> My wishlist
            </Link>
            {user.role === "admin" && <Link to="/admin">Admin dashboard</Link>}
            {["rider", "admin"].includes(user.role) && (
              <Link to="/deliveries">My deliveries</Link>
            )}
            <button
              className="plain"
              onClick={() => {
                logout();
                nav("/");
              }}
            >
              Log out
            </button>
          </div>
        </section>
        <section className="panel">
          <MapPin className="green" />
          <h2>Delivery addresses</h2>
          {error ? (
            <p role="alert">
              {error} <button onClick={load}>Retry</button>
            </p>
          ) : !addresses ? (
            <Loading />
          ) : addresses.length ? (
            addresses.map((a) => (
              <div className="line-item" key={a._id}>
                <div>
                  <b>{a.name}</b>
                  <p>
                    {a.line}, {a.pin}
                  </p>
                  <small>{a.mobile}</small>
                </div>
                <button className="plain" onClick={() => setEdit(a)}>
                  Edit
                </button>
                <button className="plain" onClick={() => remove(a._id)}>
                  Remove
                </button>
              </div>
            ))
          ) : (
            <p>No saved addresses yet.</p>
          )}
          {edit ? (
            <form onSubmit={save}>
              <AddressFields value={edit} onChange={setEdit} />
              <div className="actions">
                <button className="primary" disabled={busy}>
                  Save address
                </button>
                <button type="button" onClick={() => setEdit(null)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              className="secondary"
              onClick={() => setEdit({ name: user.name })}
            >
              Add address
            </button>
          )}
        </section>
      </div>
    </>
  );
}
