"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Mail, CheckCircle2 } from "lucide-react";
import s from "./account.module.css";
function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"
      />
    </svg>
  );
}
type Provider = "google" | "phone";
type Config = {
  setupName?: string;
  enabled: Record<Provider, boolean>;
  linked: Record<Provider, boolean>;
};
async function post(data: object) {
  const response = await fetch("/api/identity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.message || "Try again.");
  return result;
}

export default function Identity({
  member,
  children,
}: {
  member: boolean;
  children?: React.ReactNode;
}) {
  const [config, setConfig] = useState<Config>();
  const [provider, setProvider] = useState<Provider>();
  const [message, setMessage] = useState("");
  const [setup, setSetup] = useState(false);
  const [emailMode, setEmailMode] = useState(false);
  const [other, setOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const [number, setNumber] = useState("");
  useEffect(() => {
    const status = new URLSearchParams(location.search).get("identity");
    if (!member && status === "setup") setSetup(true);
    if (status === "link")
      setMessage(
        "This email already has a Ula account. Sign in with your password and link Google in Account.",
      );
    if (status === "failed") {
      setMessage("Google sign-in was interrupted. Please try again.");
      history.replaceState({}, "", location.pathname + location.hash);
    }
    post({ action: "config" })
      .then(setConfig)
      .catch(() =>
        setConfig({
          enabled: { google: false, phone: false },
          linked: { google: false, phone: false },
        }),
      );
  }, []);
  if (!config)
    return member ? null : (
      <small role="status">Checking sign-in options…</small>
    );
  const providers = (["google", "phone"] as const).filter(
    (p) => config.enabled[p] || config.linked[p],
  );
  if (setup && !member) {
    const cancel = () => {
      history.replaceState({}, "", "/#Account");
      setSetup(false);
      setMessage("");
    };
    if (config.setupName === undefined)
      return (
        <>
          <h2>Start sign-in again</h2>
          <small>Your Google sign-up session is unavailable or expired.</small>
          <button onClick={cancel}>Back to sign in</button>
        </>
      );
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const fields = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await post({
              name: fields.get("name"),
              adult: fields.has("adult"),
              action: "completeGoogle",
            });
            location.replace("/#Trips");
          } catch {
            setMessage(
              "We couldn’t finish setup. Check your connection or start again with Google.",
            );
            setBusy(false);
          }
        }}
      >
        <div className={s.verified}>
          <GoogleMark /> Google connected <CheckCircle2 size={16} />
        </div>
        <div>
          <h2>Welcome to Ula</h2>
          <p className={s.intro}>Choose the name your travel group will see.</p>
        </div>
        <label>
          Display name
          <input
            name="name"
            defaultValue={config.setupName}
            required
            pattern=".*\S.*"
            maxLength={80}
            autoComplete="name"
          />
        </label>
        <label className={s.agree}>
          <input type="checkbox" name="adult" required />
          <span>
            I’m 18 or older and agree to the{" "}
            <a href="/terms" target="_blank" rel="noopener">
              terms
            </a>
            . I’ve read the{" "}
            <a href="/privacy" target="_blank" rel="noopener">
              privacy policy
            </a>
            .
          </span>
        </label>
        {message && <small role="alert">{message}</small>}
        <button className="primary" disabled={busy}>
          {busy ? "Creating account…" : "Finish sign-up"}{" "}
          <ArrowRight size={17} />
        </button>
        <button
          type="button"
          className={s.quiet}
          disabled={busy}
          onClick={cancel}
        >
          Cancel
        </button>
      </form>
    );
  }
  if (!providers.length) return member ? null : <>{children}</>;
  if (!member && emailMode)
    return (
      <>
        <button className={s.back} onClick={() => setEmailMode(false)}>
          <ArrowLeft size={16} />
          Sign-in options
        </button>
        {children}
      </>
    );
  const unlink = provider && config.linked[provider];
  const label = (p: Provider) =>
    (member ? (config.linked[p] ? "Unlink " : "Link ") : "Sign in with ") +
    (p === "google" ? "Google" : "phone");
  return (
    <div className="stack">
      {member && <h3>Linked sign-in</h3>}
      {!provider ? (
        <>
          {!member && (
            <div>
              <h2>Welcome to Ula</h2>
              <p className={s.intro}>
                Sign in or create an account to plan trips together.
              </p>
            </div>
          )}
          {!member && config.enabled.google && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  location.assign((await post({ action: "google" })).redirect);
                } catch {
                  setBusy(false);
                  setMessage("Google is unavailable. Try again.");
                }
              }}
            >
              <GoogleMark />
              Continue with Google
            </button>
          )}
          {!member && (
            <>
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  setEmailMode(true);
                  setMessage("");
                }}
              >
                <Mail size={18} />
                Continue with email
              </button>
              <button
                type="button"
                className={s.quiet}
                disabled={busy}
                aria-expanded={other}
                onClick={() => setOther(!other)}
              >
                {other ? "Fewer options" : "Other sign-in options"}
              </button>
            </>
          )}
          {(member || other) &&
            providers.map((p) => (
              <button
                type="button"
                key={p}
                onClick={() => {
                  setProvider(p);
                  setMessage("");
                }}
              >
                {!member && p === "google"
                  ? "Use a different linked Google email"
                  : label(p)}
              </button>
            ))}
        </>
      ) : (
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const fields = Object.fromEntries(
              new FormData(event.currentTarget),
            );
            setBusy(true);
            setMessage("");
            try {
              const res = await post({
                provider,
                action: number
                  ? "check"
                  : unlink
                    ? "unlink"
                    : member
                      ? "link"
                      : "login",
                ...fields,
              });
              if (res.redirect) {
                location.assign(res.redirect);
                return;
              }
              if (res.message) {
                setNumber(String(fields.phone));
                setMessage(res.message);
                return;
              }
              if (!member) location.hash = "Trips";
              location.reload();
            } catch (e) {
              setMessage(e instanceof Error ? e.message : "Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>{label(provider)}</h3>
          {unlink && <small>This signs out your other sessions.</small>}
          {!number &&
            (member ? (
              <label>
                Confirm current password
                <input
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                />
              </label>
            ) : (
              <label>
                Ula account email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                />
              </label>
            ))}
          {provider === "phone" && !unlink && (
            <>
              <label>
                Mobile number with country code
                <input
                  name="phone"
                  type="tel"
                  pattern={"[+][1-9][0-9]{7,14}"}
                  placeholder="+919876543210"
                  readOnly={!!number}
                  autoComplete="tel"
                  required
                />
              </label>
              {number ? (
                <label>
                  SMS code
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    pattern="[0-9]{4,10}"
                  />
                </label>
              ) : (
                <small>
                  Only link a number you control. Unlink it before changing
                  numbers. SMS rates may apply.
                </small>
              )}
            </>
          )}
          <button disabled={busy} type="submit" className="primary">
            {busy
              ? "Please wait…"
              : unlink
                ? label(provider)
                : provider === "google"
                  ? "Continue to Google"
                  : number
                    ? "Verify SMS code"
                    : "Text me a code"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setProvider(undefined);
              setNumber("");
              setMessage("");
            }}
          >
            Cancel
          </button>
        </form>
      )}
      {message && <small role="status">{message}</small>}
    </div>
  );
}
