import { useEffect, useRef, useState } from "react";
import { api, message } from "./store";

let libraryPromise;
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (libraryPromise) return libraryPromise;
  libraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    const timer = setTimeout(() => finish(new Error("Google sign-in took too long to load.")), 15000);
    function finish(error) {
      clearTimeout(timer);
      script.onload = script.onerror = null;
      if (error) { script.remove(); reject(error); }
      else resolve(window.google.accounts.id);
    }
    script.onload = () => window.google?.accounts?.id
      ? finish() : finish(new Error("Google sign-in could not load."));
    script.onerror = () => finish(new Error("Google sign-in could not load. Check your connection or browser blockers."));
    document.head.append(script);
  }).catch(error => { libraryPromise = null; throw error; });
  return libraryPromise;
}

export function GoogleSignIn({ onSuccess, onBusyChange, disabled = false, link = false }) {
  const mount = useRef(null);
  const callbacks = useRef({ onSuccess, onBusyChange });
  const submitting = useRef(false);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => { callbacks.current = { onSuccess, onBusyChange }; }, [onSuccess, onBusyChange]);
  useEffect(() => {
    let disposed = false;
    let observer;
    const node = mount.current;
    setStatus("loading");
    setError("");
    async function prepare() {
      try {
        const { data } = await api.get("/auth/google");
        if (disposed) return;
        if (!data.enabled) { setStatus("disabled"); return; }
        const google = await loadGoogle();
        if (disposed) return;
        google.initialize({
          client_id: data.clientId,
          nonce: data.nonce,
          auto_select: false,
          ux_mode: "popup",
          callback: async ({ credential }) => {
            if (disposed || submitting.current) return;
            submitting.current = true;
            setStatus("submitting");
            callbacks.current.onBusyChange?.(true);
            try {
              const result = await api.post("/auth/google" + (link ? "/link" : ""), { credential });
              if (!disposed) callbacks.current.onSuccess(result.data);
            } catch (err) {
              if (!disposed) { setError(message(err)); setStatus("error"); }
            } finally {
              submitting.current = false;
              callbacks.current.onBusyChange?.(false);
            }
          },
        });
        let previousWidth = 0;
        function render() {
          if (disposed || !node) return;
          const width = Math.min(400, Math.floor(node.getBoundingClientRect().width));
          if (width <= 0 || width === previousWidth) return;
          previousWidth = width;
          node.replaceChildren();
          google.renderButton(node, {
            type: "standard", theme: "outline", size: "large",
            text: "continue_with", shape: "rectangular", width, locale: "en",
          });
        }
        render();
        observer = new ResizeObserver(render);
        observer.observe(node);
        setStatus("ready");
      } catch (err) {
        if (!disposed) {
          setError(err.response ? message(err) : err.message || "Google sign-in is unavailable.");
          setStatus("error");
        }
      }
    }
    prepare();
    return () => {
      disposed = true;
      observer?.disconnect();
      node?.replaceChildren();
    };
  }, [attempt, link]);

  if (status === "disabled") return null;
  return (
    <div className="google-signin">
      {link ? <p>Connect Google to sign in with this email next time.</p>
        : <div className="auth-divider"><span>or continue with Google</span></div>}
      {status === "loading" && <p className="muted" role="status">Loading Google sign-in…</p>}
      <div
        className="google-button"
        ref={mount}
        inert={disabled || status !== "ready"}
        aria-hidden={status !== "ready"}
        style={{ display: status === "error" ? "none" : undefined }}
      />
      {status === "submitting" && <p role="status">{link ? "Connecting Google…" : "Signing you in…"}</p>}
      {error && <div role="alert">
        <p>{error}</p>
        <button type="button" className="secondary" onClick={() => setAttempt(n => n + 1)} disabled={disabled}>
          Retry Google sign-in
        </button>
      </div>}
    </div>
  );
}
