"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, CircleUserRound, Eye, EyeOff, LogOut } from "lucide-react";
import type { Shared } from "./contracts";
import s from "./account.module.css";

export default function Account({ session: { user, trips }, act }: Shared) {
  const [register, setRegister] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  if (
    typeof document !== "undefined" &&
    document.querySelector('meta[name="ula-preview"]')
  )
    return (
      <div className="card stack">
        <h2>Sample trip</h2>
        <p>
          This preview stores sample changes on this device. Shared trips and
          accounts require the full Netlify deployment.
        </p>
      </div>
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (user) return await act("logout");
      const data = new FormData(event.currentTarget);
      const email = String(data.get("email")).trim();
      const password = String(data.get("password"));
      if (register) {
        await act("register", {
          email,
          password,
          name: String(data.get("name")).trim(),
          adult: data.has("adult"),
        });
      } else {
        await act("login", { email, password });
      }
    } catch {
      // The parent displays action errors.
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={s.account}>
      <form className="card stack" onSubmit={submit} aria-busy={busy}>
        {user ? (
          <>
            <div className="row">
              <CircleUserRound aria-hidden size={42} color="#c2410c" />
              <div className={s.profile}>
                <h2>{user.name}</h2>
                <span className="muted">
                  {trips.length} shared {trips.length === 1 ? "trip" : "trips"}
                </span>
              </div>
            </div>
            <button type="submit" disabled={busy}>
              <LogOut size={17} aria-hidden />
              {busy ? "Signing out…" : "Sign out"}
            </button>
          </>
        ) : (
          <>
            <h2>{register ? "Create your account" : "Welcome back"}</h2>
            <div className="tabs">
              {["Sign in", "Create account"].map((text, i) => (
                <button
                  key={text}
                  type="button"
                  className={register === Boolean(i) ? "active" : ""}
                  aria-pressed={register === Boolean(i)}
                  disabled={busy}
                  onClick={() => {
                    setRegister(Boolean(i));
                    setVisible(false);
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
            {register && (
              <label>
                Name
                <input
                  name="name"
                  required
                  maxLength={80}
                  pattern=".*\S.*"
                  title="Enter your name"
                  autoComplete="name"
                />
              </label>
            )}
            <label>
              Email
              <input
                name="email"
                required
                type="email"
                autoComplete="username"
              />
            </label>
            <div>
              <label htmlFor="account-password">Password</label>
              <div className={s.password}>
                <input
                  id="account-password"
                  key={String(register)}
                  name="password"
                  type={visible ? "text" : "password"}
                  required
                  minLength={10}
                  maxLength={128}
                  autoComplete={register ? "new-password" : "current-password"}
                  aria-describedby="password-length"
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <small className="muted" id="password-length">
                10–128 characters
              </small>
            </div>
            {register && (
              <label className={s.confirm}>
                <input type="checkbox" name="adult" required />
                I’m 18 or older
              </label>
            )}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
              <ArrowRight size={17} aria-hidden />
            </button>
          </>
        )}
      </form>
      <p className="muted">
        Demo edits stay in this browser. Shared trips are saved to your account
        and sync with your group.
      </p>
    </div>
  );
}
