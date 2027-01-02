import { eraseCommunity } from "./social";
import { eraseContributions } from "./discussions";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { read, save, keys } from "./store";
import { isAdult } from "../returnTo";
import { clearPush } from "./pushService";
const derive = promisify(scrypt);
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const emailSchema = z.string().trim().email().max(254).toLowerCase();
// Keep legacy email keys intact. A display name is never a login alias.
const usernameSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{2,31}$/)
  .toLowerCase();
export function accountKey(identifier: unknown) {
  const username = usernameSchema.safeParse(identifier);
  if (username.success) return "username-" + hash(username.data);
  const email = emailSchema.safeParse(identifier);
  return email.success ? "account-" + hash(email.data) : null;
}
const failure = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });
export async function passwordFields(password: string) {
  const salt = randomBytes(16).toString("hex");
  const digest = (await derive(
    z.string().min(10).max(128).parse(password),
    salt,
    64,
  )) as Buffer;
  return { salt, digest: digest.toString("hex") };
}
export async function matches(password: string, account: any) {
  const value = (await derive(
    z.string().max(128).parse(password),
    account?.salt || randomBytes(16).toString("hex"),
    64,
  )) as Buffer;
  return (
    !!account?.digest &&
    timingSafeEqual(value, Buffer.from(account.digest, "hex"))
  );
}
export async function identify(req: NextRequest) {
  const sid = req.cookies.get("ula")?.value;
  const session = sid ? await read("session-" + hash(sid)) : null;
  const data = session?.data;
  if (!data?.key || data.expiry <= Date.now())
    return { sid, session, user: null };
  const account = await read(data.key);
  if (!account?.data.profile || data.version !== account.data.version)
    return { sid, session, user: null };
  const profile = account.data.profile;
  return {
    sid,
    session,
    user: {
      ...profile,
      phoneVerified: !!account.data.identities?.phone,
      googleOnly: !account.data.digest && !!account.data.identities?.google,
      googleVerifiedUntil: data.googleVerifiedUntil ?? 0,
      emailEnabled: !!(
        data.key.startsWith("account-") &&
        process.env.RESEND_API_KEY &&
        process.env.ULA_EMAIL_FROM
      ),
      staff: profile.id === process.env.ULA_MODERATOR_ID,
    },
    account,
  };
}
type Identity = Awaited<ReturnType<typeof identify>>;
export async function accounts(
  req: NextRequest,
  action: string,
  d: any,
  identity: Identity,
) {
  const { session, user, sid } = identity;
  if (action === "logout") {
    if (sid && session)
      await save("session-" + hash(sid), { expiry: 0 }, session.etag);
    if (user && sid) await clearPush(user.id, hash(sid)).catch(() => {});
    const res = NextResponse.json({});
    res.cookies.delete("ula");
    return res;
  }
  const publicAction = ["register", "login", "recover"].includes(action);
  if (!publicAction && !user) return failure("Sign in again.", 401);
  const identifier = d.username ?? d.email;
  const key = publicAction ? accountKey(identifier) : session.data.key;
  if (!key)
    return failure(
      "Enter an email or a username with 3–32 letters, numbers, dots, underscores or hyphens. Start with a letter or number.",
    );
  const record = publicAction ? await read(key) : identity.account;
  const old = record?.data;
  const conflict = () => failure("Account changed. Try again.", 409);
  if (publicAction) {
    const limitKey = "attempts-" + key;
    const prior = await read(limitKey);
    const window =
      prior?.data.until > Date.now()
        ? prior.data
        : { until: Date.now() + 600000, count: 0 };
    if (window.count >= 12)
      return failure("Too many attempts. Wait ten minutes.", 429);
    if (
      !(await save(
        limitKey,
        { ...window, count: window.count + 1 },
        prior?.etag,
      ))
    )
      return conflict();
  }
  let version = old?.version || crypto.randomUUID();
  if (action === "register") {
    if (!isAdult(d.birth_date))
      return failure("You must be at least 18 to join Ula.");
    if (old?.profile || old?.digest)
      return failure("Unable to register. Check eligibility or sign in.");
    const profile = {
      name: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .parse(
          d.name || (key.startsWith("username-") ? identifier : undefined),
        ),
      id: crypto.randomUUID(),
    };
    if (
      !(await save(
        key,
        {
          profile,
          version,
          birth_date: d.birth_date,
          ...(await passwordFields(d.password)),
        },
        record?.etag,
      ))
    )
      return conflict();
  } else if (action === "login") {
    if (!(await matches(d.password, old)))
      return failure("Check your username or email and password.");
    if (!old.version && !(await save(key, { ...old, version }, record.etag)))
      return conflict();
  } else {
    if (action === "recover") {
      if (
        !old?.digest ||
        !old.recovery ||
        hash(z.string().trim().max(100).parse(d.code)) !== old.recovery
      )
        return failure("Check your username or email and recovery key.");
    } else if (user?.googleOnly) {
      if (!["profile", "revokeSessions", "deleteAccount"].includes(action))
        return failure("This account uses Google sign-in.", 403);
      if (!(user.googleVerifiedUntil > Date.now()))
        return failure(
          "Sign out and sign back in with Google to confirm this change.",
          403,
        );
    } else if (!(await matches(d.current, old)))
      return failure("Check your current password.");
    if (action === "recoveryKey") {
      const code = randomBytes(24).toString("base64url");
      if (!(await save(key, { ...old, recovery: hash(code) }, record.etag)))
        return conflict();
      return NextResponse.json(
        { code },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (action === "deleteAccount") {
      for (const k of await keys("trip-")) {
        const r = await read(k);
        if (!r?.data.trip) continue;
        if (
          r?.data.users[user.id] ||
          Object.values(r?.data.pending || {}).includes(user.id)
        )
          return failure(
            "Leave shared trips and withdraw outstanding requests before deleting your account.",
          );
      }
      const sent = await read("direct-" + user.id);
      if (sent && !(await save("direct-" + user.id, [], sent.etag)))
        return conflict();
      if (!(await eraseCommunity(user.id))) return conflict();
      if (!(await eraseContributions(user.id))) return conflict();
      if (!(await save(key, { deleted: true }, record.etag))) return conflict();
      await clearPush(user.id).catch(() => {});
      const res = NextResponse.json({});
      res.cookies.delete("ula");
      return res;
    }
    version = crypto.randomUUID();
    const updated = { ...old, version };
    if (action === "recover" || action === "password") {
      Object.assign(updated, await passwordFields(d.password));
      delete updated.recovery;
      delete updated.identities;
    }
    if (action === "profile")
      updated.profile = {
        ...old.profile,
        name: z.string().trim().min(1).max(80).parse(d.name),
      };
    if (!(await save(key, updated, record.etag))) return conflict();
    if (old?.profile) await clearPush(old.profile.id).catch(() => {});
  }
  // Session renewal must never extend the original Google verification window.
  return issueSession(
    req,
    key,
    version,
    undefined,
    !publicAction && user?.googleOnly ? user.googleVerifiedUntil : 0,
  );
}
export async function issueSession(
  req: NextRequest,
  key: string,
  version: string,
  res: NextResponse = NextResponse.json({}),
  googleVerifiedUntil = 0,
) {
  const value = randomBytes(32).toString("hex"),
    ttl = 2592000;
  if (
    !(await save("session-" + hash(value), {
      key,
      version,
      expiry: Date.now() + ttl * 1000,
      googleVerifiedUntil,
    }))
  )
    return failure("Session changed. Try again.", 409);
  res.cookies.set("ula", value, {
    httpOnly: true,
    path: "/",
    secure: req.nextUrl.protocol === "https:",
    sameSite: "lax",
    maxAge: ttl,
  });
  return res;
}
