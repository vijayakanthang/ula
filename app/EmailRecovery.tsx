"use client";
import { useEffect, useState } from "react";
export default function EmailRecovery({
  active,
  switchMode,
}: {
  active: boolean;
  switchMode: () => void;
}) {
  const [enabled, enable] = useState(false),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [message, notify] = useState("");
  useEffect(() => {
    fetch("/api/reset")
      .then((r) => r.json())
      .then((d) => enable(d.enabled === true))
      .catch(() => {});
  }, []);
  if (!enabled) return null;
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setSent(false);
          notify("");
          switchMode();
        }}
      >
        {active ? "Use a recovery key" : "Reset by email"}
      </button>
      {active && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = Object.fromEntries(new FormData(form));
            setBusy(true);
            try {
              const res = await fetch("/api/reset", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
              });
              if (!res.ok) {
                notify((await res.json()).message);
                return;
              }
              if (sent) {
                form.reset();
                notify(
                  "Password changed. Sign in again. Create a new recovery key and relink any sign-in methods.",
                );
              } else
                notify(
                  "If you verified this address, look for a code valid for ten minutes. Check spam too.",
                );
              setSent(!sent);
            } catch {
              notify("Unable to connect. Please try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>Reset by email</h2>
          <label>
            Verified email address
            <input
              type="email"
              name="email"
              autoComplete="email"
              readOnly={sent}
              required
            />
          </label>
          {sent && (
            <>
              <label>
                Email reset code
                <input
                  name="code"
                  minLength={24}
                  maxLength={24}
                  spellCheck={false}
                  autoComplete="one-time-code"
                  autoCapitalize="none"
                  required
                />
              </label>
              <label>
                New password (10–128 characters)
                <input
                  type="password"
                  name="password"
                  minLength={10}
                  maxLength={128}
                  autoComplete="new-password"
                  required
                />
              </label>
              <small>
                This signs you out everywhere and removes linked sign-in methods
                and your old recovery key.
              </small>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setSent(false);
                  notify("Wait one minute between requests.");
                }}
              >
                Start over
              </button>
            </>
          )}
          <p role="status">{message}</p>
          <button disabled={busy}>
            {busy
              ? "Please wait…"
              : sent
                ? "Set new password"
                : "Send reset code"}
          </button>
        </form>
      )}
    </>
  );
}
