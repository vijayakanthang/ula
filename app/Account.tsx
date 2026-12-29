"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  CircleUserRound,
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  LogOut,
} from "lucide-react";
import type { Shared } from "./contracts";
import Identity from "./Identity";
import EmailRecovery from "./EmailRecovery";
import s from "./account.module.css";

const settings = {
  profile: [
    "Change name",
    "This changes your account name for future trips and signs out other sessions.",
    "Name updated.",
  ],
  password: [
    "Change password",
    "Changing your password signs out other sessions and removes linked sign-in methods and your recovery key.",
    "Password changed. Generate a new recovery key.",
  ],
  recoveryKey: [
    "Generate recovery key",
    "A single-use key lets you reset your password. Generating one invalidates your previous key.",
    "Save this key in a password manager now. It won’t be shown again.",
  ],
  revokeSessions: [
    "Sign out other sessions",
    "Only this session will stay signed in.",
    "Other sessions signed out.",
  ],
  deleteAccount: [
    "Delete account",
    "Leave every trip and withdraw pending requests first. Deletion is permanent. Contributions to shared trips may remain.",
    "",
  ],
};
type Setting = keyof typeof settings;

function download({ user, trips, listings }: Shared["session"]) {
  if (!user) return;
  const data = {
    profile: { id: user.id, name: user.name },
    pendingRequests: listings.filter((l) => l.pending).map((l) => l.id),
    trips: trips
      .filter((t) => t.self)
      .map((t) => ({
        id: t.id,
        name: t.name,
        place: t.place,
        start: t.start,
        end: t.end,
        membership: t.members.find((m) => m.id === t.self),
        personalExpenses: t.personal?.filter((e) => e.by === t.self),
        messages: t.messages
          .filter((m) => m.author === t.self)
          .map(({ time, text, options }) => ({ time, text, options })),
        photos: t.photos
          .filter((p) => p.author === t.self)
          .map(({ title, place, day, price, consent }) => ({
            title,
            place,
            day,
            price,
            consent,
          })),
        comments: t.photos.flatMap(
          (p) =>
            p.comments
              ?.filter((c: { author: string }) => c.author === t.self)
              .map((c: { text: string }) => c.text) ?? [],
        ),
      })),
  };
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.download = "ula-personal-data.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function VerifyEmail() {
  const [sent, setSent] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <details>
      <summary>Verify email</summary>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          const data = Object.fromEntries(new FormData(event.currentTarget));
          setBusy(true);
          try {
            const r = await fetch("/api/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(data),
            });
            if (!r.ok) setMessage((await r.json()).message);
            else if (sent) location.reload();
            else {
              setMessage("Check your email. Your code expires in ten minutes.");
              setSent(true);
            }
          } catch {
            setMessage("Connection lost. Retry when online.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Account email
          <input name="email" type="email" required readOnly={sent} />
        </label>
        {sent && (
          <label>
            Verification code
            <input
              required
              name="code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              autoComplete="one-time-code"
            />
          </label>
        )}
        <small role="status">{message}</small>
        <button disabled={busy}>{sent ? "Verify code" : "Send code"}</button>
        {sent && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setMessage("");
            }}
          >
            Start again
          </button>
        )}
      </form>
    </details>
  );
}
export default function Account(props: Shared) {
  return <AccountForm key={props.session.user?.id ?? "guest"} {...props} />;
}

function AccountForm({ session, act }: Shared) {
  const { user, trips } = session;
  const [setting, select] = useState<Setting>();
  const [notice, setNotice] = useState("");
  const [code, setCode] = useState("");
  const [recover, setRecover] = useState(false);
  const [byEmail, setByEmail] = useState(false);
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
      const form = event.currentTarget;
      const data = new FormData(event.currentTarget);
      if (user) {
        if (!setting) return;
        const response = await act(setting, {
          current: data.get("current"),
          password: data.get("password"),
          name: data.get("name"),
        });
        form.reset();
        select(undefined);
        setNotice(settings[setting][2]);
        if (setting === "recoveryKey") setCode(response.code);
        return;
      }
      const email = String(data.get("email")).trim();
      const password = String(data.get("password"));
      if (recover) {
        await act("recover", { email, password, code: data.get("code") });
      } else if (register) {
        await act("register", {
          email,
          password,
          name: String(data.get("name")).trim(),
          birth_date: data.get("birth_date"),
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
      <div className="card stack" aria-busy={busy}>
        {!user && <div className={s.landscape} aria-hidden="true" />}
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
            <a href="/community">Traveller profile & community activity →</a>
            {user.verified ? (
              <small className="positive">Email verified</small>
            ) : user.emailEnabled ? (
              <VerifyEmail />
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setCode("");
                setNotice("");
                try {
                  await act("logout");
                } catch {
                  /* Parent shows errors */
                } finally {
                  setBusy(false);
                }
              }}
            >
              <LogOut size={17} aria-hidden />
              Sign out
            </button>
            <div role="status" className={s.notice}>
              {notice}
              {code && (
                <>
                  <code>{code}</code>
                  <button
                    type="button"
                    onClick={() => {
                      setCode("");
                      setNotice("");
                    }}
                  >
                    I’ve saved my key
                  </button>
                </>
              )}
            </div>
            {!code &&
              (setting ? (
                <form key={setting} onSubmit={submit} className="stack">
                  <h3>{settings[setting][0]}</h3>
                  <small>{settings[setting][1]}</small>
                  {setting === "profile" && (
                    <label>
                      Name
                      <input
                        name="name"
                        defaultValue={user.name}
                        maxLength={80}
                        required
                        pattern=".*\S.*"
                        autoComplete="name"
                      />
                    </label>
                  )}
                  {!user.googleOnly && (
                    <label>
                      Current password
                      <input
                        name="current"
                        type="password"
                        autoComplete="current-password"
                        required
                        maxLength={128}
                      />
                    </label>
                  )}
                  {setting === "password" && (
                    <label>
                      New password
                      <input
                        name="password"
                        type="password"
                        minLength={10}
                        maxLength={128}
                        required
                        autoComplete="new-password"
                      />
                      <small>10–128 characters</small>
                    </label>
                  )}
                  {setting === "deleteAccount" && (
                    <label className={s.confirm}>
                      <input type="checkbox" required />I understand this is
                      permanent
                    </label>
                  )}
                  <button
                    disabled={busy}
                    className={
                      setting === "deleteAccount" ? s.delete : "primary"
                    }
                  >
                    {busy ? "Please wait…" : settings[setting][0]}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => select(undefined)}
                  >
                    Cancel
                  </button>
                </form>
              ) : (
                <>
                  <h3>Profile & security</h3>
                  {user.googleOnly &&
                    (user.googleVerifiedUntil ?? 0) <= Date.now() && (
                      <small role="status">
                        To change your account, sign out and sign in again with
                        Google.
                      </small>
                    )}
                  <div className={s.actions}>
                    {(Object.keys(settings) as Setting[])
                      .filter(
                        (k) =>
                          !user.googleOnly ||
                          !["password", "recoveryKey"].includes(k),
                      )
                      .map((k) => (
                        <button
                          key={k}
                          disabled={
                            busy ||
                            (user.googleOnly &&
                              (user.googleVerifiedUntil ?? 0) <= Date.now())
                          }
                          className={
                            k === "deleteAccount" ? s.danger : undefined
                          }
                          onClick={() => {
                            select(k);
                            setNotice("");
                          }}
                        >
                          {settings[k][0]}
                          <ArrowRight size={16} aria-hidden />
                        </button>
                      ))}
                  </div>
                  {user.googleOnly ? (
                    <small>
                      Signed in with Google. Manage your sign-in security in
                      your Google Account.
                    </small>
                  ) : (
                    <Identity member />
                  )}
                  <h3>Private export</h3>
                  <small>
                    Download your profile, requests, memberships, personal
                    expenses, messages, comments and photo details as JSON. Keep
                    the file private.
                  </small>
                  <button onClick={() => download(session)} disabled={busy}>
                    Download my data
                  </button>
                </>
              ))}
          </>
        ) : (
          <Identity
            member={false}
            recovering={recover}
            footer={
              <div className={s.switchMode}>
                {register
                  ? "Already have an account?"
                  : recover
                    ? "Remember your password?"
                    : "New to Ula?"}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setRecover(false);
                    setByEmail(false);
                    setRegister(!register && !recover);
                    setVisible(false);
                  }}
                >
                  {register || recover ? "Sign in" : "Create account"}
                </button>
              </div>
            }
          >
            {recover && (
              <EmailRecovery
                active={byEmail}
                switchMode={() => {
                  setByEmail(!byEmail);
                  setVisible(false);
                }}
              />
            )}
            {!byEmail && (
              <form onSubmit={submit} className={s.credentials}>
                <h2>
                  {recover
                    ? "Reset your password"
                    : register
                      ? "Create your account"
                      : "Sign in to Ula"}
                </h2>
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
                  Username or email
                  <span className={s.field}>
                    <UserRound size={18} aria-hidden />
                    <input
                      name="email"
                      required
                      type="text"
                      autoCapitalize="none"
                      maxLength={254}
                      spellCheck={false}
                      placeholder="Username or email address"
                      autoComplete="username"
                    />
                  </span>
                </label>
                {register && (
                  <small className={s.hint}>
                    Use an email or a username of 3–32 characters. With a
                    username, save a recovery key in Account.
                  </small>
                )}
                <div>
                  {recover && (
                    <label>
                      Recovery key
                      <input
                        name="code"
                        type="password"
                        required
                        maxLength={100}
                        autoComplete="off"
                      />
                      <small>
                        Use your saved key once. Resetting signs out other
                        sessions and removes linked sign-in methods and this
                        key.
                      </small>
                    </label>
                  )}
                  <div className={s.passwordHead}>
                    <label htmlFor="account-password">
                      {recover ? "New password" : "Password"}
                    </label>
                    {!register && !recover && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setRecover(true);
                          setVisible(false);
                        }}
                      >
                        Use a recovery key
                      </button>
                    )}
                  </div>
                  <div className={s.password}>
                    <LockKeyhole aria-hidden size={17} />
                    <input
                      id="account-password"
                      placeholder="Enter your password"
                      key={recover ? "recover" : String(register)}
                      name="password"
                      type={visible ? "text" : "password"}
                      required
                      minLength={register || recover ? 10 : 1}
                      maxLength={128}
                      autoComplete={
                        register || recover
                          ? "new-password"
                          : "current-password"
                      }
                      aria-describedby={
                        register || recover ? "password-length" : undefined
                      }
                    />
                    <button
                      type="button"
                      aria-label={visible ? "Hide password" : "Show password"}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {(register || recover) && (
                    <small className="muted" id="password-length">
                      10–128 characters
                    </small>
                  )}
                </div>
                {register && (
                  <label>
                    Birth date
                    <input
                      type="date"
                      name="birth_date"
                      autoComplete="bday"
                      required
                    />
                  </label>
                )}
                {register && (
                  <small>
                    By creating an account, you agree to the{" "}
                    <a href="/terms" target="_blank" rel="noopener">
                      Terms
                    </a>{" "}
                    and acknowledge the{" "}
                    <a href="/privacy" target="_blank" rel="noopener">
                      Privacy Policy
                    </a>
                    .
                  </small>
                )}
                <button type="submit" className="primary" disabled={busy}>
                  {busy
                    ? "Please wait…"
                    : recover
                      ? "Reset password"
                      : register
                        ? "Create account"
                        : "Sign in"}
                  <ArrowRight size={17} aria-hidden />
                </button>
              </form>
            )}
          </Identity>
        )}
      </div>
    </div>
  );
}
