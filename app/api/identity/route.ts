import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { accountKey, hash, identify, issueSession, matches } from "../accounts";
import { read, save } from "../store";
import { clearPush } from "../pushService";

const cookie = "ula-identity";
const provider = z.enum(["google", "phone"]);
const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
const email = z.string().trim().email().max(254).toLowerCase();
const json = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
const fail = (
  message = "Unable to sign in. Check your linked method or use your password.",
  status = 400,
) => json({ message }, status);
function origin() {
  const url = new URL(process.env.ULA_ORIGIN!);
  if (url.protocol !== "https:" && url.hostname !== "localhost") throw Error();
  return url.origin;
}
function enabled() {
  const e = process.env;
  return {
    google: !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
    phone: !!(
      e.TWILIO_ACCOUNT_SID &&
      e.TWILIO_AUTH_TOKEN &&
      e.TWILIO_VERIFY_SERVICE_SID
    ),
  };
}
async function allowed(key: string, max: number, ms = 600000) {
  const id = "id-limit-" + hash(key),
    prior = await read(id);
  const row =
    prior?.data.until > Date.now()
      ? prior.data
      : { until: Date.now() + ms, count: 0 };
  return (
    row.count < max && save(id, { ...row, count: row.count + 1 }, prior?.etag)
  );
}
async function request(url: string, options: RequestInit) {
  const res = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    redirect: "error",
  });
  if (!res.ok) throw Error();
  return res.json();
}
async function sms(to: string, code?: string) {
  const env = process.env;
  const auth = Buffer.from(
    env.TWILIO_ACCOUNT_SID + ":" + env.TWILIO_AUTH_TOKEN,
  ).toString("base64");
  const url =
    "https://verify.twilio.com/v2/Services/" +
    env.TWILIO_VERIFY_SERVICE_SID +
    "/";
  const result = await request(
    url + (code ? "VerificationCheck" : "Verifications"),
    {
      method: "POST",
      headers: { Authorization: "Basic " + auth },
      body: new URLSearchParams(
        code ? { To: to, Code: code } : { To: to, Channel: "sms" },
      ),
    },
  );
  if (result.status !== (code ? "approved" : "pending") || result.to !== to)
    throw Error();
}
const callback = () => origin() + "/api/identity";
const challenge = (value: string) =>
  createHash("sha256").update(value).digest("base64url");

async function googleSubject(code: string, verifier: string) {
  const token = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      code,
      code_verifier: verifier,
      redirect_uri: callback(),
      grant_type: "authorization_code",
    }),
  });
  const access = z.string().min(1).parse(token.access_token);
  const info = await request(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { Authorization: "Bearer " + access } },
  );
  return { ...info, sub: z.string().min(1).max(255).parse(info.sub) };
}

const directCookie = "ula-google";
function setDirect(res: NextResponse, value: string) {
  res.cookies.set(directCookie, value, {
    httpOnly: true,
    secure: origin().startsWith("https:"),
    sameSite: "lax",
    maxAge: value ? 600 : 0,
    path: "/api/identity",
  });
  return res;
}
function beginGoogle() {
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: callback(),
    response_type: "code",
    scope: "openid email profile",
    prompt: "select_account",
    state: "direct-" + state,
    code_challenge: challenge(verifier),
    code_challenge_method: "S256",
  }).toString();
  return setDirect(json({ redirect: url.href }), state + "." + verifier);
}
async function directGoogle(req: NextRequest, code: string, state: string) {
  const [expected, verifier] = (
    req.cookies.get(directCookie)?.value || ""
  ).split(".");
  if (
    !verifier ||
    !expected ||
    state !== "direct-" + expected ||
    (await identify(req)).user
  )
    throw Error();
  const info = await googleSubject(code, verifier);
  if (info.email_verified !== true) throw Error();
  const key = "account-" + hash(email.parse(info.email)),
    subject = hash(info.sub);
  const record = await read(key);
  const redirect = (path: string) => json({ next: path });
  if (record?.data.profile) {
    if (record.data.identities?.google !== subject)
      return setDirect(redirect("/?identity=link#Account"), "");
    return issueSession(
      req,
      key,
      record.data.version,
      setDirect(redirect("/#Trips"), ""),
      Date.now() + 600000,
    );
  }
  // Keep the suggested name only in the short-lived HTTP-only setup cookie.
  // The stored hash binds the entire cookie, including this optional hint.
  const name = z.string().trim().max(80).catch("").parse(info.name);
  const token =
    randomBytes(32).toString("base64url") +
    "~" +
    Buffer.from(name).toString("base64url");
  if (
    !(await save("google-setup-" + hash(token), {
      key,
      subject,
      expires: Date.now() + 600000,
      etag: record?.etag,
    }))
  )
    throw Error();
  return setDirect(redirect("/?identity=setup#Account"), token);
}
async function setupName(req: NextRequest) {
  const token = req.cookies.get(directCookie)?.value;
  if (!token || token.includes(".")) return undefined;
  const row = (await read("google-setup-" + hash(token)))?.data;
  if (!row?.key || !(row.expires > Date.now())) return undefined;
  return Buffer.from(token.split("~")[1] || "", "base64url").toString("utf8");
}
async function completeGoogle(req: NextRequest, d: unknown) {
  const input = z
    .object({
      name: z.string().trim().min(1).max(80),
      adult: z.literal(true),
    })
    .parse(d);
  const token = req.cookies.get(directCookie)?.value;
  if (!token) return fail();
  const id = "google-setup-" + hash(token),
    record = await read(id);
  const row = record?.data;
  if (
    !row?.key ||
    row.expires <= Date.now() ||
    !(await save(id, { used: true }, record.etag))
  )
    return fail();
  const version = crypto.randomUUID();
  if (
    !(await save(
      row.key,
      {
        profile: { id: crypto.randomUUID(), name: input.name, verified: true },
        version,
        identities: { google: row.subject },
      },
      row.etag,
    ))
  )
    return fail();
  return issueSession(
    req,
    row.key,
    version,
    setDirect(json({ ok: true }), ""),
    row.expires,
  );
}
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("content-type") !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return fail("Same-origin requests only.", 403);
    const d = await req.json();
    if (!process.env.ULA_ORIGIN || req.headers.get("origin") !== origin()) {
      if (d.action !== "config") return fail("Sign-in unavailable.", 403);
      return json({
        enabled: { phone: false, google: false },
        linked: { phone: false, google: false },
      });
    }
    if (d.action === "googleCallback" && enabled().google) {
      const code = z.string().min(1).max(4096).parse(d.code);
      const state = z.string().min(1).max(128).parse(d.state);
      return state.startsWith("direct-")
        ? await directGoogle(req, code, state)
        : await finish(req, "google", code, undefined, state);
    }
    const { user, account, session, sid } = await identify(req);
    if (d.action === "config")
      return json({
        enabled: enabled(),
        setupName: !user && enabled().google ? await setupName(req) : undefined,
        linked: {
          google: !!account?.data.identities?.google,
          phone: !!account?.data.identities?.phone,
        },
      });
    if (!user && enabled().google) {
      if (d.action === "google") return beginGoogle();
      if (d.action === "completeGoogle") return await completeGoogle(req, d);
    }
    const p = provider.parse(d.provider);
    if (!enabled()[p] && d.action !== "unlink")
      return fail("This sign-in method is unavailable.", 503);
    if (d.action === "check" && p === "phone")
      return await finish(
        req,
        p,
        z
          .string()
          .regex(/^\d{4,10}$/)
          .parse(d.code),
        phone.parse(d.phone),
      );
    const action = z.enum(["link", "login", "unlink"]).parse(d.action);
    if ((action === "login") === !!user)
      return fail("Your session changed. Refresh and try again.");
    const key = user ? session.data.key : accountKey(d.username ?? d.email);
    if (!key) return fail();
    if (!(await allowed(key + "-" + action, 8)))
      return fail("Please wait ten minutes before trying again.", 429);
    const record = user ? account : await read(key);
    const data = record?.data;
    if (user?.googleOnly)
      return fail("Keep Google linked to sign in to this account.", 403);
    if (user && !(await matches(d.password, data)))
      return fail("Check your current password.");
    if (action === "unlink") {
      const identities = { ...data.identities };
      delete identities[p];
      const version = crypto.randomUUID();
      if (!(await save(key, { ...data, identities, version }, record.etag)))
        return fail();
      await clearPush(user.id).catch(() => {});
      return await issueSession(req, key, version);
    }
    if (user && data.identities?.[p]) return fail("Unlink this method first.");
    const to = p === "phone" ? phone.parse(d.phone) : undefined;
    const subject = to ? hash(to) : null;
    const result = {
      message:
        "If linked, a code was sent. Check your number or try signing in with your password.",
    };
    // Only send to an enrolled phone or after a current password check.
    if (to) {
      if (!user && data?.identities?.phone !== subject) return json(result);
      if (
        !(await allowed("minute-" + subject, 1, 60000)) ||
        !(await allowed("hour-" + subject, 5, 3600000)) ||
        !(await allowed("all-sms", 60, 3600000))
      )
        return fail("SMS limit reached. Try again later.", 429);
      await sms(to);
    }
    const verifier = randomBytes(32).toString("base64url"),
      state = randomBytes(32).toString("base64url");
    // Bound storage to one current challenge per account, provider and intent.
    const flow = "id-flow-" + p + "-" + action + "-" + key;
    const prior = await read(flow);
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    if (p === "google")
      url.search = new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        redirect_uri: callback(),
        response_type: "code",
        scope: "openid",
        prompt: "select_account",
        state,
        code_challenge: challenge(verifier),
        code_challenge_method: "S256",
      }).toString();
    const response = json(to ? result : { redirect: url.href });
    // Do not reveal Google enrollment before proving control of the Google account.
    if (
      data?.profile &&
      !(await save(
        flow,
        {
          verifier: hash(verifier),
          state: hash(state),
          key,
          version: data.version,
          session: user ? hash(sid!) : null,
          subject,
          expires: Date.now() + 600000,
          tries: 0,
        },
        prior?.etag,
      ))
    )
      return fail();
    response.cookies.set(cookie, flow + "." + verifier, {
      httpOnly: true,
      secure: origin().startsWith("https:"),
      sameSite: "lax",
      maxAge: 600,
      path: "/api/identity",
    });
    return response;
  } catch {
    return fail();
  }
}

async function finish(
  req: NextRequest,
  p: "google" | "phone",
  code: string,
  to?: string,
  googleState?: string,
) {
  const [flow, verifier] = (req.cookies.get(cookie)?.value || "").split(".");
  if (!flow.startsWith("id-flow-" + p + "-") || !verifier) return fail();
  const record = await read(flow),
    row = record?.data;
  if (
    !row ||
    row.verifier !== hash(verifier) ||
    row.expires <= Date.now() ||
    row.tries >= 5
  )
    return fail();
  const { user, sid, session } = await identify(req);
  if (
    row.session
      ? !user || hash(sid!) !== row.session || session.data.key !== row.key
      : !!user
  )
    return fail();
  if (p === "google" && hash(googleState || "") !== row.state) return fail();
  if (to && hash(to) !== row.subject) return fail();
  if (!(await save(flow, { ...row, tries: row.tries + 1 }, record.etag)))
    return fail();
  let subject: string;
  if (to) {
    await sms(to, code);
    subject = hash(to);
  } else subject = hash((await googleSubject(code, verifier)).sub);
  const current = await read(flow);
  if (
    current?.data.verifier !== row.verifier ||
    !(await save(flow, { used: true }, current.etag))
  )
    return fail();
  const account = await read(row.key);
  const data = account?.data;
  if (!data?.profile || row.version !== data.version) return fail();
  // Never discover or merge accounts using an email asserted by a provider.
  if (user) {
    if (
      data.identities?.[p] ||
      !(await save(
        row.key,
        { ...data, identities: { ...data.identities, [p]: subject } },
        account.etag,
      ))
    )
      return fail();
  } else if (data.identities?.[p] !== subject) return fail();
  const response =
    p === "google"
      ? json({ next: user ? "/#Account" : "/#Trips" })
      : json({ ok: true });
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set(cookie, "", { path: "/api/identity", maxAge: 0 });
  return user
    ? response
    : issueSession(
        req,
        row.key,
        row.version,
        response,
        p === "google" ? Date.now() + 600000 : 0,
      );
}

// Keep the browser callback independent of storage, token exchange and session
// writes. The page removes the code before making a same-origin request.
export async function GET() {
  const nonce = randomBytes(18).toString("base64");
  return new Response(
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Google sign-in · Ula</title>
<style nonce="${nonce}">body{font:1rem/1.6 system-ui;background:#faf8f2;color:#20251f;max-width:30rem;margin:14vh auto;padding:1.5rem}a{color:#a23810}</style></head>
<body><main><h1>Ula</h1><p role="status">Finishing Google sign-in…</p>
<a href="/#Account">Return to sign in</a></main>
<script nonce="${nonce}">
(async () => {
 const params=new URLSearchParams(location.search)
 history.replaceState(null,"","/api/identity")
 const code=params.get("code"),state=params.get("state")
 if(!code||!state) return location.replace("/?identity=failed#Account")
 const result=await fetch("/api/identity",{
 method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify({action:"googleCallback",code,state}),
 signal:AbortSignal.timeout(25000),redirect:"error"
 })
 if(!result.ok)throw Error()
 const {next}=await result.json()
 if(!["/#Trips","/#Account","/?identity=link#Account","/?identity=setup#Account"].includes(next))throw Error()
 location.replace(next)
})().catch(()=>{document.querySelector("p").textContent="Google sign-in could not finish. Return to Ula and start a fresh sign-in."})
</script></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
      },
    },
  );
}
