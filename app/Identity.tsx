"use client";
import { useEffect, useState } from "react";
type Provider = "google" | "phone";
type Config = {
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

export default function Identity({ member }: { member: boolean }) {
  const [config, setConfig] = useState<Config>();
  const [provider, setProvider] = useState<Provider>();
  const [message, setMessage] = useState("");
  const [setup, setSetup] = useState(false);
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
      setMessage(
        "Google sign-in failed. Use your password to check your linked account.",
      );
      history.replaceState({}, "", location.pathname + location.hash);
    }
    post({ action: "config" })
      .then(setConfig)
      .catch(() => {});
  }, []);
  if (!config) return null;
  const providers = (["google", "phone"] as const).filter(
    (p) => config.enabled[p] || config.linked[p],
  );
  if (!providers.length) return null;
  if (setup && !member && config.enabled.google)
    return (
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          try {
            await post({
              ...fields,
              adult: fields.adult === "on",
              action: "completeGoogle",
            });
            location.replace("/#Trips");
          } catch {
            setMessage(
              "Setup expired or the account changed. Start again with Google.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h3>Finish your Google sign-up</h3>
        <label>
          Display name
          <input name="name" required maxLength={80} autoComplete="name" />
        </label>
        <label>
          Choose a Ula password for account settings
          <input
            name="password"
            type="password"
            required
            minLength={10}
            maxLength={128}
            autoComplete="new-password"
          />
        </label>
        <label>
          <input type="checkbox" name="adult" required /> I’m 18 or older and
          agree to the{" "}
          <a href="/terms" target="_blank" rel="noopener">
            terms
          </a>
          . Read the{" "}
          <a href="/privacy" target="_blank" rel="noopener">
            privacy policy
          </a>
          .
        </label>
        <button className="primary" disabled={busy}>
          Finish sign-up
        </button>
        <a href="/#Account" onClick={() => setSetup(false)}>
          Cancel
        </a>
        <span role="alert">{message}</span>
      </form>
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
              Continue with Google
            </button>
          )}
          {providers.map((p) => (
            <button
              type="button"
              key={p}
              onClick={() => {
                setProvider(p);
                setMessage("");
              }}
            >
              {!member && p === "google"
                ? "Linked Google account with a different email"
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
