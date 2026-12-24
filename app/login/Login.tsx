"use client";
import { useState, useRef, useEffect } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { GoogleMark } from "../Identity";
import { safeReturnTo, isAdult } from "../returnTo";
import s from "./login.module.css";
async function post(endpoint: string, body: object) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok)
    throw Error(json.message || "Please check your details and try again.");
  return json;
}
export default function Login({
  next,
  googleSetup,
  initialError,
}: {
  next: string;
  googleSetup: boolean;
  initialError: string;
}) {
  const path = safeReturnTo(next);
  const [signup, toggle] = useState(false),
    [setup, setSetup] = useState(googleSetup),
    [error, setError] = useState(initialError),
    [show, reveal] = useState(false),
    [busy, wait] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const details = useRef({ username: "", password: "" });
  useEffect(() => {
    if (setup) dialog.current?.showModal();
  }, [setup]);
  const cancel = () => {
    details.current = { username: "", password: "" };
    setError("");
    if (googleSetup)
      location.replace("/login?returnTo=" + encodeURIComponent(path));
    else setSetup(false);
  };
  async function run(fn: () => Promise<void>) {
    wait(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Sign-in failed. Please try again.",
      );
    } finally {
      wait(false);
    }
  }
  async function google() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key =
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const { createBrowserClient } = await import("@supabase/ssr");
      const supabase = createBrowserClient(url, key);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo:
            location.origin + "/auth/callback?next=" + encodeURIComponent(path),
        },
      });
      if (error)
        throw Error("Google sign-in is unavailable. Please try again.");
    } else {
      const data = await post("/api/identity", {
        action: "google",
        returnTo: path,
      });
      if (new URL(data.redirect).origin !== "https://accounts.google.com")
        throw Error("Google sign-in unavailable.");
      location.assign(data.redirect);
    }
  }
  const status = (
    <div role="status" aria-live="polite">
      {error}
    </div>
  );
  const heading = signup ? "Create account" : "Sign in";
  return (
    <main className={s.center}>
      <a
        className={s.back}
        href={
          /^\/(trips\/(public|open)\/|explore)/.test(path)
            ? path.split("?intent=")[0]
            : "/"
        }
      >
        <ArrowLeft size={18} /> Back
      </a>
      {!setup ? (
        <section className={s.panel}>
          <div className={s.banner}>
            <img src="/icon.svg" width={32} height={32} alt="" />
            Ula
          </div>
          <h1>{signup ? "Join Ula" : "Welcome back"}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                data = {
                  username: String(f.get("username")).trim(),
                  password: String(f.get("password")),
                };
              if (signup) {
                details.current = data;
                setError("");
                setSetup(true);
                return;
              }
              void run(async () => {
                await post("/api", { action: "login", data });
                location.replace(path);
              });
            }}
          >
            <label>
              Username
              <input
                required
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
              />
            </label>
            <div className={s.pass}>
              <label>
                Password
                <input
                  required
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={signup ? 10 : 1}
                  maxLength={128}
                  placeholder={signup ? "At least 10 characters" : ""}
                />
              </label>
              <button
                type="button"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
            {status}
            <button disabled={busy} className={s.cta}>
              {heading}
            </button>
          </form>
          <div className={s.or}>or</div>
          <button
            className={s.google}
            disabled={busy}
            onClick={() => void run(google)}
          >
            <GoogleMark /> Continue with Google
          </button>
          <button
            className={s.mode}
            disabled={busy}
            onClick={() => {
              toggle(!signup);
              setError("");
              reveal(false);
            }}
          >
            {signup ? "Sign in" : "Create account"}
          </button>
        </section>
      ) : (
        <dialog
          ref={dialog}
          onCancel={cancel}
          aria-labelledby="welcome"
          className={s.panel}
        >
          <h1 id="welcome">Welcome to Ula</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                name = String(f.get("name")).trim(),
                birth_date = String(f.get("birth_date"));
              if (!isAdult(birth_date)) {
                setError("You must be at least 18 to join Ula.");
                return;
              }
              void run(async () => {
                if (googleSetup)
                  await post("/api/identity", {
                    action: "completeGoogle",
                    name,
                    birth_date,
                  });
                else
                  await post("/api", {
                    action: "register",
                    data: { ...details.current, name, birth_date },
                  });
                details.current = { username: "", password: "" };
                location.replace(path);
              });
            }}
          >
            <label>
              Display name
              <input
                name="name"
                autoComplete="nickname"
                required
                maxLength={80}
              />
            </label>
            <label>
              Birth date
              <input
                type="date"
                name="birth_date"
                required
                autoComplete="bday"
              />
            </label>
            <p>
              For ages 18 and up. By continuing you agree to our{" "}
              <a href="/terms" target="_blank">
                terms
              </a>
              . Read our{" "}
              <a href="/privacy" target="_blank">
                privacy policy
              </a>
              .
            </p>
            {status}
            <button className={s.cta} disabled={busy}>
              Continue
            </button>
            <button type="button" disabled={busy} onClick={cancel}>
              Cancel
            </button>
          </form>
        </dialog>
      )}
    </main>
  );
}
